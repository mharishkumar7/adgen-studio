import { NextResponse } from "next/server";
import { normalizeUrl, checkReachable } from "@/lib/urlHelper";
import { createJob, updateJob, findCachedJobForUrl } from "@/lib/db";
import { renderUrl } from "@/lib/renderer";
import { 
  cleanHtml, 
  extractMetadata, 
  extractBrand, 
  extractImages, 
  extractTextAndCTA, 
  extractProductsOrServices, 
  extractSocialAndContact 
} from "@/lib/parser";
import { generateAdScript } from "@/lib/llm";
import { generateVoice, getBackgroundMusic } from "@/lib/audio";
import { renderVideo } from "@/lib/video";

// Run the pipeline processes asynchronously in the background
async function runPipelineInBackground(jobId, normalizedUrl, frameCount = 6) {
  try {
    // Step 4: Website Rendering
    await updateJob(jobId, {
      status: "Rendering Website",
      stage: "Website Rendering",
      progress: 20
    });

    let html, colors;
    try {
      const renderResult = await renderUrl(normalizedUrl);
      html = renderResult.html;
      colors = renderResult.colors;
    } catch (renderError) {
      await updateJob(jobId, {
        status: "Failed",
        stage: "Website Rendering",
        progress: 20,
        result: { error: `Rendering failed: ${renderError.message}` }
      });
      return;
    }

    // Step 5 to 15: Clean, Extract, Compile Brand JSON
    await updateJob(jobId, {
      status: "Parsing Website",
      stage: "Brand Data Extraction",
      progress: 40
    });

    const metadata = extractMetadata(html, normalizedUrl);
    const cleaned = cleanHtml(html);
    
    const brand = extractBrand(cleaned, metadata, normalizedUrl);
    const images = extractImages(cleaned, normalizedUrl);
    const textAndCta = extractTextAndCTA(cleaned);
    const products = extractProductsOrServices(cleaned, normalizedUrl);
    const { social, contact } = extractSocialAndContact(cleaned);

    const brandJson = {
      url: normalizedUrl,
      brand: {
        name: brand.brandName,
        logo: brand.logo,
        tagline: brand.tagline,
        description: brand.companyDescription
      },
      colors,
      images,
      products,
      cta: textAndCta.ctas,
      text: {
        headings: textAndCta.headings,
        paragraphs: textAndCta.paragraphs,
        testimonials: textAndCta.testimonials
      },
      social,
      contact,
      metadata
    };

    // Step 16: Send to LLM & Step 17: AI Scene Planning
    await updateJob(jobId, {
      status: "Generating Script",
      stage: "AI Script Generation",
      progress: 60
    });

    const adScript = await generateAdScript(brandJson, frameCount);
    brandJson.adScript = adScript;

    // Step 18 & 20: Generate Voice narration and Prepare local assets
    await updateJob(jobId, {
      status: "Preparing Assets",
      stage: "Voice & Asset Preparation",
      progress: 80
    });

    for (const scene of adScript.scenes) {
      const voiceUrl = await generateVoice(scene.voice, jobId, scene.sceneNumber);
      scene.voiceUrl = voiceUrl;
    }

    const musicUrl = await getBackgroundMusic(adScript.scenes[0]?.music || "upbeat");
    brandJson.musicUrl = musicUrl;

    // Step 21 & 22: Save completed brand data FIRST so the ad-preview page
    // can poll and find the Completed job before Playwright visits it.
    await updateJob(jobId, {
      status: "Rendering Video",
      stage: "Video Rendering",
      progress: 90
    });

    // Persist all brand data as Completed immediately (video URL placeholder)
    brandJson.videoUrl = `/assets/${jobId}/completed_ad.webm`;
    brandJson.thumbnailUrl = brandJson.brand.logo && brandJson.brand.logo.startsWith("http")
      ? brandJson.brand.logo
      : `/assets/${jobId}/thumbnail.png`;
    brandJson.videoDuration = 30;

    await updateJob(jobId, {
      status: "Rendering Video",
      stage: "Video Rendering",
      progress: 90,
      result: {
        htmlLength: html.length,
        cleanedHtmlLength: cleaned.length,
        brandJson
      }
    });

    console.log(`Job ${jobId} brand data saved. Launching video recording...`);

    // Phase 2: Now launch Playwright to record the slideshow.
    // The ad-preview page will poll the job API, find Rendering Video status,
    // and begin displaying scenes — Playwright captures and saves the .webm.
    const videoResult = await renderVideo(jobId, brandJson);
    brandJson.videoUrl = videoResult.videoUrl;
    brandJson.thumbnailUrl = videoResult.thumbnailUrl;
    brandJson.videoDuration = videoResult.duration;

    // Update the job record with the final video path and mark as Completed
    await updateJob(jobId, {
      status: "Completed",
      stage: "Completed",
      progress: 100,
      result: {
        htmlLength: html.length,
        cleanedHtmlLength: cleaned.length,
        brandJson
      }
    });

    console.log(`Job ${jobId} successfully completed in background!`);
  } catch (error) {
    console.error(`Error in background pipeline run for job ${jobId}:`, error.message);
    await updateJob(jobId, {
      status: "Failed",
      stage: "Completed",
      progress: 60,
      result: { error: `Background execution failed: ${error.message}` }
    });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { url, frameCount: reqFrameCount } = body;

    if (!url) {
      return NextResponse.json(
        { success: false, message: "URL is required" },
        { status: 400 }
      );
    }

    let frameCount = 6;
    if (reqFrameCount !== undefined) {
      const parsed = parseInt(reqFrameCount, 10);
      if (!isNaN(parsed) && parsed >= 5 && parsed <= 8) {
        frameCount = parsed;
      }
    }

    let normalizedUrl;
    try {
      normalizedUrl = normalizeUrl(url);
    } catch (e) {
      return NextResponse.json(
        { success: false, message: "Invalid URL format provided." },
        { status: 400 }
      );
    }

    // Step 2: Check URL Reachability
    const isReachable = await checkReachable(normalizedUrl);
    if (!isReachable) {
      return NextResponse.json(
        { 
          success: false, 
          message: `The website at "${normalizedUrl}" is unreachable. Please verify that the site is live and reachable.`
        },
        { status: 400 }
      );
    }

    // Caching check with frameCount filtering:
    const cachedJob = await findCachedJobForUrl(normalizedUrl, frameCount);
    if (cachedJob) {
      console.log(`Cache hit for URL: ${normalizedUrl} with ${frameCount} frames. Returning completed job ID: ${cachedJob.id}`);
      return NextResponse.json(
        {
          success: true,
          jobId: cachedJob.id,
          url: cachedJob.url,
          stage: cachedJob.current_stage,
          status: cachedJob.status,
          progress: cachedJob.progress,
          message: "Cache hit: Returning completed video ad.",
          result: cachedJob.result
        },
        { status: 200 }
      );
    }

    // Create a new job in the database
    const job = await createJob({ url: normalizedUrl });

    // Launch pipeline in the background
    runPipelineInBackground(job.id, normalizedUrl, frameCount);

    // Return the jobId immediately so frontend can poll progress
    return NextResponse.json(
      {
        success: true,
        jobId: job.id,
        url: job.url,
        stage: job.current_stage,
        status: job.status,
        progress: job.progress,
        message: "Video ad generation job initialized. Track progress via status polling."
      },
      { status: 202 }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error.message || "Failed to process request" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { generateVoice, getBackgroundMusic } from "@/lib/audio";
import { renderVideo } from "@/lib/video";

// Run the re-rendering processes asynchronously in the background
async function runReRenderInBackground(jobId, brandJson, parentResult) {
  try {
    // Step 18 & 20: Re-synthesize voiceovers for modified inputs
    await updateJob(jobId, {
      status: "Preparing Assets",
      stage: "Voice & Asset Preparation",
      progress: 50
    });

    // Parallelize all voice synthesis calls for maximum speed
    await Promise.all(
      brandJson.adScript.scenes.map(async (scene) => {
        scene.voiceUrl = await generateVoice(scene.voice, jobId, scene.sceneNumber);
      })
    );

    // Map background music theme
    const musicUrl = await getBackgroundMusic(brandJson.adScript.scenes[0]?.music || "upbeat");
    brandJson.musicUrl = musicUrl;

    // Step 21: Render Video
    await updateJob(jobId, {
      status: "Rendering Video",
      stage: "Video Rendering",
      progress: 80
    });

    // Persist brandJson as Completed immediately so the ad-preview page can poll and find it before Playwright records.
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
        ...parentResult,
        brandJson
      }
    });

    console.log(`Job ${jobId} brand data saved for re-render. Launching video recording...`);
    const videoResult = await renderVideo(jobId, brandJson);
    brandJson.videoUrl = videoResult.videoUrl;
    brandJson.thumbnailUrl = videoResult.thumbnailUrl;
    brandJson.videoDuration = videoResult.duration;

    // Step 22: Save Output & Complete Pipeline
    await updateJob(jobId, {
      status: "Completed",
      stage: "Completed",
      progress: 100,
      result: {
        ...parentResult,
        brandJson
      }
    });

    console.log(`Job ${jobId} successfully re-rendered in background!`);
  } catch (error) {
    console.error(`Error in background re-rendering for job ${jobId}:`, error.message);
    await updateJob(jobId, {
      status: "Failed",
      stage: "Completed",
      progress: 50,
      result: { 
        ...parentResult,
        error: `Re-rendering failed: ${error.message}` 
      }
    });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { jobId, brandJson } = body;

    if (!jobId || !brandJson) {
      return NextResponse.json(
        { success: false, message: "jobId and brandJson are required." },
        { status: 400 }
      );
    }

    // Fetch parent job to verify it exists
    let parentJob;
    try {
      parentJob = await getJob(jobId);
    } catch (e) {
      return NextResponse.json(
        { success: false, message: `Job ${jobId} not found.` },
        { status: 404 }
      );
    }

    // Reset job state for polling progress visualizer
    const updatedJob = await updateJob(jobId, {
      status: "Queueing Re-render",
      stage: "Voice & Asset Preparation",
      progress: 10
    });

    // Run re-render process in the background
    runReRenderInBackground(jobId, brandJson, parentJob.result);

    return NextResponse.json({
      success: true,
      jobId: updatedJob.id,
      stage: updatedJob.current_stage,
      status: updatedJob.status,
      progress: updatedJob.progress,
      message: "Re-rendering job started. Track progress via status polling."
    }, { status: 202 });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error.message || "Failed to process re-render request" },
      { status: 500 }
    );
  }
}

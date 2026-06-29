import { chromium } from "playwright";
import { browserSemaphore } from "./browserLimiter";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import ffmpegPath from "ffmpeg-static";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

function getFfmpegPath() {
  let p = ffmpegPath;
  if (!p) {
    return path.join(process.cwd(), "node_modules", "ffmpeg-static", "ffmpeg.exe");
  }
  if (p.includes("ROOT")) {
    p = p.replace(/^\\ROOT/, process.cwd()).replace(/^ROOT/, process.cwd());
  }
  return path.resolve(p);
}

function computeVisualHash(brandJson) {
  const brand = brandJson.brand || {};
  const colors = brandJson.colors || {};
  const ctas = (brandJson.cta || []).join("|");
  const scenes = brandJson.adScript?.scenes || [];
  
  const content = [
    brand.name,
    brand.logo,
    brand.tagline,
    colors.primary,
    colors.secondary,
    colors.accent,
    colors.background,
    ctas,
    scenes.map(s => `${s.caption || ""}|${s.image || ""}|${s.animation || ""}`).join("\n")
  ].join("###");
  
  return crypto.createHash("md5").update(content).digest("hex");
}

/**
 * Renders the compiled brand data and scene script into a completed video ad.
 * Launches Playwright Chromium to record the visual slideshow frames in the background.
 * 
 * @param {string} jobId Unique Job identifier
 * @param {Object} brandJson The compiled Brand JSON including the adScript
 * @returns {Promise<Object>} Object containing { videoUrl, thumbnailUrl, duration }
 */
export async function renderVideo(jobId, brandJson) {
  const publicDir = path.join(process.cwd(), "public");
  const jobAssetsDir = path.join(publicDir, "assets", jobId);
  const targetVideoPath = path.join(jobAssetsDir, "completed_ad.webm");
  const thumbnailFileName = "thumbnail.png";
  const thumbnailPath = path.join(jobAssetsDir, thumbnailFileName);

  // Ensure assets folder for this job exists
  await fs.mkdir(jobAssetsDir, { recursive: true });

  // Remove any stale 0-byte target file from a previous failed attempt
  try {
    await fs.unlink(targetVideoPath);
    console.log(`Removed stale target file: ${targetVideoPath}`);
  } catch (e) {
    // File doesn't exist yet — that's fine
  }

  const visualHash = computeVisualHash(brandJson);
  const cachedVideoPath = path.join(jobAssetsDir, `page_v3_${visualHash}.webm`);
  let recordedVideoPath = null;

  try {
    // Attempt cache hit
    await fs.access(cachedVideoPath);
    console.log(`Cache HIT for visual frames (hash: ${visualHash}). Skipping Playwright browser launch!`);
    recordedVideoPath = cachedVideoPath;
  } catch (cacheMiss) {
    console.log(`Cache MISS for visual frames (hash: ${visualHash}). Queueing/Acquiring browser lock to record...`);
    await browserSemaphore.acquire();

    let browser = null;
    try {
      browser = await chromium.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--no-zygote",
          "--no-first-run",
          "--disable-features=SitePerProcess",
          "--renderer-process-limit=1"
          // Note: no --js-flags here — our own ad-preview page needs full V8 heap for smooth animations
        ]
      });

      // Open context with recording config at 720p HD resolution
      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        recordVideo: {
          dir: jobAssetsDir,
          size: { width: 1280, height: 720 }
        }
      });

      const recordStart = Date.now();
      const page = await context.newPage();

      // Build a compact subset of brand data to inject inline into the recording URL.
      // This allows the ad-preview page to render slide 1 immediately without
      // making API polling calls — eliminating the ~10 second recording startup delay.
      const recordingPayload = {
        url: brandJson.url,
        brand: {
          name: brandJson.brand?.name || "",
          logo: brandJson.brand?.logo || "",
          tagline: brandJson.brand?.tagline || ""
        },
        colors: brandJson.colors || {},
        images: (brandJson.images || []).slice(0, 6).map(img =>
          typeof img === "string" ? img : img?.url
        ).filter(Boolean),
        contact: brandJson.contact || {},
        cta: brandJson.cta || [],
        adScript: {
          scenes: (brandJson.adScript?.scenes || []).map(s => ({
            sceneNumber: s.sceneNumber,
            duration: s.duration,
            image: s.image || "",
            animation: s.animation || "fade-in",
            caption: s.caption || "",
            voice: s.voice || "",
            music: s.music || "upbeat"
          }))
        },
        metadata: { canonicalUrl: brandJson.metadata?.canonicalUrl || brandJson.url }
      };

      const encodedPayload = Buffer.from(JSON.stringify(recordingPayload)).toString("base64");

      // Navigate to the hidden slide compiler route with inline data
      const port = process.env.PORT || 3000;
      const adPreviewUrl = `http://localhost:${port}/ad-preview?id=${jobId}&d=${encodedPayload}`;
      console.log(`Navigating recorder page to: http://localhost:${port}/ad-preview?id=${jobId} (with inline data)`);
      await page.goto(adPreviewUrl, { waitUntil: "load", timeout: 35000 });

      // Wait for the first slide to render to capture exact E2E load delay
      let delaySec = 0;
      try {
        await page.waitForSelector("#slide-1-rendered", { timeout: 15000 });
        delaySec = (Date.now() - recordStart) / 1000;
        console.log(`E2E load delay calculated from Node start: ${delaySec.toFixed(2)} seconds.`);
      } catch (e) {
        console.warn("E2E Slide 1 render wait timed out, falling back to page load-delay attribute...");
      }

      // Wait for the slide recorder to finish the 30 second ad cycle
      console.log("Recording slideshow frames (30 seconds)...");
      await page.waitForSelector("#record-finished", { timeout: 90000 });

      // Extract exact visual timeline offset from browser high-res timer
      try {
        const browserOffset = await page.evaluate(() => window.slidesStartOffset || 0);
        if (browserOffset > 0) {
          delaySec = browserOffset;
          console.log(`Confirmed high-resolution visual delay from browser paint: ${delaySec.toFixed(2)} seconds.`);
        }
      } catch (err) {
        console.warn("Could not read window.slidesStartOffset from browser:", err);
      }

      // Fallback: if browserOffset failed, read page measured load delay
      if (delaySec <= 0) {
        try {
          const delayEl = await page.$("#load-delay");
          if (delayEl) {
            const delayAttr = await delayEl.getAttribute("data-delay");
            if (delayAttr) {
              const delayMs = parseFloat(delayAttr);
              if (!isNaN(delayMs) && delayMs > 0) {
                delaySec = delayMs / 1000;
              }
            }
          }
        } catch (e) {
          console.warn("Could not read #load-delay element:", e);
        }
        console.log(`Extracted fallback video start lag delay: ${delaySec.toFixed(2)} seconds.`);
      }

      // CRITICAL: Save video object ref BEFORE close, get path AFTER close.
      const videoObj = page.video();
      await context.close();

      // Windows OS file lock settlement buffer (prevents sharing/permission violations during trim)
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Path is now available and the file is fully written
      const originalRecordedPath = await videoObj.path();
      console.log(`Playwright finalized video path: ${originalRecordedPath}`);

      if (delaySec > 0.05) {
        console.log(`Trimming ${delaySec.toFixed(2)}s loading delay from start of video...`);
        const trimmedTempPath = path.join(jobAssetsDir, `trimmed_${Date.now()}.webm`);
        
        // Frame-accurate seek trim with high-definition VP8 quality configurations (optimized speed)
        const trimCmd = `"${getFfmpegPath()}" -y -i "${originalRecordedPath}" -ss ${delaySec.toFixed(3)} -c:v libvpx -b:v 5M -crf 6 -deadline realtime -cpu-used 8 -an "${trimmedTempPath}"`;
        console.log(`Executing ffmpeg trim: ${trimCmd}`);
        await execAsync(trimCmd);
        
        // Overwrite original recorded path with trimmed video
        await fs.unlink(originalRecordedPath);
        await fs.rename(trimmedTempPath, originalRecordedPath);
        console.log("Video trimming complete!");
      }

      // Copy original recorded file to the cached path
      await fs.copyFile(originalRecordedPath, cachedVideoPath);
      await fs.unlink(originalRecordedPath);
      recordedVideoPath = cachedVideoPath;

    } catch (err) {
      console.error(`Playwright slideshow recording failed for job ${jobId}:`, err.message);
    } finally {
      if (browser) {
        await browser.close();
      }
      browserSemaphore.release();
      console.log(`Released browser lock for job ${jobId}`);
    }
  }

  // Copy/Stitch the recorded file to the well-known target path
  if (recordedVideoPath) {
    try {
      console.log("Stitching video with background music and narration audios using ffmpeg...");
      const musicUrl = brandJson.musicUrl || "/music/upbeat.mp3";
      const musicDiskPath = path.join(publicDir, musicUrl.replace(/^\//, ""));

      const filterParts = [];
      const voiceInputs = [];
      const voiceLabels = [];
      
      const scenes = brandJson.adScript?.scenes || [];
      let nextInputIdx = 2;

      let currentOffsetMs = 0;
      for (let i = 0; i < scenes.length; i++) {
        const scene = scenes[i];
        const durationSec = scene.duration || (30 / scenes.length);
        const durationMs = Math.round(durationSec * 1000);

        if (scene.voiceUrl && !scene.voiceUrl.includes("silent=true")) {
          const cleanVoiceUrl = scene.voiceUrl.split("?")[0];
          const voiceDiskPath = path.join(publicDir, cleanVoiceUrl.replace(/^\//, ""));
          try {
            await fs.access(voiceDiskPath);
            voiceInputs.push(`-i "${voiceDiskPath}"`);
            const label = `v${i}`;
            filterParts.push(`[${nextInputIdx}:a]adelay=${currentOffsetMs}:all=1[${label}]`);
            voiceLabels.push(`[${label}]`);
            nextInputIdx++;
          } catch (accessErr) {
            console.warn(`Voice file not found for scene ${i}: ${voiceDiskPath}`);
          }
        }
        currentOffsetMs += durationMs;
      }

      // IMPORTANT: Only create [bg] label when it will actually be consumed.
      // If [bg] is defined but never referenced, ffmpeg throws "unconnected output" error.
      let filterComplex;
      if (voiceInputs.length > 0) {
        // bg music + all delayed voice streams → amix → [a]
        filterParts.unshift(`[1:a]volume=0.15[bg]`);
        const mixInputs = ["[bg]", ...voiceLabels].join("");
        filterParts.push(`${mixInputs}amix=inputs=${1 + voiceLabels.length}:duration=first:normalize=0[a]`);
        filterComplex = filterParts.join("; ");
      } else {
        // No real voices: simply lower music volume and output directly as [a]
        filterComplex = `[1:a]volume=0.15[a]`;
      }

      const tempOutputPath = path.join(jobAssetsDir, "completed_ad_audio.webm");

      // Construct ffmpeg command to mix silent video with mixed audios
      const cmd = `"${getFfmpegPath()}" -y -i "${recordedVideoPath}" -i "${musicDiskPath}" ${voiceInputs.join(" ")} -filter_complex "${filterComplex}" -map 0:v -map "[a]" -c:v copy -c:a libopus -t 30 "${tempOutputPath}"`;
      
      console.log(`Executing ffmpeg stitch: ${cmd}`);
      await execAsync(cmd);

      // Copy mixed output to target path
      await fs.copyFile(tempOutputPath, targetVideoPath);
      await fs.unlink(tempOutputPath);
      console.log(`Successfully compiled ad video with audio to: ${targetVideoPath}`);
    } catch (ffmpegErr) {
      console.error(`ffmpeg audio stitching failed:`, ffmpegErr.message);
      // Fallback: copy video without audio if ffmpeg fails
      try {
        await fs.copyFile(recordedVideoPath, targetVideoPath);
        console.log(`Fell back to copying silent video due to ffmpeg error.`);
      } catch (copyErr) {
        console.error(`Failed to copy fallback silent video:`, copyErr.message);
      }
    }
  }

  // Verify the target file exists and is non-empty
  try {
    const stat = await fs.stat(targetVideoPath);
    if (stat.size === 0) {
      console.warn(`Warning: compiled video is 0 bytes for job ${jobId}`);
    } else {
      console.log(`Video verified: ${stat.size} bytes at ${targetVideoPath}`);
    }
  } catch (e) {
    // File not found — create an empty placeholder to prevent 404
    await fs.writeFile(targetVideoPath, Buffer.alloc(0));
  }

  // Save Thumbnail (brand logo download)
  const logo = brandJson.brand.logo;
  if (logo && logo.startsWith("http")) {
    try {
      const response = await fetch(logo);
      if (response.ok) {
        const buffer = Buffer.from(await response.arrayBuffer());
        await fs.writeFile(thumbnailPath, buffer);
        console.log(`Saved thumbnail from brand logo.`);
      }
    } catch (e) {
      // ignore thumbnail failures
    }
  }

  // Fallback 1x1 pixel thumbnail
  try {
    await fs.access(thumbnailPath);
  } catch (e) {
    const PIXEL_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    await fs.writeFile(thumbnailPath, Buffer.from(PIXEL_PNG, "base64"));
  }

  return {
    videoUrl: `/assets/${jobId}/completed_ad.webm`,
    thumbnailUrl: logo && logo.startsWith("http") ? logo : `/assets/${jobId}/${thumbnailFileName}`,
    duration: 30
  };
}

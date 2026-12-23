import { drawCampaign } from "./draw.mjs";
import { totalDuration } from "./campaign.mjs";
import { loadCampaignImages } from "./images.mjs";
import { composeMusic } from "./music.mjs";

export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function exportCampaign(spot, progress, signal) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error("Video export requires Chrome or Edge.");
  const canvas = document.createElement("canvas"); canvas.width = 1280; canvas.height = 720;
  const ctx = canvas.getContext("2d");
  const images = await loadCampaignImages(spot);
  const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(t => MediaRecorder.isTypeSupported(t));
  if (!mimeType) throw new Error("This browser cannot record video.");
  const stream = canvas.captureStream(30);
  let audio;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
    const destination = audio.createMediaStreamDestination();
    composeMusic(audio, destination, spot.template, totalDuration(spot.scenes));
    destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
    return await new Promise((resolve, reject) => {
      let frame; const chunks = [];
      const abort = () => { cancelAnimationFrame(frame); if (recorder.state !== "inactive") recorder.stop(); reject(new Error("Export cancelled.")); };
      if (signal?.aborted) { reject(new Error("Export cancelled.")); return; }
      signal?.addEventListener("abort", abort, { once: true });
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = () => reject(new Error("Video recording failed."));
      recorder.onstop = () => {
        signal?.removeEventListener("abort", abort); cancelAnimationFrame(frame);
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size) resolve({ blob, extension: mimeType.includes("mp4") ? "mp4" : "webm" });
        else reject(new Error("The recording was empty."));
      };
      drawCampaign(ctx, spot, 0, 1280, 720, images); recorder.start(1000);
      const start = performance.now(), duration = totalDuration(spot.scenes);
      const tick = now => {
        const t = Math.min(duration, (now - start) / 1000);
        drawCampaign(ctx, spot, t, 1280, 720, images); progress(Math.round(t / duration * 100));
        if (t >= duration) recorder.stop(); else frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
  } finally {
    stream.getTracks().forEach(t => t.stop());
    if (audio) await audio.close();
  }
}

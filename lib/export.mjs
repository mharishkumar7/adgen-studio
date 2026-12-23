import { drawCampaign } from "./draw.mjs";
import { totalDuration } from "./campaign.mjs";
import { loadCampaignImages } from "./images.mjs";
import { generateSpeech } from "./creative.mjs";

export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function exportCampaign(campaign, onProgress, signal, key = "") {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error("Video export requires a browser with canvas recording support. Try Chrome or Edge.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  const image = await loadCampaignImages(campaign);
  const speech = key ? await Promise.all(campaign.scenes.map(s => generateSpeech(s.narration || s.caption, key))) : [];
  const stream = canvas.captureStream(30);
  const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) {
    stream.getTracks().forEach(track => track.stop());
    throw new Error("This browser does not support a compatible video format.");
  }
  let audio;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) {
      audio = new Audio();
      await audio.resume();
      const destination = audio.createMediaStreamDestination();
      const master = audio.createGain();
      master.gain.value = .11;
      master.connect(destination);
      const start = audio.currentTime + .05;
      let offset = 0;
      for (let i = 0; i < speech.length; i++) {
        const bytes = speech[i];
        const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
        const buffer = audio.createBuffer(1, pcm.length, 24000);
        const channel = buffer.getChannelData(0);
        for (let j = 0; j < pcm.length; j++) channel[j] = pcm[j] / 32768;
        const voice = audio.createBufferSource();
        voice.buffer = buffer;
        voice.playbackRate.value = Math.max(1, buffer.duration / Math.max(1, campaign.scenes[i].duration - .25));
        voice.connect(audio.destination); // The recorder receives the same voice through the destination below.
        voice.connect(destination);
        voice.start(start + offset);
        offset += campaign.scenes[i].duration;
      }
      const duration = totalDuration(campaign.scenes);
      const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66], [164.81, 220, 261.63]];
      for (let offset = 0, n = 0; offset < duration; offset += 5, n++) {
        for (const frequency of chords[n % chords.length]) {
          const osc = audio.createOscillator();
          const gain = audio.createGain();
          osc.type = "sine";
          osc.frequency.value = frequency;
          const at = start + offset;
          const end = Math.min(start + duration, at + 5);
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(.22, Math.min(at + .7, end));
          gain.gain.linearRampToValueAtTime(0, end);
          osc.connect(gain);
          gain.connect(master);
          osc.start(at);
          osc.stop(end);
        }
      }
      destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    }
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
    const chunks = [];
    return await new Promise((resolve, reject) => {
      let frame;
      const abort = () => {
        cancelAnimationFrame(frame);
        if (recorder.state !== "inactive") recorder.stop();
        reject(new Error("Export cancelled."));
      };
      if (signal?.aborted) { reject(new Error("Export cancelled.")); return; }
      signal?.addEventListener("abort", abort, { once: true });
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => reject(new Error("Video recording failed."));
      recorder.onstop = () => {
        signal?.removeEventListener("abort", abort);
        cancelAnimationFrame(frame);
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size) resolve({ blob, extension: mimeType.includes("mp4") ? "mp4" : "webm" });
        else reject(new Error("The recording was empty."));
      };
      const duration = totalDuration(campaign.scenes);
      drawCampaign(ctx, campaign, 0, 1280, 720, image);
      recorder.start(1000);
      const started = performance.now();
      const tick = now => {
        const elapsed = Math.min(duration, (now - started) / 1000);
        drawCampaign(ctx, campaign, elapsed, 1280, 720, image);
        onProgress(Math.round(elapsed / duration * 100));
        if (elapsed >= duration) recorder.stop();
        else frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
  } finally {
    stream.getTracks().forEach(track => track.stop());
    if (audio) await audio.close();
  }
}

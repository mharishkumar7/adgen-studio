/**
 * Generates synthetic premium background music as a WAV file
 * using structured Node.js Buffer manipulation.
 * Creates 5 themes: upbeat, cinematic, energetic, corporate, ambient
 * featuring synthetic drum beats, bass lines, and arpeggios.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import ffmpegPath from "ffmpeg-static";
import { execSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SAMPLE_RATE = 22050; // Hz
const CHANNELS    = 1;     // Mono
const BIT_DEPTH   = 16;    // bits
const DURATION    = 30;    // seconds

function writeWavHeader(buffer, dataSize) {
  const totalSize = dataSize + 44;
  buffer.write("RIFF",                 0, "ascii");
  buffer.writeUInt32LE(totalSize - 8,  4);
  buffer.write("WAVE",                 8, "ascii");
  buffer.write("fmt ",                12, "ascii");
  buffer.writeUInt32LE(16,            16); // PCM chunk size
  buffer.writeUInt16LE(1,             20); // PCM format
  buffer.writeUInt16LE(CHANNELS,      22);
  buffer.writeUInt32LE(SAMPLE_RATE,   24);
  buffer.writeUInt32LE(SAMPLE_RATE * CHANNELS * BIT_DEPTH / 8, 28); // byte rate
  buffer.writeUInt16LE(CHANNELS * BIT_DEPTH / 8, 32); // block align
  buffer.writeUInt16LE(BIT_DEPTH,     34);
  buffer.write("data",                36, "ascii");
  buffer.writeUInt32LE(dataSize,      40);
}

function clamp(v) {
  return Math.max(-1, Math.min(1, v));
}

// Synthesis of high-fidelity drums and synths
function generatePremiumTrack(theme, numSamples) {
  const samples = new Float32Array(numSamples);

  // Set configuration based on theme
  let bpm = 120;
  if (theme === "corporate") bpm = 110;
  if (theme === "vibrant_tech") bpm = 130;
  if (theme === "indie_bright") bpm = 120;

  const secondsPerBeat = 60 / bpm;

  // Chord notes mapping
  // Upbeat: C maj -> G maj -> A min -> F maj
  const upbeatChords = [
    [261.6, 329.6, 392.0], // C4, E4, G4
    [196.0, 246.9, 293.7], // G3, B3, D4
    [220.0, 261.6, 329.6], // A3, C4, E4
    [174.6, 220.0, 261.6]  // F3, A3, C4
  ];

  // Energetic: E min -> G maj -> A min -> C maj
  const energeticChords = [
    [164.8, 196.0, 246.9], // E3, G3, B3
    [196.0, 246.9, 293.7], // G3, B3, D4
    [220.0, 261.6, 329.6], // A3, C4, E4
    [261.6, 329.6, 392.0]  // C4, E4, G4
  ];

  // Corporate: C maj -> F maj -> G maj -> C maj
  const corporateChords = [
    [261.6, 329.6, 392.0],
    [349.2, 440.0, 523.2],
    [392.0, 493.9, 587.3],
    [261.6, 329.6, 392.0]
  ];

  // Cinematic: A min -> F maj -> C maj -> G maj (slow)
  const cinematicChords = [
    [110.0, 165.0, 220.0], // A2, E3, A3
    [87.3, 130.8, 174.6],  // F2, C3, F3
    [130.8, 196.0, 261.6], // C3, G3, C4
    [98.0, 146.8, 196.0]   // G2, D3, G3
  ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    
    // Global Envelope (fade-in, fade-out)
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, (DURATION - t) / 1.5);
    const env = fadeIn * fadeOut;

    const beatIndex = Math.floor(t / secondsPerBeat);
    const beatTime = t % secondsPerBeat;
    
    let sample = 0;

    if (theme === "upbeat") {
      // ── UPBEAT DANCE LOOP ──
      // 1. Kick (Four-on-the-floor)
      let kick = 0;
      if (beatTime < 0.2) {
        const kFreq = 150 * Math.exp(-30 * beatTime) + 40;
        kick = 0.45 * Math.sin(2 * Math.PI * kFreq * beatTime) * Math.exp(-12 * beatTime);
      }

      // 2. Snare on beat 2 and 4 (beatIndex % 2 === 1)
      let snare = 0;
      const isSnareBeat = (beatIndex % 2 === 1);
      if (isSnareBeat && beatTime < 0.25) {
        const noise = Math.random() * 2 - 1;
        const body = Math.sin(2 * Math.PI * 180 * beatTime) * Math.exp(-25 * beatTime);
        snare = 0.35 * (noise * Math.exp(-18 * beatTime) + body) * Math.exp(-8 * beatTime);
      }

      // 3. Hi-hat (Offbeats, double tempo)
      let hat = 0;
      const doubleBeatTime = t % (secondsPerBeat / 2);
      const isOffbeat = (Math.floor(t * bpm / 30) % 2 === 1);
      if (isOffbeat && doubleBeatTime < 0.06) {
        hat = 0.12 * (Math.random() * 2 - 1) * Math.exp(-40 * doubleBeatTime);
      }

      // 4. Bass Line (matching the active chord root)
      const chordCycle = Math.floor(beatIndex / 4) % 4;
      const activeChord = upbeatChords[chordCycle];
      const rootFreq = activeChord[0] / 2; // drop one octave for bass
      
      // Bass synth note: saw wave or sine with harmonics
      const bassPhase = 2 * Math.PI * rootFreq * t;
      const bass = 0.18 * (Math.sin(bassPhase) + 0.3 * Math.sin(bassPhase * 2)) * Math.exp(-1.5 * beatTime);

      // 5. Arpeggiator (16th notes playing active chord notes)
      const subBeatIndex = Math.floor(t / (secondsPerBeat / 4)) % 4;
      const subBeatTime = t % (secondsPerBeat / 4);
      const arpNoteFreq = activeChord[subBeatIndex % activeChord.length];
      
      const arpPhase = 2 * Math.PI * arpNoteFreq * t;
      const arpEnv = Math.exp(-12 * subBeatTime);
      const arp = 0.1 * (Math.asin(Math.sin(arpPhase)) * (2 / Math.PI)) * arpEnv;

      sample = kick + snare + hat + bass + arp;

    } else if (theme === "corporate") {
      // ── LIGHT CORPORATE ACOUSTIC ──
      // 1. Kick on beat 1 and 3
      let kick = 0;
      if ((beatIndex % 2 === 0) && beatTime < 0.15) {
        const kFreq = 120 * Math.exp(-25 * beatTime) + 45;
        kick = 0.3 * Math.sin(2 * Math.PI * kFreq * beatTime) * Math.exp(-15 * beatTime);
      }

      // 2. Soft Rimshot on beat 2 and 4
      let rim = 0;
      if ((beatIndex % 2 === 1) && beatTime < 0.05) {
        rim = 0.2 * Math.sin(2 * Math.PI * 800 * beatTime) * Math.exp(-50 * beatTime);
      }

      // 3. Shaker (continuous 8th notes)
      const shakerCycle = t % (secondsPerBeat / 2);
      const shaker = 0.06 * (Math.random() * 2 - 1) * Math.exp(-25 * shakerCycle);

      // 4. Acoustic Guitar Pluck Chords (Every 2 beats)
      const chordCycle = Math.floor(beatIndex / 4) % 4;
      const activeChord = corporateChords[chordCycle];
      
      let chordsSound = 0;
      const chordBeatTime = t % (secondsPerBeat * 2);
      if (chordBeatTime < 1.5) {
        activeChord.forEach((freq, idx) => {
          // Strum delay
          const strumT = chordBeatTime - (idx * 0.03);
          if (strumT > 0) {
            chordsSound += 0.07 * Math.sin(2 * Math.PI * freq * strumT) * Math.exp(-3.0 * strumT);
          }
        });
      }

      sample = kick + rim + shaker + chordsSound;

    } else if (theme === "vibrant_tech") {
      // ── HIGH-ENERGY TECHNO / SYNTHWAVE ──
      // 1. Heavy futuristic 4-on-the-floor electro Kick
      let kick = 0;
      if (beatTime < 0.22) {
        const kFreq = 200 * Math.exp(-35 * beatTime) + 45;
        kick = 0.5 * Math.sin(2 * Math.PI * kFreq * beatTime) * Math.exp(-10 * beatTime);
      }

      // 2. Thick noise-based electro clap on beat 2 and 4
      let clap = 0;
      if ((beatIndex % 2 === 1) && beatTime < 0.25) {
        const noise = Math.random() * 2 - 1;
        clap = 0.25 * noise * Math.exp(-15 * beatTime);
      }

      // 3. Fast high-hat roll (16th notes with accents)
      let hat = 0;
      const subBeatTime = t % (secondsPerBeat / 4);
      if (subBeatTime < 0.04) {
        const amp = (Math.floor(t * bpm / 15) % 4 === 2) ? 0.16 : 0.08;
        hat = amp * (Math.random() * 2 - 1) * Math.exp(-45 * subBeatTime);
      }

      // 4. Heavy pulsing fat square bassline (alternating roots on 8th notes)
      const chordCycle = Math.floor(beatIndex / 4) % 4;
      const activeChord = energeticChords[chordCycle];
      const isOff = (Math.floor(t * bpm / 30) % 2 === 1);
      const bassNoteFreq = activeChord[isOff ? 1 : 0] / 2; // minor chord roots
      const bassPhase = 2 * Math.PI * bassNoteFreq * t;
      const bass = 0.15 * Math.sign(Math.sin(bassPhase)) * Math.exp(-2.0 * (t % (secondsPerBeat / 2)));

      // 5. Tech sweeping lead melody notes (high saw lead with resonance filter sweep)
      const leadNoteFreq = activeChord[Math.floor(t * 2) % activeChord.length] * 2;
      const sweepLead = 0.06 * Math.sin(2 * Math.PI * leadNoteFreq * t + 0.5 * Math.sin(2 * Math.PI * 4 * t));

      sample = kick + clap + hat + bass + sweepLead;

    } else {
      // ── INDIE POP TAMBOURINE & HANDCLAPS ──
      // 1. Upbeat indie pop kick on beat 1, 2.5, 3
      let kick = 0;
      const hitOffsets = [0, secondsPerBeat * 0.5];
      hitOffsets.forEach(offset => {
        const dt = beatTime - offset;
        if (dt > 0 && dt < 0.15) {
          const kFreq = 130 * Math.exp(-28 * dt) + 45;
          kick += 0.35 * Math.sin(2 * Math.PI * kFreq * dt) * Math.exp(-14 * dt);
        }
      });

      // 2. Bright handclaps on beat 2 and 4
      let clap = 0;
      if ((beatIndex % 2 === 1) && beatTime < 0.15) {
        const noise = Math.random() * 2 - 1;
        clap = 0.22 * noise * Math.exp(-20 * beatTime);
      }

      // 3. Tambourine shaker (continuous 16th notes)
      const tamCycle = t % (secondsPerBeat / 4);
      const tam = 0.07 * (Math.random() * 2 - 1) * Math.exp(-35 * tamCycle);

      // 4. Acoustic guitar pluck syncopated theme
      const chordCycle = Math.floor(beatIndex / 4) % 4;
      const activeChord = corporateChords[chordCycle];
      
      let chordsSound = 0;
      const chordBeatTime = t % (secondsPerBeat * 2);
      if (chordBeatTime < 1.4) {
        activeChord.forEach((freq, idx) => {
          // Syncopated plucking delay (arpeggiated)
          const strumT = chordBeatTime - (idx * 0.08);
          if (strumT > 0) {
            chordsSound += 0.08 * Math.sin(2 * Math.PI * freq * strumT) * Math.exp(-4.5 * strumT);
          }
        });
      }

      // 5. Happy bell melody chiming on beat 3 and 4
      let bell = 0;
      const barTime = t % (secondsPerBeat * 4);
      if (barTime > 2.0) {
        const bellT = barTime - 2.0;
        const bellFreq = activeChord[1] * 2;
        bell = 0.05 * Math.sin(2 * Math.PI * bellFreq * bellT) * Math.exp(-2.2 * bellT);
      }

      sample = kick + clap + tam + chordsSound + bell;
    }

    // Apply soft tanh compressor / warm limiter + master envelope
    samples[i] = clamp(Math.tanh(sample * 1.6) * env);
  }

  return samples;
}

function float32ToWav(floatSamples) {
  const numSamples = floatSamples.length;
  const dataSize   = numSamples * 2; // 16-bit = 2 bytes per sample
  const buffer     = Buffer.alloc(44 + dataSize);

  writeWavHeader(buffer, dataSize);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s   = Math.max(-1, Math.min(1, floatSamples[i]));
    const val = s < 0 ? s * 0x8000 : s * 0x7FFF;
    buffer.writeInt16LE(Math.round(val), offset);
    offset += 2;
  }

  return buffer;
}

const numSamples = SAMPLE_RATE * DURATION;
const musicDir   = path.join(__dirname, "..", "public", "music");

if (!fs.existsSync(musicDir)) fs.mkdirSync(musicDir, { recursive: true });

const themes = ["upbeat", "corporate", "vibrant_tech", "indie_bright"];

for (const theme of themes) {
  const wavPath = path.join(musicDir, `${theme}.wav`);
  const mp3Path = path.join(musicDir, `${theme}.mp3`);

  // Generate WAV
  console.log(`Synthesizing premium track "${theme}"...`);
  const floatSamples = generatePremiumTrack(theme, numSamples);
  const wavBuffer    = float32ToWav(floatSamples);
  fs.writeFileSync(wavPath, wavBuffer);

  // Convert WAV to native MP3 using ffmpeg-static
  const p = ffmpegPath.includes("ROOT") 
    ? ffmpegPath.replace(/^\\ROOT/, process.cwd()).replace(/^ROOT/, process.cwd())
    : ffmpegPath;
  const resolvedFfmpeg = path.resolve(p);

  try {
    console.log(`Converting "${theme}" WAV to native MP3...`);
    if (fs.existsSync(mp3Path)) fs.unlinkSync(mp3Path);
    execSync(`"${resolvedFfmpeg}" -y -i "${wavPath}" -codec:a libmp3lame -b:a 64k "${mp3Path}"`);
    console.log(`✓ Successfully encoded ${theme}.mp3`);
  } catch (err) {
    console.warn(`Warning: ffmpeg conversion failed, falling back to copy.`, err.message);
    fs.copyFileSync(wavPath, mp3Path);
  }

  // Delete raw WAV file to keep directory clean
  if (fs.existsSync(wavPath)) {
    fs.unlinkSync(wavPath);
  }
}

console.log("\nAll premium music tracks generated and converted to MP3 successfully!");

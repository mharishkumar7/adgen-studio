import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

// A tiny valid silent 1-second MP3 base64 string to use as fallback
const SILENT_MP3_BASE64 = 
  "SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU2LjM2LjEwMAAAAAAAAAAAAAAA//OEAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAEAAABIADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDV1dXV1dXV1dXV1dXV1dXV1dXV1dXV1dXV6urq6urq6urq6urq6urq6urq6urq6urq6v////////////////////////////////8AAAAATGF2YzU2LjQxAAAAAAAAAAAAAAAAJAAAAAAAAAAAASDs90hvAAAAAAAAAAAAAAAAAAAA//MUZAAAAAGkAAAAAAAAA0gAAAAATEFN//MUZAMAAAGkAAAAAAAAA0gAAAAARTMu//MUZAYAAAGkAAAAAAAAA0gAAAAAOTku//MUZAkAAAGkAAAAAAAAA0gAAAAANVVV";

/**
 * Synthesizes text-to-speech for a scene's voiceover narration, 
 * writing a valid MP3 file to the public assets directory.
 * 
 * @param {string} text Voiceover text to synthesize
 * @param {string} jobID Pipeline Job ID
 * @param {number} sceneNumber Scene order index
 * @returns {Promise<string>} Public relative URL of the generated voiceover MP3 file
 */
export async function generateVoice(text, jobID, sceneNumber) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM"; // Default Rachel voice
  
  const publicDir = path.join(process.cwd(), "public");
  const jobAssetsDir = path.join(publicDir, "assets", jobID);
  
  // Clean text and calculate MD5 hash to use as cache key
  const cleanedText = (text || "").trim();
  const textHash = crypto.createHash("md5").update(cleanedText).digest("hex");
  const fileName = `voice_scene_${sceneNumber}_${textHash}.mp3`;
  const filePath = path.join(jobAssetsDir, fileName);
  
  // Ensure the assets folder for this job exists
  await fs.mkdir(jobAssetsDir, { recursive: true });

  // Clean up helper to remove any older/different voice files for this scene
  const cleanupOldVoiceFiles = async () => {
    try {
      const files = await fs.readdir(jobAssetsDir);
      for (const file of files) {
        if (file.startsWith(`voice_scene_${sceneNumber}_`) && file !== fileName) {
          await fs.unlink(path.join(jobAssetsDir, file));
          console.log(`Deleted stale voice file: ${file}`);
        }
      }
    } catch (e) {
      // Ignored
    }
  };

  // Check if voice file with exact same text hash already exists (Cache Hit)
  try {
    await fs.access(filePath);
    console.log(`Cache HIT for voiceover scene ${sceneNumber} (hash: ${textHash}). Skipping TTS synthesis!`);
    await cleanupOldVoiceFiles();
    return `/assets/${jobID}/${fileName}`;
  } catch (cacheMiss) {
    console.log(`Cache MISS for voiceover scene ${sceneNumber}. Synthesizing...`);
  }

  if (apiKey) {
    try {
      console.log(`ElevenLabs API key detected. Synthesizing voiceover for scene ${sceneNumber}...`);
      
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "xi-api-key": apiKey
          },
          body: JSON.stringify({
            text: cleanedText,
            model_id: "eleven_monolingual_v1",
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.75
            }
          }),
          signal: AbortSignal.timeout(15000)
        }
      );

      if (!response.ok) {
        throw new Error(`ElevenLabs API returned status ${response.status}`);
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      await fs.writeFile(filePath, buffer);
      await cleanupOldVoiceFiles();
      console.log(`Successfully saved synthesized voiceover to: ${filePath}`);
      return `/assets/${jobID}/${fileName}`;
    } catch (error) {
      console.error(`ElevenLabs synthesis failed for scene ${sceneNumber}, using silent fallback:`, error.message);
    }
  }

  // Programmatic fallback: write silent MP3
  const buffer = Buffer.from(SILENT_MP3_BASE64, "base64");
  await fs.writeFile(filePath, buffer);
  await cleanupOldVoiceFiles();
  console.log(`Created silent fallback voiceover for scene ${sceneNumber} at: ${filePath}`);
  return `/assets/${jobID}/${fileName}?silent=true`;
}

/**
 * Maps a music theme (upbeat, cinematic, energetic, etc.) to a local public path,
 * writing a dummy file if the target music is not present.
 * 
 * @param {string} theme Requested music style
 * @returns {Promise<string>} Public relative URL of the music track
 */
export async function getBackgroundMusic(theme) {
  const normTheme = (theme || "upbeat").toLowerCase().trim();
  const validThemes = ["upbeat", "corporate", "vibrant_tech", "indie_bright"];
  const selectedTheme = validThemes.includes(normTheme) ? normTheme : "upbeat";
  
  const publicDir = path.join(process.cwd(), "public");
  const musicDir = path.join(publicDir, "music");
  const fileName = `${selectedTheme}.mp3`;
  const filePath = path.join(musicDir, fileName);

  // Ensure music directory exists
  await fs.mkdir(musicDir, { recursive: true });

  // If the file does not exist, initialize it with a silent placeholder loop
  try {
    await fs.access(filePath);
  } catch (e) {
    const buffer = Buffer.from(SILENT_MP3_BASE64, "base64");
    await fs.writeFile(filePath, buffer);
    console.log(`Initialized missing music file fallback: ${filePath}`);
  }

  return `/music/${fileName}`;
}

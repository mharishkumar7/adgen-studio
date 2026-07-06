# AdGen Studio

A full-stack web application that transforms any brand website URL into a polished 30-second video advertisement — automatically.

## What It Does

Paste a product or brand URL, and AdGen Studio will:

1. Scrape and analyse the brand's design, colours, products and messaging
2. Generate a structured multi-scene commercial script
3. Record a cinematic animated slideshow with Ken Burns effects and glassmorphic overlays
4. Stitch background music and voiceover narration into the final video
5. Deliver a ready-to-download .webm video file

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Video Recording**: Playwright headless browser
- **Video Processing**: FFmpeg (via ffmpeg-static)
- **AI Script Generation**: Google Gemini 1.5 Flash (optional — falls back to built-in generator)
- **Voice Narration**: ElevenLabs TTS API (optional — falls back to silent)
- **Database**: Supabase (optional — falls back to local JSON)

## Getting Started

### 1. Install dependencies

```bash
npm install
npx playwright install chromium
```

### 2. Set up environment variables

```bash
cp .env.example .env.local
# Fill in optional API keys in .env.local
```

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Deployment

This project is configured for deployment on [Railway](https://railway.app). See `railway.json` and `nixpacks.toml` for the build configuration.

Required environment variables can be set in the Railway dashboard under **Project → Variables**.

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| GEMINI_API_KEY | Optional | AI-powered ad script generation |
| ELEVENLABS_API_KEY | Optional | Voiceover narration synthesis |
| ELEVENLABS_VOICE_ID | Optional | Voice character for narration |
| NEXT_PUBLIC_SUPABASE_URL | Optional | Cloud database for job persistence |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Optional | Supabase authentication key |

All variables are optional. Without them the app runs fully on its built-in fallback pipeline.

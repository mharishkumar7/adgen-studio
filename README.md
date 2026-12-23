<div align="center">
  <img src="docs/studio-cover.svg" alt="AdGen Studio motion video creator preview" width="100%" />
  <h1>AdGen Studio</h1>
  <p>Browser-based motion video creator for personal spotlights and product promotions.</p>
  <p>
    <a href="https://mharishkumar7.github.io/adgen-studio/"><strong>Live demo</strong></a>
    · <a href="#quick-start">Quick start</a>
    · <a href="#how-it-works">How it works</a>
    · <a href="#deployment">Deployment</a>
  </p>
  <p>
    <a href="https://github.com/mharishkumar7/adgen-studio/actions/workflows/pages.yml"><img src="https://github.com/mharishkumar7/adgen-studio/actions/workflows/pages.yml/badge.svg" alt="Pages deployment status" /></a>
    <img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/Canvas-2D-7047d5" alt="Canvas 2D" />
  </p>
</div>

## Overview

AdGen Studio turns a short brief into a 30-second animated video. Users select a personal or product format, choose a color and motion template, optionally add a photo, and export a video with an original synthesized soundtrack.

The app runs in the browser and can be hosted as a static site. Video rendering uses Canvas 2D, Web Audio and MediaRecorder.

## Features

| Feature | Details |
| --- | --- |
| Personal spotlight | Introduce a name, role, description and highlights. |
| Product promotion | Present a product name, benefit and closing message. |
| Motion templates | Prism Pulse, Solar Flare and Tidal Glass each have a distinct palette and soundtrack. |
| Scene timeline | Six scenes with editable on-screen text, playback and seeking. |
| Visuals | Animated greetings, illustrations, particles and optional uploaded photos. |
| Video export | 720p WebM or MP4 when supported by the browser, with background music. |
| Local workspace | Briefs and photos are saved in browser storage when available. |

## Quick start

Prerequisites are Node.js 20.9 or newer and pnpm.

```bash
git clone https://github.com/mharishkumar7/adgen-studio.git
cd adgen-studio
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Create a video

1. Choose **Personal** or **Product**.
2. Fill in the name, role or benefit, and short description.
3. Select a motion template and optionally add a photo.
4. Select **Generate video**. Preview the result and edit scene text in the timeline.
5. Select **Export video** and keep the tab open until recording finishes.

Chrome and Edge are recommended. Export takes roughly the duration of the video. Output format depends on browser recording support.

## How it works

```mermaid
flowchart LR
  A[Video brief] --> B[Scene templates]
  B --> C[Canvas animation]
  D[Template palette and photo] --> C
  E[Web Audio soundtrack] --> F[MediaRecorder]
  C --> F
  F --> G[Video download]
```

The editor creates a scene timeline from the brief. The same canvas renderer powers the preview and export. A Web Audio composition is mixed into the recorded stream.

## Project structure

```text
app/                 Next.js application entry and styles
components/          Studio interface and editor state
lib/
  templates.mjs      Brief validation and scene creation
  campaign.mjs       Timeline and time utilities
  spot-draw.mjs      Canvas animation and illustrations
  draw.mjs           Shared rendering entry
  music.mjs          Synthesized soundtracks
  export.mjs         Video recording and download
  images.mjs         Local photo loading
static-app/          Static export entry for GitHub Pages
tests/               Node.js unit tests
.github/workflows/   Pages build and deployment
docs/                Project cover artwork
```

## Quality checks

```bash
pnpm test
pnpm lint
pnpm build
pnpm build:static
```

Unit tests cover brief generation and timeline boundaries. The static build is also checked by the deployment workflow.

## Deployment

The included [GitHub Actions workflow](.github/workflows/pages.yml) builds and deploys the static app on pushes to `master` or `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** in the repository.

To build the static output locally:

```bash
pnpm build:static
```

The generated files are in `static-app/out`.

## Technology

Next.js · React · JavaScript · Canvas 2D · Web Audio API · MediaRecorder · GitHub Actions

## Notes

All video generation happens locally. Uploaded photos are resized in the browser and may be saved in local storage. Clearing browser storage removes the saved workspace. No API key or external analysis service is required.

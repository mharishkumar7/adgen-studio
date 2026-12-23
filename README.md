# AdGen Studio

Create a personal spotlight or product promotion from a simple brief. Choose a motion template, add an optional photo, preview the animation and export a 720p video with an original synthesized background track.

## Live demo

[Open AdGen Studio](https://mharishkumar7.github.io/adgen-studio/)

## Workflow

1. Choose Personal or Product.
2. Enter the name, title or benefit, description and optional highlights and closing message.
3. Pick Prism Pulse, Solar Flare or Tidal Glass. Add a photo if desired.
4. Generate the video, preview the timeline and export.

The editor runs locally in the browser. Photos and briefs are stored in browser storage when available. No website reader, API key or narration service is required. Video recording takes approximately 30 seconds. Chrome and Edge are recommended.

## Development

Use Node.js 20.9 or newer and pnpm.

```bash
pnpm install
pnpm dev
pnpm test
pnpm lint
pnpm build
```

## Deployment

```bash
pnpm build:static
```

The static output is in `static-app/out`. The GitHub Actions workflow publishes it to GitHub Pages on pushes to the default branch.

## Main modules

- `lib/templates.mjs` contains the brief and scene templates.
- `lib/spot-draw.mjs` draws animated scenes and default illustrations.
- `lib/music.mjs` composes the background tracks.
- `lib/export.mjs` records the canvas and audio.

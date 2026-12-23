# AdGen Studio

A browser-based campaign workspace for creating animated product ads. Start with the sample, write a brand brief, edit the scene timeline and export a 720p video with a synthesized soundtrack.

## Live demo

The GitHub Pages deployment is available at [AdGen Studio](https://mharishkumar7.github.io/adgen-studio/) once the Pages workflow has completed.

## Features

- Animated canvas preview with playback and seeking
- Brand brief, four color palettes and generated scene captions
- Editable captions and scene durations
- Video export using the browser’s recording capabilities
- Local autosave and shareable links containing the campaign
- Website-based brief initialization on GitHub Pages
- Website metadata import when running the Next.js server

Video export records in real time. Chrome and Edge are recommended. The browser must support canvas recording and MediaRecorder. A shared link contains the campaign brief and scene text, so only share it with intended recipients.

## Run locally

Use Node.js 20.9 or newer and pnpm.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verify and build

```bash
pnpm test
pnpm lint
pnpm build
pnpm start
```

The server build includes the website metadata import endpoint. No API keys are required.

## Publish on GitHub Pages

```bash
pnpm build:static
```

The static output is in `static-app/out`. The included GitHub Actions workflow builds and publishes it on pushes to the default branches. In repository settings, select **Pages → Build and deployment → GitHub Actions** to enable publishing. The Pages version initializes a brand name from the website address and lets you fill in the remaining brief fields.

For a full server deployment, deploy the root Next.js application to a Node-compatible host. The original implementation is retained under `legacy/` for reference and is outside the active build.

## Project structure

| Path | Purpose |
| --- | --- |
| `components/Studio.jsx` | Campaign workspace and editing controls |
| `lib/campaign.mjs` | Brief generation and timeline utilities |
| `lib/draw.mjs` | Canvas scene composition |
| `lib/export.mjs` | Browser video recording and soundtrack |
| `app/api/brand` | Server-side website metadata import |
| `static-app` | GitHub Pages build entry |
| `tests` | Timeline and brief tests |

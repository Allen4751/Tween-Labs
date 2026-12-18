# Tween Studio

Tween Studio is a browser-first 2D animation studio for frame-by-frame drawing,
object tweening, character animation, multi-track audio, lip sync and AI-assisted
skits. The same web app is wrapped for desktop with Electron and for mobile with
Capacitor, and it can be installed as a PWA.

Live app: https://tweenlab.netlify.app

## Features

- Drawing tools: pen brushes, eraser, fill, lasso/marquee, Bézier and B-spline
  curves, shapes, text, speech bubbles, symmetry, ruler and onion skinning
- Layers, timeline holds/groups, X-sheet, camera keyframes and frame FX
- Character Studio with cast presets, hairstyles, outfits, accessories,
  proportions, pose library, on-canvas IK, walk/run cycles and pose tweens
- Stick-figure rig, 38 animation templates and a cutout cast library
- Multi-track audio, microphone recording, synthesized SFX and lip sync
- Import images, image sequences and video frames
- Export PNG, GIF, MP4/WebM, PNG-sequence ZIP, sprite sheets and project files
- Optional Gemini-powered animation commands, scripts, critique, TTS and
  transcription through a server-side API

## Local development

Requirements: Node.js 22+ and npm.

```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY if you want AI features
npm run dev
```

Open http://localhost:3000.

Useful commands:

```bash
npm run lint   # TypeScript check
npm test       # regression tests
npm run build  # production web build in dist/
npm start      # serve dist/ plus the Gemini API with Express
```

## AI API security

The Gemini key stays on the server. `/api/gemini/*` only accepts allowlisted
browser origins (see `GEMINI_ALLOWED_ORIGINS` in `.env.example`), rejects
oversized payloads, and rate-limits requests per IP and action. The bundled
desktop/mobile shells identify themselves with an `X-Tween-Client` header.
For a public deployment with accounts, put the endpoint behind your own auth
or a challenge provider as an additional layer.

## Desktop and mobile

- Desktop (Electron): see `desktop/package.json` (`npm run build:win`,
  `build:mac`, `build:linux`). The desktop bridge only serves trusted origins
  and can only rewrite project paths the user picked in a native file dialog.
- Mobile (Capacitor): see `mobile/package.json`. `mobile/live-sync.json`
  controls whether the shell loads the live site or the bundled build.

## Project structure

- `src/engine/` — animation engine, character renderer, templates, exporters
- `src/components/` — studio UI, drawers and panels
- `server/` — Gemini service and request guard
- `netlify/functions/` — serverless Gemini endpoint
- `desktop/`, `mobile/` — Electron and Capacitor shells
- `tests/` — regression tests

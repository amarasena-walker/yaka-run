# YAKA RUN — Deployment Guide (GitHub & Vercel)

## Prerequisites
- Node.js 20+ and npm 10+
- HTTPS origin in production (required by browsers for `navigator.mediaDevices.getUserMedia` webcam access)

## Local Build Verification
```bash
npm install
npm run build
npm run preview
```

## Vercel Configuration
`vercel.json` is pre-configured at the repository root:
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Headers**: Ensures proper MIME/caching and `Permissions-Policy: camera=(self)` so webcam permissions work cleanly on HTTPS.
- **SPA Routing**: Rewrites non-asset paths cleanly to `/index.html` while preserving `/assets/*` and `/mediapipe/*`.

## Deploying to Vercel
1. Push repository to GitHub (see commands in `README.md`).
2. Import repository in Vercel (or run `npx vercel --prod`).
3. Verify the deployed `https://*.vercel.app` URL:
   - Confirm webcam permission prompt appears and activates live preview.
   - Confirm `mediapipe/wasm/vision_wasm_internal.wasm` and `mediapipe/hand_landmarker.task` return `200 OK`.
   - Confirm onboarding persists across page reload.

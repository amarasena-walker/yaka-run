# YAKA RUN — Sugathadasa Sprint

**Your Hands. Your Speed. Your Victory.**

YAKA RUN is a webcam-powered 3D athletics racing game set in Colombo's **Sugathadasa Stadium**, Sri Lanka. Built with Three.js, TypeScript, and local MediaPipe Hand Landmarker computer vision, players control their sprinter's speed strictly with hand gestures—raising 0 to 5 fingers in real time.

## Features

- **Hands-Only Webcam Gameplay**: Real-time 21-landmark local MediaPipe Hand Landmarker tracking (Left, Right, and Auto hand modes, low-light detection, temporal smoothing, and 7-step calibration).
- **Authentic Sri Lankan Identity**: Sugathadasa Stadium-inspired 400m Class 1 synthetic track, covered main grandstand, accurate Sri Lankan Lion Flag banners, instanced cheering spectators, and the **Yaka** mascot logo.
- **Bilingual Sinhala & English Commentary**: Live broadcast captions and audio calls in Sinhala, English, or mixed Sri Lankan commentary triggered by real race events.
- **10-Step Ayubowan Onboarding**: Guided player registration, avatar selection, language choice, webcam permission flow, calibration, and practice track introduction.
- **Player Progression & Gamification**: 10 levels (Rookie to Yaka Champion), XP system, equippable titles, tiered badges (Bronze to Legendary), and earned crowns.
- **Cinematic Cameras & Multi-Angle Replay**: 10 broadcast camera modes with `0.38x` slow-motion replay.
- **Local-First Privacy**: All video processing runs 100% locally in your browser; no camera frames are recorded or transmitted.

## Technology Stack

- **3D Rendering**: Three.js (`WebGLRenderer`, procedural PBR rubber track & grass textures, `InstancedMesh` crowd)
- **Computer Vision**: `@mediapipe/tasks-vision` (`HandLandmarker` WASM + local `.task` model)
- **Audio & Commentary**: Web Audio API procedural sports audio + bilingual commentary engine
- **Language & Build**: TypeScript + Vite

## Installation & Local Development

```bash
npm install
npm run dev
```

Open **http://localhost:5173** in Chrome or Edge.

## Webcam Permission Requirements

- Browsers require a **secure origin** (`http://localhost` during local development, or `https://` in production) for `navigator.mediaDevices.getUserMedia`.
- Camera frames stay strictly inside your browser session and are never uploaded.

## Production Build

```bash
npm run typecheck
npm run build
npm run preview
```

## Deployment (Vercel)

`vercel.json` is pre-configured for Vite (`dist/` output, SPA rewrites, and `Permissions-Policy: camera=(self)`). See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for step-by-step instructions.

## Documentation

- [Design Documentation](docs/DESIGN_DOCUMENTATION.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Gameplay Specification](docs/GAMEPLAY_SPECIFICATION.md)
- [Webcam & Gesture System](docs/WEBCAM_AND_GESTURE_SYSTEM.md)
- [Sri Lankan Cultural Guidelines](docs/SRI_LANKAN_CULTURAL_GUIDELINES.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [QA Checklist](docs/QA_CHECKLIST.md)

## Known Limitations

- Designed primarily for desktop/laptop browsers with a webcam; mobile viewports display a desktop recommendation notice.
- No remote backend is connected; leaderboards, XP, profiles, and post-race feedback are stored locally in `localStorage`.
- Spoken Sinhala TTS relies on OS/browser `si-LK` voice availability; live Sinhala & English broadcast captions always display regardless of OS voices.

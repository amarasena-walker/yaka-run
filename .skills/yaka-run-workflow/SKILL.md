---
name: yaka-run-workflow
description: Modular development, cultural authenticity, and QA workflow for YAKA RUN (Sugathadasa Sprint).
---

# YAKA RUN Development Workflow Skill

## Purpose
Keep YAKA RUN modular, culturally authentic to Sri Lanka, privacy-preserving for local webcam vision, and production-ready for Vite + Vercel.

## Module Boundaries
1. **Vision (`src/vision/`)**: Keep `WebcamManager`, `HandTrackingManager`, `GestureRecognitionManager`, and `GestureCalibrationManager` decoupled from DOM layout and 3D rendering.
2. **Core & State (`src/core/`)**: Persist all local player profiles, XP, onboarding state, feedback, and settings via `SaveManager` with explicit reset separation.
3. **Commentary & Audio (`src/audio/`)**: Trigger bilingual Sinhala/English commentary strictly from verified race events—never play random unrelated voice lines.
4. **3D World (`src/world/`)**: Maintain authentic Sugathadasa Stadium geometry, accurate Sri Lankan Lion Flag textures, and instanced crowd optimization.

## Verification Checklist Before Every Commit
1. Run `npm run typecheck && npm run build`.
2. Verify zero `404` requests for `public/assets/*` and `public/mediapipe/*`.
3. Confirm `RESET ALL SETTINGS` preserves XP/records and `RESET PLAYER PROGRESS` requires confirmation.

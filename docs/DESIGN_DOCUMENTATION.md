# YAKA RUN — Sugathadasa Sprint: Complete Product & UX/UI Design Documentation

## 1. Project Overview
**YAKA RUN (Sugathadasa Sprint)** is a browser-based, webcam-powered 3D athletics racing game set inside Sugathadasa Stadium in Colombo, Sri Lanka. Players control their 3D sprinter's speed in real time using hand gestures tracked locally via MediaPipe Hand Landmarker.

## 2. Product Purpose
- Deliver an accessible, zero-controller, hands-only 3D athletics experience running directly in desktop browsers over HTTPS.
- Showcase authentic Sri Lankan stadium culture, Sinhala-English broadcast commentary, and the **Yaka** running mask mascot.
- Provide genuine biomechanical speed physics, multi-angle broadcast cameras, player progression, and local leaderboard competition.

## 3. Target Audience
| Segment | Needs & Goals | Design Implications |
| :--- | :--- | :--- |
| **Sri Lankan Gamers & Students** | Authentic local identity, Sinhala/English support, competitive school/sports-meet spirit | Bilingual commentary, Sugathadasa Stadium landmarks, accurate national flag, XP/titles |
| **Casual PC / Laptop Players** | Quick onboarding without extra hardware beyond a built-in webcam | Guided 10-step onboarding, clear finger-to-speed legend, forgiving smoothing/calibration |
| **Events, Exhibitions & Arcades** | Multi-player support on one PC, fast resets, reliable hand tracking | Local multi-profile switcher, Replay slow-mo, Reset Settings/Progress safeguards |

## 4. Product Value Proposition
1. **Your Hands. Your Speed. Your Victory.** — True real-time finger-extension velocity control without keyboard/mouse input during races.
2. **100% Local Computer Vision Privacy** — MediaPipe WASM and `hand_landmarker.task` run entirely on-device; no video frames ever leave the browser.
3. **Authentic Sri Lankan Stadium Atmosphere** — Sugathadasa Stadium-inspired track and grandstand, official Lion Flag, diverse spectators, and natural Sinhala-English sports commentary.

## 5. Information Architecture

```text
YAKA RUN AppShell
├── First-Time Onboarding Wizard (10 Steps, skippable/repeatable from Settings)
│   ├── 1. Welcome ("AYUBOWAN! WELCOME TO YAKA RUN")
│   ├── 2. Player Display Name (validated)
│   ├── 3. Age Bracket (privacy-safe range, never shown publicly)
│   ├── 4. Athlete Avatar & Mascot Style
│   ├── 5. Preferred Language (English / Sinhala / Sinhala + English)
│   ├── 6. Camera Privacy Introduction
│   ├── 7. Camera Permission & Device Selector
│   ├── 8. Guided Hand Calibration (0..5 fingers)
│   ├── 9. First Track Practice Run
│   └── 10. Welcome to the Stadium (Starter Badge + Level 1)
├── Main Sports Dashboard
│   ├── Player Identity Card (Avatar, Level, XP Bar, Equipped Title & Badge/Crown, PB)
│   ├── Quick Mode Launchers (100M Sprint [Primary], 200M, 60M, Practice, Gesture Training)
│   └── Secondary Navigation (Profile & Progression, Leaderboard, Achievements, Settings, About)
├── Active Gameplay Shell
│   ├── Race Setup / Pre-Race Countdown (Walk-in -> On Marks -> Set -> Gun / False Start)
│   ├── Race HUD (Timer, Speedometer, Progress, Stamina, Commentary Ticker, Webcam PIP)
│   ├── Post-Race Results (Official Time, Rating, XP Earned, Level Up, Badges, Post-Race Feedback)
│   └── Multi-Angle Replay Viewer (5 Angles + 0.38x Slow-Mo)
└── Settings & Data Governance
    ├── General (Language, Audio/Commentary Volumes, Accessibility / Reduced Motion)
    ├── Camera & Hand Tracking (Device, Preferred Hand, Mirror, Sensitivity, Calibration)
    ├── Gameplay & Graphics (Quality Tier, Weather, Camera Mode, Motion Effects)
    ├── Player Identity (Name, Avatar, Equipped Title & Badge)
    └── Privacy & Safe Resets (Repeat Onboarding, Reset All Settings, Reset Player Progress)
```

## 6. User Journeys
1. **First-Time Player**: Launches app → completes 10-step Ayubowan Onboarding (sets name, age bracket, avatar, language, grants webcam permission, calibrates hand, tries practice sprint) → lands on Main Dashboard → launches 100M Sprint → earns XP & first badge → submits optional post-race feedback.
2. **Returning Player**: Launches directly into Main Dashboard showing personal best, current level/XP, and last race → clicks **100M Sprint** → checks live webcam PIP → races rivals → watches multi-angle replay.
3. **Accessibility / Calibration Adjustment**: Opens Settings → tunes gesture smoothing/sensitivity, switches preferred hand (Left/Right/Auto), toggles Reduced Motion or Sinhala-only commentary, or safely resets settings without losing XP/records.

## 7. Page-by-Page Layout Breakdown
- **Dashboard (`MENU`)**: Left-aligned sports hub over live 3D Sugathadasa Stadium viewport; top identity & webcam status bar; hero Yaka mascot + primary 100M Sprint CTA; compact 2-column mode grid and player card summary.
- **Onboarding (`ONBOARDING`)**: Centered progress-stepped card (`max-width: 720px`) with Yaka mascot guide, clear step indicator (`1–10`), live webcam/calibration embeds on steps 7–8, and keyboard-accessible Back/Next controls.
- **Race HUD (`IN_RACE`)**: Non-blocking corner telemetry: Top-Left (stopwatch, distance, live position), Top-Center (Start/False-Start/Commentary subtitle pill), Top-Right (Camera ON/OFF privacy button, Restart, Exit), Bottom-Left (km/h, distance progress, stamina), Bottom-Right (Webcam PIP with 21 landmarks, finger count, confidence, and `"WE CANNOT SEE YOUR HAND"` warning state).
- **Results & Feedback (`RESULTS`)**: Rank/Rating badge, official time & splits, XP breakdown bar, unlocked achievements/crowns, inline optional `"How was your race today?"` feedback widget, and `Watch Replay` / `Race Again` / `Dashboard`.

## 8. UI Component Inventory
- `AppHeaderBar` (Yaka logo lockup, camera-active indicator, language quick-switch, mute toggle, active profile chip)
- `PlayerIdentityCard` (avatar, level emblem, XP progress bar, equipped title tag, crown/tier badge)
- `WebcamPreviewPanel` (live canvas, 21-landmark overlay, finger-count badges, tracking-loss/low-light alerts, device selector)
- `GestureLegendBar` (visual 0–5 finger speed tiers)
- `RaceHudOverlay` (stopwatch, speedometer, stamina meter, live bilingual commentary caption)
- `ModalDialog` & `ConfirmResetDialog` (keyboard-accessible, `aria-modal`, explicit two-step confirmation for destructive actions)
- `FeedbackCard` (post-race sentiment selector, improvement tags, optional note, local-storage notice)

## 9. Design System & 10. Colour Palette
Grounded in Sri Lankan national heritage and Sugathadasa Stadium materials:
- **Deep Maroon** (`#8E1538` / `#541026`): Primary heritage brand actions and grandstand accents.
- **Rich Gold** (`#E5B847`): Championship highlights, crowns, active states, and finish tape.
- **Warm Cream** (`#F7F3E8`): High-contrast warm display typography accents.
- **Dark Charcoal & Surface** (`#171719` / `#242429`): Grounded high-legibility dark surfaces replacing generic neon blue.
- **Athletic Track Red** (`#B83C38`) & **Stadium Green** (`#286B46`): Semantic sport telemetry and positive readiness indicators.

## 11. Typography
- **Display Headings (EN)**: `'Space Grotesk', 'Manrope', sans-serif` (weights 700–800).
- **Body & Telemetry (EN)**: `'Inter', 'Manrope', sans-serif` with `font-variant-numeric: tabular-nums` for race timers.
- **Sinhala Script**: `'Noto Sans Sinhala', 'Iskoola Pota', 'Nirmala UI', sans-serif` with `line-height: 1.55` to protect Sinhala diacritics (*ispilla*, *papilla*, *kombuwa*) from clipping.

## 12. Spacing System & 13. Design Tokens
8px base grid (`--space-1: 4px` through `--space-8: 48px`), standardized radii (`--radius-sm: 8px`, `--radius-md: 12px`, `--radius-lg: 18px`), and semantic surface/elevation tokens defined in [tokens.css](file:///c:/Users/ASUS/Downloads/New%20folder%20(6)/src/styles/tokens.css).

## 14. Iconography
Custom crisp inline SVGs (hand gestures, crowns, medals, camera status, audio toggles) paired with processed PNG variants of the official Yaka mascot and Sri Lankan flag.

## 15. Responsive Behaviour
- **Desktop (`>= 1024px`)**: Full two-column dashboard and unobstructed 4-corner Race HUD with 248px webcam PIP.
- **Laptop / Compact (`768px–1023px`)**: Adaptive modal grids and compact HUD padding (`12px`) so webcam PIP and speedometer never overlap.
- **Mobile / Narrow (`< 768px`)**: Clear banner advising that YAKA RUN's real-time webcam sprint is optimized for desktop/laptop webcams, while keeping menus, profile, leaderboard, and settings readable and scrollable.

## 16. Interaction Patterns & 17. Motion Guidelines
- **Focus-visible rings** (`2px solid #E5B847`) on all interactive buttons, selects, and cards; `Escape` closes modals.
- **Reduced Motion**: Respects `prefers-reduced-motion` and an explicit Settings toggle (`reducedMotion`), disabling camera shake, UI transitions, and automatic cinematic cuts.

## 18. Webcam Permission & Calibration Experience
- Explicit pre-permission explanation before calling `getUserMedia`.
- Handles `NotAllowedError`, `NotFoundError`, `NotReadableError`, tracking loss (`"WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME."`), unstable confidence warnings, and low-light frame brightness checks!

## 19. Accessibility
- WCAG AA contrast on charcoal `#171719` / `#242429` surfaces (`#FFFFFF` and `#F7F3E8` > 11:1; `#B7B3B0` > 6.5:1).
- Keyboard navigation (`Tab`, `Enter`, `Escape`) across all menus, onboarding steps, and confirmation dialogs.
- Separate audio sliders (Master, SFX, Crowd, Commentary, Music), commentary toggle, reduced-motion mode, and configurable hand-tracking sensitivity.

## 20. Player Progression & Gamification
- **10 Levels**: Rookie → Track Explorer → Speed Seeker → Fast Runner → Sprint Challenger → Track Champion → Speed Master → Stadium Legend → Yaka Elite → Yaka Champion.
- **XP Integrity**: Awarded for completing legitimate races, podium ranks, personal bests, and clean starts (minimum race completion required; Practice mode gives modest calibration/training XP capped safely).
- **Badges, Titles & Crowns**: Bronze → Silver → Gold → Platinum → Diamond → Legendary badge tiers; earned crowns reserved for Level 8+, Speed Champion (1st place 100m/200m), and Stadium Legend milestones.

## 21. Sinhala-English Localisation
- Three commentary & UI modes: **English (`en`)**, **Sinhala (`si`)**, and **Sinhala + English Mixed (`si-en`)**.
- Natural Sri Lankan broadcast phrasing (`"හරි! ඔන්න අපේ ක්‍රීඩකයා සූදානම්!"`, `"අන්න වේගය වැඩි වෙනවා!"`, `"සුපිරි වේගයක්!"`) rendered in `Noto Sans Sinhala` and voiced through Web Speech / synthesized commentary cues with natural pacing and fallback captions.

## 22. Audit of Existing Application (Pre-Upgrade Baseline)
### Strengths Observed in Existing Codebase
- Solid modular TypeScript + Three.js + Vite architecture (`GameManager`, `WebcamManager`, `HandTrackingManager`, `GestureRecognitionManager`, `SpeedController`, `AnimationController`, `StadiumEnvironmentManager`, `CrowdManager`, `CameraManager`, `AudioManager`, `SaveManager`, `UIManager`).
- Local offline MediaPipe `HandLandmarker` WASM + `.task` bundle already working with zero network dependencies.
- Accurate 400m oval + 100m chute track math (`TrackGeometry.ts`) supporting 60m, 100m, and 200m staggered starts, stride-locked animation with zero foot sliding, and 10 camera modes + replay.

### Identified UX & Product Gaps (Being Resolved in This Upgrade)
1. **No First-Time Onboarding**: Existing app landed straight on Main Menu without welcoming the player, collecting display name/avatar/language, or guiding camera/practice setup.
2. **Missing Brand Mascot & Flag Accuracy**: Previously used generic emoji/color bars instead of the official **Yaka** mascot logo and accurate **Sri Lankan Lion Flag** in the 3D stadium and UI.
3. **Generic Blue/Slate Glassmorphism Palette**: CSS used generic `#090e1c` / `#38bdf8` colors rather than a cohesive Sri Lankan maroon/gold/charcoal/track-red design token system with `Noto Sans Sinhala`.
4. **Missing Progression Loop**: No XP, 10-level ladder, equippable titles, tiered badges, or earned crowns.
5. **No Sinhala-English Commentary**: Audio engine lacked bilingual commentary triggers and live broadcast captions.
6. **No Low-Light / Tracking-Loss Messaging**: Webcam HUD did not warn on low ambient frame brightness or show `"WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME."`.
7. **Missing Post-Race Feedback & Safe Reset Controls**: No post-race feedback card, no `RESET ALL SETTINGS`, no separate `RESET PLAYER PROGRESS`, and no `REPEAT ONBOARDING`.
8. **Missing Release Artifacts**: No `/docs/`, `README.md`, `LICENSE`, `.gitignore`, `.env.example`, or `vercel.json`.

## 23–26. Improvements, Implementation & Acceptance Criteria
All identified gaps are implemented in the modular managers (`OnboardingManager`, `ProgressionManager`, `CommentaryManager`, `FeedbackManager`, `tokens.css`) and verified via TypeScript compilation, Vite production build, and Playwright end-to-end tests documented in [QA_CHECKLIST.md](file:///c:/Users/ASUS/Downloads/New%20folder%20(6)/docs/QA_CHECKLIST.md).

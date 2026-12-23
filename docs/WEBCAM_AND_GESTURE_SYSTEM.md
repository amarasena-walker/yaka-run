# YAKA RUN — Webcam & Gesture System

## Architecture
- **WebcamManager**: Requests `navigator.mediaDevices.getUserMedia` only after explicit user consent. Handles camera switching, disconnection (`ended` track event), permission denial, and device-in-use recovery.
- **HandTrackingManager**: Runs `@mediapipe/tasks-vision` `HandLandmarker` in `VIDEO` mode using local WASM (`./mediapipe/wasm`) and local model (`./mediapipe/hand_landmarker.task`).
- **GestureRecognitionManager**:
  - Computes palm-normalized, distance-invariant finger curl angles and wrist-to-tip extension ratios for Index, Middle, Ring, Pinky, and Thumb abduction.
  - Supports **Left**, **Right**, and **Auto** hand selection.
  - Evaluates frame luminance every ~500ms to detect **low-light conditions** (`avgLuma < 48`).
  - Applies sliding-window smoothing, confidence gating, and debouncing (`110ms`) to prevent sudden speed jumps.
  - Graceful tracking loss: holds decaying confidence for `550ms`, then resets cleanly and surfaces `"WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME."`

## Gesture-to-Speed Mapping
| Fingers Raised | Gesture Level | Label | Target Speed Band |
| :--- | :--- | :--- | :--- |
| `0` (Closed Fist) | Level 1 | Resting / Idle | `0–10%` (`0.0 m/s`) |
| `1` | Level 2 | Very Slow / Walk | `20–26%` |
| `2` | Level 2 | Walking | `27–35%` |
| `3` | Level 3 | Running | `40–60%` |
| `4` | Level 4 | Fast Sprint | `65–85%` |
| `5` (Open Palm) | Level 5 | Maximum Sprint | `85–100%` (`11.65 m/s` max) |

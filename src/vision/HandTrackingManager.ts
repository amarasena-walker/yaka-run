import { FilesetResolver, HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { HandLandmark, HandPreference } from '../types/game';

export type TrackerStatus = 'uninitialized' | 'loading' | 'ready' | 'error';

export interface RawHandDetection {
  landmarks: HandLandmark[];
  handedness: 'Left' | 'Right' | 'Unknown';
  confidence: number;
}

export class HandTrackingManager {
  private landmarker: HandLandmarker | null = null;
  private status: TrackerStatus = 'uninitialized';
  private errorMessage: string | null = null;
  private lastVideoTime = -1;
  private lastProcessTimestamp = 0;
  private minIntervalMs = 25; // ~40 Hz cap for balanced CPU/GPU load
  private listeners = new Set<(status: TrackerStatus, err: string | null) => void>();

  subscribe(cb: (status: TrackerStatus, err: string | null) => void): () => void {
    this.listeners.add(cb);
    cb(this.status, this.errorMessage);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    this.listeners.forEach((cb) => cb(this.status, this.errorMessage));
  }

  getStatus(): TrackerStatus {
    return this.status;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  async initialize(): Promise<boolean> {
    if (this.status === 'ready' && this.landmarker) return true;
    if (this.status === 'loading') return false;

    this.status = 'loading';
    this.errorMessage = null;
    this.emit();

    try {
      // Load local WASM and model assets bundled in public/mediapipe/
      const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
      this.landmarker = await this.createLandmarker(vision, 'GPU');
      this.status = 'ready';
      this.emit();
      return true;
    } catch (gpuErr) {
      try {
        const vision = await FilesetResolver.forVisionTasks('./mediapipe/wasm');
        this.landmarker = await this.createLandmarker(vision, 'CPU');
        this.status = 'ready';
        this.emit();
        return true;
      } catch (cpuErr) {
        const err = cpuErr ?? gpuErr;
        this.status = 'error';
        this.errorMessage =
          err instanceof Error
            ? `Hand Landmarker initialization failed: ${err.message}`
            : 'Hand Landmarker initialization failed.';
        this.emit();
        return false;
      }
    }
  }

  private async createLandmarker(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
    delegate: 'GPU' | 'CPU'
  ): Promise<HandLandmarker> {
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: './mediapipe/hand_landmarker.task',
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
    });
  }

  detect(
    video: HTMLVideoElement,
    nowMs: number,
    preference: HandPreference,
    mirrored: boolean
  ): RawHandDetection | null {
    if (this.status !== 'ready' || !this.landmarker) return null;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return null;
    if (nowMs - this.lastProcessTimestamp < this.minIntervalMs) return null;
    if (video.currentTime === this.lastVideoTime) return null;

    this.lastVideoTime = video.currentTime;
    this.lastProcessTimestamp = nowMs;

    let result: HandLandmarkerResult;
    try {
      result = this.landmarker.detectForVideo(video, nowMs);
    } catch {
      return null;
    }

    if (!result.landmarks || result.landmarks.length === 0) {
      return null;
    }

    const candidates: RawHandDetection[] = result.landmarks.map((lmList, idx) => {
      const hInfo = result.handednesses?.[idx]?.[0];
      const rawCat = hInfo?.categoryName ?? 'Unknown';
      // MediaPipe reports handedness from the camera's unmirrored perspective.
      // When mirrored for selfie webcam preview, swap Left/Right to match user's anatomical hand.
      let handedness: 'Left' | 'Right' | 'Unknown' = 'Unknown';
      if (rawCat === 'Left' || rawCat === 'Right') {
        handedness = mirrored ? (rawCat === 'Left' ? 'Right' : 'Left') : rawCat;
      }
      return {
        landmarks: lmList.map((p) => ({ x: p.x, y: p.y, z: p.z })),
        handedness,
        confidence: hInfo?.score ?? 0.85,
      };
    });

    if (preference !== 'auto') {
      const wanted = preference === 'left' ? 'Left' : 'Right';
      const match = candidates.find((c) => c.handedness === wanted);
      if (match) return match;
    }

    // Default: pick highest confidence hand
    candidates.sort((a, b) => b.confidence - a.confidence);
    return candidates[0] ?? null;
  }

  destroy(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.status = 'uninitialized';
  }
}

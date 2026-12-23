import {
  CalibrationProfile,
  GESTURE_LEVELS,
  GestureLevel,
  HandLandmark,
  TrackingFrame,
} from '../types/game';
import { RawHandDetection } from './HandTrackingManager';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

function dist2D(a: HandLandmark, b: HandLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleCos2D(a: HandLandmark, b: HandLandmark, c: HandLandmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const m1 = Math.hypot(v1x, v1y) || 1e-6;
  const m2 = Math.hypot(v2x, v2y) || 1e-6;
  return (v1x * v2x + v1y * v2y) / (m1 * m2);
}

export class GestureRecognitionManager {
  private smoothingFactor = 0.45;
  private sensitivity = 1.0;
  private calibration: CalibrationProfile | null = null;

  private fingerHistory: number[] = [];
  private smoothedFingerCount = 0;
  private stableLevel: GestureLevel = 1;
  private candidateLevel: GestureLevel = 1;
  private candidateStartMs = 0;
  private debounceMs = 110;
  private lastDetectedMs = 0;
  private trackingLossGraceMs = 550;

  private lumaCanvas: HTMLCanvasElement;
  private lumaCtx: CanvasRenderingContext2D | null;
  private lastLumaCheckMs = 0;
  private lowLightWarning = false;

  private lastFrame: TrackingFrame = this.createEmptyFrame(0);

  constructor() {
    this.lumaCanvas = document.createElement('canvas');
    this.lumaCanvas.width = 32;
    this.lumaCanvas.height = 24;
    this.lumaCtx = this.lumaCanvas.getContext('2d', { willReadFrequently: true });
  }

  setTuning(smoothing: number, sensitivity: number): void {
    this.smoothingFactor = Math.max(0.1, Math.min(0.9, smoothing));
    this.sensitivity = Math.max(0.65, Math.min(1.35, sensitivity));
  }

  setCalibration(profile?: CalibrationProfile): void {
    this.calibration = profile ?? null;
  }

  getLastFrame(): TrackingFrame {
    return this.lastFrame;
  }

  evaluateLighting(video: HTMLVideoElement | null, nowMs: number, active: boolean): void {
    if (!active || !video || video.readyState < 2 || !this.lumaCtx) {
      this.lowLightWarning = false;
      return;
    }
    if (nowMs - this.lastLumaCheckMs < 550) return;
    this.lastLumaCheckMs = nowMs;

    try {
      this.lumaCtx.drawImage(video, 0, 0, 32, 24);
      const data = this.lumaCtx.getImageData(0, 0, 32, 24).data;
      let sum = 0;
      const pixels = 32 * 24;
      for (let i = 0; i < data.length; i += 4) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      const avg = sum / pixels;
      this.lowLightWarning = avg < 44;
    } catch {
      this.lowLightWarning = false;
    }
  }

  private createEmptyFrame(nowMs: number): TrackingFrame {
    return {
      detected: false,
      handedness: 'Unknown',
      confidence: 0,
      landmarks: [],
      fingerCount: 0,
      rawFingerCount: 0,
      extendedFingers: {
        thumb: false,
        index: false,
        middle: false,
        ring: false,
        pinky: false,
      },
      gestureLevel: 1,
      gestureConfidence: 0,
      targetSpeedPct: 0,
      lowLightWarning: this.lowLightWarning,
      unstableWarning: false,
      timestamp: nowMs,
    };
  }

  process(detection: RawHandDetection | null, nowMs: number): TrackingFrame {
    if (!detection || detection.confidence < 0.45 || detection.landmarks.length < 21) {
      if (nowMs - this.lastDetectedMs < this.trackingLossGraceMs && this.lastFrame.detected) {
        const decay = 1 - (nowMs - this.lastDetectedMs) / this.trackingLossGraceMs;
        this.lastFrame = {
          ...this.lastFrame,
          detected: false,
          confidence: this.lastFrame.confidence * decay,
          gestureConfidence: this.lastFrame.gestureConfidence * decay,
          lowLightWarning: this.lowLightWarning,
          unstableWarning: true,
          timestamp: nowMs,
        };
        return this.lastFrame;
      }

      this.fingerHistory = [];
      this.smoothedFingerCount = 0;
      this.stableLevel = 1;
      this.candidateLevel = 1;
      this.lastFrame = this.createEmptyFrame(nowMs);
      return this.lastFrame;
    }

    this.lastDetectedMs = nowMs;
    const lm = detection.landmarks;

    const wrist = lm[0];
    const indexMcp = lm[5];
    const middleMcp = lm[9];
    const pinkyMcp = lm[17];
    const palmLength = dist2D(wrist, middleMcp);
    const palmWidth = dist2D(indexMcp, pinkyMcp);
    const palmScale = Math.max(0.03, palmLength + palmWidth * 0.8);

    const sens = this.sensitivity * (this.calibration?.sensitivity ?? 1.0);
    const fingerThresholdBoost = (this.calibration?.fingerThresholdScale ?? 1.0) / sens;
    const thumbThresholdBoost = (this.calibration?.thumbThresholdScale ?? 1.0) / sens;

    const isFingerExtended = (mcpIdx: number, pipIdx: number, dipIdx: number, tipIdx: number): boolean => {
      const mcp = lm[mcpIdx];
      const pip = lm[pipIdx];
      const dip = lm[dipIdx];
      const tip = lm[tipIdx];

      const tipWrist = dist2D(tip, wrist);
      const pipWrist = dist2D(pip, wrist);
      const mcpWrist = Math.max(1e-4, dist2D(mcp, wrist));

      const radialRatio = tipWrist / mcpWrist;
      const straightCosPip = angleCos2D(mcp, pip, dip);
      const straightCosDip = angleCos2D(pip, dip, tip);

      const isStraight = straightCosPip < -0.45 && straightCosDip < -0.4;
      const isRadiallyOut = radialRatio > 1.38 * fingerThresholdBoost && tipWrist > pipWrist * 1.03;

      return isStraight && isRadiallyOut;
    };

    const indexExt = isFingerExtended(5, 6, 7, 8);
    const middleExt = isFingerExtended(9, 10, 11, 12);
    const ringExt = isFingerExtended(13, 14, 15, 16);
    const pinkyExt = isFingerExtended(17, 18, 19, 20);

    const thumbTip = lm[4];
    const thumbIp = lm[3];
    const thumbMcp = lm[2];
    const thumbCmc = lm[1];

    const thumbToPinkyMcp = dist2D(thumbTip, pinkyMcp) / palmScale;
    const thumbToIndexMcp = dist2D(thumbTip, indexMcp) / palmScale;
    const thumbIpStraight = angleCos2D(thumbMcp, thumbIp, thumbTip) < -0.35;
    const thumbMcpStraight = angleCos2D(thumbCmc, thumbMcp, thumbIp) < -0.3;

    const thumbExt =
      thumbToPinkyMcp > 0.62 * thumbThresholdBoost &&
      thumbToIndexMcp > 0.25 * thumbThresholdBoost &&
      thumbIpStraight &&
      thumbMcpStraight;

    const rawCount =
      (thumbExt ? 1 : 0) +
      (indexExt ? 1 : 0) +
      (middleExt ? 1 : 0) +
      (ringExt ? 1 : 0) +
      (pinkyExt ? 1 : 0);

    this.fingerHistory.push(rawCount);
    const windowSize = Math.round(3 + this.smoothingFactor * 6);
    if (this.fingerHistory.length > windowSize) {
      this.fingerHistory.shift();
    }

    const avgCount =
      this.fingerHistory.reduce((acc, v) => acc + v, 0) / this.fingerHistory.length;
    const alpha = 1 - this.smoothingFactor * 0.72;
    this.smoothedFingerCount = this.smoothedFingerCount * (1 - alpha) + avgCount * alpha;
    const roundedCount = Math.max(0, Math.min(5, Math.round(this.smoothedFingerCount)));

    const desiredLevel = this.fingerCountToLevel(roundedCount);

    if (desiredLevel !== this.candidateLevel) {
      this.candidateLevel = desiredLevel;
      this.candidateStartMs = nowMs;
    } else if (
      desiredLevel !== this.stableLevel &&
      nowMs - this.candidateStartMs >= this.debounceMs
    ) {
      this.stableLevel = desiredLevel;
    }

    const agreeing = this.fingerHistory.filter(
      (c) => this.fingerCountToLevel(c) === this.stableLevel
    ).length;
    const stabilityScore = agreeing / this.fingerHistory.length;
    const gestureConfidence = Math.min(1, detection.confidence * 0.5 + stabilityScore * 0.5);
    const unstableWarning = detection.confidence < 0.66 || stabilityScore < 0.55;

    // Distinct target speed for 1 finger (18% very slow) vs 2 fingers (32% walking)
    let targetSpeedPct = GESTURE_LEVELS[this.stableLevel].targetSpeedPct;
    if (this.stableLevel === 2) {
      targetSpeedPct = roundedCount === 1 ? 18 : 32;
    }

    this.lastFrame = {
      detected: true,
      handedness: detection.handedness,
      confidence: detection.confidence,
      landmarks: lm,
      fingerCount: roundedCount,
      rawFingerCount: rawCount,
      extendedFingers: {
        thumb: thumbExt,
        index: indexExt,
        middle: middleExt,
        ring: ringExt,
        pinky: pinkyExt,
      },
      gestureLevel: this.stableLevel,
      gestureConfidence,
      targetSpeedPct,
      lowLightWarning: this.lowLightWarning,
      unstableWarning,
      timestamp: nowMs,
    };

    return this.lastFrame;
  }

  private fingerCountToLevel(fingers: number): GestureLevel {
    if (fingers <= 0) return 1;
    if (fingers <= 2) return 2;
    if (fingers === 3) return 3;
    if (fingers === 4) return 4;
    return 5;
  }

  drawPreview(
    canvas: HTMLCanvasElement,
    video: HTMLVideoElement | null,
    frame: TrackingFrame,
    mirrored: boolean,
    cameraActive: boolean
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (cameraActive && video && video.readyState >= 2) {
      ctx.save();
      if (mirrored) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = '#171719';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#B7B3B0';
      ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CAMERA STANDBY / OFF', w / 2, h / 2 - 6);
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillText('Enable webcam to track hand gestures', w / 2, h / 2 + 14);
      return;
    }

    const levelInfo = GESTURE_LEVELS[frame.gestureLevel];

    const grad = ctx.createLinearGradient(0, h - 56, 0, h);
    grad.addColorStop(0, 'rgba(23, 23, 25, 0)');
    grad.addColorStop(1, 'rgba(23, 23, 25, 0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, h - 56, w, 56);

    if (frame.landmarks.length >= 21) {
      const mapX = (nx: number) => (mirrored ? 1 - nx : nx) * w;
      const mapY = (ny: number) => ny * h;

      ctx.strokeStyle = 'rgba(247, 243, 232, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const p1 = frame.landmarks[a];
        const p2 = frame.landmarks[b];
        ctx.moveTo(mapX(p1.x), mapY(p1.y));
        ctx.lineTo(mapX(p2.x), mapY(p2.y));
      }
      ctx.stroke();

      const tipSet = new Set([4, 8, 12, 16, 20]);
      const tipExtended: Record<number, boolean> = {
        4: frame.extendedFingers.thumb,
        8: frame.extendedFingers.index,
        12: frame.extendedFingers.middle,
        16: frame.extendedFingers.ring,
        20: frame.extendedFingers.pinky,
      };

      for (let i = 0; i < frame.landmarks.length; i++) {
        const p = frame.landmarks[i];
        const x = mapX(p.x);
        const y = mapY(p.y);
        const isTip = tipSet.has(i);
        const ext = isTip ? tipExtended[i] : false;

        ctx.beginPath();
        ctx.arc(x, y, isTip ? 5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = ext ? levelInfo.color : isTip ? '#242429' : '#F7F3E8';
        ctx.fill();
        if (ext) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = 'rgba(142, 21, 56, 0.9)';
      ctx.fillRect(10, h / 2 - 20, w - 20, 38);
      ctx.fillStyle = '#F7F3E8';
      ctx.font = '800 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WE CANNOT SEE YOUR HAND. MOVE INTO FRAME.', w / 2, h / 2 + 3);
    }

    // Top-left live local camera indicator
    ctx.fillStyle = 'rgba(23, 23, 25, 0.85)';
    ctx.fillRect(8, 8, 92, 22);
    ctx.beginPath();
    ctx.arc(18, 19, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#34A867';
    ctx.fill();
    ctx.fillStyle = '#F7F3E8';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CAM LOCAL', 27, 23);

    // Top-right confidence & hand
    const handLabel = frame.detected
      ? `${frame.handedness.toUpperCase()} • ${Math.round(frame.confidence * 100)}%`
      : 'NO HAND';
    ctx.fillStyle = 'rgba(23, 23, 25, 0.85)';
    ctx.fillRect(w - 114, 8, 106, 22);
    ctx.fillStyle = frame.detected ? '#E5B847' : '#E14D58';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(handLabel, w - 14, 23);

    if (frame.lowLightWarning) {
      ctx.fillStyle = 'rgba(229, 184, 71, 0.92)';
      ctx.fillRect(8, 34, w - 16, 18);
      ctx.fillStyle = '#171719';
      ctx.font = '800 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOW LIGHT DETECTED — BRIGHTER LIGHTING RECOMMENDED', w / 2, 46);
    }

    // Bottom overlay bar
    const labelText =
      frame.gestureLevel === 2 && frame.fingerCount === 1
        ? 'L2 VERY SLOW (1F)'
        : `L${frame.gestureLevel} ${levelInfo.label}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = levelInfo.color;
    ctx.font = '800 13px Inter, system-ui, sans-serif';
    ctx.fillText(labelText, 10, h - 25);

    ctx.fillStyle = '#B7B3B0';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.fillText(`Fingers: ${frame.fingerCount} | Target: ${frame.targetSpeedPct}%`, 10, h - 8);
  }
}

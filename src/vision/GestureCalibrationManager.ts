import { CalibrationProfile, CalibrationStepResult, TrackingFrame } from '../types/game';

export interface CalibrationStepDef {
  id: string;
  title: string;
  instruction: string;
  expectedFingers: number; // -1 = any detected hand
  durationMs: number;
}

export const CALIBRATION_STEPS: CalibrationStepDef[] = [
  {
    id: 'show_hand',
    title: 'Step 1: Show Your Hand',
    instruction: 'Hold your preferred hand clearly in front of the webcam.',
    expectedFingers: -1,
    durationMs: 2200,
  },
  {
    id: 'closed_fist',
    title: 'Step 2: Close Your Fingers',
    instruction: 'Make a relaxed closed fist (0 fingers) for Resting.',
    expectedFingers: 0,
    durationMs: 2400,
  },
  {
    id: 'one_finger',
    title: 'Step 3: Show One Finger',
    instruction: 'Extend 1 finger (index) for Walking pace.',
    expectedFingers: 1,
    durationMs: 2400,
  },
  {
    id: 'two_fingers',
    title: 'Step 4: Show Two Fingers',
    instruction: 'Extend 2 fingers for Walking/Jogging pace.',
    expectedFingers: 2,
    durationMs: 2400,
  },
  {
    id: 'three_fingers',
    title: 'Step 5: Show Three Fingers',
    instruction: 'Extend 3 fingers for Running pace.',
    expectedFingers: 3,
    durationMs: 2400,
  },
  {
    id: 'four_fingers',
    title: 'Step 6: Show Four Fingers',
    instruction: 'Extend 4 fingers (tuck thumb across palm) for Fast Sprint.',
    expectedFingers: 4,
    durationMs: 2400,
  },
  {
    id: 'open_palm',
    title: 'Step 7: Open Your Palm',
    instruction: 'Spread all 5 fingers wide for Maximum Sprint!',
    expectedFingers: 5,
    durationMs: 2600,
  },
];

export interface CalibrationProgressState {
  active: boolean;
  completed: boolean;
  stepIndex: number;
  stepDef: CalibrationStepDef;
  stepProgressPct: number;
  currentMatchOk: boolean;
  results: CalibrationStepResult[];
  profile: CalibrationProfile | null;
}

export class GestureCalibrationManager {
  private active = false;
  private completed = false;
  private stepIndex = 0;
  private stepElapsedMs = 0;
  private lastTickMs = 0;
  private samples = 0;
  private matchedSamples = 0;
  private confidenceSum = 0;
  private results: CalibrationStepResult[] = [];
  private finalProfile: CalibrationProfile | null = null;
  private currentMatchOk = false;

  start(): void {
    this.active = true;
    this.completed = false;
    this.stepIndex = 0;
    this.stepElapsedMs = 0;
    this.lastTickMs = performance.now();
    this.samples = 0;
    this.matchedSamples = 0;
    this.confidenceSum = 0;
    this.results = [];
    this.finalProfile = null;
    this.currentMatchOk = false;
  }

  cancel(): void {
    this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }

  update(frame: TrackingFrame, nowMs: number): CalibrationProgressState {
    if (!this.active || this.completed) {
      return this.getState();
    }

    const dt = Math.max(0, Math.min(100, nowMs - this.lastTickMs));
    this.lastTickMs = nowMs;

    const step = CALIBRATION_STEPS[this.stepIndex];
    let matched = false;

    if (frame.detected) {
      if (step.expectedFingers === -1) {
        matched = frame.confidence >= 0.55;
      } else {
        matched =
          frame.rawFingerCount === step.expectedFingers ||
          frame.fingerCount === step.expectedFingers;
      }
      this.samples += 1;
      this.confidenceSum += frame.confidence;
      if (matched) {
        this.matchedSamples += 1;
      }
    }

    this.currentMatchOk = matched;

    // Progress advances faster while matching, gently pauses if hand isn't visible
    if (frame.detected) {
      this.stepElapsedMs += matched ? dt * 1.15 : dt * 0.45;
    }

    if (this.stepElapsedMs >= step.durationMs) {
      const reliability = this.samples > 0 ? this.matchedSamples / this.samples : 0;
      const avgConf = this.samples > 0 ? this.confidenceSum / this.samples : 0;

      this.results.push({
        stepId: step.id,
        label: step.title,
        expectedFingers: step.expectedFingers,
        samples: this.samples,
        matchedSamples: this.matchedSamples,
        reliability,
        avgConfidence: avgConf,
      });

      this.stepIndex += 1;
      this.stepElapsedMs = 0;
      this.samples = 0;
      this.matchedSamples = 0;
      this.confidenceSum = 0;
      this.currentMatchOk = false;

      if (this.stepIndex >= CALIBRATION_STEPS.length) {
        this.completed = true;
        this.active = false;
        this.finalProfile = this.buildProfile();
      }
    }

    return this.getState();
  }

  private buildProfile(): CalibrationProfile {
    const overall =
      this.results.reduce((acc, r) => acc + r.reliability, 0) /
      Math.max(1, this.results.length);

    const openPalmRes = this.results.find((r) => r.stepId === 'open_palm');
    const fourRes = this.results.find((r) => r.stepId === 'four_fingers');

    let thumbScale = 1.0;
    if (openPalmRes && openPalmRes.reliability < 0.7) {
      thumbScale = 0.88; // Easier to register open thumb
    } else if (fourRes && fourRes.reliability < 0.7) {
      thumbScale = 1.1; // Stricter thumb so 4 fingers don't leak to 5
    }

    return {
      calibratedAt: Date.now(),
      overallReliability: overall,
      sensitivity: overall > 0.8 ? 1.0 : 1.05,
      thumbThresholdScale: thumbScale,
      fingerThresholdScale: 1.0,
      stepResults: [...this.results],
    };
  }

  getState(): CalibrationProgressState {
    const idx = Math.min(this.stepIndex, CALIBRATION_STEPS.length - 1);
    const stepDef = CALIBRATION_STEPS[idx];
    return {
      active: this.active,
      completed: this.completed,
      stepIndex: idx,
      stepDef,
      stepProgressPct: Math.min(100, (this.stepElapsedMs / stepDef.durationMs) * 100),
      currentMatchOk: this.currentMatchOk,
      results: [...this.results],
      profile: this.finalProfile,
    };
  }
}

import { GestureLevel, SpeedResponseMode } from '../types/game';

export interface SpeedTelemetry {
  currentSpeedMs: number;
  targetSpeedMs: number;
  speedPct: number;
  maxSpeedReachedMs: number;
  avgSpeedMs: number;
  stamina: number;
  momentum: number;
  gestureLevel: GestureLevel;
  hitMaxSprint: boolean;
}

export class SpeedController {
  public readonly absoluteMaxSpeedMs = 11.65;

  private currentSpeedMs = 0;
  private targetSpeedMs = 0;
  private maxSpeedReachedMs = 0;
  private distanceAccum = 0;
  private timeAccum = 0;
  private stamina = 100;
  private gestureLevel: GestureLevel = 1;
  private reactionBoost = 1.0;
  private hitMaxSprint = false;
  private responseMode: SpeedResponseMode = 'normal';

  reset(): void {
    this.currentSpeedMs = 0;
    this.targetSpeedMs = 0;
    this.maxSpeedReachedMs = 0;
    this.distanceAccum = 0;
    this.timeAccum = 0;
    this.stamina = 100;
    this.gestureLevel = 1;
    this.reactionBoost = 1.0;
    this.hitMaxSprint = false;
  }

  setResponseMode(mode: SpeedResponseMode): void {
    this.responseMode = mode;
  }

  applyReactionBonus(reactionTimeSec: number): void {
    if (reactionTimeSec > 0 && reactionTimeSec <= 0.22) {
      this.reactionBoost = 1.18;
    } else if (reactionTimeSec <= 0.35) {
      this.reactionBoost = 1.07;
    } else {
      this.reactionBoost = 0.96;
    }
  }

  update(
    dt: number,
    gestureLevel: GestureLevel,
    gestureConfidence: number,
    canMove: boolean,
    isCoastingFinish = false,
    fingerCount = 0
  ): SpeedTelemetry {
    this.gestureLevel = gestureLevel;
    const clampedDt = Math.min(0.08, Math.max(0, dt));

    if (!canMove) {
      this.currentSpeedMs = 0;
      this.targetSpeedMs = 0;
      this.stamina = Math.min(100, this.stamina + clampedDt * 18);
      return this.getTelemetry();
    }

    if (isCoastingFinish) {
      this.targetSpeedMs = 0;
      this.currentSpeedMs = Math.max(0, this.currentSpeedMs - 2.6 * clampedDt);
      this.stamina = Math.min(100, this.stamina + clampedDt * 16);
      return this.getTelemetry();
    }

    if (this.reactionBoost > 1.0) {
      this.reactionBoost = Math.max(1.0, this.reactionBoost - clampedDt * 0.08);
    } else if (this.reactionBoost < 1.0) {
      this.reactionBoost = Math.min(1.0, this.reactionBoost + clampedDt * 0.06);
    }

    let targetPct = 0;
    if (gestureLevel === 5) {
      targetPct = 88 + Math.min(12, gestureConfidence * 12);
      if (this.currentSpeedMs > this.absoluteMaxSpeedMs * 0.88) {
        this.hitMaxSprint = true;
      }
    } else if (gestureLevel === 4) {
      targetPct = 68 + gestureConfidence * 14;
    } else if (gestureLevel === 3) {
      targetPct = 44 + gestureConfidence * 14;
    } else if (gestureLevel === 2) {
      // 1 finger = very slow movement (~16-20%), 2 fingers = walking (~28-35%)
      targetPct = fingerCount <= 1 ? 16 + gestureConfidence * 5 : 27 + gestureConfidence * 8;
    } else {
      targetPct = 0;
    }

    if (gestureLevel === 5) {
      this.stamina = Math.max(12, this.stamina - clampedDt * 7.5);
    } else if (gestureLevel === 4) {
      this.stamina = Math.max(25, this.stamina - clampedDt * 2.2);
    } else if (gestureLevel === 3) {
      this.stamina = Math.min(100, this.stamina + clampedDt * 4.5);
    } else {
      this.stamina = Math.min(100, this.stamina + clampedDt * 14);
    }

    const staminaFactor = this.stamina < 30 ? 0.92 + (this.stamina / 30) * 0.08 : 1.0;
    this.targetSpeedMs = (targetPct / 100) * this.absoluteMaxSpeedMs * staminaFactor;

    const responseMult =
      this.responseMode === 'snappy' ? 1.32 : this.responseMode === 'smooth' ? 0.78 : 1.0;

    const diff = this.targetSpeedMs - this.currentSpeedMs;
    if (diff > 0) {
      const lowEndDrive = 1.0 + (1.0 - this.currentSpeedMs / this.absoluteMaxSpeedMs) * 0.85;
      const accelRate = 6.2 * lowEndDrive * this.reactionBoost * responseMult;
      this.currentSpeedMs = Math.min(
        this.targetSpeedMs,
        this.currentSpeedMs + Math.max(1.2, diff * 2.4 * responseMult + accelRate * 0.35) * clampedDt
      );
    } else if (diff < 0) {
      const decelRate = (gestureLevel === 1 ? 5.2 : 3.6) * responseMult;
      this.currentSpeedMs = Math.max(
        this.targetSpeedMs,
        this.currentSpeedMs - Math.max(0.8, Math.abs(diff) * 1.8 * responseMult + decelRate * 0.25) * clampedDt
      );
    }

    this.currentSpeedMs = Math.max(0, Math.min(this.absoluteMaxSpeedMs * 1.04, this.currentSpeedMs));
    if (this.currentSpeedMs > this.maxSpeedReachedMs) {
      this.maxSpeedReachedMs = this.currentSpeedMs;
    }

    this.distanceAccum += this.currentSpeedMs * clampedDt;
    this.timeAccum += clampedDt;

    return this.getTelemetry();
  }

  getTelemetry(): SpeedTelemetry {
    const avgSpeedMs = this.timeAccum > 0.05 ? this.distanceAccum / this.timeAccum : 0;
    return {
      currentSpeedMs: this.currentSpeedMs,
      targetSpeedMs: this.targetSpeedMs,
      speedPct: Math.min(100, (this.currentSpeedMs / this.absoluteMaxSpeedMs) * 100),
      maxSpeedReachedMs: this.maxSpeedReachedMs,
      avgSpeedMs,
      stamina: this.stamina,
      momentum: Math.min(1, this.currentSpeedMs / this.absoluteMaxSpeedMs),
      gestureLevel: this.gestureLevel,
      hitMaxSprint: this.hitMaxSprint,
    };
  }
}

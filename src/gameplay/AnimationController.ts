import * as THREE from 'three';
import { AnimationState } from '../types/game';

export interface AthleteRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  hairGroup: THREE.Group;
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  thighL: THREE.Group;
  thighR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  footL: THREE.Group;
  footR: THREE.Group;
}

interface JointPose {
  pelvisY: number;
  pelvisRotX: number;
  pelvisRotY: number;
  spineRotX: number;
  chestRotX: number;
  chestRotY: number;
  headRotX: number;
  thighLX: number;
  thighRX: number;
  shinLX: number;
  shinRX: number;
  footLX: number;
  footRX: number;
  shoulderLX: number;
  shoulderRX: number;
  shoulderLZ: number;
  shoulderRZ: number;
  forearmLX: number;
  forearmRX: number;
}

const DEFAULT_POSE: JointPose = {
  pelvisY: 0.94,
  pelvisRotX: 0,
  pelvisRotY: 0,
  spineRotX: 0,
  chestRotX: 0,
  chestRotY: 0,
  headRotX: 0,
  thighLX: 0,
  thighRX: 0,
  shinLX: 0.05,
  shinRX: 0.05,
  footLX: 0,
  footRX: 0,
  shoulderLX: 0.06,
  shoulderRX: 0.06,
  shoulderLZ: 0.1,
  shoulderRZ: -0.1,
  forearmLX: -0.18,
  forearmRX: -0.18,
};

export class AnimationController {
  private rig: AthleteRig;
  private state: AnimationState = 'idle';
  private phase = 0;
  private stateTimer = 0;
  private currentPose: JointPose = { ...DEFAULT_POSE };
  private prevSin = 0;
  private onFootstep?: (foot: 'left' | 'right', intensity: number) => void;

  constructor(rig: AthleteRig, onFootstep?: (foot: 'left' | 'right', intensity: number) => void) {
    this.rig = rig;
    this.onFootstep = onFootstep;
  }

  setState(next: AnimationState): void {
    if (this.state !== next) {
      this.state = next;
      this.stateTimer = 0;
    }
  }

  getState(): AnimationState {
    return this.state;
  }

  getPhase(): number {
    return this.phase;
  }

  setPhaseDirect(phase: number): void {
    this.phase = phase;
  }

  update(
    dt: number,
    speedMs: number,
    windIntensity: number,
    isReplay = false
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    this.stateTimer += clampedDt;

    // Auto-select locomotion animation from actual speed when moving
    if (!isReplay && this.isLocomotionState(this.state)) {
      if (speedMs < 0.25) {
        this.state = 'idle';
      } else if (speedMs < 2.2) {
        this.state = 'walking';
      } else if (speedMs < 4.8) {
        this.state = 'jogging';
      } else if (speedMs < 7.6) {
        this.state = 'running';
      } else if (speedMs < 9.9) {
        this.state = 'fast_sprint';
      } else {
        this.state = 'max_sprint';
      }
    }

    // Stride-locked cycle rate so shoes never slide across the track
    if (speedMs > 0.15 && this.isLocomotionState(this.state)) {
      const strideLength = Math.min(2.35, Math.max(0.62, 0.58 + speedMs * 0.148));
      const strideHz = speedMs / (2 * strideLength);
      this.phase += clampedDt * strideHz * Math.PI * 2;
    } else {
      this.phase += clampedDt * 2.2;
    }

    const target = this.computeTargetPose(speedMs, windIntensity);

    // Smoothly blend toward target pose
    const blendAlpha = 1 - Math.exp(-16 * clampedDt);
    (Object.keys(DEFAULT_POSE) as Array<keyof JointPose>).forEach((k) => {
      this.currentPose[k] += (target[k] - this.currentPose[k]) * blendAlpha;
    });

    this.applyPose(this.currentPose, windIntensity);

    // Footstep trigger on zero-crossings during locomotion
    if (speedMs > 0.4 && this.isLocomotionState(this.state) && this.onFootstep) {
      const curSin = Math.sin(this.phase);
      const intensity = Math.min(1, speedMs / 11.5);
      if (this.prevSin < 0 && curSin >= 0) {
        this.onFootstep('left', intensity);
      } else if (this.prevSin > 0 && curSin <= 0) {
        this.onFootstep('right', intensity);
      }
      this.prevSin = curSin;
    } else {
      this.prevSin = Math.sin(this.phase);
    }
  }

  private isLocomotionState(s: AnimationState): boolean {
    return (
      s === 'idle' ||
      s === 'walking' ||
      s === 'jogging' ||
      s === 'running' ||
      s === 'fast_sprint' ||
      s === 'max_sprint' ||
      s === 'starting_sprint' ||
      s === 'deceleration'
    );
  }

  private computeTargetPose(speedMs: number, windIntensity: number): JointPose {
    const p = { ...DEFAULT_POSE };
    const t = this.phase;
    const s = Math.sin(t);
    const c = Math.cos(t);

    switch (this.state) {
      case 'idle': {
        const breathe = Math.sin(this.stateTimer * 2.4);
        p.pelvisY = 0.94 + breathe * 0.008;
        p.spineRotX = 0.03 + breathe * 0.015;
        p.shoulderLX = 0.08 + breathe * 0.02;
        p.shoulderRX = 0.08 - breathe * 0.02;
        p.forearmLX = -0.25;
        p.forearmRX = -0.25;
        p.headRotX = Math.sin(this.stateTimer * 0.9) * 0.03;
        break;
      }

      case 'breathing_recovery': {
        const heavy = Math.sin(this.stateTimer * 4.5);
        p.pelvisY = 0.9 + heavy * 0.015;
        p.spineRotX = 0.24 + heavy * 0.04;
        p.chestRotX = 0.16;
        p.headRotX = -0.18;
        p.thighLX = -0.12;
        p.thighRX = 0.08;
        p.shinLX = 0.22;
        p.shinRX = 0.14;
        p.shoulderLX = 0.35;
        p.shoulderRX = 0.35;
        p.forearmLX = -0.55;
        p.forearmRX = -0.55;
        break;
      }

      case 'starting_walk': {
        const w = Math.sin(this.stateTimer * 4.2);
        p.pelvisY = 0.93 + Math.abs(w) * 0.02;
        p.thighLX = w * 0.35;
        p.thighRX = -w * 0.35;
        p.shinLX = Math.max(0.05, -w * 0.45);
        p.shinRX = Math.max(0.05, w * 0.45);
        p.shoulderLX = -w * 0.25;
        p.shoulderRX = w * 0.25;
        p.forearmLX = -0.25;
        p.forearmRX = -0.25;
        break;
      }

      case 'starting_set': {
        // On your marks crouch in starting blocks
        p.pelvisY = 0.52;
        p.pelvisRotX = 0.45;
        p.spineRotX = 0.55;
        p.chestRotX = 0.32;
        p.headRotX = -0.45;
        p.thighLX = -1.25;
        p.shinLX = 1.55;
        p.footLX = -0.35;
        p.thighRX = -0.78;
        p.shinRX = 1.5;
        p.footRX = -0.45;
        p.shoulderLX = -1.15;
        p.shoulderRX = -1.15;
        p.shoulderLZ = 0.12;
        p.shoulderRZ = -0.12;
        p.forearmLX = -0.12;
        p.forearmRX = -0.12;
        break;
      }

      case 'ready': {
        // "SET" position: hips raised, coiled tension
        p.pelvisY = 0.72;
        p.pelvisRotX = 0.55;
        p.spineRotX = 0.52;
        p.chestRotX = 0.28;
        p.headRotX = -0.52;
        p.thighLX = -1.08;
        p.shinLX = 1.05;
        p.footLX = -0.25;
        p.thighRX = -0.72;
        p.shinRX = 0.92;
        p.footRX = -0.22;
        p.shoulderLX = -1.28;
        p.shoulderRX = -1.28;
        p.forearmLX = -0.08;
        p.forearmRX = -0.08;
        break;
      }

      case 'finish_celebration':
      case 'victory_pose': {
        const cheer = Math.sin(this.stateTimer * 5.0);
        p.pelvisY = 0.96 + Math.max(0, cheer) * 0.05;
        p.spineRotX = -0.12;
        p.headRotX = -0.22;
        p.shoulderLX = -2.45 + cheer * 0.15;
        p.shoulderRX = -2.45 - cheer * 0.15;
        p.shoulderLZ = 0.42;
        p.shoulderRZ = -0.42;
        p.forearmLX = -0.25;
        p.forearmRX = -0.25;
        p.thighLX = -0.15;
        p.thighRX = 0.12;
        p.shinLX = 0.22;
        p.shinRX = 0.1;
        break;
      }

      case 'defeat_reaction': {
        const sigh = Math.sin(this.stateTimer * 2.5);
        p.pelvisY = 0.91;
        p.spineRotX = 0.28 + sigh * 0.02;
        p.headRotX = 0.25;
        p.shoulderLX = 0.18;
        p.shoulderRX = 0.18;
        p.shoulderLZ = 0.28;
        p.shoulderRZ = -0.28;
        p.forearmLX = -1.25;
        p.forearmRX = -1.25;
        break;
      }

      default: {
        // Locomotion blending smoothly across walking -> jogging -> running -> fast_sprint -> max_sprint
        const norm = Math.min(1, Math.max(0, speedMs / 11.5));
        const forwardLean = 0.06 + norm * 0.34;
        const thighAmp = 0.36 + norm * 0.72;
        const kneeFold = 0.55 + norm * 1.15;
        const armAmp = 0.32 + norm * 0.88;
        const elbowBend = 0.45 + norm * 1.15;
        const bounce = (0.025 + norm * 0.055) * Math.abs(c);

        p.pelvisY = 0.92 - norm * 0.05 + bounce;
        p.pelvisRotX = forwardLean * 0.35;
        p.pelvisRotY = s * (0.04 + norm * 0.11);
        p.spineRotX = forwardLean * 0.45;
        p.chestRotX = forwardLean * 0.25;
        p.chestRotY = -s * (0.06 + norm * 0.16);
        p.headRotX = -forwardLean * 0.65;

        // Legs: asymmetric knee lift (high forward knee drive, straighter push-off)
        const legL = s;
        const legR = -s;
        p.thighLX = -legL * thighAmp - norm * 0.18;
        p.thighRX = -legR * thighAmp - norm * 0.18;

        // Knee bends sharply during swing recovery
        p.shinLX = Math.max(0.08, (legL < 0 ? -legL : c * 0.35) * kneeFold + 0.15);
        p.shinRX = Math.max(0.08, (legR < 0 ? -legR : -c * 0.35) * kneeFold + 0.15);

        p.footLX = legL * 0.28;
        p.footRX = legR * 0.28;

        // Counter-swinging arms with crisp sprint elbows
        p.shoulderLX = legL * armAmp + 0.12;
        p.shoulderRX = legR * armAmp + 0.12;
        p.shoulderLZ = 0.12 + norm * 0.14;
        p.shoulderRZ = -0.12 - norm * 0.14;
        p.forearmLX = -elbowBend - Math.max(0, -legL) * 0.25;
        p.forearmRX = -elbowBend - Math.max(0, -legR) * 0.25;
        break;
      }
    }

    // Subtle wind sway on head/hair indicator stored in windIntensity
    void windIntensity;
    return p;
  }

  private applyPose(p: JointPose, windIntensity: number): void {
    this.rig.pelvis.position.y = p.pelvisY;
    this.rig.pelvis.rotation.set(p.pelvisRotX, p.pelvisRotY, 0);
    this.rig.spine.rotation.set(p.spineRotX, 0, 0);
    this.rig.chest.rotation.set(p.chestRotX, p.chestRotY, 0);
    this.rig.head.rotation.set(p.headRotX, 0, 0);

    // Subtle wind flutter on hair
    this.rig.hairGroup.rotation.x = 0.04 + windIntensity * 0.08 * Math.sin(this.stateTimer * 7.5);

    this.rig.thighL.rotation.set(p.thighLX, 0, 0.03);
    this.rig.thighR.rotation.set(p.thighRX, 0, -0.03);
    this.rig.shinL.rotation.set(p.shinLX, 0, 0);
    this.rig.shinR.rotation.set(p.shinRX, 0, 0);
    this.rig.footL.rotation.set(p.footLX, 0, 0);
    this.rig.footR.rotation.set(p.footRX, 0, 0);

    this.rig.shoulderL.rotation.set(p.shoulderLX, 0, p.shoulderLZ);
    this.rig.shoulderR.rotation.set(p.shoulderRX, 0, p.shoulderRZ);
    this.rig.forearmL.rotation.set(p.forearmLX, 0, 0);
    this.rig.forearmR.rotation.set(p.forearmRX, 0, 0);
  }
}

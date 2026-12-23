import * as THREE from 'three';
import { CameraModeId, ReplayAngle } from '../types/game';
import { FINISH_LINE_X, getLaneRadius } from './TrackGeometry';

export interface CameraTargetState {
  athletePos: THREE.Vector3;
  athleteYaw: number;
  speedMs: number;
  maxSpeedMs: number;
  raceProgressPct: number;
  lane: number;
}

export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;
  private mode: CameraModeId = 'establishing';
  private replayAngle: ReplayAngle = 'broadcast_side';
  private baseFov = 58;
  private cinematicCuts = true;
  private shakeEnabled = true;

  private currentPos = new THREE.Vector3(0, 32, 85);
  private currentLook = new THREE.Vector3(0, 2, 35);
  private desiredPos = new THREE.Vector3();
  private desiredLook = new THREE.Vector3();
  private elapsed = 0;
  private autoCutTimer = 0;
  private activeRaceAngleIdx = 0;

  private readonly raceCycleAngles: CameraModeId[] = [
    'rear_follow',
    'side_tracking',
    'low_angle',
    'front_tracking',
    'crowd',
  ];

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.2, 700);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  setResize(width: number, height: number): void {
    this.camera.aspect = Math.max(0.1, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  setConfig(baseFov: number, cinematicCuts: boolean, shakeEnabled: boolean): void {
    this.baseFov = baseFov;
    this.cinematicCuts = cinematicCuts;
    this.shakeEnabled = shakeEnabled;
  }

  setMode(mode: CameraModeId): void {
    if (this.mode !== mode) {
      this.mode = mode;
      this.autoCutTimer = 0;
      this.activeRaceAngleIdx = 0;
    }
  }

  getMode(): CameraModeId {
    return this.mode;
  }

  setReplayAngle(angle: ReplayAngle): void {
    this.replayAngle = angle;
  }

  getReplayAngle(): ReplayAngle {
    return this.replayAngle;
  }

  snapTo(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.currentPos.copy(pos);
    this.currentLook.copy(look);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  update(dt: number, target: CameraTargetState, isRacing: boolean): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;

    // Automatic cinematic race camera cuts (when enabled)
    if (isRacing && this.cinematicCuts && this.mode !== 'replay' && this.mode !== 'finish_line') {
      if (target.raceProgressPct > 86) {
        this.mode = 'finish_line';
      } else {
        this.autoCutTimer += clampedDt;
        const cutDuration = this.mode === 'crowd' ? 1.5 : 3.2;
        if (this.autoCutTimer >= cutDuration) {
          this.autoCutTimer = 0;
          this.activeRaceAngleIdx = (this.activeRaceAngleIdx + 1) % this.raceCycleAngles.length;
          this.mode = this.raceCycleAngles[this.activeRaceAngleIdx];
        }
      }
    } else if (isRacing && !this.cinematicCuts && this.mode !== 'replay') {
      this.mode = 'side_tracking';
    }

    const forward = new THREE.Vector3(Math.sin(target.athleteYaw), 0, Math.cos(target.athleteYaw));
    const right = new THREE.Vector3(forward.z, 0, -forward.x); // right vector relative to athlete
    const pos = target.athletePos;
    const speedRatio = Math.min(1, target.speedMs / Math.max(1, target.maxSpeedMs));

    let effectiveMode: CameraModeId = this.mode;
    if (this.mode === 'replay') {
      if (this.replayAngle === 'broadcast_side') effectiveMode = 'side_tracking';
      else if (this.replayAngle === 'low_track') effectiveMode = 'low_angle';
      else if (this.replayAngle === 'rear_chase') effectiveMode = 'rear_follow';
      else if (this.replayAngle === 'front_dolly') effectiveMode = 'front_tracking';
      else effectiveMode = 'finish_line';
    }

    let dampSpeed = 6.5;
    let targetFov = this.baseFov + speedRatio * 10;

    switch (effectiveMode) {
      case 'establishing': {
        const orbit = this.elapsed * 0.12;
        this.desiredPos.set(
          Math.cos(orbit) * 68 - 10,
          24 + Math.sin(this.elapsed * 0.25) * 4,
          Math.sin(orbit) * 42 + 12
        );
        this.desiredLook.set(pos.x * 0.4, 2.2, pos.z * 0.5);
        dampSpeed = 2.6;
        targetFov = this.baseFov - 4;
        break;
      }

      case 'cutscene_flyover': {
        // Sweeping stadium flyover showcasing Sri Lankan flags, crowd, and track
        const sweep = Math.sin(this.elapsed * 0.45);
        this.desiredPos.set(pos.x - 18 + sweep * 14, 15.5, pos.z - 22);
        this.desiredLook.set(pos.x + 12, 3.2, pos.z + 4);
        dampSpeed = 2.4;
        targetFov = this.baseFov - 6;
        break;
      }

      case 'cutscene_hero': {
        // Dramatic low-angle hero close-up of the athlete stepping to the blocks
        this.desiredPos
          .copy(pos)
          .addScaledVector(forward, 3.6)
          .addScaledVector(right, 1.45)
          .add(new THREE.Vector3(0, 1.15, 0));
        this.desiredLook
          .copy(pos)
          .add(new THREE.Vector3(0, 1.25, 0));
        dampSpeed = 3.2;
        targetFov = 44;
        break;
      }

      case 'starting_line': {
        this.desiredPos
          .copy(pos)
          .addScaledVector(forward, -3.4)
          .addScaledVector(right, 1.35)
          .add(new THREE.Vector3(0, 1.75, 0));
        this.desiredLook
          .copy(pos)
          .addScaledVector(forward, 12.0)
          .add(new THREE.Vector3(0, 0.9, 0));
        dampSpeed = 5.0;
        targetFov = this.baseFov - 2;
        break;
      }

      case 'low_angle': {
        this.desiredPos
          .copy(pos)
          .addScaledVector(forward, 2.2)
          .addScaledVector(right, -2.1)
          .add(new THREE.Vector3(0, 0.48, 0));
        this.desiredLook
          .copy(pos)
          .addScaledVector(forward, 0.4)
          .add(new THREE.Vector3(0, 0.72, 0));
        dampSpeed = 8.5;
        targetFov = this.baseFov + 6 + speedRatio * 6;
        break;
      }

      case 'side_tracking': {
        // Broadcast rail camera inside infield looking outward toward athlete & main grandstand
        this.desiredPos
          .copy(pos)
          .addScaledVector(right, -5.8 - speedRatio * 1.4)
          .addScaledVector(forward, 1.1)
          .add(new THREE.Vector3(0, 1.85, 0));
        this.desiredLook
          .copy(pos)
          .addScaledVector(forward, 1.2)
          .add(new THREE.Vector3(0, 1.05, 0));
        dampSpeed = 7.5;
        targetFov = this.baseFov + speedRatio * 7;
        break;
      }

      case 'rear_follow': {
        this.desiredPos
          .copy(pos)
          .addScaledVector(forward, -4.4 - speedRatio * 1.2)
          .add(new THREE.Vector3(0, 2.05, 0));
        this.desiredLook
          .copy(pos)
          .addScaledVector(forward, 14.0)
          .add(new THREE.Vector3(0, 1.0, 0));
        dampSpeed = 7.0;
        targetFov = this.baseFov + speedRatio * 11;
        break;
      }

      case 'front_tracking': {
        this.desiredPos
          .copy(pos)
          .addScaledVector(forward, 5.4)
          .addScaledVector(right, 0.9)
          .add(new THREE.Vector3(0, 1.55, 0));
        this.desiredLook
          .copy(pos)
          .add(new THREE.Vector3(0, 1.15, 0));
        dampSpeed = 7.8;
        targetFov = this.baseFov - 3;
        break;
      }

      case 'crowd': {
        // Cheering grandstand cutaway watching the athlete streak past
        const standZ = getLaneRadius(8) + 12;
        this.desiredPos.set(pos.x + 8, 5.8, standZ);
        this.desiredLook.copy(pos).add(new THREE.Vector3(0, 1.0, 0));
        dampSpeed = 5.5;
        targetFov = 46;
        break;
      }

      case 'finish_line': {
        const laneZ = getLaneRadius(target.lane);
        this.desiredPos.set(FINISH_LINE_X + 5.2, 2.1, laneZ - 4.6);
        this.desiredLook.set(
          Math.min(FINISH_LINE_X + 2, pos.x + 1.5),
          1.05,
          laneZ
        );
        dampSpeed = 6.5;
        targetFov = 50;
        break;
      }

      case 'victory': {
        const ang = this.elapsed * 0.32;
        this.desiredPos.set(
          pos.x - Math.cos(ang) * 4.8,
          1.95,
          pos.z + Math.sin(ang) * 4.8
        );
        this.desiredLook.set(pos.x, 1.25, pos.z);
        dampSpeed = 3.5;
        targetFov = 52;
        break;
      }

      default:
        break;
    }

    // Ground collision prevention
    this.desiredPos.y = Math.max(0.35, this.desiredPos.y);

    const alpha = 1 - Math.exp(-dampSpeed * clampedDt);
    this.currentPos.lerp(this.desiredPos, alpha);
    this.currentLook.lerp(this.desiredLook, alpha);

    // Subtle speed-linked camera shake
    if (this.shakeEnabled && speedRatio > 0.35 && effectiveMode !== 'crowd' && effectiveMode !== 'victory') {
      const amp = (speedRatio - 0.35) * 0.035;
      this.camera.position.set(
        this.currentPos.x + Math.sin(this.elapsed * 37) * amp,
        Math.max(0.32, this.currentPos.y + Math.cos(this.elapsed * 43) * amp),
        this.currentPos.z + Math.sin(this.elapsed * 29) * amp
      );
    } else {
      this.camera.position.copy(this.currentPos);
    }

    this.camera.lookAt(this.currentLook);

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5 * clampedDt));
      this.camera.updateProjectionMatrix();
    }
  }
}

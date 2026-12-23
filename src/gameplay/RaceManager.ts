import * as THREE from 'three';
import {
  AnimationState,
  RaceDistance,
  RacePhase,
  RaceResultSummary,
  ReplayFrame,
  TrackingFrame,
} from '../types/game';
import { AudioManager } from '../audio/AudioManager';
import { CommentaryManager } from '../audio/CommentaryManager';
import { SaveManager } from '../core/SaveManager';
import { CameraManager } from '../world/CameraManager';
import { CrowdManager } from '../world/CrowdManager';
import { StadiumEnvironmentManager } from '../world/StadiumEnvironmentManager';
import { getTrackPose } from '../world/TrackGeometry';
import { AthleteEntity, RIVAL_PRESETS, RivalProfile } from './AthleteController';
import { SpeedController, SpeedTelemetry } from './SpeedController';

interface RivalRuntime {
  profile: RivalProfile;
  entity: AthleteEntity;
  distance: number;
  speedMs: number;
  finished: boolean;
  finishTime: number;
}

export interface RaceHudTelemetry {
  phase: RacePhase;
  distance: RaceDistance;
  isPractice: boolean;
  raceTimeSec: number;
  playerDistanceM: number;
  speedTelemetry: SpeedTelemetry;
  rank: number;
  totalRacers: number;
  countdownBanner: string | null;
  reactionTimeSec: number | null;
  replayProgressPct: number;
  replaySlowMo: boolean;
}

export class RaceManager {
  private scene: THREE.Scene;
  private saveManager: SaveManager;
  private audio: AudioManager;
  private commentary: CommentaryManager;
  private stadium: StadiumEnvironmentManager;
  private crowd: CrowdManager;
  private cameraManager: CameraManager;

  public readonly player: AthleteEntity;
  private rivals: RivalRuntime[] = [];
  private speedController = new SpeedController();

  private phase: RacePhase = 'IDLE_MENU';
  private distance: RaceDistance = 100;
  private isPractice = false;

  private phaseTimer = 0;
  private setHoldDuration = 1.4;
  private raceTimeSec = 0;
  private playerDistanceM = 0;
  private playerReactionTime: number | null = null;
  private playerFinished = false;
  private playerFinishTime = 0;
  private finishCoastTimer = 0;
  private scoreboardAccum = 0;

  private replayFrames: ReplayFrame[] = [];
  private replayRecordAccum = 0;
  private replayPlayTime = 0;
  private replaySlowMo = false;
  private replayTotalDuration = 0;

  private lastResult: RaceResultSummary | null = null;
  private onRaceComplete?: (result: RaceResultSummary) => void;

  constructor(
    scene: THREE.Scene,
    saveManager: SaveManager,
    audio: AudioManager,
    commentary: CommentaryManager,
    stadium: StadiumEnvironmentManager,
    crowd: CrowdManager,
    cameraManager: CameraManager,
    onRaceComplete?: (result: RaceResultSummary) => void
  ) {
    this.scene = scene;
    this.saveManager = saveManager;
    this.audio = audio;
    this.commentary = commentary;
    this.stadium = stadium;
    this.crowd = crowd;
    this.cameraManager = cameraManager;
    this.onRaceComplete = onRaceComplete;

    const profile = this.saveManager.getActiveProfile();
    this.player = new AthleteEntity(
      profile.customization,
      4,
      true,
      profile.name,
      (_foot, intensity, worldPos) => {
        this.audio.playFootstep(intensity);
        this.stadium.spawnFootstepDust(worldPos, intensity);
      }
    );
    this.scene.add(this.player.group);

    for (const rp of RIVAL_PRESETS) {
      const entity = new AthleteEntity(
        rp.customization,
        rp.lane,
        false,
        rp.name,
        (_foot, intensity, worldPos) => {
          if (intensity > 0.65) {
            this.stadium.spawnFootstepDust(worldPos, intensity * 0.6);
          }
        }
      );
      this.scene.add(entity.group);
      this.rivals.push({
        profile: rp,
        entity,
        distance: 0,
        speedMs: 0,
        finished: false,
        finishTime: 0,
      });
    }

    this.enterMenuShowcase();
  }

  public syncPlayerCustomization(): void {
    const profile = this.saveManager.getActiveProfile();
    this.player.name = profile.name;
    this.player.applyCustomization(profile.customization);
  }

  public enterMenuShowcase(): void {
    this.phase = 'IDLE_MENU';
    this.isPractice = false;
    this.distance = 100;
    this.speedController.reset();
    this.stadium.setupStartingBlocks(100);
    this.stadium.resetFinishTape();
    this.stadium.setStarterSignal(false);

    this.playerDistanceM = 0;
    const pose = getTrackPose(0, 100, 4);
    this.player.group.position.set(pose.x, 0, pose.z);
    this.player.group.rotation.y = pose.yaw;
    this.player.setAnimationState('idle');

    this.rivals.forEach((r) => {
      r.entity.group.visible = false;
    });

    this.cameraManager.setMode('establishing');
    this.crowd.setExcitement(0.28);
    this.stadium.updateScoreboard({
      headline: 'SUGATHADASA STADIUM • COLOMBO',
      timerText: 'READY',
      subline: 'WEBCAM GESTURE ATHLETICS',
      speedText: '100M / 60M / 200M',
    });
  }

  public startPractice(): void {
    this.isPractice = true;
    this.distance = 100;
    this.phase = 'PRACTICE';
    this.phaseTimer = 0;
    this.raceTimeSec = 0;
    this.playerDistanceM = 0;
    this.playerFinished = false;
    this.speedController.reset();
    this.stadium.setupStartingBlocks(100);
    this.stadium.resetFinishTape();
    this.stadium.setStarterSignal(false);

    this.rivals.forEach((r) => {
      r.entity.group.visible = false;
    });

    const pose = getTrackPose(0, 100, 4);
    this.player.group.position.set(pose.x, 0, pose.z);
    this.player.group.rotation.y = pose.yaw;
    this.player.setAnimationState('idle');

    this.cameraManager.setMode('side_tracking');
    this.crowd.setExcitement(0.32);
  }

  public startRace(distance: RaceDistance): void {
    this.isPractice = false;
    this.distance = distance;
    this.phase = 'CUTSCENE_INTRO';
    this.phaseTimer = 0;
    this.setHoldDuration = 1.15 + Math.random() * 0.75;
    this.raceTimeSec = 0;
    this.playerDistanceM = -4.2;
    this.playerReactionTime = null;
    this.playerFinished = false;
    this.playerFinishTime = 0;
    this.finishCoastTimer = 0;
    this.lastResult = null;

    this.replayFrames = [];
    this.replayRecordAccum = 0;

    this.speedController.reset();
    this.speedController.setResponseMode(this.saveManager.getSettings().speedResponse);
    this.commentary.resetRaceCooldowns();
    this.stadium.setupStartingBlocks(distance);
    this.stadium.resetFinishTape();
    this.stadium.setStarterSignal(false);

    const startPose = getTrackPose(this.playerDistanceM, distance, 4);
    this.player.group.position.set(startPose.x, 0, startPose.z);
    this.player.group.rotation.y = startPose.yaw;
    this.player.setAnimationState('idle');

    this.rivals.forEach((r) => {
      r.entity.group.visible = true;
      r.distance = 0;
      r.speedMs = 0;
      r.finished = false;
      r.finishTime = 0;
      const p = getTrackPose(0, distance, r.profile.lane);
      r.entity.group.position.set(p.x, 0, p.z);
      r.entity.group.rotation.y = p.yaw;
      r.entity.setAnimationState('idle');
    });

    this.cameraManager.setMode('cutscene_flyover');
    this.crowd.setExcitement(0.45);
    this.stadium.updateScoreboard({
      headline: `${distance}M SPRINT • SUGATHADASA STADIUM`,
      timerText: '00.00',
      subline: 'WELCOME TO COLOMBO',
      speedText: 'LANE 4',
    });
  }

  public skipIntroCutscene(): void {
    if (this.phase === 'CUTSCENE_INTRO') {
      this.phase = 'WALK_IN';
      this.phaseTimer = 0;
      this.playerDistanceM = -2.2;
      this.player.setAnimationState('starting_walk');
      this.cameraManager.setMode('starting_line');
    }
  }

  public startReplay(): void {
    if (this.replayFrames.length < 2) return;
    this.phase = 'REPLAY';
    this.replayPlayTime = 0;
    this.replaySlowMo = false;
    this.replayTotalDuration = this.replayFrames[this.replayFrames.length - 1].time;
    this.cameraManager.setMode('replay');
    this.stadium.resetFinishTape();
  }

  public toggleReplaySlowMo(): boolean {
    this.replaySlowMo = !this.replaySlowMo;
    return this.replaySlowMo;
  }

  public getReplaySlowMo(): boolean {
    return this.replaySlowMo;
  }

  public hasReplay(): boolean {
    return this.replayFrames.length > 5;
  }

  public getLastResult(): RaceResultSummary | null {
    return this.lastResult;
  }

  public update(
    dt: number,
    tracking: TrackingFrame,
    windIntensity: number
  ): RaceHudTelemetry {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.phaseTimer += clampedDt;
    let countdownBanner: string | null = null;

    if (this.phase === 'IDLE_MENU') {
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.audio.setAmbienceState(0.22, windIntensity, 0.35);
    } else if (this.phase === 'PRACTICE') {
      this.speedController.setResponseMode(this.saveManager.getSettings().speedResponse);
      const tel = this.speedController.update(
        clampedDt,
        tracking.gestureLevel,
        tracking.gestureConfidence,
        true,
        false,
        tracking.fingerCount
      );
      this.playerDistanceM += tel.currentSpeedMs * clampedDt;
      if (this.playerDistanceM >= 112) {
        // Loop cleanly back to start for continuous practice
        this.playerDistanceM = 0;
      }
      const pose = getTrackPose(this.playerDistanceM, 100, 4);
      this.player.group.position.set(pose.x, 0, pose.z);
      this.player.group.rotation.y = pose.yaw;
      this.player.anim.update(clampedDt, tel.currentSpeedMs, windIntensity);

      const exc = 0.25 + (tel.currentSpeedMs / this.speedController.absoluteMaxSpeedMs) * 0.55;
      this.crowd.setExcitement(exc);
      this.audio.setAmbienceState(exc, windIntensity, 0.45);
      this.updateScoreboardThrottled(clampedDt, tel.currentSpeedMs, 'PRACTICE SESSION');
    } else if (this.phase === 'CUTSCENE_INTRO') {
      const t = Math.min(1, this.phaseTimer / 3.2);
      if (this.phaseTimer > 1.5) {
        this.cameraManager.setMode('cutscene_hero');
      }
      this.playerDistanceM = THREE.MathUtils.lerp(-4.2, -2.2, t);
      const pose = getTrackPose(this.playerDistanceM, this.distance, 4);
      this.player.group.position.set(pose.x, 0, pose.z);
      this.player.group.rotation.y = pose.yaw;
      this.player.setAnimationState('starting_walk');
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.crowd.setExcitement(0.45);
      this.audio.setAmbienceState(0.45, windIntensity, 0.72);

      if (this.phaseTimer >= 3.2) {
        this.phase = 'WALK_IN';
        this.phaseTimer = 0;
        this.cameraManager.setMode('starting_line');
        this.rivals.forEach((r) => r.entity.setAnimationState('starting_set'));
      }
    } else if (this.phase === 'WALK_IN') {
      countdownBanner = 'APPROACHING STARTING BLOCKS';
      const t = Math.min(1, this.phaseTimer / 1.45);
      this.playerDistanceM = THREE.MathUtils.lerp(-2.2, 0, t);
      const pose = getTrackPose(this.playerDistanceM, this.distance, 4);
      this.player.group.position.set(pose.x, 0, pose.z);
      this.player.group.rotation.y = pose.yaw;
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.audio.setAmbienceState(0.32, windIntensity, 0.3);

      if (this.phaseTimer >= 1.45) {
        this.phase = 'ON_MARKS';
        this.phaseTimer = 0;
        this.playerDistanceM = 0;
        this.player.setAnimationState('starting_set');
        this.audio.playCountdownTone(520, 0.16);
        this.commentary.trigger('race_countdown', true);
      }
    } else if (this.phase === 'ON_MARKS') {
      countdownBanner = 'ON YOUR MARKS';
      const pose = getTrackPose(0, this.distance, 4);
      this.player.group.position.set(pose.x, 0, pose.z);
      this.player.group.rotation.y = pose.yaw;
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.audio.setAmbienceState(0.4, windIntensity, 0.22);

      if (this.phaseTimer >= 1.55) {
        this.phase = 'SET';
        this.phaseTimer = 0;
        this.player.setAnimationState('ready');
        this.rivals.forEach((r) => r.entity.setAnimationState('ready'));
        this.stadium.setStarterSignal(true);
        this.audio.playCountdownTone(740, 0.2);
      }
    } else if (this.phase === 'SET') {
      countdownBanner = 'SET... HOLD STILL!';
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.audio.setAmbienceState(0.55, windIntensity, 0.15);

      // False-start detection: player activates Running/Sprint gesture (>= Level 3) before gun
      if (tracking.detected && tracking.gestureLevel >= 3) {
        this.phase = 'FALSE_START';
        this.phaseTimer = 0;
        this.stadium.setStarterSignal(false);
        this.audio.playFalseStartBuzzer();
        this.player.setAnimationState('idle');
      } else if (this.phaseTimer >= this.setHoldDuration) {
        this.phase = 'RACING';
        this.phaseTimer = 0;
        this.raceTimeSec = 0;
        this.audio.playStarterGun();
        this.commentary.trigger('race_start', true);
        this.player.setAnimationState('starting_sprint');
        this.rivals.forEach((r) => r.entity.setAnimationState('starting_sprint'));
        this.cameraManager.setMode('rear_follow');
      }
    } else if (this.phase === 'FALSE_START') {
      countdownBanner = 'FALSE START! KEEP FINGERS CLOSED UNTIL THE GUN!';
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.audio.setAmbienceState(0.25, windIntensity, 0.2);

      if (this.phaseTimer >= 2.2) {
        this.startRace(this.distance);
      }
    } else if (this.phase === 'RACING') {
      this.raceTimeSec += clampedDt;
      if (this.raceTimeSec < 0.75) {
        countdownBanner = 'GO!';
      }

      // Record reaction time on first non-resting gesture
      if (this.playerReactionTime === null && tracking.gestureLevel >= 2) {
        this.playerReactionTime = Math.max(0.11, this.raceTimeSec);
        this.speedController.applyReactionBonus(this.playerReactionTime);
      }

      const canMove = !this.playerFinished;
      const tel = this.speedController.update(
        clampedDt,
        tracking.gestureLevel,
        tracking.gestureConfidence,
        true,
        !canMove,
        tracking.fingerCount
      );

      if (!this.playerFinished) {
        const prevDist = this.playerDistanceM;
        this.playerDistanceM += tel.currentSpeedMs * clampedDt;

        // Real-time race commentary milestones
        const ratio = this.playerDistanceM / this.distance;
        if (this.playerDistanceM > 12 && this.playerDistanceM < 22 && tel.currentSpeedMs > 4.0) {
          this.commentary.trigger('initial_acceleration');
        } else if (tracking.gestureLevel === 5 && tel.speedPct >= 86) {
          this.commentary.trigger('maximum_sprint');
        } else if (ratio >= 0.86) {
          this.commentary.trigger('approaching_finish');
        } else if (ratio >= 0.72) {
          this.commentary.trigger('final_stretch');
        } else if (ratio >= 0.48 && ratio <= 0.56) {
          this.commentary.trigger('mid_race_progress');
        } else if (tel.speedPct >= 62) {
          this.commentary.trigger('increased_speed');
        }

        if (this.playerDistanceM >= this.distance) {
          // Interpolate exact crossing time
          const overshoot = this.playerDistanceM - this.distance;
          const stepDist = Math.max(0.001, this.playerDistanceM - prevDist);
          const fractionBack = overshoot / stepDist;
          this.playerFinishTime = Math.max(0.1, this.raceTimeSec - fractionBack * clampedDt);
          this.playerFinished = true;
          this.finishCoastTimer = 0;
          this.stadium.breakFinishTape();
          this.commentary.trigger('finish_crossing', true);
        }
      } else {
        this.finishCoastTimer += clampedDt;
        this.playerDistanceM += tel.currentSpeedMs * clampedDt;
      }

      const pPose = getTrackPose(this.playerDistanceM, this.distance, 4);
      this.player.group.position.set(pPose.x, 0, pPose.z);
      this.player.group.rotation.y = pPose.yaw;
      this.player.anim.update(clampedDt, tel.currentSpeedMs, windIntensity);

      // Update AI Rivals
      this.updateRivals(clampedDt, windIntensity);

      // Record replay frame
      this.replayRecordAccum += clampedDt;
      if (this.replayRecordAccum >= 1 / 45) {
        this.replayRecordAccum = 0;
        this.recordReplaySnapshot();
      }

      // Crowd & Audio swell dynamically with sprint speed and finish proximity
      const progressRatio = Math.min(1, this.playerDistanceM / this.distance);
      const speedRatio = tel.currentSpeedMs / this.speedController.absoluteMaxSpeedMs;
      const excitement = Math.min(1, 0.35 + speedRatio * 0.35 + progressRatio * 0.35);
      this.crowd.setExcitement(excitement);
      this.audio.setAmbienceState(excitement, windIntensity, 0.65 + progressRatio * 0.35);

      this.updateScoreboardThrottled(clampedDt, tel.currentSpeedMs, `${this.distance}M LIVE`);

      // Transition to FINISHED shortly after crossing finish line
      if (this.playerFinished && this.finishCoastTimer >= 1.15) {
        this.completeRace(tel);
      }
    } else if (this.phase === 'CUTSCENE_FINISH') {
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.crowd.setExcitement(0.95);
      this.audio.setAmbienceState(0.9, windIntensity, 0.85);
      if (this.phaseTimer >= 2.4) {
        this.phase = 'FINISHED';
        if (this.onRaceComplete && this.lastResult) {
          this.onRaceComplete(this.lastResult);
        }
      }
    } else if (this.phase === 'FINISHED') {
      this.player.anim.update(clampedDt, 0, windIntensity);
      this.rivals.forEach((r) => r.entity.anim.update(clampedDt, 0, windIntensity));
      this.crowd.setExcitement(0.85);
      this.audio.setAmbienceState(0.82, windIntensity, 0.6);
    } else if (this.phase === 'REPLAY') {
      this.updateReplay(clampedDt, windIntensity);
    }

    const pos = this.player.group.position.clone();
    const speedTel = this.speedController.getTelemetry();
    const currentRank = this.computeCurrentRank();

    this.cameraManager.update(
      clampedDt,
      {
        athletePos: pos,
        athleteYaw: this.player.group.rotation.y,
        speedMs: speedTel.currentSpeedMs,
        maxSpeedMs: this.speedController.absoluteMaxSpeedMs,
        raceProgressPct: (this.playerDistanceM / this.distance) * 100,
        lane: 4,
      },
      this.phase === 'RACING' || this.phase === 'PRACTICE'
    );

    return {
      phase: this.phase,
      distance: this.distance,
      isPractice: this.isPractice,
      raceTimeSec: this.playerFinished ? this.playerFinishTime : this.raceTimeSec,
      playerDistanceM: Math.min(this.distance, Math.max(0, this.playerDistanceM)),
      speedTelemetry: speedTel,
      rank: currentRank,
      totalRacers: 1 + this.rivals.length,
      countdownBanner,
      reactionTimeSec: this.playerReactionTime,
      replayProgressPct:
        this.replayTotalDuration > 0
          ? Math.min(100, (this.replayPlayTime / this.replayTotalDuration) * 100)
          : 0,
      replaySlowMo: this.replaySlowMo,
    };
  }

  private updateRivals(dt: number, windIntensity: number): void {
    const diff = this.saveManager.getSettings().difficulty;
    const diffScale = diff === 'casual' ? 0.86 : diff === 'pro' ? 1.07 : 1.0;

    for (const r of this.rivals) {
      if (this.raceTimeSec >= r.profile.reactionTimeSec) {
        if (!r.finished) {
          // Slight natural fatigue/surge over race
          const progress = r.distance / this.distance;
          const surge = 1 + Math.sin(progress * Math.PI) * 0.04;
          const targetSpeed = r.profile.baseTopSpeedMs * surge * diffScale;
          r.speedMs = Math.min(targetSpeed, r.speedMs + (targetSpeed - r.speedMs) * 2.8 * dt + 2.8 * r.profile.accelFactor * dt);
          const prev = r.distance;
          r.distance += r.speedMs * dt;
          if (r.distance >= this.distance) {
            const frac = (r.distance - this.distance) / Math.max(0.001, r.distance - prev);
            r.finishTime = this.raceTimeSec - frac * dt;
            r.finished = true;
            this.stadium.breakFinishTape();
          }
        } else {
          r.speedMs = Math.max(0, r.speedMs - 3.2 * dt);
          r.distance += r.speedMs * dt;
        }
      }

      const pose = getTrackPose(r.distance, this.distance, r.profile.lane);
      r.entity.group.position.set(pose.x, 0, pose.z);
      r.entity.group.rotation.y = pose.yaw;
      r.entity.anim.update(dt, r.speedMs, windIntensity);
    }
  }

  private computeCurrentRank(): number {
    if (this.isPractice) return 1;
    let rank = 1;
    for (const r of this.rivals) {
      if (this.playerFinished && r.finished) {
        if (r.finishTime < this.playerFinishTime) rank++;
      } else if (r.distance > this.playerDistanceM) {
        rank++;
      }
    }
    return rank;
  }

  private recordReplaySnapshot(): void {
    const athletes: ReplayFrame['athletes'] = [
      {
        lane: 4,
        distance: this.playerDistanceM,
        speedMs: this.speedController.getTelemetry().currentSpeedMs,
        animPhase: this.player.anim.getPhase(),
        animState: this.player.anim.getState(),
      },
      ...this.rivals.map((r) => ({
        lane: r.profile.lane,
        distance: r.distance,
        speedMs: r.speedMs,
        animPhase: r.entity.anim.getPhase(),
        animState: r.entity.anim.getState(),
      })),
    ];

    this.replayFrames.push({
      time: this.raceTimeSec,
      athletes,
    });
  }

  private updateReplay(dt: number, windIntensity: number): void {
    if (this.replayFrames.length < 2) return;
    const scale = this.replaySlowMo ? 0.38 : 1.0;
    this.replayPlayTime += dt * scale;
    if (this.replayPlayTime > this.replayTotalDuration) {
      this.replayPlayTime = 0;
      this.stadium.resetFinishTape();
    }

    // Binary/linear search for bracketing frames
    let idx = 0;
    while (
      idx < this.replayFrames.length - 2 &&
      this.replayFrames[idx + 1].time < this.replayPlayTime
    ) {
      idx++;
    }
    const f0 = this.replayFrames[idx];
    const f1 = this.replayFrames[idx + 1];
    const span = Math.max(0.0001, f1.time - f0.time);
    const alpha = THREE.MathUtils.clamp((this.replayPlayTime - f0.time) / span, 0, 1);

    const applyAthlete = (
      entity: AthleteEntity,
      a0: ReplayFrame['athletes'][number],
      a1: ReplayFrame['athletes'][number]
    ) => {
      const dist = THREE.MathUtils.lerp(a0.distance, a1.distance, alpha);
      const spd = THREE.MathUtils.lerp(a0.speedMs, a1.speedMs, alpha);
      const pose = getTrackPose(dist, this.distance, a0.lane);
      entity.group.position.set(pose.x, 0, pose.z);
      entity.group.rotation.y = pose.yaw;
      entity.anim.setState(a0.animState as AnimationState);
      entity.anim.setPhaseDirect(THREE.MathUtils.lerp(a0.animPhase, a1.animPhase, alpha));
      entity.anim.update(dt * scale, spd, windIntensity, true);

      if (entity.isPlayer) {
        this.playerDistanceM = dist;
        if (dist >= this.distance) {
          this.stadium.breakFinishTape();
        }
      }
    };

    applyAthlete(this.player, f0.athletes[0], f1.athletes[0]);
    this.rivals.forEach((r, i) => {
      if (f0.athletes[i + 1] && f1.athletes[i + 1]) {
        applyAthlete(r.entity, f0.athletes[i + 1], f1.athletes[i + 1]);
      }
    });

    this.stadium.updateScoreboard({
      headline: `OFFICIAL REPLAY • ${this.distance}M`,
      timerText: this.replayPlayTime.toFixed(2),
      subline: this.replaySlowMo ? 'SLOW MOTION 0.38X' : 'BROADCAST SPEED',
      speedText: `${(THREE.MathUtils.lerp(f0.athletes[0].speedMs, f1.athletes[0].speedMs, alpha) * 3.6).toFixed(1)} KM/H`,
    });
  }

  private completeRace(tel: SpeedTelemetry): void {
    this.phase = 'CUTSCENE_FINISH';
    this.phaseTimer = 0;
    this.stadium.setStarterSignal(false);

    // Ensure all rivals have final projected times if not finished yet
    for (const r of this.rivals) {
      if (!r.finished) {
        const rem = Math.max(0, this.distance - r.distance);
        r.finishTime = this.raceTimeSec + rem / Math.max(6, r.speedMs || r.profile.baseTopSpeedMs);
        r.finished = true;
      }
      r.entity.setAnimationState('breathing_recovery');
    }

    const rank = this.computeCurrentRank();
    const avgSpeedMs = this.distance / Math.max(0.1, this.playerFinishTime);
    const reactionTime = this.playerReactionTime ?? 0.35;

    let rating: 'S' | 'A' | 'B' | 'C' = 'C';
    if (rank === 1 && avgSpeedMs >= 9.6) rating = 'S';
    else if (rank <= 2 && avgSpeedMs >= 8.5) rating = 'A';
    else if (rank <= 4 && avgSpeedMs >= 6.8) rating = 'B';

    this.player.setAnimationState(rank === 1 ? 'victory_pose' : rank <= 3 ? 'finish_celebration' : 'defeat_reaction');
    this.cameraManager.setMode('victory');
    this.audio.playFinishFanfare(rank === 1);

    const saved = this.saveManager.recordRaceResult({
      distance: this.distance,
      finishTime: this.playerFinishTime,
      reactionTime,
      maxSpeedMs: tel.maxSpeedReachedMs,
      avgSpeedMs,
      rank,
      totalRacers: 1 + this.rivals.length,
      rating,
      weather: this.saveManager.getSettings().weatherPreset,
      hitMaxSprint: tel.hitMaxSprint,
    });

    this.stadium.updateScoreboard({
      headline: `OFFICIAL RESULT • ${this.distance}M`,
      timerText: this.playerFinishTime.toFixed(2),
      subline: `#${rank} ${this.player.name.toUpperCase()}`,
      speedText: `MAX ${(tel.maxSpeedReachedMs * 3.6).toFixed(1)} KM/H`,
    });

    this.lastResult = {
      distance: this.distance,
      finishTime: this.playerFinishTime,
      reactionTime,
      maxSpeedMs: tel.maxSpeedReachedMs,
      avgSpeedMs,
      rank,
      totalRacers: 1 + this.rivals.length,
      rating,
      xpEarned: saved.xpEarned,
      leveledUpFrom: saved.newLevel > saved.oldLevel ? saved.oldLevel : undefined,
      leveledUpTo: saved.newLevel > saved.oldLevel ? saved.newLevel : undefined,
      isPersonalBest: saved.isPersonalBest,
      previousBest: saved.previousBest,
      newlyUnlockedAchievements: saved.newlyUnlocked,
      weather: this.saveManager.getSettings().weatherPreset,
    };
  }

  private updateScoreboardThrottled(dt: number, speedMs: number, subline: string): void {
    this.scoreboardAccum += dt;
    if (this.scoreboardAccum < 0.1) return;
    this.scoreboardAccum = 0;

    this.stadium.updateScoreboard({
      headline: `${this.distance}M SPRINT • SUGATHADASA`,
      timerText: this.raceTimeSec.toFixed(2),
      subline,
      speedText: `${(speedMs * 3.6).toFixed(1)} KM/H`,
    });
  }
}

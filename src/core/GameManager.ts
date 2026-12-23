import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { ActiveCommentaryCaption, CommentaryManager } from '../audio/CommentaryManager';
import { RaceHudTelemetry, RaceManager } from '../gameplay/RaceManager';
import {
  GameScreen,
  GameSettings,
  GraphicsQuality,
  RaceDistance,
  RaceResultSummary,
  ReplayAngle,
  TrackingFrame,
} from '../types/game';
import { GestureCalibrationManager } from '../vision/GestureCalibrationManager';
import { GestureRecognitionManager } from '../vision/GestureRecognitionManager';
import { HandTrackingManager } from '../vision/HandTrackingManager';
import { WebcamManager } from '../vision/WebcamManager';
import { CameraManager } from '../world/CameraManager';
import { CrowdManager } from '../world/CrowdManager';
import { StadiumEnvironmentManager } from '../world/StadiumEnvironmentManager';
import { WeatherManager } from '../world/WeatherManager';
import { FeedbackManager } from './FeedbackManager';
import { SaveManager } from './SaveManager';

export interface LiveFrameBroadcast {
  screen: GameScreen;
  fps: number;
  tracking: TrackingFrame;
  raceHud: RaceHudTelemetry;
  calibrationState: ReturnType<GestureCalibrationManager['getState']>;
  cameraActive: boolean;
  commentaryCaption: ActiveCommentaryCaption | null;
}

export class GameManager {
  public readonly saveManager: SaveManager;
  public readonly feedbackManager: FeedbackManager;
  public readonly webcamManager: WebcamManager;
  public readonly handTrackingManager: HandTrackingManager;
  public readonly gestureManager: GestureRecognitionManager;
  public readonly calibrationManager: GestureCalibrationManager;
  public readonly audioManager: AudioManager;
  public readonly commentaryManager: CommentaryManager;

  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly weatherManager: WeatherManager;
  public readonly crowdManager: CrowdManager;
  public readonly stadiumManager: StadiumEnvironmentManager;
  public readonly cameraManager: CameraManager;
  public readonly raceManager: RaceManager;

  private screen: GameScreen = 'MENU';
  private selectedRaceDistance: RaceDistance = 100;
  private previewCanvas: HTMLCanvasElement | null = null;
  private rafId: number | null = null;
  private lastTimeMs = performance.now();

  private fpsCounterFrames = 0;
  private fpsCounterStart = performance.now();
  private currentFps = 60;

  private screenListeners = new Set<(screen: GameScreen) => void>();
  private frameListeners = new Set<(info: LiveFrameBroadcast) => void>();

  constructor(canvas: HTMLCanvasElement) {
    this.saveManager = new SaveManager();
    this.feedbackManager = new FeedbackManager();
    const settings = this.saveManager.getSettings();

    this.webcamManager = new WebcamManager();
    this.handTrackingManager = new HandTrackingManager();
    this.gestureManager = new GestureRecognitionManager();
    this.calibrationManager = new GestureCalibrationManager();
    this.audioManager = new AudioManager(settings);
    this.commentaryManager = new CommentaryManager(settings);

    const activeProfile = this.saveManager.getActiveProfile();
    this.gestureManager.setTuning(settings.gestureSmoothing, settings.gestureSensitivity);
    this.gestureManager.setCalibration(activeProfile.calibration);

    // Start in Onboarding for first-time players
    this.screen = activeProfile.onboardingCompleted ? 'MENU' : 'ONBOARDING';

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.scene = new THREE.Scene();
    this.weatherManager = new WeatherManager(this.scene, this.renderer);
    this.crowdManager = new CrowdManager(this.scene);
    this.stadiumManager = new StadiumEnvironmentManager(this.scene, this.weatherManager);
    this.cameraManager = new CameraManager(window.innerWidth / Math.max(1, window.innerHeight));

    this.raceManager = new RaceManager(
      this.scene,
      this.saveManager,
      this.audioManager,
      this.commentaryManager,
      this.stadiumManager,
      this.crowdManager,
      this.cameraManager,
      (result) => this.handleRaceFinished(result)
    );

    this.applySettings(settings);

    window.addEventListener('resize', () => this.handleResize());
    window.addEventListener('pointerdown', () => this.audioManager.unlock(), { once: true });

    this.startLoop();
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.cameraManager.setResize(w, h);
  }

  public subscribeScreen(cb: (screen: GameScreen) => void): () => void {
    this.screenListeners.add(cb);
    cb(this.screen);
    return () => this.screenListeners.delete(cb);
  }

  public subscribeFrame(cb: (info: LiveFrameBroadcast) => void): () => void {
    this.frameListeners.add(cb);
    return () => this.frameListeners.delete(cb);
  }

  public setPreviewCanvas(canvas: HTMLCanvasElement | null): void {
    this.previewCanvas = canvas;
  }

  public getScreen(): GameScreen {
    return this.screen;
  }

  public setScreen(next: GameScreen): void {
    this.audioManager.unlock();
    this.screen = next;
    if (next === 'MENU') {
      this.calibrationManager.cancel();
      this.raceManager.enterMenuShowcase();
    } else if (next === 'CALIBRATION' || next === 'GESTURE_TRAINING') {
      this.commentaryManager.trigger('camera_calibration');
    }
    this.screenListeners.forEach((cb) => cb(this.screen));
  }

  public getSelectedRaceDistance(): RaceDistance {
    return this.selectedRaceDistance;
  }

  public setSelectedRaceDistance(dist: RaceDistance): void {
    this.selectedRaceDistance = dist;
  }

  public async enableWebcamAndTracking(): Promise<boolean> {
    this.audioManager.unlock();
    const camOk = await this.webcamManager.startCamera();
    if (!camOk) return false;
    await this.handTrackingManager.initialize();
    return true;
  }

  public disableWebcam(): void {
    this.webcamManager.stopCamera(true);
  }

  public startPracticeMode(): void {
    this.audioManager.unlock();
    this.raceManager.startPractice();
    this.setScreen('IN_RACE');
  }

  public startOfficialRace(distance?: RaceDistance): void {
    this.audioManager.unlock();
    const dist = distance ?? this.selectedRaceDistance;
    this.selectedRaceDistance = dist;
    this.raceManager.startRace(dist);
    this.setScreen('IN_RACE');
  }

  public startCalibration(targetScreen: 'CALIBRATION' | 'GESTURE_TRAINING' = 'CALIBRATION'): void {
    this.audioManager.unlock();
    this.calibrationManager.start();
    this.setScreen(targetScreen);
  }

  public startReplay(): void {
    if (!this.raceManager.hasReplay()) return;
    this.raceManager.startReplay();
    this.setScreen('REPLAY');
  }

  public setReplayAngle(angle: ReplayAngle): void {
    this.cameraManager.setReplayAngle(angle);
  }

  public toggleReplaySlowMo(): boolean {
    return this.raceManager.toggleReplaySlowMo();
  }

  public resetAllSettings(): GameSettings {
    const next = this.saveManager.resetAllSettings();
    this.applySettings(next);
    return next;
  }

  public resetPlayerProgress(): void {
    this.saveManager.resetPlayerProgress();
    this.feedbackManager.clearAll();
    this.raceManager.syncPlayerCustomization();
  }

  public repeatOnboarding(): void {
    this.saveManager.markRepeatOnboarding();
    this.setScreen('ONBOARDING');
  }

  private handleRaceFinished(_result: RaceResultSummary): void {
    this.setScreen('RESULTS');
  }

  public updateSettings(patch: Partial<GameSettings>): GameSettings {
    const next = this.saveManager.updateSettings(patch);
    this.applySettings(next);
    return next;
  }

  private applySettings(s: GameSettings): void {
    this.applyQuality(s.graphicsQuality);
    this.weatherManager.applyPreset(s.weatherPreset);
    this.gestureManager.setTuning(s.gestureSmoothing, s.gestureSensitivity);
    this.cameraManager.setConfig(
      s.fovBase,
      s.reducedMotion ? false : s.cinematicCameraCuts,
      s.reducedMotion ? false : s.cameraShake
    );
    this.audioManager.applySettings(s);
    this.commentaryManager.updateSettings(s);

    const rootEl = document.getElementById('game-root');
    if (rootEl) {
      rootEl.classList.toggle('reduced-motion', s.reducedMotion);
      rootEl.classList.toggle('high-contrast', s.highContrast);
    }
  }

  private applyQuality(q: GraphicsQuality): void {
    const dprCap = q === 'ultra' ? 2.0 : q === 'high' ? 1.5 : q === 'medium' ? 1.2 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = q !== 'low';
    this.weatherManager.applyQuality(q);
    this.crowdManager.applyQuality(q);
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      this.rafId = requestAnimationFrame(tick);

      const dt = Math.min(0.08, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
      this.lastTimeMs = nowMs;

      this.fpsCounterFrames += 1;
      if (nowMs - this.fpsCounterStart >= 500) {
        this.currentFps = Math.round(
          (this.fpsCounterFrames * 1000) / (nowMs - this.fpsCounterStart)
        );
        this.fpsCounterFrames = 0;
        this.fpsCounterStart = nowMs;
      }

      const settings = this.saveManager.getSettings();
      const camActive = this.webcamManager.isActive();
      const videoEl = camActive ? this.webcamManager.getVideoElement() : null;

      this.gestureManager.evaluateLighting(videoEl, nowMs, camActive);

      let rawHand = null;
      if (camActive && this.handTrackingManager.getStatus() === 'ready') {
        rawHand = this.handTrackingManager.detect(
          this.webcamManager.getVideoElement(),
          nowMs,
          settings.handPreference,
          settings.cameraPreviewMirror
        );
      }

      const tracking = this.gestureManager.process(rawHand, nowMs);

      if (this.calibrationManager.isActive()) {
        const calState = this.calibrationManager.update(tracking, nowMs);
        if (calState.completed && calState.profile) {
          this.gestureManager.setCalibration(calState.profile);
          this.saveManager.updateActiveProfile((p) => {
            p.calibration = calState.profile ?? undefined;
          });
        }
      }

      if (this.previewCanvas) {
        this.gestureManager.drawPreview(
          this.previewCanvas,
          videoEl,
          tracking,
          settings.cameraPreviewMirror,
          camActive
        );
      }

      const weatherState = this.weatherManager.update(dt);
      this.crowdManager.update(dt, weatherState.windSpeed);
      this.stadiumManager.update(dt, weatherState);
      const raceHud = this.raceManager.update(dt, tracking, weatherState.windSpeed);

      this.renderer.render(this.scene, this.cameraManager.camera);

      const payload: LiveFrameBroadcast = {
        screen: this.screen,
        fps: this.currentFps,
        tracking,
        raceHud,
        calibrationState: this.calibrationManager.getState(),
        cameraActive: camActive,
        commentaryCaption: this.commentaryManager.getActiveCaption(nowMs),
      };
      this.frameListeners.forEach((cb) => cb(payload));
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.commentaryManager.stopSpeech();
    this.webcamManager.destroy();
    this.handTrackingManager.destroy();
    this.audioManager.destroy();
    this.renderer.dispose();
  }
}

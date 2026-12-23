import { GameManager, LiveFrameBroadcast } from '../core/GameManager';
import { ProgressionManager } from '../core/ProgressionManager';
import { AVATAR_PRESETS } from '../core/SaveManager';
import { ICONS } from './icons';
import {
  ACHIEVEMENTS,
  AgeBracket,
  AthleteCustomization,
  AvatarPresetId,
  GESTURE_LEVELS,
  GameScreen,
  GraphicsQuality,
  HandPreference,
  LanguageMode,
  PLAYER_LEVELS,
  PlayerFeedbackEntry,
  RaceDifficulty,
  RaceDistance,
  ReplayAngle,
  SpeedResponseMode,
  WeatherPreset,
} from '../types/game';
import { CALIBRATION_STEPS } from '../vision/GestureCalibrationManager';

const WEATHER_LABELS: Record<WeatherPreset, string> = {
  sunny_afternoon: 'Sunny Colombo Afternoon',
  warm_morning: 'Warm Morning',
  cloudy: 'Cloudy Stadium',
  evening_lights: 'Evening Stadium Lights',
};

const LANGUAGE_LABELS: Record<LanguageMode, string> = {
  en: 'English',
  si: 'සිංහල (Sinhala)',
  'si-en': 'Sinhala + English',
};

const SKIN_TONES = ['#603922', '#7a4b30', '#8d5b3e', '#9d6b47', '#b7825a', '#d4a37d'];
const KIT_COLORS = ['#8e1538', '#286b46', '#b83c38', '#d97706', '#1e293b', '#0284c7'];
const ACCENT_COLORS = ['#e5b847', '#f7f3e8', '#34a867', '#ffffff', '#171719'];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatOrdinal(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export class UIManager {
  private root: HTMLElement;
  private game: GameManager;
  private currentScreen: GameScreen = 'MENU';
  private leaderboardFilter: RaceDistance | 'all' = 100;
  private lastCalCompletedState = false;

  // Onboarding state (1..10)
  private onboardingStep = 1;
  private obName = '';
  private obNameError = '';
  private obAgeBracket: AgeBracket = '18_24';
  private obAvatar: AvatarPresetId = 'male_sprinter';
  private obLanguage: LanguageMode = 'si-en';

  // Settings tab & Reset dialogs
  private settingsTab: 'general' | 'camera' | 'gameplay' | 'player' | 'privacy' = 'general';
  private confirmModal: null | 'reset_settings' | 'reset_progress_1' | 'reset_progress_2' = null;

  // Feedback form state
  private feedbackSubmitted = false;
  private feedbackSentiment: PlayerFeedbackEntry['sentiment'] = 'amazing';
  private feedbackImprove: Set<string> = new Set();

  // In-race clean pause menu
  private racePausedMenuOpen = false;

  constructor(root: HTMLElement, game: GameManager) {
    this.root = root;
    this.game = game;
    this.obName = this.game.saveManager.getActiveProfile().name;
    this.obLanguage = this.game.saveManager.getSettings().language;

    this.game.subscribeScreen((screen) => {
      this.currentScreen = screen;
      this.racePausedMenuOpen = false;
      if (screen === 'ONBOARDING') {
        this.onboardingStep = 1;
        this.obNameError = '';
      }
      if (screen === 'RESULTS') {
        this.feedbackSubmitted = false;
        this.feedbackImprove.clear();
      }
      this.render();
    });

    this.game.webcamManager.subscribe(() => {
      if (
        this.currentScreen === 'CAMERA_SETUP' ||
        this.currentScreen === 'MENU' ||
        this.currentScreen === 'GESTURE_TRAINING' ||
        (this.currentScreen === 'ONBOARDING' && (this.onboardingStep === 7 || this.onboardingStep === 8))
      ) {
        this.render();
      }
    });

    this.game.handTrackingManager.subscribe(() => {
      if (
        this.currentScreen === 'CAMERA_SETUP' ||
        this.currentScreen === 'GESTURE_TRAINING' ||
        (this.currentScreen === 'ONBOARDING' && this.onboardingStep === 7)
      ) {
        this.render();
      }
    });

    this.game.subscribeFrame((frame) => {
      this.updateLiveFrame(frame);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.confirmModal) {
          this.confirmModal = null;
          this.render();
        } else if (
          this.currentScreen !== 'MENU' &&
          this.currentScreen !== 'IN_RACE' &&
          this.currentScreen !== 'ONBOARDING' &&
          this.currentScreen !== 'REPLAY'
        ) {
          this.game.setScreen('MENU');
        }
      }
    });
  }

  private render(): void {
    this.game.setPreviewCanvas(null);

    switch (this.currentScreen) {
      case 'ONBOARDING':
        this.renderOnboarding();
        break;
      case 'MENU':
        this.renderMenu();
        break;
      case 'RACE_SETUP':
        this.renderRaceSetup();
        break;
      case 'CAMERA_SETUP':
        this.renderCameraSetup();
        break;
      case 'CALIBRATION':
        this.renderCalibration();
        break;
      case 'GESTURE_TRAINING':
        this.renderGestureTraining();
        break;
      case 'ATHLETE_PROFILE':
        this.renderAthleteProfile();
        break;
      case 'LEADERBOARD':
        this.renderLeaderboard();
        break;
      case 'SETTINGS':
        this.renderSettings();
        break;
      case 'ABOUT':
        this.renderAbout();
        break;
      case 'IN_RACE':
        this.renderRaceHud();
        break;
      case 'RESULTS':
        this.renderResults();
        break;
      case 'REPLAY':
        this.renderReplayHud();
        break;
    }
  }

  private bindCommonActions(): void {
    this.root.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.dataset.action;
        if (act === 'go-menu') this.game.setScreen('MENU');
        else if (act === 'go-camera') this.game.setScreen('CAMERA_SETUP');
        else if (act === 'go-profile') this.game.setScreen('ATHLETE_PROFILE');
        else if (act === 'go-race-setup') this.game.setScreen('RACE_SETUP');
        else if (act === 'go-practice') this.game.startPracticeMode();
        else if (act === 'go-training') this.game.setScreen('GESTURE_TRAINING');
        else if (act === 'go-leaderboard') this.game.setScreen('LEADERBOARD');
        else if (act === 'go-calibration') this.game.setScreen('CAMERA_SETUP');
        else if (act === 'go-settings') this.game.setScreen('SETTINGS');
        else if (act === 'go-about') this.game.setScreen('ABOUT');
        else if (act === 'toggle-mute') {
          const cur = this.game.saveManager.getSettings();
          this.game.updateSettings({ muted: !cur.muted });
          this.render();
        } else if (act === 'cycle-lang') {
          const langs: LanguageMode[] = ['si-en', 'si', 'en'];
          const cur = this.game.saveManager.getSettings().language;
          const next = langs[(langs.indexOf(cur) + 1) % langs.length];
          this.game.updateSettings({ language: next });
          this.render();
        } else if (act === 'cycle-weather') {
          const order: WeatherPreset[] = [
            'sunny_afternoon',
            'warm_morning',
            'cloudy',
            'evening_lights',
          ];
          const cur = this.game.saveManager.getSettings().weatherPreset;
          const next = order[(order.indexOf(cur) + 1) % order.length];
          this.game.updateSettings({ weatherPreset: next });
          this.render();
        }
      });
    });
  }

  private renderOnboarding(): void {
    const step = this.onboardingStep;
    const camState = this.game.webcamManager.getState();
    const trackerStatus = this.game.handTrackingManager.getStatus();
    const devices = this.game.webcamManager.getAvailableDevices();

    let bodyHtml = '';
    let nextLabel = 'Continue →';
    let showSkip = step < 10;

    if (step === 1) {
      bodyHtml = `
        <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
          <div style="display:flex;align-items:center;gap:14px;">
            <img src="./assets/yaka-logo-full.png" alt="YAKA RUN Mascot Logo" style="width:170px;height:auto;" />
            <img src="./assets/sri-lanka-flag.png" alt="Sri Lanka National Flag" style="height:44px;width:auto;border-radius:5px;border:1px solid var(--border-gold);box-shadow:0 4px 14px rgba(0,0,0,0.5);" />
          </div>
          <div class="brand-eyebrow">SUGATHADASA STADIUM • COLOMBO, SRI LANKA</div>
          <h2 class="modal-title" style="font-size:28px;">AYUBOWAN! WELCOME TO YAKA RUN</h2>
          <p style="font-size:15px;color:var(--color-cream);max-width:460px;">
            Ready to make Sugathadasa Stadium yours? Meet <strong>Yaka</strong>, your energetic sprint guide!
          </p>
          <p class="sinhala-text" style="font-size:14px;color:var(--color-gold);">
            ආයුබෝවන්! සුගතදාස ක්‍රීඩාංගණයේ ඔබේ වේගය පෙන්වන්න සූදානම්ද?
          </p>
        </div>
      `;
    } else if (step === 2) {
      bodyHtml = `
        <div style="display:flex;gap:16px;align-items:center;">
          <img src="./assets/yaka-mascot.png" alt="Yaka Mascot" class="yaka-mascot-inline" />
          <div>
            <h2 class="modal-title">What should we call you?</h2>
            <p class="modal-subtitle">Your display name appears on the Sugathadasa scoreboard and leaderboard.</p>
          </div>
        </div>
        <div>
          <label class="field-label" for="ob-name-input">Athlete Display Name</label>
          <input type="text" id="ob-name-input" value="${escapeHtml(this.obName)}" maxlength="24" placeholder="Enter your sprinter name..." />
          ${this.obNameError ? `<div class="error-banner" style="margin-top:8px;">${escapeHtml(this.obNameError)}</div>` : ''}
        </div>
      `;
    } else if (step === 3) {
      bodyHtml = `
        <div>
          <h2 class="modal-title">Select Your Age Range</h2>
          <p class="modal-subtitle">We only collect a broad bracket locally for age-appropriate settings—your age is never shown on your profile.</p>
        </div>
        <div class="choice-cards" style="grid-template-columns:repeat(2,1fr);">
          ${(
            [
              { id: 'under_13', label: 'Under 13', sub: 'Junior Athlete (Guardian Recommended)' },
              { id: '13_17', label: '13 – 17', sub: 'School / Youth Division' },
              { id: '18_24', label: '18 – 24', sub: 'University / Open Division' },
              { id: '25_34', label: '25 – 34', sub: 'Senior Track' },
              { id: '35_plus', label: '35+', sub: 'Masters Division' },
            ] as Array<{ id: AgeBracket; label: string; sub: string }>
          )
            .map(
              (a) => `
            <button type="button" class="choice-card ${this.obAgeBracket === a.id ? 'active' : ''}" data-ob-age="${a.id}">
              <strong>${a.label}</strong>
              <span>${a.sub}</span>
            </button>`
            )
            .join('')}
        </div>
      `;
    } else if (step === 4) {
      bodyHtml = `
        <div>
          <h2 class="modal-title">Choose Your Athlete Avatar</h2>
          <p class="modal-subtitle">Select your 3D Sugathadasa Stadium sprinter style (customizable anytime).</p>
        </div>
        <div class="two-col">
          ${(Object.keys(AVATAR_PRESETS) as AvatarPresetId[])
            .map((id) => {
              const p = AVATAR_PRESETS[id];
              return `
                <button type="button" class="choice-card ${this.obAvatar === id ? 'active' : ''}" data-ob-avatar="${id}" style="text-align:left;padding:16px;">
                  <strong>${p.label}</strong>
                  <span>Kit: ${p.cust.primaryColor} • ${p.cust.hairStyle?.replace('_', ' ')}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (step === 5) {
      bodyHtml = `
        <div>
          <h2 class="modal-title">Preferred Commentary & Language</h2>
          <p class="modal-subtitle">Choose how the Sugathadasa Stadium announcer cheers you on.</p>
        </div>
        <div class="three-col">
          ${(
            [
              { id: 'si-en', label: 'Sinhala + English', sub: 'Authentic Sri Lankan mix' },
              { id: 'si', label: 'සිංහල (Sinhala)', sub: 'Sinhala commentary & captions' },
              { id: 'en', label: 'English', sub: 'English broadcast calls' },
            ] as Array<{ id: LanguageMode; label: string; sub: string }>
          )
            .map(
              (l) => `
            <button type="button" class="choice-card ${this.obLanguage === l.id ? 'active' : ''}" data-ob-lang="${l.id}">
              <strong class="sinhala-text">${l.label}</strong>
              <span>${l.sub}</span>
            </button>`
            )
            .join('')}
        </div>
      `;
    } else if (step === 6) {
      bodyHtml = `
        <div style="display:flex;gap:16px;align-items:center;">
          <img src="./assets/yaka-mascot.png" alt="Yaka Mascot" class="yaka-mascot-inline" />
          <div>
            <h2 class="modal-title">Camera-Powered Running</h2>
            <p class="modal-subtitle">Your webcam detects your hand gestures to control your athlete's speed.</p>
          </div>
        </div>
        <div class="privacy-banner" style="display:flex;gap:10px;align-items:flex-start;">
          <span style="color:#34a867;flex-shrink:0;">${ICONS.lock}</span>
          <div><strong>Local Privacy Guarantee:</strong> Camera access is only used to count raised fingers in real time via MediaPipe on your device. Video frames are never recorded, stored, or uploaded.</div>
        </div>
        <div class="gesture-legend-row">
          <div class="gesture-chip"><strong>✊ 0</strong>Idle</div>
          <div class="gesture-chip"><strong>☝️ 1</strong>Slow</div>
          <div class="gesture-chip"><strong>✌️ 2</strong>Walk</div>
          <div class="gesture-chip"><strong>🤟 3</strong>Run</div>
          <div class="gesture-chip"><strong>🖐️ 4–5</strong>Sprint</div>
        </div>
      `;
    } else if (step === 7) {
      bodyHtml = `
        <div>
          <h2 class="modal-title">Enable Webcam Permission</h2>
          <p class="modal-subtitle">Allow browser camera access so Yaka can see your hand.</p>
        </div>
        ${camState.errorMessage ? `<div class="error-banner">${escapeHtml(camState.errorMessage)}</div>` : ''}
        <div class="two-col">
          <div class="preview-canvas-wrap">
            <canvas id="ob-preview-canvas" width="360" height="270"></canvas>
          </div>
          <div class="panel-box">
            <div><strong>Status:</strong> ${camState.status.toUpperCase()} • Tracker: ${trackerStatus.toUpperCase()}</div>
            ${
              devices.length > 0
                ? `<select id="ob-cam-device">
                    ${devices.map((d, i) => `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label || `Camera ${i + 1}`)}</option>`).join('')}
                   </select>`
                : ''
            }
            <button type="button" class="btn gold" id="ob-btn-cam">
              ${camState.status === 'active' ? '✅ Camera Ready (Re-select)' : '📷 Allow Webcam Access'}
            </button>
            <p style="font-size:12px;color:var(--color-muted);">
              No webcam connected right now? You can continue and enable a camera later from Settings.
            </p>
          </div>
        </div>
      `;
    } else if (step === 8) {
      bodyHtml = `
        <div>
          <h2 class="modal-title">Hand Gesture Check</h2>
          <p class="modal-subtitle">Try closing your hand (0), raising 1–3 fingers, then opening all 5 fingers!</p>
        </div>
        <div class="two-col">
          <div class="preview-canvas-wrap">
            <canvas id="ob-preview-canvas" width="360" height="270"></canvas>
          </div>
          <div class="panel-box">
            <div id="ob-live-gesture" style="font-size:20px;font-weight:800;color:var(--color-gold);">
              ${camState.status === 'active' ? 'Show hand to camera...' : 'Camera currently off'}
            </div>
            <div id="ob-live-conf" style="font-size:13px;color:var(--color-muted);">Confidence: 0%</div>
            <button type="button" class="btn emerald" id="ob-run-full-cal" ${camState.status === 'active' ? '' : 'disabled'}>
              🎯 Launch Guided 7-Step Calibration
            </button>
          </div>
        </div>
      `;
    } else if (step === 9) {
      bodyHtml = `
        <div style="display:flex;gap:16px;align-items:center;">
          <img src="./assets/yaka-mascot.png" alt="Yaka Mascot" class="yaka-mascot-inline" />
          <div>
            <h2 class="modal-title">First Practice Run</h2>
            <p class="modal-subtitle">Test acceleration, deceleration, and max sprint on the Sugathadasa track before your first official race.</p>
          </div>
        </div>
        <div class="panel-box">
          <p style="font-size:13px;color:var(--color-cream);">
            Tip: Keep a closed fist (0 fingers) at the starting line, then spread all 5 fingers after the starter gun fires!
          </p>
          <button type="button" class="btn gold" id="ob-launch-practice">🏃 Try Practice Track Now</button>
        </div>
      `;
    } else if (step === 10) {
      nextLabel = '🏟️ Enter Sugathadasa Stadium';
      showSkip = false;
      bodyHtml = `
        <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
          <img src="./assets/yaka-mascot.png" alt="Yaka Mascot" style="width:128px;height:auto;" />
          <h2 class="modal-title" style="font-size:28px;">AYUBOWAN, ${escapeHtml(this.obName.toUpperCase())}!</h2>
          <div class="tier-badge" style="background:linear-gradient(135deg,#7c2d12,#c2410c);border:1px solid #fb923c;padding:6px 14px;font-size:12px;">
            🥉 LEVEL 1 ROOKIE • STARTER BADGE UNLOCKED
          </div>
          <p style="font-size:14px;color:var(--color-cream);max-width:460px;">
            You are registered for Sugathadasa Stadium, Colombo. Step onto Lane 4 and chase the stadium record!
          </p>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Yaka Run Onboarding">
        <div class="card-modal narrow">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px;">
              <img src="./assets/yaka-favicon.png" alt="Yaka" style="width:32px;height:32px;border-radius:6px;" />
              <div>
                <div style="font-size:11px;font-weight:800;color:var(--color-gold);letter-spacing:0.1em;">
                  ONBOARDING STEP ${step} OF 10
                </div>
                <div class="progress-track" style="width:180px;height:6px;margin-top:4px;">
                  <div class="progress-fill" style="width:${step * 10}%"></div>
                </div>
              </div>
            </div>
            ${showSkip ? `<button class="btn sm" id="ob-skip">Skip Setup</button>` : ''}
          </div>

          ${bodyHtml}

          <div style="display:flex;justify-content:space-between;gap:12px;margin-top:6px;">
            <button class="btn" id="ob-prev" ${step === 1 ? 'disabled' : ''}>← Back</button>
            <button class="btn gold lg" id="ob-next">${nextLabel}</button>
          </div>
        </div>
      </div>
    `;

    const obCanvas = this.root.querySelector<HTMLCanvasElement>('#ob-preview-canvas');
    if (obCanvas) this.game.setPreviewCanvas(obCanvas);

    this.root.querySelector('#ob-prev')?.addEventListener('click', () => {
      if (this.onboardingStep > 1) {
        this.onboardingStep -= 1;
        this.renderOnboarding();
      }
    });

    this.root.querySelector('#ob-skip')?.addEventListener('click', () => {
      this.game.saveManager.completeOnboarding({
        name: this.obName || 'Colombo Sprinter',
        ageBracket: this.obAgeBracket,
        avatarId: this.obAvatar,
        language: this.obLanguage,
      });
      this.game.raceManager.syncPlayerCustomization();
      this.game.setScreen('MENU');
    });

    this.root.querySelector('#ob-next')?.addEventListener('click', () => {
      if (this.onboardingStep === 2) {
        const val = (this.root.querySelector<HTMLInputElement>('#ob-name-input')?.value ?? '').trim();
        if (val.length < 2) {
          this.obNameError = 'Please enter at least 2 characters for your sprinter name.';
          this.renderOnboarding();
          return;
        }
        this.obName = val;
        this.obNameError = '';
      }

      if (this.onboardingStep < 10) {
        this.onboardingStep += 1;
        this.renderOnboarding();
      } else {
        this.game.saveManager.completeOnboarding({
          name: this.obName,
          ageBracket: this.obAgeBracket,
          avatarId: this.obAvatar,
          language: this.obLanguage,
        });
        this.game.raceManager.syncPlayerCustomization();
        this.game.setScreen('MENU');
      }
    });

    this.root.querySelectorAll<HTMLElement>('[data-ob-age]').forEach((b) => {
      b.addEventListener('click', () => {
        this.obAgeBracket = b.dataset.obAge as AgeBracket;
        this.renderOnboarding();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-ob-avatar]').forEach((b) => {
      b.addEventListener('click', () => {
        this.obAvatar = b.dataset.obAvatar as AvatarPresetId;
        this.renderOnboarding();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-ob-lang]').forEach((b) => {
      b.addEventListener('click', () => {
        this.obLanguage = b.dataset.obLang as LanguageMode;
        this.game.updateSettings({ language: this.obLanguage });
        this.renderOnboarding();
      });
    });

    this.root.querySelector('#ob-btn-cam')?.addEventListener('click', async () => {
      const devId = this.root.querySelector<HTMLSelectElement>('#ob-cam-device')?.value;
      await this.game.webcamManager.startCamera(devId);
      await this.game.handTrackingManager.initialize();
      this.renderOnboarding();
    });

    this.root.querySelector('#ob-run-full-cal')?.addEventListener('click', () => {
      this.game.saveManager.completeOnboarding({
        name: this.obName,
        ageBracket: this.obAgeBracket,
        avatarId: this.obAvatar,
        language: this.obLanguage,
      });
      this.game.startCalibration('CALIBRATION');
    });

    this.root.querySelector('#ob-launch-practice')?.addEventListener('click', () => {
      this.game.saveManager.completeOnboarding({
        name: this.obName,
        ageBracket: this.obAgeBracket,
        avatarId: this.obAvatar,
        language: this.obLanguage,
      });
      this.game.raceManager.syncPlayerCustomization();
      this.game.startPracticeMode();
    });
  }

  private renderMenu(): void {
    const profile = this.game.saveManager.getActiveProfile();
    const camState = this.game.webcamManager.getState();
    const settings = this.game.saveManager.getSettings();
    const prog = ProgressionManager.getLevelProgressPct(profile.xp);
    const badgeVis = ProgressionManager.getBadgeVisual(profile.equippedBadgeTier);
    const pb100 = profile.bestTimes[100] ? `${profile.bestTimes[100].toFixed(2)}s` : 'No Record';
    const lastRaceTxt = profile.lastRace
      ? `${profile.lastRace.distance}m in ${profile.lastRace.timeSeconds.toFixed(2)}s (${formatOrdinal(profile.lastRace.rank)})`
      : 'No races yet';

    const dotClass =
      camState.status === 'active'
        ? 'green'
        : camState.status === 'requesting' || camState.status === 'idle'
          ? 'amber'
          : 'red';
    const camShort = camState.status === 'active' ? 'Cam On' : 'Cam Setup';

    this.root.innerHTML = `
      <main class="menu-layout">
        <section class="menu-panel interactive" aria-label="Yaka Run Sports Dashboard">
          <div class="brand-lockup reveal-1">
            <img src="./assets/yaka-logo-full.png" alt="YAKA RUN" class="brand-logo-img" />
            <div>
              <div class="brand-kicker">
                <img src="./assets/sri-lanka-flag.png" alt="Sri Lanka Flag" class="sl-flag-badge" />
                <span>Sugathadasa Stadium • Colombo</span>
              </div>
              <h1 class="brand-title">SUGATHADASA <span>SPRINT</span></h1>
              <p class="brand-tagline">Your Hands. Your Speed. Your Victory.</p>
            </div>
          </div>

          <div class="mobile-notice">
            Desktop Recommended: YAKA RUN's webcam hand tracking is built for desktop and laptop webcams.
          </div>

          <div class="identity-card reveal-2">
            <div class="identity-top">
              <div>
                <div style="font-size:15px;font-weight:800;color:var(--color-cream);display:flex;align-items:center;gap:6px;">
                  ${profile.hasCrown ? `<span style="color:var(--color-gold);">${ICONS.crown}</span>` : ''}
                  <span>${escapeHtml(profile.name)}</span>
                </div>
                <div style="font-size:11px;color:var(--color-gold);font-weight:700;">
                  ${escapeHtml(profile.equippedTitle)} • Level ${prog.current.level} (${prog.current.title})
                </div>
              </div>
              <span class="tier-badge" style="background:${badgeVis.bg};border:1px solid ${badgeVis.border};color:${badgeVis.text};">
                ${profile.hasCrown ? ICONS.crown : ''} ${badgeVis.label}
              </span>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--color-muted);margin-bottom:4px;">
                <span>XP ${profile.xp}${prog.next ? ` / ${prog.next.minXp}` : ' MAX'}</span>
                <span>100M Best: <strong style="color:var(--color-cream);">${pb100}</strong></span>
              </div>
              <div class="progress-track" style="height:6px;">
                <div class="progress-fill" style="width:${prog.pct.toFixed(1)}%"></div>
              </div>
            </div>
            <div style="font-size:11px;color:var(--color-muted);display:flex;justify-content:space-between;">
              <span>Last: ${escapeHtml(lastRaceTxt)}</span>
              <span>Wins: ${profile.wins}/${profile.totalRaces}</span>
            </div>
          </div>

          <div class="mode-grid reveal-3">
            <button class="menu-btn primary" data-action="go-race-setup">
              <div style="display:flex;align-items:center;gap:12px;">
                <span class="btn-icon">${ICONS.play}</span>
                <div>
                  <span>Start 100M Sprint</span>
                  <span class="sub">Main Stadium Event • 60M / 100M / 200M</span>
                </div>
              </div>
              <span style="color:var(--color-gold);">${ICONS.bolt}</span>
            </button>

            <button class="menu-btn" data-action="go-practice">
              <span class="btn-icon">${ICONS.bolt}</span>
              <div>
                <span>Practice Track</span>
                <span class="sub">Free Run Loop</span>
              </div>
            </button>

            <button class="menu-btn" data-action="go-training">
              <span class="btn-icon">${ICONS.hand}</span>
              <div>
                <span>Gesture Lab</span>
                <span class="sub">Hand Calibration</span>
              </div>
            </button>

            <button class="menu-btn" data-action="go-profile">
              <span class="btn-icon">${ICONS.medal}</span>
              <div>
                <span>Athlete Card</span>
                <span class="sub">Levels & Badges</span>
              </div>
            </button>

            <button class="menu-btn" data-action="go-leaderboard">
              <span class="btn-icon">${ICONS.trophy}</span>
              <div>
                <span>Leaderboard</span>
                <span class="sub">Stadium Records</span>
              </div>
            </button>
          </div>

          <div class="gesture-legend-strip reveal-4" aria-label="Finger Speed Tiers">
            <div class="gesture-chip" style="color:${GESTURE_LEVELS[1].color}"><strong>0 Fingers</strong>Idle</div>
            <div class="gesture-chip" style="color:${GESTURE_LEVELS[2].color}"><strong>1–2</strong>Walk</div>
            <div class="gesture-chip" style="color:${GESTURE_LEVELS[3].color}"><strong>3</strong>Run</div>
            <div class="gesture-chip" style="color:${GESTURE_LEVELS[4].color}"><strong>4</strong>Fast</div>
            <div class="gesture-chip" style="color:${GESTURE_LEVELS[5].color}"><strong>5 Palm</strong>Max</div>
          </div>

          <div class="utility-dock reveal-4">
            <button class="dock-btn" data-action="go-camera" aria-label="Webcam Setup">
              <span class="dot ${dotClass}"></span>
              <span>${camShort}</span>
            </button>
            <button class="dock-btn" data-action="cycle-weather" aria-label="Change Weather">
              ${ICONS.sun}
              <span>${settings.weatherPreset === 'evening_lights' ? 'Night' : settings.weatherPreset === 'cloudy' ? 'Cloudy' : settings.weatherPreset === 'warm_morning' ? 'Morning' : 'Day'}</span>
            </button>
            <button class="dock-btn" data-action="toggle-mute" aria-label="Toggle Audio">
              ${settings.muted ? ICONS.volumeOff : ICONS.volumeOn}
              <span>${settings.muted ? 'Muted' : 'Sound'}</span>
            </button>
            <button class="dock-btn" data-action="go-settings" aria-label="Settings">
              ${ICONS.settings}
              <span>Settings</span>
            </button>
            <button class="dock-btn" data-action="go-about" aria-label="About">
              ${ICONS.info}
              <span>About</span>
            </button>
          </div>
        </section>
      </main>
    `;
    this.bindCommonActions();
  }

  private renderRaceSetup(): void {
    const camActive = this.game.webcamManager.isActive();
    const dist = this.game.getSelectedRaceDistance();
    const settings = this.game.saveManager.getSettings();

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Race Setup">
        <div class="card-modal narrow">
          <div class="modal-header">
            <div>
              <div class="modal-title">SUGATHADASA RACE SETUP</div>
              <div class="modal-subtitle">Select distance, weather, and rivals</div>
            </div>
            <button class="btn" data-action="go-menu">✕ Close</button>
          </div>

          <div>
            <span class="field-label">Race Distance</span>
            <div class="choice-cards">
              ${([60, 100, 200] as RaceDistance[])
                .map(
                  (d) => `
                <button type="button" class="choice-card ${dist === d ? 'active' : ''}" data-dist="${d}">
                  <strong>${d}M</strong>
                  <span>${d === 60 ? 'Quick Dash' : d === 100 ? 'Main Event' : 'Bend + Straight'}</span>
                </button>`
                )
                .join('')}
            </div>
          </div>

          <div class="two-col">
            <div>
              <span class="field-label">Colombo Weather</span>
              <select id="setup-weather">
                ${(Object.keys(WEATHER_LABELS) as WeatherPreset[])
                  .map(
                    (w) =>
                      `<option value="${w}" ${settings.weatherPreset === w ? 'selected' : ''}>${WEATHER_LABELS[w]}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div>
              <span class="field-label">Commentary Language</span>
              <select id="setup-lang">
                ${(Object.keys(LANGUAGE_LABELS) as LanguageMode[])
                  .map(
                    (l) =>
                      `<option value="${l}" ${settings.language === l ? 'selected' : ''}>${LANGUAGE_LABELS[l]}</option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>

          ${
            !camActive
              ? `<div class="privacy-banner">
                   <strong>Webcam Notice:</strong> Enable your webcam to sprint with hand gestures (100% local processing).
                 </div>`
              : `<div class="privacy-banner">
                   <strong>✅ Webcam Active:</strong> Keep fingers closed (✊) until the starter gun fires!
                 </div>`
          }

          <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
            <button class="btn" data-action="go-camera">Camera & Calibration</button>
            ${
              camActive
                ? `<button class="btn gold lg" id="btn-launch-race">${ICONS.play} Start ${dist}M Sprint</button>`
                : `<button class="btn gold lg" id="btn-enable-and-race">${ICONS.camera} Enable Webcam & Start ${dist}M</button>
                   <button class="btn" id="btn-launch-race">Continue Without Camera</button>`
            }
          </div>
        </div>
      </div>
    `;

    this.bindCommonActions();

    this.root.querySelectorAll<HTMLElement>('[data-dist]').forEach((card) => {
      card.addEventListener('click', () => {
        this.game.setSelectedRaceDistance(Number(card.dataset.dist) as RaceDistance);
        this.renderRaceSetup();
      });
    });

    this.root.querySelector<HTMLSelectElement>('#setup-weather')?.addEventListener('change', (e) => {
      this.game.updateSettings({
        weatherPreset: (e.target as HTMLSelectElement).value as WeatherPreset,
      });
    });

    this.root.querySelector<HTMLSelectElement>('#setup-lang')?.addEventListener('change', (e) => {
      this.game.updateSettings({
        language: (e.target as HTMLSelectElement).value as LanguageMode,
      });
    });

    this.root.querySelector('#btn-launch-race')?.addEventListener('click', () => {
      this.game.startOfficialRace();
    });

    this.root.querySelector('#btn-enable-and-race')?.addEventListener('click', async () => {
      const ok = await this.game.enableWebcamAndTracking();
      if (ok) this.game.startOfficialRace();
      else this.game.setScreen('CAMERA_SETUP');
    });
  }

  private renderCameraSetup(): void {
    const camState = this.game.webcamManager.getState();
    const trackerStatus = this.game.handTrackingManager.getStatus();
    const trackerErr = this.game.handTrackingManager.getErrorMessage();
    const settings = this.game.saveManager.getSettings();
    const devices = this.game.webcamManager.getAvailableDevices();
    const cal = this.game.saveManager.getActiveProfile().calibration;

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Webcam and Calibration Setup">
        <div class="card-modal">
          <div class="modal-header">
            <div>
              <div class="modal-title">WEBCAM & GESTURE CALIBRATION</div>
              <div class="modal-subtitle">Real-time local MediaPipe Hand Landmarker</div>
            </div>
            <button class="btn" data-action="go-menu">← Dashboard</button>
          </div>

          <div class="privacy-banner" style="display:flex;gap:10px;align-items:center;">
            <span style="color:#34a867;flex-shrink:0;">${ICONS.lock}</span>
            <div><strong>Privacy Guarantee:</strong> Camera frames are processed locally inside your browser. Video is never recorded, saved, or uploaded.</div>
          </div>

          ${camState.errorMessage ? `<div class="error-banner">${escapeHtml(camState.errorMessage)}</div>` : ''}
          ${trackerErr ? `<div class="error-banner">${escapeHtml(trackerErr)}</div>` : ''}
          <div id="setup-tracking-alert" class="warning-banner" style="display:none;"></div>

          <div class="two-col">
            <div class="panel-box">
              <div class="preview-canvas-wrap">
                <canvas id="setup-preview-canvas" width="420" height="315"></canvas>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                ${
                  camState.status === 'active'
                    ? `<button class="btn crimson" id="btn-cam-off">Turn Camera Off</button>`
                    : `<button class="btn emerald" id="btn-cam-on">${
                        camState.status === 'requesting' ? 'Starting Camera...' : 'Enable Webcam'
                      }</button>`
                }
                <button class="btn gold" id="btn-start-cal" ${
                  camState.status === 'active' && trackerStatus === 'ready' ? '' : 'disabled'
                }>
                  ${ICONS.target} Start Calibration
                </button>
              </div>
            </div>

            <div class="panel-box">
              <div>
                <span class="field-label">Camera & Tracker Status</span>
                <div style="font-size:13px;font-weight:700;">
                  ${camState.status === 'active' ? `🟢 Active (${escapeHtml(camState.deviceLabel)})` : `⚪ ${camState.status.toUpperCase()}`}
                  • Tracker: ${trackerStatus.toUpperCase()}
                </div>
              </div>

              ${
                devices.length > 0
                  ? `<div>
                      <span class="field-label">Select Camera Device</span>
                      <select id="cam-device-select">
                        ${devices
                          .map(
                            (d, i) =>
                              `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label || `Camera ${i + 1}`)}</option>`
                          )
                          .join('')}
                      </select>
                    </div>`
                  : ''
              }

              <div>
                <span class="field-label">Preferred Hand</span>
                <select id="cam-hand-pref">
                  <option value="auto" ${settings.handPreference === 'auto' ? 'selected' : ''}>Auto (Left or Right)</option>
                  <option value="right" ${settings.handPreference === 'right' ? 'selected' : ''}>Right Hand</option>
                  <option value="left" ${settings.handPreference === 'left' ? 'selected' : ''}>Left Hand</option>
                </select>
              </div>

              <div class="two-col">
                <div>
                  <span class="field-label">Detected Gesture</span>
                  <div id="setup-gesture-label" style="font-size:16px;font-weight:800;color:var(--color-gold);">—</div>
                </div>
                <div>
                  <span class="field-label">Confidence</span>
                  <div id="setup-confidence-label" style="font-size:16px;font-weight:800;">0%</div>
                </div>
              </div>

              ${
                cal
                  ? `<div style="font-size:12px;color:#34a867;">
                      ✅ Calibration Reliability: <strong>${Math.round(cal.overallReliability * 100)}%</strong>
                    </div>`
                  : `<div style="font-size:12px;color:var(--color-muted);">
                      Run the 7-step calibration to adapt thresholds to your hand & lighting.
                    </div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindCommonActions();
    const canvas = this.root.querySelector<HTMLCanvasElement>('#setup-preview-canvas');
    if (canvas) this.game.setPreviewCanvas(canvas);

    this.root.querySelector('#btn-cam-on')?.addEventListener('click', async () => {
      const sel = this.root.querySelector<HTMLSelectElement>('#cam-device-select')?.value;
      await this.game.webcamManager.startCamera(sel);
      await this.game.handTrackingManager.initialize();
      this.render();
    });

    this.root.querySelector('#btn-cam-off')?.addEventListener('click', () => {
      this.game.disableWebcam();
      this.render();
    });

    this.root.querySelector('#btn-start-cal')?.addEventListener('click', () => {
      this.lastCalCompletedState = false;
      this.game.startCalibration();
    });

    this.root.querySelector<HTMLSelectElement>('#cam-hand-pref')?.addEventListener('change', (e) => {
      this.game.updateSettings({
        handPreference: (e.target as HTMLSelectElement).value as HandPreference,
      });
    });
  }

  private renderGestureTraining(): void {
    const camActive = this.game.webcamManager.isActive();
    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Gesture Training">
        <div class="card-modal">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="./assets/yaka-mascot.png" alt="Yaka Guide" style="width:44px;height:auto;" />
              <div>
                <div class="modal-title">GESTURE TRAINING ARENA</div>
                <div class="modal-subtitle">Practice finger-to-speed transitions before stepping onto the track</div>
              </div>
            </div>
            <button class="btn" data-action="go-menu">← Dashboard</button>
          </div>

          <div class="two-col">
            <div class="panel-box">
              <div class="preview-canvas-wrap">
                <canvas id="train-preview-canvas" width="420" height="315"></canvas>
              </div>
              <div style="display:flex;gap:10px;">
                ${
                  camActive
                    ? `<button class="btn crimson" id="train-cam-off">Turn Camera Off</button>`
                    : `<button class="btn gold" id="train-cam-on">📷 Enable Webcam</button>`
                }
                <button class="btn" data-action="go-camera">Full Calibration</button>
              </div>
            </div>

            <div class="panel-box">
              <div id="train-alert" class="warning-banner" style="display:none;"></div>
              <div style="font-size:13px;color:var(--color-muted);">LIVE SPEED OUTPUT</div>
              <div id="train-speed-pct" style="font-family:var(--font-display);font-size:40px;font-weight:800;color:var(--color-gold);">0%</div>
              <div class="progress-track">
                <div class="progress-fill" id="train-speed-bar" style="width:0%"></div>
              </div>
              <div style="display:grid;gap:6px;margin-top:6px;">
                <div class="gesture-chip" style="text-align:left;padding:8px 12px;">✊ <strong>0 Fingers:</strong> Idle / Stop (0%)</div>
                <div class="gesture-chip" style="text-align:left;padding:8px 12px;">☝️ <strong>1 Finger:</strong> Very Slow Movement (18%)</div>
                <div class="gesture-chip" style="text-align:left;padding:8px 12px;">✌️ <strong>2 Fingers:</strong> Walking Pace (32%)</div>
                <div class="gesture-chip" style="text-align:left;padding:8px 12px;">🤟 <strong>3 Fingers:</strong> Running Pace (54%)</div>
                <div class="gesture-chip" style="text-align:left;padding:8px 12px;">🖖 <strong>4 Fingers:</strong> Fast Sprint (78%)</div>
                <div class="gesture-chip" style="text-align:left;padding:8px 12px;">🖐️ <strong>5 Fingers:</strong> Maximum Sprint (100%)</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindCommonActions();
    const canvas = this.root.querySelector<HTMLCanvasElement>('#train-preview-canvas');
    if (canvas) this.game.setPreviewCanvas(canvas);

    this.root.querySelector('#train-cam-on')?.addEventListener('click', async () => {
      await this.game.enableWebcamAndTracking();
      this.renderGestureTraining();
    });
    this.root.querySelector('#train-cam-off')?.addEventListener('click', () => {
      this.game.disableWebcam();
      this.renderGestureTraining();
    });
  }

  private renderCalibration(): void {
    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Guided Calibration">
        <div class="card-modal">
          <div class="modal-header">
            <div>
              <div class="modal-title">GUIDED GESTURE CALIBRATION</div>
              <div class="modal-subtitle">7 quick steps to calibrate YAKA RUN to your hand & lighting</div>
            </div>
            <button class="btn" id="btn-cal-cancel">Cancel</button>
          </div>

          <div class="two-col">
            <div class="panel-box">
              <div class="preview-canvas-wrap">
                <canvas id="cal-preview-canvas" width="420" height="315"></canvas>
              </div>
            </div>

            <div class="panel-box" id="cal-status-panel">
              <div style="font-size:12px;font-weight:800;color:var(--color-gold);" id="cal-step-count">STEP 1 OF ${CALIBRATION_STEPS.length}</div>
              <div style="font-size:22px;font-weight:800;" id="cal-step-title">Show Your Hand</div>
              <div style="font-size:14px;color:var(--color-cream);" id="cal-step-instr">Hold your preferred hand clearly in front of the webcam.</div>

              <div class="progress-track">
                <div class="progress-fill" id="cal-step-bar" style="width:0%"></div>
              </div>

              <div id="cal-match-badge" class="status-pill" style="align-self:flex-start;">
                Waiting for matching gesture...
              </div>

              <div id="cal-results-list" style="display:flex;flex-direction:column;gap:6px;margin-top:6px;"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = this.root.querySelector<HTMLCanvasElement>('#cal-preview-canvas');
    if (canvas) this.game.setPreviewCanvas(canvas);

    this.root.querySelector('#btn-cal-cancel')?.addEventListener('click', () => {
      this.game.calibrationManager.cancel();
      this.game.setScreen('CAMERA_SETUP');
    });
  }

  private renderAthleteProfile(): void {
    const profiles = this.game.saveManager.getProfiles();
    const active = this.game.saveManager.getActiveProfile();
    const c = active.customization;
    const prog = ProgressionManager.getLevelProgressPct(active.xp);
    const badgeVis = ProgressionManager.getBadgeVisual(active.equippedBadgeTier);

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Athlete Profile">
        <div class="card-modal">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="./assets/yaka-mascot.png" alt="Yaka" style="width:46px;height:auto;" />
              <div>
                <div class="modal-title">${active.hasCrown ? '👑 ' : ''}${escapeHtml(active.name)} — ATHLETE CARD</div>
                <div class="modal-subtitle">Level ${prog.current.level} ${prog.current.title} • ${escapeHtml(active.equippedTitle)}</div>
              </div>
            </div>
            <button class="btn" data-action="go-menu">← Save & Back</button>
          </div>

          <div class="two-col">
            <div class="panel-box">
              <span class="field-label">Profile Switcher</span>
              <div style="display:flex;gap:8px;">
                <select id="profile-select">
                  ${profiles
                    .map(
                      (p) =>
                        `<option value="${escapeHtml(p.id)}" ${p.id === active.id ? 'selected' : ''}>${escapeHtml(p.name)} (Lv.${p.level})</option>`
                    )
                    .join('')}
                </select>
                ${profiles.length > 1 ? `<button class="btn crimson sm" id="btn-del-profile">Delete</button>` : ''}
              </div>

              <div style="display:flex;gap:8px;">
                <input type="text" id="new-profile-name" placeholder="New sprinter name..." maxlength="24" />
                <button class="btn gold" id="btn-add-profile">+ Add</button>
              </div>

              <div class="two-col">
                <div>
                  <span class="field-label">Equipped Title</span>
                  <select id="cust-title">
                    ${active.unlockedTitles
                      .map(
                        (t) =>
                          `<option value="${escapeHtml(t)}" ${active.equippedTitle === t ? 'selected' : ''}>${escapeHtml(t)}</option>`
                      )
                      .join('')}
                  </select>
                </div>
                <div>
                  <span class="field-label">Avatar Preset</span>
                  <select id="cust-avatar">
                    ${(Object.keys(AVATAR_PRESETS) as AvatarPresetId[])
                      .map(
                        (id) =>
                          `<option value="${id}" ${c.avatarId === id ? 'selected' : ''}>${AVATAR_PRESETS[id].label}</option>`
                      )
                      .join('')}
                  </select>
                </div>
              </div>

              <div class="two-col">
                <div>
                  <span class="field-label">Body Type</span>
                  <select id="cust-body">
                    <option value="male" ${c.bodyType === 'male' ? 'selected' : ''}>Male Athlete</option>
                    <option value="female" ${c.bodyType === 'female' ? 'selected' : ''}>Female Athlete</option>
                  </select>
                </div>
                <div>
                  <span class="field-label">Hairstyle</span>
                  <select id="cust-hair">
                    <option value="short_fade" ${c.hairStyle === 'short_fade' ? 'selected' : ''}>Short Fade</option>
                    <option value="afro_taper" ${c.hairStyle === 'afro_taper' ? 'selected' : ''}>Afro Taper</option>
                    <option value="ponytail" ${c.hairStyle === 'ponytail' ? 'selected' : ''}>High Ponytail</option>
                    <option value="braids" ${c.hairStyle === 'braids' ? 'selected' : ''}>Runner Braids</option>
                    <option value="buzz" ${c.hairStyle === 'buzz' ? 'selected' : ''}>Buzz Cut</option>
                  </select>
                </div>
              </div>

              <div>
                <span class="field-label">Skin Tone</span>
                <div class="swatch-row">
                  ${SKIN_TONES.map(
                    (col) =>
                      `<button class="swatch ${c.skinTone === col ? 'active' : ''}" style="background:${col}" data-swatch="skin" data-val="${col}" aria-label="Skin tone ${col}"></button>`
                  ).join('')}
                </div>
              </div>

              <div>
                <span class="field-label">Sportswear Colour</span>
                <div class="swatch-row">
                  ${KIT_COLORS.map(
                    (col) =>
                      `<button class="swatch ${c.primaryColor === col ? 'active' : ''}" style="background:${col}" data-swatch="primary" data-val="${col}" aria-label="Kit colour ${col}"></button>`
                  ).join('')}
                </div>
              </div>

              <div>
                <span class="field-label">Trim & Shoe Accent</span>
                <div class="swatch-row">
                  ${ACCENT_COLORS.map(
                    (col) =>
                      `<button class="swatch ${c.secondaryColor === col ? 'active' : ''}" style="background:${col}" data-swatch="accent" data-val="${col}" aria-label="Accent colour ${col}"></button>`
                  ).join('')}
                </div>
              </div>
            </div>

            <div class="panel-box">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="tier-badge" style="background:${badgeVis.bg};border:1px solid ${badgeVis.border};color:${badgeVis.text};padding:6px 12px;font-size:11px;">
                  ${active.hasCrown ? '👑 CROWN EARNED • ' : ''}${badgeVis.label} TIER
                </span>
                <span style="font-size:12px;color:var(--color-muted);">
                  XP: <strong style="color:var(--color-gold);">${active.xp}</strong>
                </span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width:${prog.pct.toFixed(1)}%"></div>
              </div>
              <div style="font-size:11px;color:var(--color-muted);">
                ${prog.next ? `${prog.next.minXp - active.xp} XP to Level ${prog.next.level} (${prog.next.title})` : 'Maximum Yaka Champion Rank Reached!'}
              </div>

              <div class="three-col">
                <div class="choice-card">
                  <strong>${active.bestTimes[60] ? active.bestTimes[60].toFixed(2) + 's' : '—'}</strong>
                  <span>60M PB</span>
                </div>
                <div class="choice-card">
                  <strong>${active.bestTimes[100] ? active.bestTimes[100].toFixed(2) + 's' : '—'}</strong>
                  <span>100M PB</span>
                </div>
                <div class="choice-card">
                  <strong>${active.bestTimes[200] ? active.bestTimes[200].toFixed(2) + 's' : '—'}</strong>
                  <span>200M PB</span>
                </div>
              </div>

              <div style="font-size:12px;color:var(--color-cream);display:flex;justify-content:space-between;">
                <span>Races: <strong>${active.totalRaces}</strong></span>
                <span>Wins: <strong>${active.wins}</strong></span>
                <span>Max Speed: <strong>${(active.bestMaxSpeedMs * 3.6).toFixed(1)} km/h</strong></span>
              </div>

              <span class="field-label">Badges & Crowns (${active.achievements.length}/${ACHIEVEMENTS.length})</span>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                ${ACHIEVEMENTS.map((a) => {
                  const unlocked = active.achievements.includes(a.id);
                  return `
                    <div style="padding:8px 10px;border-radius:10px;background:${
                      unlocked ? 'rgba(142,21,56,0.28)' : 'rgba(23,23,25,0.6)'
                    };border:1px solid ${
                      unlocked ? 'var(--border-gold)' : 'var(--border-glass)'
                    };opacity:${unlocked ? 1 : 0.45};">
                      <div style="font-size:12px;font-weight:800;">
                        ${a.grantsCrown ? '👑' : '🏅'} ${a.title}
                      </div>
                      <div style="font-size:10px;color:var(--color-muted);margin-top:2px;">${a.tag} • ${a.tier.toUpperCase()}</div>
                    </div>
                  `;
                }).join('')}
              </div>

              <div style="font-size:11px;color:var(--color-muted);margin-top:4px;">
                Levels: ${PLAYER_LEVELS.map((l) => `L${l.level} ${l.title}`).join(' · ')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.bindCommonActions();

    const updateCust = (patch: Partial<AthleteCustomization>) => {
      this.game.saveManager.updateActiveProfile((p) => {
        p.customization = { ...p.customization, ...patch };
      });
      this.game.raceManager.syncPlayerCustomization();
      this.renderAthleteProfile();
    };

    this.root.querySelector<HTMLSelectElement>('#profile-select')?.addEventListener('change', (e) => {
      this.game.saveManager.setActiveProfile((e.target as HTMLSelectElement).value);
      this.game.raceManager.syncPlayerCustomization();
      this.renderAthleteProfile();
    });

    this.root.querySelector('#btn-add-profile')?.addEventListener('click', () => {
      const inp = this.root.querySelector<HTMLInputElement>('#new-profile-name');
      if (inp && inp.value.trim()) {
        this.game.saveManager.createProfile(inp.value);
        this.game.raceManager.syncPlayerCustomization();
        this.renderAthleteProfile();
      }
    });

    this.root.querySelector('#btn-del-profile')?.addEventListener('click', () => {
      this.game.saveManager.deleteProfile(active.id);
      this.game.raceManager.syncPlayerCustomization();
      this.renderAthleteProfile();
    });

    this.root.querySelector<HTMLSelectElement>('#cust-title')?.addEventListener('change', (e) => {
      this.game.saveManager.updateActiveProfile((p) => {
        p.equippedTitle = (e.target as HTMLSelectElement).value;
      });
      this.renderAthleteProfile();
    });

    this.root.querySelector<HTMLSelectElement>('#cust-avatar')?.addEventListener('change', (e) => {
      const id = (e.target as HTMLSelectElement).value as AvatarPresetId;
      updateCust(AVATAR_PRESETS[id].cust);
    });

    this.root.querySelector<HTMLSelectElement>('#cust-body')?.addEventListener('change', (e) => {
      updateCust({ bodyType: (e.target as HTMLSelectElement).value as 'male' | 'female' });
    });

    this.root.querySelector<HTMLSelectElement>('#cust-hair')?.addEventListener('change', (e) => {
      updateCust({ hairStyle: (e.target as HTMLSelectElement).value as AthleteCustomization['hairStyle'] });
    });

    this.root.querySelectorAll<HTMLElement>('[data-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.swatch;
        const val = btn.dataset.val!;
        if (kind === 'skin') updateCust({ skinTone: val });
        else if (kind === 'primary') updateCust({ primaryColor: val });
        else if (kind === 'accent') updateCust({ secondaryColor: val, shoeAccent: val });
      });
    });
  }

  private renderLeaderboard(): void {
    const dist = this.leaderboardFilter === 'all' ? undefined : this.leaderboardFilter;
    const records = this.game.saveManager.getLeaderboard(dist);

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Leaderboard">
        <div class="card-modal">
          <div class="modal-header">
            <div>
              <div class="modal-title">SUGATHADASA LEADERBOARD</div>
              <div class="modal-subtitle">Local stadium records saved on this computer</div>
            </div>
            <button class="btn" data-action="go-menu">← Dashboard</button>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${(['all', 60, 100, 200] as const)
                .map(
                  (f) => `
                <button class="btn ${this.leaderboardFilter === f ? 'gold' : ''}" data-lb-filter="${f}">
                  ${f === 'all' ? 'All Distances' : `${f}M Sprint`}
                </button>`
                )
                .join('')}
            </div>
          </div>

          ${
            records.length === 0
              ? `<div class="panel-box" style="text-align:center;padding:32px;color:var(--color-muted);">
                   No official races recorded for this filter yet. Run a race to set the Sugathadasa benchmark!
                 </div>`
              : `<table class="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Athlete</th>
                      <th>Event</th>
                      <th>Time</th>
                      <th>Reaction</th>
                      <th>Max Speed</th>
                      <th>Rank</th>
                      <th>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${records
                      .slice(0, 20)
                      .map(
                        (r, i) => `
                      <tr>
                        <td><strong>${i + 1}</strong></td>
                        <td>${escapeHtml(r.playerName)}</td>
                        <td>${r.distance}M</td>
                        <td><strong style="color:var(--color-gold)">${r.timeSeconds.toFixed(2)}s</strong></td>
                        <td>${r.reactionTime.toFixed(2)}s</td>
                        <td>${(r.maxSpeedMs * 3.6).toFixed(1)} km/h</td>
                        <td>${formatOrdinal(r.rank)}</td>
                        <td><strong>${r.rating}</strong></td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>
    `;

    this.bindCommonActions();
    this.root.querySelectorAll<HTMLElement>('[data-lb-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        const val = b.dataset.lbFilter!;
        this.leaderboardFilter = val === 'all' ? 'all' : (Number(val) as RaceDistance);
        this.renderLeaderboard();
      });
    });
  }

  private renderSettings(): void {
    const s = this.game.saveManager.getSettings();
    const p = this.game.saveManager.getActiveProfile();
    const tab = this.settingsTab;

    let tabBody = '';
    if (tab === 'general') {
      tabBody = `
        <div class="two-col">
          <div class="panel-box">
            <div>
              <span class="field-label">Language & Commentary Mode</span>
              <select id="set-lang">
                ${(Object.keys(LANGUAGE_LABELS) as LanguageMode[])
                  .map((l) => `<option value="${l}" ${s.language === l ? 'selected' : ''}>${LANGUAGE_LABELS[l]}</option>`)
                  .join('')}
              </select>
            </div>
            <div>
              <span class="field-label">Graphics Quality</span>
              <select id="set-quality">
                ${(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[])
                  .map((q) => `<option value="${q}" ${s.graphicsQuality === q ? 'selected' : ''}>${q.toUpperCase()}</option>`)
                  .join('')}
              </select>
            </div>
            <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="set-reduced-motion" ${s.reducedMotion ? 'checked' : ''} />
              Accessibility: Reduced Motion (disables shake & UI motion)
            </label>
            <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="set-high-contrast" ${s.highContrast ? 'checked' : ''} />
              Accessibility: High-Contrast Surfaces
            </label>
            <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''} />
              Show Live FPS Counter
            </label>
          </div>

          <div class="panel-box">
            <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
              <input type="checkbox" id="set-comm-enabled" ${s.commentaryEnabled ? 'checked' : ''} />
              Enable Sinhala-English Stadium Commentary
            </label>
            <div>
              <span class="field-label">Master Volume (${Math.round(s.masterVolume * 100)}%)</span>
              <input type="range" id="set-vol-master" min="0" max="1" step="0.05" value="${s.masterVolume}" />
            </div>
            <div>
              <span class="field-label">Commentary Volume (${Math.round(s.commentaryVolume * 100)}%)</span>
              <input type="range" id="set-vol-comm" min="0" max="1" step="0.05" value="${s.commentaryVolume}" />
            </div>
            <div>
              <span class="field-label">Crowd Volume (${Math.round(s.crowdVolume * 100)}%)</span>
              <input type="range" id="set-vol-crowd" min="0" max="1" step="0.05" value="${s.crowdVolume}" />
            </div>
            <div>
              <span class="field-label">Music Volume (${Math.round(s.musicVolume * 100)}%)</span>
              <input type="range" id="set-vol-music" min="0" max="1" step="0.05" value="${s.musicVolume}" />
            </div>
          </div>
        </div>
      `;
    } else if (tab === 'camera') {
      tabBody = `
        <div class="panel-box">
          <div class="two-col">
            <div>
              <span class="field-label">Preferred Tracking Hand</span>
              <select id="set-hand">
                <option value="auto" ${s.handPreference === 'auto' ? 'selected' : ''}>Auto (Left or Right)</option>
                <option value="right" ${s.handPreference === 'right' ? 'selected' : ''}>Right Hand</option>
                <option value="left" ${s.handPreference === 'left' ? 'selected' : ''}>Left Hand</option>
              </select>
            </div>
            <div>
              <span class="field-label">Gesture Smoothing (${Math.round(s.gestureSmoothing * 100)}%)</span>
              <input type="range" id="set-smooth" min="0.15" max="0.85" step="0.05" value="${s.gestureSmoothing}" />
            </div>
          </div>
          <div>
            <span class="field-label">Finger Extension Sensitivity (${s.gestureSensitivity.toFixed(2)}x)</span>
            <input type="range" id="set-sens" min="0.7" max="1.3" step="0.05" value="${s.gestureSensitivity}" />
          </div>
          <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="set-mirror" ${s.cameraPreviewMirror ? 'checked' : ''} />
            Mirror Webcam Preview (Selfie View)
          </label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn gold" data-action="go-camera">Open Webcam Preview & Calibration</button>
            <button class="btn" data-action="go-training">Open Gesture Tutorial</button>
          </div>
        </div>
      `;
    } else if (tab === 'gameplay') {
      tabBody = `
        <div class="panel-box">
          <div class="three-col">
            <div>
              <span class="field-label">Speed Response</span>
              <select id="set-response">
                <option value="smooth" ${s.speedResponse === 'smooth' ? 'selected' : ''}>Smooth</option>
                <option value="normal" ${s.speedResponse === 'normal' ? 'selected' : ''}>Normal (Default)</option>
                <option value="snappy" ${s.speedResponse === 'snappy' ? 'selected' : ''}>Snappy</option>
              </select>
            </div>
            <div>
              <span class="field-label">Rival Difficulty</span>
              <select id="set-diff">
                <option value="casual" ${s.difficulty === 'casual' ? 'selected' : ''}>Casual</option>
                <option value="competitive" ${s.difficulty === 'competitive' ? 'selected' : ''}>Competitive</option>
                <option value="pro" ${s.difficulty === 'pro' ? 'selected' : ''}>Pro</option>
              </select>
            </div>
            <div>
              <span class="field-label">Weather Preset</span>
              <select id="set-weather">
                ${(Object.keys(WEATHER_LABELS) as WeatherPreset[])
                  .map((w) => `<option value="${w}" ${s.weatherPreset === w ? 'selected' : ''}>${WEATHER_LABELS[w]}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="set-cuts" ${s.cinematicCameraCuts ? 'checked' : ''} />
            Cinematic Broadcast Camera Cuts (uncheck for steady side camera)
          </label>
          <label style="display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="set-shake" ${s.cameraShake ? 'checked' : ''} />
            Sprint Camera Shake Effects
          </label>
        </div>
      `;
    } else if (tab === 'player') {
      tabBody = `
        <div class="panel-box">
          <div style="font-size:14px;">
            Active Sprinter: <strong>${escapeHtml(p.name)}</strong> • Level <strong>${p.level}</strong> • Title: <strong>${escapeHtml(p.equippedTitle)}</strong>
          </div>
          <p style="font-size:13px;color:var(--color-muted);">
            Edit your display name, 3D avatar, sportswear colors, and equipped titles/badges on your Athlete Card.
          </p>
          <div>
            <button class="btn gold" data-action="go-profile">Open Athlete Card & Customization</button>
          </div>
        </div>
      `;
    } else {
      tabBody = `
        <div class="panel-box">
          <div class="privacy-banner">
            <strong>🔒 Local-First Privacy:</strong> Webcam video is processed strictly in-memory on your device. Profiles, XP, race records, and post-race feedback are stored only in your browser's local storage—no cloud backend or external server exists.
          </div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;">
            <button class="btn" id="btn-repeat-onboarding">🔁 REPEAT ONBOARDING</button>
            <button class="btn gold" id="btn-reset-settings">↺ RESET ALL SETTINGS</button>
            <button class="btn crimson" id="btn-reset-progress">🗑️ RESET PLAYER PROGRESS</button>
          </div>
        </div>
      `;
    }

    let confirmDialogHtml = '';
    if (this.confirmModal === 'reset_settings') {
      confirmDialogHtml = `
        <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Confirm Reset Settings">
          <div class="card-modal narrow">
            <div class="modal-title">Reset All Settings?</div>
            <p style="font-size:13px;color:var(--color-cream);">
              This will restore default language, audio, camera, graphics, and gameplay preferences.
              <strong>Your player XP, level, badges, personal bests, and race records will be preserved.</strong>
            </p>
            <div style="display:flex;gap:10px;justify-content:flex-end;">
              <button class="btn" id="cfm-cancel">Cancel</button>
              <button class="btn gold" id="cfm-reset-settings">Confirm Reset Settings</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.confirmModal === 'reset_progress_1') {
      confirmDialogHtml = `
        <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Reset Player Progress Step 1">
          <div class="card-modal narrow">
            <div class="modal-title">Reset Player Progress?</div>
            <p style="font-size:13px;color:var(--color-cream);">
              This will permanently erase your local XP, levels, achievements, crowns, personal bests, and leaderboard records for <strong>${escapeHtml(p.name)}</strong>.
              (All data is stored locally—there is no cloud server copy.)
            </p>
            <div style="display:flex;gap:10px;justify-content:flex-end;">
              <button class="btn" id="cfm-cancel">Cancel</button>
              <button class="btn crimson" id="cfm-prog-step2">Continue to Final Confirmation</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.confirmModal === 'reset_progress_2') {
      confirmDialogHtml = `
        <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Final Confirm Reset Progress">
          <div class="card-modal narrow">
            <div class="modal-title" style="color:var(--accent-rose);">Final Confirmation — Erase Local Progress?</div>
            <p style="font-size:13px;color:var(--color-cream);">
              Are you completely sure? Your Level ${p.level} rank and ${p.totalRaces} saved race records will be reset back to Level 1 Rookie.
            </p>
            <div style="display:flex;gap:10px;justify-content:flex-end;">
              <button class="btn" id="cfm-cancel">Keep My Progress</button>
              <button class="btn crimson" id="cfm-reset-progress">Yes, Reset Player Progress</button>
            </div>
          </div>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Settings">
        <div class="card-modal">
          <div class="modal-header">
            <div>
              <div class="modal-title">SETTINGS</div>
              <div class="modal-subtitle">General, Camera, Gameplay, Player & Privacy</div>
            </div>
            <button class="btn" data-action="go-menu">← Dashboard</button>
          </div>

          <div class="tab-row">
            ${(
              [
                ['general', 'General'],
                ['camera', 'Camera'],
                ['gameplay', 'Gameplay'],
                ['player', 'Player'],
                ['privacy', 'Privacy & Resets'],
              ] as const
            )
              .map(
                ([id, label]) =>
                  `<button class="btn sm ${tab === id ? 'gold' : ''}" data-set-tab="${id}">${label}</button>`
              )
              .join('')}
          </div>

          ${tabBody}
        </div>
      </div>
      ${confirmDialogHtml}
    `;

    this.bindCommonActions();

    this.root.querySelectorAll<HTMLElement>('[data-set-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.settingsTab = b.dataset.setTab as typeof this.settingsTab;
        this.renderSettings();
      });
    });

    const bindSel = (id: string, cb: (v: string) => void) =>
      this.root.querySelector<HTMLSelectElement>(id)?.addEventListener('change', (e) =>
        cb((e.target as HTMLSelectElement).value)
      );
    const bindChk = (id: string, cb: (v: boolean) => void) =>
      this.root.querySelector<HTMLInputElement>(id)?.addEventListener('change', (e) =>
        cb((e.target as HTMLInputElement).checked)
      );
    const bindRng = (id: string, cb: (v: number) => void) =>
      this.root.querySelector<HTMLInputElement>(id)?.addEventListener('input', (e) =>
        cb(Number((e.target as HTMLInputElement).value))
      );

    bindSel('#set-lang', (v) => this.game.updateSettings({ language: v as LanguageMode }));
    bindSel('#set-quality', (v) => this.game.updateSettings({ graphicsQuality: v as GraphicsQuality }));
    bindSel('#set-hand', (v) => this.game.updateSettings({ handPreference: v as HandPreference }));
    bindSel('#set-response', (v) => this.game.updateSettings({ speedResponse: v as SpeedResponseMode }));
    bindSel('#set-diff', (v) => this.game.updateSettings({ difficulty: v as RaceDifficulty }));
    bindSel('#set-weather', (v) => this.game.updateSettings({ weatherPreset: v as WeatherPreset }));

    bindChk('#set-reduced-motion', (v) => this.game.updateSettings({ reducedMotion: v }));
    bindChk('#set-high-contrast', (v) => this.game.updateSettings({ highContrast: v }));
    bindChk('#set-fps', (v) => this.game.updateSettings({ showFps: v }));
    bindChk('#set-comm-enabled', (v) => this.game.updateSettings({ commentaryEnabled: v }));
    bindChk('#set-mirror', (v) => this.game.updateSettings({ cameraPreviewMirror: v }));
    bindChk('#set-cuts', (v) => this.game.updateSettings({ cinematicCameraCuts: v }));
    bindChk('#set-shake', (v) => this.game.updateSettings({ cameraShake: v }));

    bindRng('#set-smooth', (v) => {
      this.game.updateSettings({ gestureSmoothing: v });
      this.renderSettings();
    });
    bindRng('#set-sens', (v) => {
      this.game.updateSettings({ gestureSensitivity: v });
      this.renderSettings();
    });
    bindRng('#set-vol-master', (v) => {
      this.game.updateSettings({ masterVolume: v });
      this.renderSettings();
    });
    bindRng('#set-vol-comm', (v) => {
      this.game.updateSettings({ commentaryVolume: v });
      this.renderSettings();
    });
    bindRng('#set-vol-crowd', (v) => {
      this.game.updateSettings({ crowdVolume: v });
      this.renderSettings();
    });
    bindRng('#set-vol-music', (v) => {
      this.game.updateSettings({ musicVolume: v });
      this.renderSettings();
    });

    this.root.querySelector('#btn-repeat-onboarding')?.addEventListener('click', () => {
      this.game.repeatOnboarding();
    });
    this.root.querySelector('#btn-reset-settings')?.addEventListener('click', () => {
      this.confirmModal = 'reset_settings';
      this.renderSettings();
    });
    this.root.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
      this.confirmModal = 'reset_progress_1';
      this.renderSettings();
    });

    this.root.querySelector('#cfm-cancel')?.addEventListener('click', () => {
      this.confirmModal = null;
      this.renderSettings();
    });
    this.root.querySelector('#cfm-reset-settings')?.addEventListener('click', () => {
      this.game.resetAllSettings();
      this.confirmModal = null;
      this.renderSettings();
    });
    this.root.querySelector('#cfm-prog-step2')?.addEventListener('click', () => {
      this.confirmModal = 'reset_progress_2';
      this.renderSettings();
    });
    this.root.querySelector('#cfm-reset-progress')?.addEventListener('click', () => {
      this.game.resetPlayerProgress();
      this.confirmModal = null;
      this.renderSettings();
    });
  }

  private renderAbout(): void {
    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="About Yaka Run">
        <div class="card-modal narrow">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="./assets/yaka-logo-full.png" alt="YAKA RUN" style="width:68px;height:auto;" />
              <div>
                <div class="modal-title">ABOUT YAKA RUN</div>
                <div class="modal-subtitle">Sugathadasa Sprint • Colombo, Sri Lanka</div>
              </div>
            </div>
            <button class="btn" data-action="go-menu">← Dashboard</button>
          </div>

          <div class="panel-box" style="font-size:13px;line-height:1.6;color:var(--color-cream);">
            <p><strong>Sugathadasa Stadium Heritage:</strong> Set in Colombo's premier 400m athletics venue, YAKA RUN celebrates Sri Lankan track culture, the Yaka mascot spirit, and Sinhala-English stadium commentary.</p>
            <p><strong>100% Local Webcam Vision:</strong> Powered by MediaPipe Hand Landmarker running offline in WebAssembly. Your camera frames never leave your computer.</p>
          </div>
        </div>
      </div>
    `;
    this.bindCommonActions();
  }

  private renderRaceHud(): void {
    const camActive = this.game.webcamManager.isActive();
    const showFps = this.game.saveManager.getSettings().showFps;

    const pauseOverlay = this.racePausedMenuOpen
      ? `
        <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Race Menu">
          <div class="card-modal narrow" style="max-width:420px;">
            <div class="modal-header">
              <div class="modal-title">RACE MENU</div>
              <button class="btn sm" id="hud-pause-resume">✕ Resume</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <button class="btn ${camActive ? 'emerald' : 'gold'}" id="hud-btn-cam">
                ${camActive ? '📷 Turn Webcam Off' : '📷 Enable Webcam'}
              </button>
              <button class="btn" id="hud-btn-restart">↻ Restart Race</button>
              <button class="btn crimson" data-action="go-menu">← Return to Dashboard</button>
            </div>
          </div>
        </div>
      `
      : '';

    this.root.innerHTML = `
      <div id="hud-cutscene-bars" style="display:none;position:fixed;inset:0;pointer-events:none;z-index:15;">
        <div class="cinema-bar top"></div>
        <div class="cinema-bar bottom interactive" id="hud-cutscene-skip" style="cursor:pointer;">
          SUGATHADASA STADIUM • COLOMBO — CLICK TO SKIP INTRO
        </div>
      </div>

      <div class="hud-layer" id="hud-gameplay-layer">
        <div class="hud-top">
          <div>
            <div class="hud-minimal-timer" id="hud-timer">00.00</div>
            <div class="hud-minimal-meta">
              <span id="hud-event">100M SPRINT</span> •
              <span id="hud-rank">POS 1ST / 5</span>
              ${showFps ? ` • <span id="hud-fps">60 FPS</span>` : ''}
            </div>
          </div>

          <button class="hud-pause-trigger interactive" id="hud-btn-pause" title="Race Menu (Esc)" aria-label="Open Race Menu">
            ${ICONS.pause}
          </button>
        </div>

        <div id="hud-banner" class="hud-center-banner" style="display:none;"></div>

        <div class="hud-bottom">
          <div class="hud-minimal-speed">
            <div class="speed-readout">
              <div>
                <span class="speed-num" id="hud-speed-kmh">0.0</span>
                <span class="speed-unit">KM/H</span>
              </div>
              <div style="text-align:right;">
                <div style="font-size:13px;font-weight:800;color:var(--color-gold);" id="hud-dist">0.0 / 100M</div>
                <div style="font-size:11px;color:var(--color-muted);" id="hud-speed-ms">0.0 m/s</div>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:800;color:var(--color-cream);">
              <span id="hud-gesture-pill" style="color:var(--color-gold);">L1 IDLE</span>
              <span>STAMINA <span id="hud-stamina-pct">100%</span></span>
            </div>
            <div class="progress-track" style="height:6px;">
              <div class="progress-fill" id="hud-race-progress" style="width:0%"></div>
            </div>
            <div class="progress-track" style="height:4px;opacity:0.75;">
              <div class="progress-fill" id="hud-stamina-bar" style="width:100%;"></div>
            </div>
          </div>

          <div class="hud-minimal-pip interactive">
            <div id="hud-hand-warning" class="warning-banner" style="display:none;padding:4px 6px;font-size:10px;font-weight:800;margin-bottom:4px;"></div>
            <div class="preview-canvas-wrap">
              <canvas id="hud-preview-canvas" width="240" height="180"></canvas>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:10px;font-weight:700;padding:3px 4px 0;color:var(--color-cream);">
              <span id="hud-fingers-txt">Fingers: 0</span>
              <span id="hud-conf-txt" style="color:var(--color-muted);">0%</span>
            </div>
          </div>
        </div>
      </div>
      ${pauseOverlay}
    `;

    this.bindCommonActions();

    const canvas = this.root.querySelector<HTMLCanvasElement>('#hud-preview-canvas');
    if (canvas) this.game.setPreviewCanvas(canvas);

    this.root.querySelector('#hud-cutscene-skip')?.addEventListener('click', () => {
      this.game.raceManager.skipIntroCutscene();
    });

    this.root.querySelector('#hud-btn-pause')?.addEventListener('click', () => {
      this.racePausedMenuOpen = true;
      this.renderRaceHud();
    });

    this.root.querySelector('#hud-pause-resume')?.addEventListener('click', () => {
      this.racePausedMenuOpen = false;
      this.renderRaceHud();
    });

    this.root.querySelector('#hud-btn-cam')?.addEventListener('click', async () => {
      if (this.game.webcamManager.isActive()) this.game.disableWebcam();
      else await this.game.enableWebcamAndTracking();
      this.racePausedMenuOpen = false;
      this.renderRaceHud();
    });

    this.root.querySelector('#hud-btn-restart')?.addEventListener('click', () => {
      this.racePausedMenuOpen = false;
      const dist = this.game.getSelectedRaceDistance();
      const hudPractice = document.querySelector('#hud-event')?.textContent?.includes('PRACTICE');
      if (hudPractice) this.game.startPracticeMode();
      else this.game.startOfficialRace(dist);
    });
  }

  private renderResults(): void {
    const res = this.game.raceManager.getLastResult();
    if (!res) {
      this.game.setScreen('MENU');
      return;
    }

    const active = this.game.saveManager.getActiveProfile();

    this.root.innerHTML = `
      <div class="overlay-backdrop interactive" role="dialog" aria-modal="true" aria-label="Race Results">
        <div class="card-modal">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:14px;">
              <img src="./assets/yaka-mascot.png" alt="Yaka Celebration" style="width:58px;height:auto;" />
              <div class="rating-badge">${res.rating}</div>
              <div>
                <div class="modal-title">${res.rank === 1 ? '🏆 STADIUM VICTORY!' : `FINISHED ${formatOrdinal(res.rank)}`}</div>
                <div class="modal-subtitle">${res.distance}M Sprint • ${WEATHER_LABELS[res.weather]}</div>
              </div>
            </div>
            ${
              res.isPersonalBest
                ? `<div class="status-pill" style="background:rgba(142,21,56,0.5);border-color:var(--color-gold);color:var(--color-gold);">🔥 PERSONAL BEST!</div>`
                : ''
            }
          </div>

          <div class="four-col">
            <div class="choice-card active">
              <strong style="font-size:22px;color:var(--color-gold);">${res.finishTime.toFixed(2)}s</strong>
              <span>OFFICIAL TIME</span>
            </div>
            <div class="choice-card">
              <strong>+${res.xpEarned} XP</strong>
              <span>${res.leveledUpTo ? `LEVEL UP -> LV.${res.leveledUpTo}!` : `LEVEL ${active.level}`}</span>
            </div>
            <div class="choice-card">
              <strong>${(res.maxSpeedMs * 3.6).toFixed(1)}</strong>
              <span>MAX KM/H</span>
            </div>
            <div class="choice-card">
              <strong>${res.reactionTime.toFixed(2)}s</strong>
              <span>REACTION</span>
            </div>
          </div>

          ${
            res.newlyUnlockedAchievements.length > 0
              ? `<div class="privacy-banner">
                  <strong>🏅 Unlocked:</strong>
                  ${res.newlyUnlockedAchievements
                    .map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.title ?? id)
                    .join(', ')}
                </div>`
              : ''
          }

          <div class="panel-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:14px;">How was your race today?</strong>
              <span style="font-size:11px;color:var(--color-muted);">Stored locally on this device (no server backend)</span>
            </div>
            ${
              this.feedbackSubmitted
                ? `<div class="privacy-banner">Thank you! Your feedback has been saved locally.</div>`
                : `
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${(
                      [
                        ['amazing', 'Amazing!'],
                        ['fun', 'Fun!'],
                        ['challenging', 'Challenging'],
                        ['too_difficult', 'Too difficult'],
                        ['need_improvement', 'Need improvement'],
                      ] as const
                    )
                      .map(
                        ([id, lbl]) =>
                          `<button type="button" class="btn sm ${this.feedbackSentiment === id ? 'gold' : ''}" data-fb-sent="${id}">${lbl}</button>`
                      )
                      .join('')}
                  </div>
                  <div style="font-size:11px;font-weight:700;color:var(--color-muted);">What should we improve? (Optional)</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${['Gesture detection', 'Camera experience', 'Gameplay', 'Graphics', 'Commentary', 'Controls']
                      .map(
                        (area) =>
                          `<button type="button" class="btn sm ${this.feedbackImprove.has(area) ? 'crimson' : ''}" data-fb-area="${area}">${area}</button>`
                      )
                      .join('')}
                  </div>
                  <div style="display:flex;gap:8px;">
                    <input type="text" id="fb-comment" placeholder="Optional short note..." maxlength="200" />
                    <button type="button" class="btn emerald" id="fb-submit">Save Feedback</button>
                  </div>
                `
            }
          </div>

          <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
            <button class="btn" data-action="go-menu">Dashboard</button>
            <button class="btn" id="btn-watch-replay" ${this.game.raceManager.hasReplay() ? '' : 'disabled'}>${ICONS.film} Watch Replay</button>
            <button class="btn gold lg" id="btn-retry-race">${ICONS.refresh} Race Again</button>
          </div>
        </div>
      </div>
    `;

    this.bindCommonActions();

    this.root.querySelector('#btn-retry-race')?.addEventListener('click', () => {
      this.game.startOfficialRace(res.distance);
    });
    this.root.querySelector('#btn-watch-replay')?.addEventListener('click', () => {
      this.game.startReplay();
    });

    this.root.querySelectorAll<HTMLElement>('[data-fb-sent]').forEach((b) => {
      b.addEventListener('click', () => {
        this.feedbackSentiment = b.dataset.fbSent as PlayerFeedbackEntry['sentiment'];
        this.renderResults();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-fb-area]').forEach((b) => {
      b.addEventListener('click', () => {
        const a = b.dataset.fbArea!;
        if (this.feedbackImprove.has(a)) this.feedbackImprove.delete(a);
        else this.feedbackImprove.add(a);
        this.renderResults();
      });
    });

    this.root.querySelector('#fb-submit')?.addEventListener('click', () => {
      const comment = this.root.querySelector<HTMLInputElement>('#fb-comment')?.value ?? '';
      this.game.feedbackManager.submitFeedback({
        playerId: active.id,
        sentiment: this.feedbackSentiment,
        improveAreas: Array.from(this.feedbackImprove),
        comment,
        distance: res.distance,
      });
      this.feedbackSubmitted = true;
      this.renderResults();
    });
  }

  private renderReplayHud(): void {
    const activeAngle = this.game.cameraManager.getReplayAngle();
    const slowMo = this.game.raceManager.getReplaySlowMo();

    const angles: Array<{ id: ReplayAngle; label: string }> = [
      { id: 'broadcast_side', label: 'Broadcast Side' },
      { id: 'low_track', label: 'Low Track' },
      { id: 'rear_chase', label: 'Rear Chase' },
      { id: 'front_dolly', label: 'Front Dolly' },
      { id: 'finish_cam', label: 'Finish Photo-Cam' },
    ];

    this.root.innerHTML = `
      <div class="hud-layer">
        <div class="hud-top">
          <div class="status-pill" style="background:rgba(142,21,56,0.9);border-color:var(--color-gold);">
            <span>🎬 OFFICIAL RACE REPLAY</span>
          </div>
          <div class="pill-group interactive">
            <button class="btn sm ${slowMo ? 'gold' : ''}" id="btn-replay-slowmo">
              ${slowMo ? '🐢 SLOW-MO 0.38X ON' : '⚡ NORMAL SPEED 1.0X'}
            </button>
            <button class="btn sm" id="btn-replay-results">← Results</button>
            <button class="btn sm" data-action="go-menu">Dashboard</button>
          </div>
        </div>

        <div class="hud-bottom" style="flex-direction:column;align-items:stretch;gap:10px;">
          <div class="progress-track">
            <div class="progress-fill" id="replay-progress-bar" style="width:0%"></div>
          </div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;" class="interactive">
            ${angles
              .map(
                (a) =>
                  `<button class="btn sm ${activeAngle === a.id ? 'gold' : ''}" data-replay-angle="${a.id}">${a.label}</button>`
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.bindCommonActions();

    this.root.querySelector('#btn-replay-results')?.addEventListener('click', () => {
      this.game.setScreen('RESULTS');
    });

    this.root.querySelector('#btn-replay-slowmo')?.addEventListener('click', () => {
      this.game.toggleReplaySlowMo();
      this.renderReplayHud();
    });

    this.root.querySelectorAll<HTMLElement>('[data-replay-angle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.game.setReplayAngle(btn.dataset.replayAngle as ReplayAngle);
        this.renderReplayHud();
      });
    });
  }

  private updateLiveFrame(frame: LiveFrameBroadcast): void {
    if (frame.screen === 'ONBOARDING' && this.onboardingStep === 8) {
      const gEl = this.root.querySelector('#ob-live-gesture');
      const cEl = this.root.querySelector('#ob-live-conf');
      const info = GESTURE_LEVELS[frame.tracking.gestureLevel];
      if (gEl) {
        gEl.textContent = !frame.cameraActive
          ? 'Camera off'
          : frame.tracking.detected
            ? `L${frame.tracking.gestureLevel} ${info.label} (${frame.tracking.fingerCount}f)`
            : 'WE CANNOT SEE YOUR HAND. MOVE INTO FRAME.';
      }
      if (cEl) {
        cEl.textContent = `Confidence: ${Math.round(frame.tracking.confidence * 100)}%`;
      }
      return;
    }

    if (frame.screen === 'CAMERA_SETUP') {
      const gEl = this.root.querySelector('#setup-gesture-label');
      const cEl = this.root.querySelector('#setup-confidence-label');
      const alertEl = this.root.querySelector<HTMLElement>('#setup-tracking-alert');
      const info = GESTURE_LEVELS[frame.tracking.gestureLevel];
      if (gEl) {
        gEl.textContent = frame.tracking.detected
          ? `L${frame.tracking.gestureLevel} ${info.label} (${frame.tracking.fingerCount}f)`
          : 'No Hand Detected';
      }
      if (cEl) {
        cEl.textContent = `${Math.round(frame.tracking.confidence * 100)}%`;
      }
      if (alertEl) {
        if (frame.cameraActive && !frame.tracking.detected) {
          alertEl.style.display = 'block';
          alertEl.textContent = 'WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME.';
        } else if (frame.tracking.lowLightWarning) {
          alertEl.style.display = 'block';
          alertEl.textContent = 'Low lighting detected — try turning on room lighting for steadier tracking.';
        } else {
          alertEl.style.display = 'none';
        }
      }
      return;
    }

    if (frame.screen === 'GESTURE_TRAINING') {
      const pctEl = this.root.querySelector('#train-speed-pct');
      const barEl = this.root.querySelector<HTMLElement>('#train-speed-bar');
      const alertEl = this.root.querySelector<HTMLElement>('#train-alert');
      if (pctEl) pctEl.textContent = `${frame.tracking.targetSpeedPct}%`;
      if (barEl) barEl.style.width = `${frame.tracking.targetSpeedPct}%`;
      if (alertEl) {
        if (frame.cameraActive && !frame.tracking.detected) {
          alertEl.style.display = 'block';
          alertEl.textContent = 'WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME.';
        } else if (frame.tracking.unstableWarning) {
          alertEl.style.display = 'block';
          alertEl.textContent = 'Tracking unstable — hold your hand steady toward the lens.';
        } else {
          alertEl.style.display = 'none';
        }
      }
      return;
    }

    if (frame.screen === 'CALIBRATION') {
      const cal = frame.calibrationState;
      const stepCount = this.root.querySelector('#cal-step-count');
      const stepTitle = this.root.querySelector('#cal-step-title');
      const stepInstr = this.root.querySelector('#cal-step-instr');
      const stepBar = this.root.querySelector<HTMLElement>('#cal-step-bar');
      const matchBadge = this.root.querySelector('#cal-match-badge');
      const resultsList = this.root.querySelector('#cal-results-list');

      if (cal.completed && cal.profile && !this.lastCalCompletedState) {
        this.lastCalCompletedState = true;
        const panel = this.root.querySelector('#cal-status-panel');
        if (panel) {
          panel.innerHTML = `
            <div style="font-size:22px;font-weight:800;color:#34a867;">✅ CALIBRATION COMPLETE!</div>
            <div style="font-size:14px;">Overall Recognition Reliability: <strong>${Math.round(cal.profile.overallReliability * 100)}%</strong></div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${cal.results
                .map(
                  (r) => `
                <div style="display:flex;justify-content:space-between;font-size:12px;padding:6px 10px;border-radius:8px;background:rgba(247,243,232,0.05);">
                  <span>${escapeHtml(r.label)}</span>
                  <strong style="color:${r.reliability >= 0.7 ? '#34a867' : 'var(--color-gold)'}">${Math.round(r.reliability * 100)}%</strong>
                </div>`
                )
                .join('')}
            </div>
            <div style="display:flex;gap:10px;margin-top:8px;">
              <button class="btn gold" id="btn-cal-done">Continue to Race</button>
              <button class="btn" id="btn-cal-retry">Re-Calibrate</button>
            </div>
          `;
          panel.querySelector('#btn-cal-done')?.addEventListener('click', () => {
            this.game.setScreen('RACE_SETUP');
          });
          panel.querySelector('#btn-cal-retry')?.addEventListener('click', () => {
            this.lastCalCompletedState = false;
            this.game.startCalibration();
          });
        }
        return;
      }

      if (!cal.completed) {
        if (stepCount) stepCount.textContent = `STEP ${cal.stepIndex + 1} OF ${CALIBRATION_STEPS.length}`;
        if (stepTitle) stepTitle.textContent = cal.stepDef.title;
        if (stepInstr) stepInstr.textContent = cal.stepDef.instruction;
        if (stepBar) stepBar.style.width = `${cal.stepProgressPct.toFixed(1)}%`;
        if (matchBadge) {
          matchBadge.textContent = !frame.tracking.detected
            ? 'WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME.'
            : cal.currentMatchOk
              ? '✅ Hold steady — Gesture matched!'
              : `Adjust hand (${frame.tracking.rawFingerCount} fingers detected)`;
        }
        if (resultsList && cal.results.length > 0) {
          resultsList.innerHTML = cal.results
            .map(
              (r) =>
                `<div style="font-size:11px;color:var(--color-muted);">✓ ${escapeHtml(r.label)}: ${Math.round(r.reliability * 100)}%</div>`
            )
            .join('');
        }
      }
      return;
    }

    if (frame.screen === 'IN_RACE') {
      const h = frame.raceHud;
      const isCutscene = h.phase === 'CUTSCENE_INTRO' || h.phase === 'CUTSCENE_FINISH';
      const cutBars = this.root.querySelector<HTMLElement>('#hud-cutscene-bars');
      const gameLayer = this.root.querySelector<HTMLElement>('#hud-gameplay-layer');
      const skipBar = this.root.querySelector<HTMLElement>('#hud-cutscene-skip');
      if (cutBars) cutBars.style.display = isCutscene ? 'block' : 'none';
      if (gameLayer) gameLayer.style.display = isCutscene ? 'none' : 'flex';
      if (skipBar) {
        skipBar.textContent =
          h.phase === 'CUTSCENE_INTRO'
            ? 'SUGATHADASA STADIUM • COLOMBO — CLICK TO SKIP INTRO'
            : 'OFFICIAL FINISH • SUGATHADASA STADIUM';
      }

      const tEl = this.root.querySelector('#hud-timer');
      const evEl = this.root.querySelector('#hud-event');
      const rkEl = this.root.querySelector('#hud-rank');
      const fpsEl = this.root.querySelector('#hud-fps');
      const bannerEl = this.root.querySelector<HTMLElement>('#hud-banner');
      const kmhEl = this.root.querySelector('#hud-speed-kmh');
      const msEl = this.root.querySelector('#hud-speed-ms');
      const distEl = this.root.querySelector('#hud-dist');
      const progEl = this.root.querySelector<HTMLElement>('#hud-race-progress');
      const gestEl = this.root.querySelector<HTMLElement>('#hud-gesture-pill');
      const stamTxt = this.root.querySelector('#hud-stamina-pct');
      const stamBar = this.root.querySelector<HTMLElement>('#hud-stamina-bar');
      const finTxt = this.root.querySelector('#hud-fingers-txt');
      const confTxt = this.root.querySelector('#hud-conf-txt');
      const handWarnEl = this.root.querySelector<HTMLElement>('#hud-hand-warning');

      if (tEl) tEl.textContent = h.raceTimeSec.toFixed(2);
      if (evEl) evEl.textContent = h.isPractice ? 'PRACTICE MODE' : `${h.distance}M SPRINT`;
      if (rkEl) rkEl.textContent = h.isPractice ? 'FREE RUN' : `POS ${formatOrdinal(h.rank)} / ${h.totalRacers}`;
      if (fpsEl) fpsEl.textContent = `${frame.fps} FPS`;

      if (bannerEl) {
        if (h.countdownBanner) {
          bannerEl.style.display = 'block';
          bannerEl.textContent = h.countdownBanner;
          bannerEl.classList.toggle('false-start', h.phase === 'FALSE_START');
        } else if (h.isPractice && !frame.cameraActive) {
          bannerEl.style.display = 'block';
          bannerEl.textContent = 'ENABLE WEBCAM IN TOP-RIGHT TO CONTROL SPEED';
          bannerEl.classList.remove('false-start');
        } else {
          bannerEl.style.display = 'none';
        }
      }

      if (handWarnEl) {
        if (frame.cameraActive && !frame.tracking.detected) {
          handWarnEl.style.display = 'block';
          handWarnEl.textContent = 'WE CANNOT SEE YOUR HAND. MOVE INTO FRAME.';
        } else if (frame.tracking.lowLightWarning) {
          handWarnEl.style.display = 'block';
          handWarnEl.textContent = 'LOW LIGHT: Brighter lighting helps tracking.';
        } else {
          handWarnEl.style.display = 'none';
        }
      }

      const spd = h.speedTelemetry.currentSpeedMs;
      if (kmhEl) kmhEl.textContent = (spd * 3.6).toFixed(1);
      if (msEl) msEl.textContent = `${spd.toFixed(1)} m/s`;
      if (distEl) distEl.textContent = `${h.playerDistanceM.toFixed(1)} / ${h.distance}M`;
      if (progEl) {
        const pct = Math.min(100, (h.playerDistanceM / h.distance) * 100);
        progEl.style.width = `${pct.toFixed(1)}%`;
      }

      const gInfo = GESTURE_LEVELS[frame.tracking.gestureLevel];
      if (gestEl) {
        gestEl.textContent =
          frame.tracking.gestureLevel === 2 && frame.tracking.fingerCount === 1
            ? 'L2 VERY SLOW (1F)'
            : `L${gInfo.level} ${gInfo.label}`;
        gestEl.style.color = gInfo.color;
      }
      if (stamTxt) stamTxt.textContent = `${Math.round(h.speedTelemetry.stamina)}%`;
      if (stamBar) stamBar.style.width = `${h.speedTelemetry.stamina.toFixed(0)}%`;
      if (finTxt) finTxt.textContent = `Fingers: ${frame.tracking.fingerCount}`;
      if (confTxt) confTxt.textContent = `${Math.round(frame.tracking.confidence * 100)}%`;
      return;
    }

    if (frame.screen === 'REPLAY') {
      const bar = this.root.querySelector<HTMLElement>('#replay-progress-bar');
      if (bar) {
        bar.style.width = `${frame.raceHud.replayProgressPct.toFixed(1)}%`;
      }
    }
  }
}

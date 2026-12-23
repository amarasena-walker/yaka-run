import {
  AchievementId,
  AgeBracket,
  AthleteCustomization,
  AvatarPresetId,
  GameSettings,
  PlayerProfile,
  RaceDistance,
  RaceRecord,
} from '../types/game';
import { ProgressionManager } from './ProgressionManager';

const STORAGE_KEY_PROFILES = 'yaka_run_profiles_v2';
const STORAGE_KEY_ACTIVE_PROFILE = 'yaka_run_active_profile_v2';
const STORAGE_KEY_RECORDS = 'yaka_run_records_v2';
const STORAGE_KEY_SETTINGS = 'yaka_run_settings_v2';

export const DEFAULT_SETTINGS: GameSettings = {
  language: 'si-en',
  graphicsQuality: 'high',
  weatherPreset: 'sunny_afternoon',
  handPreference: 'auto',
  gestureSmoothing: 0.45,
  gestureSensitivity: 1.0,
  speedResponse: 'normal',
  difficulty: 'competitive',
  cinematicCameraCuts: true,
  cameraShake: true,
  reducedMotion: false,
  highContrast: false,
  fovBase: 58,
  masterVolume: 0.8,
  sfxVolume: 0.85,
  crowdVolume: 0.8,
  commentaryVolume: 0.9,
  commentaryEnabled: true,
  musicVolume: 0.5,
  muted: false,
  showFps: false,
  cameraPreviewMirror: true,
  showGestureTutorial: true,
};

export const AVATAR_PRESETS: Record<AvatarPresetId, { label: string; cust: Partial<AthleteCustomization> }> = {
  male_sprinter: {
    label: 'Colombo Male Sprinter',
    cust: {
      avatarId: 'male_sprinter',
      bodyType: 'male',
      skinTone: '#9d6b47',
      hairStyle: 'short_fade',
      primaryColor: '#8e1538',
      secondaryColor: '#e5b847',
      shoeColor: '#ffffff',
      shoeAccent: '#e5b847',
    },
  },
  female_sprinter: {
    label: 'Colombo Female Sprinter',
    cust: {
      avatarId: 'female_sprinter',
      bodyType: 'female',
      skinTone: '#a6734e',
      hairStyle: 'ponytail',
      primaryColor: '#8e1538',
      secondaryColor: '#e5b847',
      shoeColor: '#ffffff',
      shoeAccent: '#286b46',
    },
  },
  yaka_runner: {
    label: 'Yaka Fire Runner',
    cust: {
      avatarId: 'yaka_runner',
      bodyType: 'male',
      skinTone: '#8d5b3e',
      hairStyle: 'afro_taper',
      primaryColor: '#b83c38',
      secondaryColor: '#e5b847',
      shoeColor: '#171719',
      shoeAccent: '#e5b847',
    },
  },
  colombo_ace: {
    label: 'Sugathadasa Ace',
    cust: {
      avatarId: 'colombo_ace',
      bodyType: 'female',
      skinTone: '#8d5b3e',
      hairStyle: 'braids',
      primaryColor: '#286b46',
      secondaryColor: '#e5b847',
      shoeColor: '#f7f3e8',
      shoeAccent: '#8e1538',
    },
  },
};

function createDefaultProfile(name = 'Colombo Sprinter', onboardingCompleted = false): PlayerProfile {
  return {
    id: `athlete_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    onboardingCompleted,
    countryCode: 'LKA',
    customization: {
      avatarId: 'male_sprinter',
      bodyType: 'male',
      skinTone: '#9d6b47',
      hairStyle: 'short_fade',
      hairColor: '#1b1614',
      primaryColor: '#8e1538',
      secondaryColor: '#e5b847',
      shoeColor: '#ffffff',
      shoeAccent: '#e5b847',
      bibNumber: '04',
    },
    xp: 0,
    level: 1,
    equippedTitle: 'Rookie',
    unlockedTitles: ['Rookie Runner'],
    equippedBadgeTier: 'bronze',
    hasCrown: false,
    totalRaces: 0,
    wins: 0,
    bestTimes: {},
    bestMaxSpeedMs: 0,
    bestAvgSpeedMs: 0,
    achievements: [],
    createdAt: Date.now(),
  };
}

export class SaveManager {
  private profiles: PlayerProfile[] = [];
  private activeProfileId = '';
  private records: RaceRecord[] = [];
  private settings: GameSettings = { ...DEFAULT_SETTINGS };

  constructor() {
    this.loadAll();
  }

  private normalizeProfile(raw: Partial<PlayerProfile>): PlayerProfile {
    const base = createDefaultProfile(raw.name || 'Colombo Sprinter', Boolean(raw.onboardingCompleted));
    const merged: PlayerProfile = {
      ...base,
      ...raw,
      customization: {
        ...base.customization,
        ...(raw.customization ?? {}),
      },
      bestTimes: { ...(raw.bestTimes ?? {}) },
      achievements: Array.isArray(raw.achievements) ? [...raw.achievements] : [],
      unlockedTitles: Array.isArray(raw.unlockedTitles) ? [...raw.unlockedTitles] : ['Rookie Runner'],
    };
    const lvl = ProgressionManager.getLevelForXp(merged.xp);
    merged.level = lvl.level;
    merged.hasCrown = ProgressionManager.computeHasCrown(merged.level, merged.achievements);
    merged.equippedBadgeTier = ProgressionManager.computeHighestBadgeTier(lvl, merged.achievements);
    return merged;
  }

  private loadAll(): void {
    try {
      const rawProfiles = localStorage.getItem(STORAGE_KEY_PROFILES);
      if (rawProfiles) {
        const parsed = JSON.parse(rawProfiles);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.profiles = parsed.map((p) => this.normalizeProfile(p));
        }
      }
    } catch {
      this.profiles = [];
    }

    if (this.profiles.length === 0) {
      this.profiles = [createDefaultProfile('Colombo Sprinter', false)];
    }

    try {
      const activeId = localStorage.getItem(STORAGE_KEY_ACTIVE_PROFILE);
      if (activeId && this.profiles.some((p) => p.id === activeId)) {
        this.activeProfileId = activeId;
      } else {
        this.activeProfileId = this.profiles[0].id;
      }
    } catch {
      this.activeProfileId = this.profiles[0].id;
    }

    try {
      const rawRecords = localStorage.getItem(STORAGE_KEY_RECORDS);
      if (rawRecords) {
        const parsed = JSON.parse(rawRecords);
        if (Array.isArray(parsed)) this.records = parsed;
      }
    } catch {
      this.records = [];
    }

    try {
      const rawSettings = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (rawSettings) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) };
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }

    this.persistProfiles();
  }

  private persistProfiles(): void {
    try {
      localStorage.setItem(STORAGE_KEY_PROFILES, JSON.stringify(this.profiles));
      localStorage.setItem(STORAGE_KEY_ACTIVE_PROFILE, this.activeProfileId);
    } catch {
      // ignore storage quota
    }
  }

  private persistRecords(): void {
    try {
      localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(this.records));
    } catch {
      // ignore
    }
  }

  private persistSettings(): void {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  getSettings(): GameSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<GameSettings>): GameSettings {
    this.settings = { ...this.settings, ...patch };
    this.persistSettings();
    return this.getSettings();
  }

  /**
   * Restores default settings while keeping player profiles, XP, and race records intact.
   */
  resetAllSettings(): GameSettings {
    this.settings = { ...DEFAULT_SETTINGS };
    this.persistSettings();
    return this.getSettings();
  }

  /**
   * Clears player XP, levels, achievements, calibration, and race records safely.
   */
  resetPlayerProgress(): void {
    const active = this.profiles.find((p) => p.id === this.activeProfileId) ?? this.profiles[0];
    const fresh = createDefaultProfile(active.name, true);
    fresh.id = active.id;
    fresh.customization = { ...active.customization };
    this.profiles = this.profiles.map((p) => (p.id === active.id ? fresh : p));
    this.records = this.records.filter((r) => r.playerId !== active.id);
    this.persistProfiles();
    this.persistRecords();
  }

  markRepeatOnboarding(): void {
    this.updateActiveProfile((p) => {
      p.onboardingCompleted = false;
    });
  }

  completeOnboarding(data: {
    name: string;
    ageBracket?: AgeBracket;
    avatarId: AvatarPresetId;
    language: GameSettings['language'];
  }): void {
    this.updateSettings({ language: data.language });
    const preset = AVATAR_PRESETS[data.avatarId];
    this.updateActiveProfile((p) => {
      p.name = data.name.trim().slice(0, 24) || p.name;
      p.ageBracket = data.ageBracket;
      p.onboardingCompleted = true;
      p.customization = {
        ...p.customization,
        ...preset.cust,
        avatarId: data.avatarId,
      };
    });
  }

  getProfiles(): PlayerProfile[] {
    return this.profiles.map((p) => ({
      ...p,
      customization: { ...p.customization },
      bestTimes: { ...p.bestTimes },
      achievements: [...p.achievements],
      unlockedTitles: [...p.unlockedTitles],
    }));
  }

  getActiveProfile(): PlayerProfile {
    const found = this.profiles.find((p) => p.id === this.activeProfileId) ?? this.profiles[0];
    return {
      ...found,
      customization: { ...found.customization },
      bestTimes: { ...found.bestTimes },
      achievements: [...found.achievements],
      unlockedTitles: [...found.unlockedTitles],
    };
  }

  setActiveProfile(id: string): PlayerProfile {
    if (this.profiles.some((p) => p.id === id)) {
      this.activeProfileId = id;
      this.persistProfiles();
    }
    return this.getActiveProfile();
  }

  createProfile(name: string): PlayerProfile {
    const trimmed = name.trim().slice(0, 24) || `Sprinter ${this.profiles.length + 1}`;
    const profile = createDefaultProfile(trimmed, true);
    profile.customization.bibNumber = String(10 + this.profiles.length).padStart(2, '0');
    this.profiles.push(profile);
    this.activeProfileId = profile.id;
    this.persistProfiles();
    return this.getActiveProfile();
  }

  deleteProfile(id: string): void {
    if (this.profiles.length <= 1) return;
    this.profiles = this.profiles.filter((p) => p.id !== id);
    if (this.activeProfileId === id) {
      this.activeProfileId = this.profiles[0].id;
    }
    this.persistProfiles();
  }

  updateActiveProfile(updater: (profile: PlayerProfile) => void): PlayerProfile {
    const target = this.profiles.find((p) => p.id === this.activeProfileId);
    if (target) {
      updater(target);
      this.persistProfiles();
    }
    return this.getActiveProfile();
  }

  recordRaceResult(params: {
    distance: RaceDistance;
    finishTime: number;
    reactionTime: number;
    maxSpeedMs: number;
    avgSpeedMs: number;
    rank: number;
    totalRacers: number;
    rating: 'S' | 'A' | 'B' | 'C';
    weather: GameSettings['weatherPreset'];
    hitMaxSprint: boolean;
  }): {
    record: RaceRecord;
    isPersonalBest: boolean;
    previousBest?: number;
    newlyUnlocked: AchievementId[];
    xpEarned: number;
    oldLevel: number;
    newLevel: number;
  } {
    const profile = this.profiles.find((p) => p.id === this.activeProfileId) ?? this.profiles[0];
    const previousBest = profile.bestTimes[params.distance];
    const isPersonalBest = previousBest === undefined || params.finishTime < previousBest;

    if (isPersonalBest) {
      profile.bestTimes[params.distance] = params.finishTime;
    }
    profile.totalRaces += 1;
    if (params.rank === 1) profile.wins += 1;
    if (params.maxSpeedMs > profile.bestMaxSpeedMs) profile.bestMaxSpeedMs = params.maxSpeedMs;
    if (params.avgSpeedMs > profile.bestAvgSpeedMs) profile.bestAvgSpeedMs = params.avgSpeedMs;
    profile.lastRace = {
      distance: params.distance,
      timeSeconds: params.finishTime,
      rank: params.rank,
      timestamp: Date.now(),
    };

    const newlyUnlocked: AchievementId[] = [];
    const unlock = (id: AchievementId) => {
      if (!profile.achievements.includes(id)) {
        profile.achievements.push(id);
        newlyUnlocked.push(id);
      }
    };

    unlock('first_finish');
    if (params.reactionTime > 0.1 && params.reactionTime <= 0.22) unlock('perfect_start');
    if (params.hitMaxSprint) unlock('maximum_sprint');
    if (isPersonalBest && previousBest !== undefined) unlock('personal_best');
    if (params.rank === 1 && (params.distance === 100 || params.distance === 200)) {
      unlock('speed_champion');
    }
    if ((params.distance === 100 && params.finishTime < 10.2) || profile.totalRaces >= 5) {
      unlock('stadium_legend');
    }

    const xpInfo = ProgressionManager.calculateRaceXp({
      distance: params.distance,
      rank: params.rank,
      isPersonalBest,
      reactionTime: params.reactionTime,
      avgSpeedMs: params.avgSpeedMs,
    });

    const lvlDelta = ProgressionManager.applyProfileProgression(profile, xpInfo.totalXp);

    const record: RaceRecord = {
      id: `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      playerId: profile.id,
      playerName: profile.name,
      distance: params.distance,
      timeSeconds: params.finishTime,
      reactionTime: params.reactionTime,
      maxSpeedMs: params.maxSpeedMs,
      avgSpeedMs: params.avgSpeedMs,
      rank: params.rank,
      totalRacers: params.totalRacers,
      rating: params.rating,
      weather: params.weather,
      timestamp: Date.now(),
    };

    this.records.push(record);
    this.records.sort((a, b) => a.timeSeconds - b.timeSeconds);
    if (this.records.length > 200) this.records = this.records.slice(0, 200);

    this.persistProfiles();
    this.persistRecords();

    return {
      record,
      isPersonalBest,
      previousBest,
      newlyUnlocked,
      xpEarned: xpInfo.totalXp,
      oldLevel: lvlDelta.oldLevel,
      newLevel: lvlDelta.newLevel,
    };
  }

  getLeaderboard(distance?: RaceDistance): RaceRecord[] {
    const filtered = distance ? this.records.filter((r) => r.distance === distance) : this.records;
    return [...filtered].sort((a, b) => a.timeSeconds - b.timeSeconds);
  }

  clearRecords(): void {
    this.records = [];
    this.persistRecords();
  }
}

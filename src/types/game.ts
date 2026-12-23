export type GameScreen =
  | 'ONBOARDING'
  | 'MENU'
  | 'CAMERA_SETUP'
  | 'CALIBRATION'
  | 'GESTURE_TRAINING'
  | 'ATHLETE_PROFILE'
  | 'LEADERBOARD'
  | 'SETTINGS'
  | 'ABOUT'
  | 'RACE_SETUP'
  | 'IN_RACE'
  | 'RESULTS'
  | 'REPLAY';

export type RaceDistance = 60 | 100 | 200;

export type RacePhase =
  | 'IDLE_MENU'
  | 'PRACTICE'
  | 'CUTSCENE_INTRO'
  | 'WALK_IN'
  | 'ON_MARKS'
  | 'SET'
  | 'RACING'
  | 'FALSE_START'
  | 'CUTSCENE_FINISH'
  | 'FINISHED'
  | 'REPLAY';

export type GestureLevel = 1 | 2 | 3 | 4 | 5;

export interface GestureInfo {
  level: GestureLevel;
  label: string;
  fingerCount: number;
  targetSpeedPct: number;
  color: string;
}

export const GESTURE_LEVELS: Record<GestureLevel, GestureInfo> = {
  1: { level: 1, label: 'IDLE / REST', fingerCount: 0, targetSpeedPct: 0, color: '#B7B3B0' },
  2: { level: 2, label: 'WALK / SLOW', fingerCount: 2, targetSpeedPct: 30, color: '#F7F3E8' },
  3: { level: 3, label: 'RUNNING', fingerCount: 3, targetSpeedPct: 54, color: '#34A867' },
  4: { level: 4, label: 'FAST SPRINT', fingerCount: 4, targetSpeedPct: 78, color: '#E5B847' },
  5: { level: 5, label: 'MAX SPRINT', fingerCount: 5, targetSpeedPct: 100, color: '#E14D58' },
};

export type LanguageMode = 'en' | 'si' | 'si-en';
export type AgeBracket = 'under_13' | '13_17' | '18_24' | '25_34' | '35_plus';
export type AvatarPresetId = 'male_sprinter' | 'female_sprinter' | 'yaka_runner' | 'colombo_ace';
export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legendary';
export type HandPreference = 'auto' | 'left' | 'right';
export type WeatherPreset = 'sunny_afternoon' | 'warm_morning' | 'cloudy' | 'evening_lights';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type SpeedResponseMode = 'smooth' | 'normal' | 'snappy';
export type RaceDifficulty = 'casual' | 'competitive' | 'pro';

export type CameraModeId =
  | 'establishing'
  | 'cutscene_flyover'
  | 'cutscene_hero'
  | 'starting_line'
  | 'low_angle'
  | 'side_tracking'
  | 'rear_follow'
  | 'front_tracking'
  | 'crowd'
  | 'finish_line'
  | 'victory'
  | 'replay';

export type ReplayAngle = 'broadcast_side' | 'low_track' | 'rear_chase' | 'front_dolly' | 'finish_cam';

export type AnimationState =
  | 'idle'
  | 'starting_walk'
  | 'starting_set'
  | 'ready'
  | 'starting_sprint'
  | 'walking'
  | 'jogging'
  | 'running'
  | 'fast_sprint'
  | 'max_sprint'
  | 'deceleration'
  | 'finish_celebration'
  | 'victory_pose'
  | 'defeat_reaction'
  | 'breathing_recovery';

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export interface TrackingFrame {
  detected: boolean;
  handedness: 'Left' | 'Right' | 'Unknown';
  confidence: number;
  landmarks: HandLandmark[];
  fingerCount: number;
  rawFingerCount: number;
  extendedFingers: {
    thumb: boolean;
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
  };
  gestureLevel: GestureLevel;
  gestureConfidence: number;
  targetSpeedPct: number;
  lowLightWarning: boolean;
  unstableWarning: boolean;
  timestamp: number;
}

export interface CalibrationStepResult {
  stepId: string;
  label: string;
  expectedFingers: number;
  samples: number;
  matchedSamples: number;
  reliability: number;
  avgConfidence: number;
}

export interface CalibrationProfile {
  calibratedAt: number;
  overallReliability: number;
  sensitivity: number;
  thumbThresholdScale: number;
  fingerThresholdScale: number;
  stepResults: CalibrationStepResult[];
}

export interface AthleteCustomization {
  avatarId: AvatarPresetId;
  bodyType: 'male' | 'female';
  skinTone: string;
  hairStyle: 'short_fade' | 'afro_taper' | 'ponytail' | 'braids' | 'buzz';
  hairColor: string;
  primaryColor: string;
  secondaryColor: string;
  shoeColor: string;
  shoeAccent: string;
  bibNumber: string;
}

export type AchievementId =
  | 'first_finish'
  | 'perfect_start'
  | 'maximum_sprint'
  | 'personal_best'
  | 'speed_champion'
  | 'stadium_legend';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  tag: string;
  tier: BadgeTier;
  grantsCrown: boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_finish',
    title: 'First Finish',
    description: 'Complete your first official sprint at Sugathadasa Stadium.',
    tag: 'CONSISTENT RUNNER',
    tier: 'bronze',
    grantsCrown: false,
  },
  {
    id: 'perfect_start',
    title: 'Perfect Start',
    description: 'React cleanly within 0.22s of the starting gun without a false start.',
    tag: 'PERFECT START',
    tier: 'silver',
    grantsCrown: false,
  },
  {
    id: 'maximum_sprint',
    title: 'Maximum Sprint',
    description: 'Hold an open 5-finger palm and reach top sprint velocity.',
    tag: 'SPEED MASTER',
    tier: 'gold',
    grantsCrown: false,
  },
  {
    id: 'personal_best',
    title: 'Personal Best',
    description: 'Break your own personal record in any official sprint distance.',
    tag: 'PERSONAL BEST',
    tier: 'platinum',
    grantsCrown: false,
  },
  {
    id: 'speed_champion',
    title: 'Speed Champion',
    description: 'Win 1st place in a 100m or 200m race against stadium rivals.',
    tag: 'SPRINT KING',
    tier: 'diamond',
    grantsCrown: true,
  },
  {
    id: 'stadium_legend',
    title: 'Stadium Legend',
    description: 'Finish 100m under 10.20s or complete 5 official stadium races.',
    tag: 'SPRINT QUEEN',
    tier: 'legendary',
    grantsCrown: true,
  },
];

export interface LevelDef {
  level: number;
  title: string;
  minXp: number;
  badgeTier: BadgeTier;
  grantsCrown: boolean;
}

export const PLAYER_LEVELS: LevelDef[] = [
  { level: 1, title: 'Rookie', minXp: 0, badgeTier: 'bronze', grantsCrown: false },
  { level: 2, title: 'Track Explorer', minXp: 120, badgeTier: 'bronze', grantsCrown: false },
  { level: 3, title: 'Speed Seeker', minXp: 280, badgeTier: 'silver', grantsCrown: false },
  { level: 4, title: 'Fast Runner', minXp: 500, badgeTier: 'silver', grantsCrown: false },
  { level: 5, title: 'Sprint Challenger', minXp: 800, badgeTier: 'gold', grantsCrown: false },
  { level: 6, title: 'Track Champion', minXp: 1200, badgeTier: 'gold', grantsCrown: false },
  { level: 7, title: 'Speed Master', minXp: 1700, badgeTier: 'platinum', grantsCrown: false },
  { level: 8, title: 'Stadium Legend', minXp: 2300, badgeTier: 'diamond', grantsCrown: true },
  { level: 9, title: 'Yaka Elite', minXp: 3100, badgeTier: 'diamond', grantsCrown: true },
  { level: 10, title: 'Yaka Champion', minXp: 4100, badgeTier: 'legendary', grantsCrown: true },
];

export const ALL_PLAYER_TITLES = [
  'Rookie Runner',
  'Speed Hunter',
  'Fast Feet',
  'Sprint Warrior',
  'Track Champion',
  'Stadium Legend',
  'Yaka Elite',
  'Yaka Champion',
] as const;

export interface RaceRecord {
  id: string;
  playerId: string;
  playerName: string;
  distance: RaceDistance;
  timeSeconds: number;
  reactionTime: number;
  maxSpeedMs: number;
  avgSpeedMs: number;
  rank: number;
  totalRacers: number;
  rating: 'S' | 'A' | 'B' | 'C';
  weather: WeatherPreset;
  timestamp: number;
}

export interface PlayerFeedbackEntry {
  id: string;
  playerId: string;
  sentiment: 'amazing' | 'fun' | 'challenging' | 'too_difficult' | 'need_improvement';
  improveAreas: string[];
  comment: string;
  distance: RaceDistance;
  timestamp: number;
}

export interface PlayerProfile {
  id: string;
  name: string;
  ageBracket?: AgeBracket; // Stored locally, never shown publicly
  onboardingCompleted: boolean;
  countryCode: string;
  customization: AthleteCustomization;
  xp: number;
  level: number;
  equippedTitle: string;
  unlockedTitles: string[];
  equippedBadgeTier: BadgeTier;
  hasCrown: boolean;
  totalRaces: number;
  wins: number;
  bestTimes: Partial<Record<RaceDistance, number>>;
  lastRace?: {
    distance: RaceDistance;
    timeSeconds: number;
    rank: number;
    timestamp: number;
  };
  bestMaxSpeedMs: number;
  bestAvgSpeedMs: number;
  achievements: AchievementId[];
  calibration?: CalibrationProfile;
  createdAt: number;
}

export interface GameSettings {
  language: LanguageMode;
  graphicsQuality: GraphicsQuality;
  weatherPreset: WeatherPreset;
  handPreference: HandPreference;
  gestureSmoothing: number;
  gestureSensitivity: number;
  speedResponse: SpeedResponseMode;
  difficulty: RaceDifficulty;
  cinematicCameraCuts: boolean;
  cameraShake: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  fovBase: number;
  masterVolume: number;
  sfxVolume: number;
  crowdVolume: number;
  commentaryVolume: number;
  commentaryEnabled: boolean;
  musicVolume: number;
  muted: boolean;
  showFps: boolean;
  cameraPreviewMirror: boolean;
  showGestureTutorial: boolean;
}

export interface ReplayFrame {
  time: number;
  athletes: Array<{
    lane: number;
    distance: number;
    speedMs: number;
    animPhase: number;
    animState: AnimationState;
  }>;
}

export interface RaceResultSummary {
  distance: RaceDistance;
  finishTime: number;
  reactionTime: number;
  maxSpeedMs: number;
  avgSpeedMs: number;
  rank: number;
  totalRacers: number;
  rating: 'S' | 'A' | 'B' | 'C';
  xpEarned: number;
  leveledUpFrom?: number;
  leveledUpTo?: number;
  isPersonalBest: boolean;
  previousBest?: number;
  newlyUnlockedAchievements: AchievementId[];
  weather: WeatherPreset;
}

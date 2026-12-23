import { GameSettings, LanguageMode } from '../types/game';

export type CommentaryEventId =
  | 'welcome'
  | 'player_intro'
  | 'camera_calibration'
  | 'race_countdown'
  | 'race_start'
  | 'initial_acceleration'
  | 'increased_speed'
  | 'maximum_sprint'
  | 'mid_race_progress'
  | 'final_stretch'
  | 'approaching_finish'
  | 'finish_crossing'
  | 'victory'
  | 'personal_best'
  | 'level_unlocked'
  | 'achievement_unlocked';

export interface ActiveCommentaryCaption {
  event: CommentaryEventId;
  text: string;
  language: LanguageMode;
  expiresAtMs: number;
}

/**
 * Voice synthesis and on-screen commentary captions are disabled per user preference
 * to keep the screen clean and highlight the Sri Lankan stadium music and crowd audio.
 */
export class CommentaryManager {
  private listeners = new Set<(caption: ActiveCommentaryCaption | null) => void>();

  constructor(_settings: GameSettings) {}

  updateSettings(_settings: GameSettings): void {
    this.stopSpeech();
  }

  subscribe(cb: (caption: ActiveCommentaryCaption | null) => void): () => void {
    this.listeners.add(cb);
    cb(null);
    return () => this.listeners.delete(cb);
  }

  getActiveCaption(_nowMs: number): ActiveCommentaryCaption | null {
    return null;
  }

  trigger(_event: CommentaryEventId, _force = false): void {
    // Intentionally muted: no robotic TTS voice and no on-screen captions
  }

  resetRaceCooldowns(): void {}

  stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }
}

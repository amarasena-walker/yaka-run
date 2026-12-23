import { PlayerFeedbackEntry, RaceDistance } from '../types/game';

const STORAGE_KEY_FEEDBACK = 'yaka_run_feedback_v1';

export class FeedbackManager {
  private entries: PlayerFeedbackEntry[] = [];

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_FEEDBACK);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) this.entries = parsed;
      }
    } catch {
      this.entries = [];
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY_FEEDBACK, JSON.stringify(this.entries));
    } catch {
      // ignore
    }
  }

  submitFeedback(params: {
    playerId: string;
    sentiment: PlayerFeedbackEntry['sentiment'];
    improveAreas: string[];
    comment: string;
    distance: RaceDistance;
  }): PlayerFeedbackEntry {
    const entry: PlayerFeedbackEntry = {
      id: `fb_${Date.now().toString(36)}`,
      playerId: params.playerId,
      sentiment: params.sentiment,
      improveAreas: [...params.improveAreas],
      comment: params.comment.trim().slice(0, 300),
      distance: params.distance,
      timestamp: Date.now(),
    };
    this.entries.unshift(entry);
    if (this.entries.length > 100) this.entries = this.entries.slice(0, 100);
    this.persist();
    return entry;
  }

  getAll(): PlayerFeedbackEntry[] {
    return [...this.entries];
  }

  clearAll(): void {
    this.entries = [];
    this.persist();
  }
}

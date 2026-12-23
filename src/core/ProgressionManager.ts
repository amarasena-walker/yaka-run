import {
  AchievementId,
  BadgeTier,
  LevelDef,
  PLAYER_LEVELS,
  PlayerProfile,
  RaceDistance,
} from '../types/game';

export interface XpBreakdown {
  totalXp: number;
  baseXp: number;
  podiumBonus: number;
  pbBonus: number;
  reactionBonus: number;
}

export class ProgressionManager {
  static getLevelForXp(xp: number): LevelDef {
    let current = PLAYER_LEVELS[0];
    for (const lvl of PLAYER_LEVELS) {
      if (xp >= lvl.minXp) current = lvl;
    }
    return current;
  }

  static getNextLevel(level: number): LevelDef | null {
    return PLAYER_LEVELS.find((l) => l.level === level + 1) ?? null;
  }

  static getLevelProgressPct(xp: number): { current: LevelDef; next: LevelDef | null; pct: number } {
    const current = this.getLevelForXp(xp);
    const next = this.getNextLevel(current.level);
    if (!next) return { current, next: null, pct: 100 };
    const span = Math.max(1, next.minXp - current.minXp);
    const pct = Math.min(100, Math.max(0, ((xp - current.minXp) / span) * 100));
    return { current, next, pct };
  }

  static calculateRaceXp(params: {
    distance: RaceDistance;
    rank: number;
    isPersonalBest: boolean;
    reactionTime: number;
    avgSpeedMs: number;
  }): XpBreakdown {
    // Anti-exploit guard: if player crawled under 1.5 m/s average, award minimal participation XP
    if (params.avgSpeedMs < 1.5) {
      return { totalXp: 15, baseXp: 15, podiumBonus: 0, pbBonus: 0, reactionBonus: 0 };
    }

    const baseXp = params.distance === 200 ? 100 : params.distance === 100 ? 75 : 55;
    const podiumBonus =
      params.rank === 1 ? 65 : params.rank === 2 ? 35 : params.rank === 3 ? 15 : 0;
    const pbBonus = params.isPersonalBest ? 50 : 0;
    const reactionBonus =
      params.reactionTime > 0.1 && params.reactionTime <= 0.22 ? 25 : 0;

    return {
      totalXp: baseXp + podiumBonus + pbBonus + reactionBonus,
      baseXp,
      podiumBonus,
      pbBonus,
      reactionBonus,
    };
  }

  static resolveUnlockedTitles(level: number, achievements: AchievementId[]): string[] {
    const titles = new Set<string>(['Rookie Runner']);
    if (level >= 2) titles.add('Speed Hunter');
    if (level >= 4) titles.add('Fast Feet');
    if (level >= 5) titles.add('Sprint Warrior');
    if (level >= 6) titles.add('Track Champion');
    if (level >= 8 || achievements.includes('stadium_legend')) titles.add('Stadium Legend');
    if (level >= 9) titles.add('Yaka Elite');
    if (level >= 10) titles.add('Yaka Champion');
    if (achievements.includes('speed_champion')) {
      titles.add('Sprint King');
      titles.add('Sprint Queen');
    }
    return Array.from(titles);
  }

  static computeHasCrown(level: number, achievements: AchievementId[]): boolean {
    return (
      level >= 8 ||
      achievements.includes('speed_champion') ||
      achievements.includes('stadium_legend')
    );
  }

  static computeHighestBadgeTier(levelDef: LevelDef, achievements: AchievementId[]): BadgeTier {
    if (achievements.includes('stadium_legend') || levelDef.level >= 10) return 'legendary';
    if (achievements.includes('speed_champion') || levelDef.level >= 8) return 'diamond';
    if (levelDef.level >= 7) return 'platinum';
    if (levelDef.level >= 5) return 'gold';
    if (levelDef.level >= 3) return 'silver';
    return 'bronze';
  }

  static getBadgeVisual(tier: BadgeTier): { label: string; bg: string; border: string; text: string } {
    switch (tier) {
      case 'legendary':
        return { label: 'LEGENDARY', bg: 'linear-gradient(135deg,#8E1538,#E5B847)', border: '#E5B847', text: '#FFFFFF' };
      case 'diamond':
        return { label: 'DIAMOND', bg: 'linear-gradient(135deg,#334155,#94a3b8)', border: '#F7F3E8', text: '#FFFFFF' };
      case 'platinum':
        return { label: 'PLATINUM', bg: 'linear-gradient(135deg,#475569,#cbd5e1)', border: '#E5B847', text: '#171719' };
      case 'gold':
        return { label: 'GOLD', bg: 'linear-gradient(135deg,#b45309,#E5B847)', border: '#F7F3E8', text: '#171719' };
      case 'silver':
        return { label: 'SILVER', bg: 'linear-gradient(135deg,#52525b,#a1a1aa)', border: '#e4e4e7', text: '#171719' };
      default:
        return { label: 'BRONZE', bg: 'linear-gradient(135deg,#7c2d12,#c2410c)', border: '#fb923c', text: '#FFFFFF' };
    }
  }

  static applyProfileProgression(profile: PlayerProfile, xpGained: number): {
    oldLevel: number;
    newLevel: number;
  } {
    const oldLevel = profile.level;
    profile.xp += xpGained;
    const lvlDef = this.getLevelForXp(profile.xp);
    profile.level = lvlDef.level;
    profile.unlockedTitles = this.resolveUnlockedTitles(profile.level, profile.achievements);
    profile.hasCrown = this.computeHasCrown(profile.level, profile.achievements);
    profile.equippedBadgeTier = this.computeHighestBadgeTier(lvlDef, profile.achievements);
    if (profile.level > oldLevel) {
      profile.equippedTitle = lvlDef.title;
    }
    return { oldLevel, newLevel: profile.level };
  }
}

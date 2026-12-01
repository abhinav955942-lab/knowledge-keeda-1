import { BADGE_DEFINITIONS } from '../data/syllabusData';
import type { BadgeDefinition, DifficultyLevel, UserProfile } from '../types/game';

export interface DifficultyMeta {
  id: DifficultyLevel;
  label: string;
  multiplier: number;
  basePoints: number;
  secondsPerQuestion: number;
  description: string;
  badgeStyle: string;
}

export const DIFFICULTY_CONFIG: Record<DifficultyLevel, DifficultyMeta> = {
  foundation: {
    id: 'foundation',
    label: 'Foundation',
    multiplier: 1.0,
    basePoints: 100,
    secondsPerQuestion: 30,
    description: 'Core definitions, primary formulas, and conceptual recall.',
    badgeStyle: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  intermediate: {
    id: 'intermediate',
    label: 'Intermediate',
    multiplier: 1.5,
    basePoints: 150,
    secondsPerQuestion: 25,
    description: 'Applied multi-step problem solving across syllabus chapters.',
    badgeStyle: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  mastery: {
    id: 'mastery',
    label: 'Mastery',
    multiplier: 2.5,
    basePoints: 250,
    secondsPerQuestion: 20,
    description: 'Deep derivations, edge cases, and competitive exam rigor.',
    badgeStyle: 'text-rose-700 bg-rose-50 border-rose-200',
  },
};

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateString(today: Date = new Date()): string {
  const prev = new Date(today);
  prev.setDate(prev.getDate() - 1);
  return getLocalDateString(prev);
}

export function computeNextStreak(
  lastActiveDate: string,
  currentStreak: number,
  longestStreak: number,
  activeDaysCount: number,
  now: Date = new Date()
): {
  nextStreak: number;
  nextLongest: number;
  nextActiveDays: number;
  todayStr: string;
  streakExtendedToday: boolean;
} {
  const todayStr = getLocalDateString(now);
  const yesterdayStr = getYesterdayDateString(now);

  if (lastActiveDate === todayStr) {
    return {
      nextStreak: Math.max(1, currentStreak),
      nextLongest: Math.max(1, longestStreak, currentStreak),
      nextActiveDays: Math.max(1, activeDaysCount),
      todayStr,
      streakExtendedToday: false,
    };
  }

  const nextStreak = lastActiveDate === yesterdayStr ? currentStreak + 1 : 1;
  const nextLongest = Math.max(longestStreak, nextStreak);
  const nextActiveDays = activeDaysCount + 1;

  return {
    nextStreak,
    nextLongest,
    nextActiveDays,
    todayStr,
    streakExtendedToday: true,
  };
}

export function calculateQuestionXp(
  difficulty: DifficultyLevel,
  comboCount: number,
  remainingSeconds: number
): number {
  const cfg = DIFFICULTY_CONFIG[difficulty];
  const comboFactor = 1 + Math.min(comboCount - 1, 4) * 0.25;
  const speedBonus = Math.round(Math.max(0, remainingSeconds) * 2);
  return Math.round(cfg.basePoints * comboFactor) + speedBonus;
}

export function evaluateNewBadges(params: {
  existingBadges: string[];
  newQuizzesCompleted: number;
  nextStreak: number;
  accuracy: number;
  difficulty: DifficultyLevel;
  subjectsStudiedCount: number;
  projectedTotalXp: number;
}): BadgeDefinition[] {
  const owned = new Set(params.existingBadges);
  const unlocked: BadgeDefinition[] = [];

  for (const badge of BADGE_DEFINITIONS) {
    if (owned.has(badge.id)) continue;

    let earned = false;
    switch (badge.id) {
      case 'first_spark':
        earned = params.newQuizzesCompleted >= 1;
        break;
      case 'streak_3':
        earned = params.nextStreak >= 3;
        break;
      case 'streak_7':
        earned = params.nextStreak >= 7;
        break;
      case 'streak_14':
        earned = params.nextStreak >= 14;
        break;
      case 'streak_30':
        earned = params.nextStreak >= 30;
        break;
      case 'flawless_round':
        earned = params.accuracy === 100;
        break;
      case 'mastery_challenger':
        earned = params.difficulty === 'mastery' && params.accuracy >= 80;
        break;
      case 'polymath_3':
        earned = params.subjectsStudiedCount >= 3;
        break;
      case 'team_catalyst':
        earned = params.projectedTotalXp >= 1500;
        break;
      default:
        earned = false;
    }

    if (earned) {
      unlocked.push(badge);
    }
  }

  return unlocked;
}

export function getAccuracyPercent(profile: Pick<UserProfile, 'totalCorrect' | 'totalAnswered'>): number {
  if (!profile.totalAnswered) return 0;
  return Math.min(100, Math.round((profile.totalCorrect / profile.totalAnswered) * 100));
}

export function formatRelativeTime(date?: Date | null): string {
  if (!date) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

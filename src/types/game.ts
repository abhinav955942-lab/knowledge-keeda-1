import type { Timestamp } from 'firebase/firestore';

export type DifficultyLevel = 'foundation' | 'intermediate' | 'mastery';

export type TeamColorKey = 'cobalt' | 'emerald' | 'amber' | 'crimson' | 'slate';

export type AppTab = 'arena' | 'syllabus' | 'leaderboard' | 'progress';

export interface QuizQuestion {
  id: string;
  difficulty: DifficultyLevel;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export type TopicVisibility = 'private' | 'public';

export interface SyllabusUnit {
  id: string;
  subjectId: string;
  unitNumber: number;
  title: string;
  description: string;
  isCustom?: boolean;
  visibility?: TopicVisibility;
  ownerId?: string;
  ownerName?: string;
  teamId?: string;
  questions: QuizQuestion[];
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  summary: string;
  accentClass: string;
  units: SyllabusUnit[];
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  requirementLabel: string;
  bonusXp: number;
  category: 'streak' | 'mastery' | 'team';
  imageUrl?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  teamId: string;
  teamName: string;
  totalXp: number;
  consistencyXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string;
  activeDaysCount: number;
  quizzesCompleted: number;
  totalCorrect: number;
  totalAnswered: number;
  badges: string[];
  subjectsStudied: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UnitProgress {
  uid: string;
  unitId: string;
  subjectId: string;
  attemptsCount: number;
  bestAccuracy: number;
  xpEarned: number;
  clearedDifficulties: DifficultyLevel[];
  lastPracticedAt?: Timestamp;
}

export interface QuizAttempt {
  id?: string;
  uid: string;
  subjectId: string;
  subjectName: string;
  unitId: string;
  unitTitle: string;
  difficulty: DifficultyLevel;
  correctCount: number;
  totalQuestions: number;
  accuracy: number;
  xpEarned: number;
  maxCombo: number;
  createdAt?: Timestamp;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  teamId: string;
  teamName: string;
  totalXp: number;
  consistencyXp: number;
  currentStreak: number;
  longestStreak: number;
  badgeCount: number;
  quizzesCompleted: number;
  accuracyPct: number;
  isPublic: boolean;
  updatedAt?: Timestamp;
}

export interface Team {
  teamId: string;
  name: string;
  motto: string;
  colorKey: TeamColorKey;
  creatorUid: string;
  totalXp: number;
  consistencyXp: number;
  totalStreakDays: number;
  totalBadges: number;
  quizzesCompleted: number;
  memberCount: number;
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeamFeedEvent {
  id?: string;
  uid: string;
  displayName: string;
  teamId: string;
  teamName: string;
  eventType: 'quiz_completed' | 'badge_unlocked' | 'team_joined';
  summary: string;
  xpDelta: number;
  isPublic: boolean;
  createdAt?: Timestamp;
}

export interface CustomTopic {
  id: string;
  ownerId: string;
  ownerName: string;
  teamId: string;
  visibility: TopicVisibility;
  subjectId: string;
  subjectName: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubjectSummaryItem {
  subjectId: string;
  subjectName: string;
  clearedTiers: number;
  totalTiers: number;
  masteryPct: number;
  bestAccuracy: number;
}

export interface SharedReport {
  id: string;
  uid: string;
  displayName: string;
  teamId: string;
  teamName: string;
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  badgeCount: number;
  overallAccuracy: number;
  subjectSummaries: SubjectSummaryItem[];
  isPublic: boolean;
  createdAt?: Timestamp;
}

export interface QuizSessionResult {
  subjectId: string;
  subjectName: string;
  unitId: string;
  unitTitle: string;
  difficulty: DifficultyLevel;
  correctCount: number;
  totalQuestions: number;
  accuracy: number;
  quizXp: number;
  consistencyBonusXp: number;
  totalXpAwarded: number;
  maxCombo: number;
  newStreak: number;
  streakExtendedToday: boolean;
  newlyUnlockedBadges: BadgeDefinition[];
  savedOnline: boolean;
}

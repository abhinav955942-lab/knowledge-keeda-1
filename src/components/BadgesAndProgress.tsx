import React, { useMemo } from 'react';
import { Award, CheckCircle2, Flame, Lock, Share2 } from 'lucide-react';
import { ASSETS, BADGE_DEFINITIONS } from '../data/syllabusData';
import type { QuizAttempt, Subject, UnitProgress, UserProfile } from '../types/game';
import { DIFFICULTY_CONFIG, formatRelativeTime, getAccuracyPercent, getLocalDateString } from '../utils/gameLogic';

interface BadgesAndProgressProps {
  profile: UserProfile | null;
  subjects: Subject[];
  unitProgressMap: Record<string, UnitProgress>;
  attempts: QuizAttempt[];
  isSignedIn: boolean;
  onOpenShareModal: () => void;
  onSignIn: () => void;
}

export const BadgesAndProgress: React.FC<BadgesAndProgressProps> = ({
  profile,
  subjects,
  unitProgressMap,
  attempts,
  isSignedIn,
  onOpenShareModal,
  onSignIn,
}) => {
  const unlockedSet = useMemo(() => new Set(profile?.badges || []), [profile?.badges]);
  const todayStr = getLocalDateString();
  const studiedToday = profile?.lastActiveDate === todayStr;

  // Build 7-day cadence labels ending today
  const sevenDayCadence = useMemo(() => {
    const days: { dateStr: string; label: string; active: boolean }[] = [];
    const streakLen = profile?.currentStreak || 0;
    const anchorOffset = studiedToday ? 0 : 1;

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getLocalDateString(d);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const active =
        streakLen > 0 &&
        i >= anchorOffset &&
        i < streakLen + anchorOffset;
      days.push({ dateStr, label, active });
    }
    return days;
  }, [profile?.currentStreak, studiedToday]);

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <img
          src={ASSETS.streakMedallion}
          alt="Syllabex consistency streak medallion"
          referrerPolicy="no-referrer"
          className="w-20 h-20 rounded-2xl object-cover mx-auto border border-slate-200 mb-5"
        />
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Daily Streaks, Badges &amp; Syllabus Progress
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg mx-auto">
          Sign in with Google to track your chapter-by-chapter accuracy, maintain daily learning streaks, and unlock consistency badges for extra team XP.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const overallAccuracy = profile ? getAccuracyPercent(profile) : 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-indigo-700">Consistency &amp; Mastery Record</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Badges, Daily Streaks &amp; Syllabus Progress
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Daily study builds consecutive streak multipliers (+25 XP/day up to +250 XP) and unlocks consistency medallions that lift your entire team.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenShareModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Share2 className="w-4 h-4" />
          <span>Share All Subjects</span>
        </button>
      </div>

      {/* Streak & Cadence Spotlight */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Current Consistency Streak</p>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-display text-4xl font-bold text-slate-900 tabular-nums">
                  {profile?.currentStreak ?? 0}
                </span>
                <span className="text-sm font-medium text-slate-600">consecutive days</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {studiedToday
                  ? 'Today’s daily session is recorded. Come back tomorrow to extend your streak.'
                  : 'Complete 1 syllabus quiz today to keep your streak alive and earn bonus consistency XP.'}
              </p>
            </div>

            <img
              src={ASSETS.streakMedallion}
              alt="Daily consistency flame medallion"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          </div>

          {/* 7-Day Cadence Strip */}
          <div className="mt-6 pt-5 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
              <span>Last 7 Days</span>
              <span className="tabular-nums">
                Longest Streak: {profile?.longestStreak ?? 0}d · Active Days: {profile?.activeDaysCount ?? 0}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2">
              {sevenDayCadence.map((day) => (
                <div
                  key={day.dateStr}
                  className={`rounded-xl border py-2.5 px-1 text-center ${
                    day.active
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  <p className="text-xs font-medium">{day.label}</p>
                  <div className="mt-1 flex justify-center">
                    {day.active ? (
                      <Flame className="w-4 h-4 text-amber-600" />
                    ) : (
                      <span className="w-4 h-4 inline-block text-xs">—</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-2 gap-5 content-between">
          <div>
            <p className="text-xs text-slate-500">Quizzes Completed</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {profile?.quizzesCompleted ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Overall Accuracy</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
              {overallAccuracy}%
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Consistency Bonus XP</p>
            <p className="mt-1 font-display text-2xl font-bold text-indigo-700 tabular-nums">
              {(profile?.consistencyXp ?? 0).toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Badges Unlocked</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {unlockedSet.size} / {BADGE_DEFINITIONS.length}
            </p>
          </div>
        </div>
      </section>

      {/* Consistency & Mastery Badges */}
      <section aria-label="Consistency badges">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Consistency &amp; Mastery Badges
          </h2>
          <span className="text-xs text-slate-500">
            Each unlocked badge awards bonus team XP
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BADGE_DEFINITIONS.map((badge) => {
            const unlocked = unlockedSet.has(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-5 flex items-start gap-4 ${
                  unlocked
                    ? 'bg-white border-amber-300'
                    : 'bg-slate-50/70 border-slate-200 opacity-85'
                }`}
              >
                <div className="relative shrink-0">
                  <img
                    src={badge.imageUrl || ASSETS.masteryMedallion}
                    alt={badge.name}
                    referrerPolicy="no-referrer"
                    className={`w-14 h-14 rounded-xl object-cover border border-slate-200 ${
                      unlocked ? '' : 'grayscale opacity-60'
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                      {badge.name}
                    </h3>
                    {unlocked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Unlocked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{badge.description}</p>
                  <p className="text-xs font-mono text-slate-500 mt-2 tabular-nums">
                    Goal: {badge.requirementLabel} · +{badge.bonusXp} XP
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subject Mastery & Recent Attempts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Subject-by-Subject Coverage */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-600" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Subject Mastery
            </h2>
          </div>

          <div className="space-y-4">
            {subjects.map((sub) => {
              const totalTiers = sub.units.length * 3;
              const clearedTiers = sub.units.reduce((sum, u) => {
                const prog = unitProgressMap[u.id];
                return sum + (prog?.clearedDifficulties.length || 0);
              }, 0);
              const pct = totalTiers > 0 ? Math.round((clearedTiers / totalTiers) * 100) : 0;

              return (
                <div key={sub.id}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium text-slate-900">{sub.name}</span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      {clearedTiers} / {totalTiers} tiers ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-transform duration-300 origin-left"
                      style={{ transform: `scaleX(${Math.max(0.01, pct / 100)})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Quiz Attempts */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Recent Quiz History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-4">Subject &amp; Unit</th>
                  <th className="py-3 px-4">Hardness</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">XP</th>
                  <th className="py-3 px-4 text-right">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {attempts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No recorded quizzes yet. Finish a round in the Play Arena to see your history.
                    </td>
                  </tr>
                ) : (
                  attempts.map((att) => (
                    <tr key={att.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{att.unitTitle}</p>
                        <p className="text-xs text-slate-500">{att.subjectName}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">
                        {DIFFICULTY_CONFIG[att.difficulty]?.label || att.difficulty}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                        {att.accuracy}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-indigo-700 tabular-nums">
                        +{att.xpEarned}
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-slate-500 tabular-nums">
                        {formatRelativeTime(att.createdAt?.toDate ? att.createdAt.toDate() : null)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};

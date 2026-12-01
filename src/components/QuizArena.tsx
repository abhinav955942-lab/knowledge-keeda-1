import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../data/syllabusData';
import type {
  DifficultyLevel,
  QuizQuestion,
  QuizSessionResult,
  Subject,
  SyllabusUnit,
  Team,
  UnitProgress,
  UserProfile,
} from '../types/game';
import { calculateQuestionXp, DIFFICULTY_CONFIG, getLocalDateString } from '../utils/gameLogic';
import { soundFx } from '../utils/soundFx';

export interface ActiveQuizConfig {
  subject: Subject;
  unit: SyllabusUnit;
  difficulty: DifficultyLevel;
}

interface QuizArenaProps {
  subjects: Subject[];
  profile: UserProfile | null;
  unitProgressMap: Record<string, UnitProgress>;
  teams: Team[];
  activeQuiz: ActiveQuizConfig | null;
  onStartQuiz: (config: ActiveQuizConfig) => void;
  onExitQuiz: () => void;
  onCompleteQuiz: (params: {
    subjectId: string;
    subjectName: string;
    unitId: string;
    unitTitle: string;
    difficulty: DifficultyLevel;
    correctCount: number;
    totalQuestions: number;
    quizXp: number;
    maxCombo: number;
  }) => Promise<QuizSessionResult>;
  onNavigateTab: (tab: 'syllabus' | 'leaderboard' | 'progress') => void;
  onOpenAiModal: () => void;
  onSignIn: () => void;
}

type ArenaState = 'LOBBY' | 'PLAYING' | 'ROUND_SUMMARY';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuizArena: React.FC<QuizArenaProps> = ({
  subjects,
  profile,
  unitProgressMap,
  teams,
  activeQuiz,
  onStartQuiz,
  onExitQuiz,
  onCompleteQuiz,
  onNavigateTab,
  onOpenAiModal,
  onSignIn,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || 'mathematics');
  const [selectedUnitId, setSelectedUnitId] = useState<string>(subjects[0]?.units[0]?.id || '');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>('foundation');

  const [arenaState, setArenaState] = useState<ArenaState>('LOBBY');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(30);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);
  const [lastEarnedDelta, setLastEarnedDelta] = useState(0);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [sessionResult, setSessionResult] = useState<QuizSessionResult | null>(null);
  const [muted, setMuted] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const timerRef = useRef<number | null>(null);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || subjects[0],
    [subjects, selectedSubjectId]
  );

  const selectedUnit = useMemo(() => {
    if (!selectedSubject) return undefined;
    return selectedSubject.units.find((u) => u.id === selectedUnitId) || selectedSubject.units[0];
  }, [selectedSubject, selectedUnitId]);

  useEffect(() => {
    if (selectedSubject && !selectedSubject.units.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(selectedSubject.units[0]?.id || '');
    }
  }, [selectedSubject, selectedUnitId]);

  // Launch quiz whenever activeQuiz prop transitions to a new session
  useEffect(() => {
    if (!activeQuiz) {
      setArenaState('LOBBY');
      return;
    }

    const pool = activeQuiz.unit.questions.filter((q) => q.difficulty === activeQuiz.difficulty);
    const fallbackPool = pool.length > 0 ? pool : activeQuiz.unit.questions;
    const shuffled = [...fallbackPool].sort(() => Math.random() - 0.5);

    setQuestions(shuffled);
    setCurrentIdx(0);
    setSelectedOption(null);
    setTimeLeft(DIFFICULTY_CONFIG[activeQuiz.difficulty].secondsPerQuestion);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setEarnedXp(0);
    setLastEarnedDelta(0);
    setSessionResult(null);
    setArenaState('PLAYING');
  }, [activeQuiz]);

  const currentQuestion = questions[currentIdx];

  // Countdown timer during active question before answer is locked
  useEffect(() => {
    if (arenaState !== 'PLAYING' || !activeQuiz || !currentQuestion || selectedOption !== null) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          // Timed out -> lock as -1 (unanswered incorrect)
          soundFx.playIncorrect();
          setSelectedOption(-1);
          setCombo(0);
          setLastEarnedDelta(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [arenaState, activeQuiz, currentQuestion, selectedOption]);

  const handleAnswer = useCallback(
    (optionIndex: number) => {
      if (selectedOption !== null || !currentQuestion || !activeQuiz) return;
      setSelectedOption(optionIndex);

      const isCorrect = optionIndex === currentQuestion.correctIndex;
      if (isCorrect) {
        const nextCombo = combo + 1;
        const delta = calculateQuestionXp(activeQuiz.difficulty, nextCombo, timeLeft);
        soundFx.playCorrect(nextCombo);
        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setCorrectCount((prev) => prev + 1);
        setEarnedXp((prev) => prev + delta);
        setLastEarnedDelta(delta);
      } else {
        soundFx.playIncorrect();
        setCombo(0);
        setLastEarnedDelta(0);
      }
    },
    [selectedOption, currentQuestion, activeQuiz, combo, timeLeft]
  );

  const handleNextOrFinish = useCallback(async () => {
    if (!activeQuiz) return;

    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((prev) => prev + 1);
      setSelectedOption(null);
      setLastEarnedDelta(0);
      setTimeLeft(DIFFICULTY_CONFIG[activeQuiz.difficulty].secondsPerQuestion);
      return;
    }

    // Finish Quiz & Save Results
    setArenaState('ROUND_SUMMARY');
    soundFx.playVictory();
    setIsSavingResult(true);
    try {
      const result = await onCompleteQuiz({
        subjectId: activeQuiz.subject.id,
        subjectName: activeQuiz.subject.name,
        unitId: activeQuiz.unit.id,
        unitTitle: activeQuiz.unit.title,
        difficulty: activeQuiz.difficulty,
        correctCount,
        totalQuestions: questions.length,
        quizXp: earnedXp,
        maxCombo,
      });
      setSessionResult(result);
    } finally {
      setIsSavingResult(false);
    }
  }, [activeQuiz, currentIdx, questions.length, onCompleteQuiz, correctCount, earnedXp, maxCombo]);

  // Keyboard shortcuts: 1-4 to pick an answer, Enter/Space to continue
  useEffect(() => {
    if (arenaState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (selectedOption === null && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (currentQuestion && idx < currentQuestion.options.length) {
          handleAnswer(idx);
        }
      } else if (selectedOption !== null && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextOrFinish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [arenaState, selectedOption, currentQuestion, handleAnswer, handleNextOrFinish]);

  const toggleMute = () => {
    const next = !muted;
    soundFx.muted = next;
    setMuted(next);
  };

  // Derive user's team rank for KPI strip
  const teamRank = useMemo(() => {
    if (!profile?.teamId || teams.length === 0) return null;
    const idx = teams.findIndex((t) => t.teamId === profile.teamId);
    return idx >= 0 ? idx + 1 : null;
  }, [profile?.teamId, teams]);

  const unitsClearedCount = useMemo(() => {
    return Object.values(unitProgressMap).filter((p) => p.clearedDifficulties.length > 0).length;
  }, [unitProgressMap]);

  const todayStudied = profile?.lastActiveDate === getLocalDateString();

  // --- VIEW 1: LOBBY / QUICK LAUNCH ---
  if (arenaState === 'LOBBY') {
    const totalAvailableUnits = subjects.reduce((sum, s) => sum + s.units.length, 0);
    const diffCfg = DIFFICULTY_CONFIG[selectedDifficulty];

    return (
      <div className="space-y-8">
        {/* 2-Column Hero & Launchpad Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-indigo-700 tracking-wide mb-3">
                Multi-Subject Syllabus Arena · 3 Difficulty Tiers · Live Team Standings
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight max-w-2xl">
                Master your syllabus chapter by chapter, earn daily streaks, and lift your squad.
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Choose a subject, pick a syllabus unit, and challenge yourself at Foundation, Intermediate, or Mastery hardness. Every verified session awards consistency XP and updates your team leaderboard online.
              </p>
            </div>

            {/* Quick Launch Controls */}
            <div className="mt-8 pt-6 border-t border-slate-100 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="arena-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Subject
                  </label>
                  <select
                    id="arena-subject"
                    value={selectedSubject?.id || ''}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name} ({sub.units.length} units)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="arena-unit" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Syllabus Unit
                  </label>
                  <select
                    id="arena-unit"
                    value={selectedUnit?.id || ''}
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {selectedSubject?.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        Unit {String(u.unitNumber).padStart(2, '0')}: {u.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-slate-700">Hardness Level</span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {diffCfg.multiplier}x XP · {diffCfg.secondsPerQuestion}s per question
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
                  {(['foundation', 'intermediate', 'mastery'] as DifficultyLevel[]).map((tier) => {
                    const active = selectedDifficulty === tier;
                    const cfg = DIFFICULTY_CONFIG[tier];
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setSelectedDifficulty(tier)}
                        className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-500">{diffCfg.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={!selectedSubject || !selectedUnit}
                  onClick={() => {
                    if (selectedSubject && selectedUnit) {
                      onStartQuiz({
                        subject: selectedSubject,
                        unit: selectedUnit,
                        difficulty: selectedDifficulty,
                      });
                    }
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAiModal}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-indigo-800 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>AI Quiz from Syllabus</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('syllabus')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Browse Full Syllabus</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[280px]">
            {!heroImgFailed ? (
              <img
                src={ASSETS.heroArena}
                alt="Study instruments including optical prism, brass compass, and gridded syllabus notebooks"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-100 to-indigo-50 flex items-center justify-center p-8">
                <div className="text-center">
                  <Sparkles className="w-10 h-10 text-indigo-600 mx-auto mb-3" />
                  <p className="font-display text-lg font-semibold text-slate-900">Syllabus Study Desk</p>
                </div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 text-white">
              <p className="text-xs font-medium text-slate-200">
                {profile ? `${profile.teamName} · Active Squad` : 'Online Team Competition'}
              </p>
              <p className="font-display text-lg font-semibold mt-1">
                {profile
                  ? todayStudied
                    ? `Today's daily streak is secured (${profile.currentStreak} days)`
                    : 'Complete 1 quiz today to extend your daily streak'
                  : 'Sign in with Google to save progress, streaks & team XP'}
              </p>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column KPI Strip */}
        <section aria-label="Learning metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Daily Learning Streak</p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {profile ? `${profile.currentStreak} days` : '0 days'}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {profile
                ? todayStudied
                  ? `Active today · Best ${profile.longestStreak}d`
                  : `Longest ${profile.longestStreak}d · Due today`
                : 'Sign in to track daily streaks'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Total Syllabus XP</p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {(profile?.totalXp ?? 0).toLocaleString()} XP
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {(profile?.consistencyXp ?? 0).toLocaleString()} consistency bonus
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Team Standing</p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {teamRank ? `#${teamRank} · ${profile?.teamName}` : profile?.teamName || '4 Active Squads'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => onNavigateTab('leaderboard')}
                className="text-indigo-700 hover:underline font-medium"
              >
                Open live leaderboard
              </button>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Syllabus Coverage</p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {unitsClearedCount} / {totalAvailableUnits} units
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {(profile?.badges.length ?? 0)} consistency badges earned
            </p>
          </div>
        </section>
      </div>
    );
  }

  // --- VIEW 2: ACTIVE QUIZ GAME ---
  if (arenaState === 'PLAYING' && activeQuiz && currentQuestion) {
    const diffCfg = DIFFICULTY_CONFIG[activeQuiz.difficulty];
    const progressPct = Math.round(((currentIdx + (selectedOption !== null ? 1 : 0)) / questions.length) * 100);
    const timeRatio = Math.max(0, Math.min(100, (timeLeft / diffCfg.secondsPerQuestion) * 100));
    const isCorrectSelection = selectedOption === currentQuestion.correctIndex;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Quiz HUD */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {activeQuiz.subject.name} · Unit {String(activeQuiz.unit.unitNumber).padStart(2, '0')} · {diffCfg.label} ({diffCfg.multiplier}x XP)
              </p>
              <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
                {activeQuiz.unit.title}
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-xs text-slate-500">Round Score</p>
                <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {earnedXp} XP {combo > 1 ? `· ${combo}x Combo` : ''}
                </p>
              </div>
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                  timeLeft <= 6
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{timeLeft}s</span>
              </div>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onExitQuiz}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
              >
                Quit
              </button>
            </div>
          </div>

          {/* Progress & Timer Bars */}
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span>{progressPct}% complete</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
            <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-transform duration-500 origin-left ${
                  timeLeft <= 6 ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
                style={{ transform: `scaleX(${timeRatio / 100})` }}
              />
            </div>
          </div>
        </div>

        {/* Question Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <h3 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
            {currentQuestion.prompt}
          </h3>

          <div className="mt-6 space-y-3">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectAnswer = idx === currentQuestion.correctIndex;
              const locked = selectedOption !== null;

              let buttonClass =
                'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40 text-slate-900';
              if (locked) {
                if (isCorrectAnswer) {
                  buttonClass = 'border-emerald-500 bg-emerald-50 text-emerald-950';
                } else if (isSelected) {
                  buttonClass = 'border-rose-500 bg-rose-50 text-rose-950';
                } else {
                  buttonClass = 'border-slate-200 bg-slate-50/70 text-slate-400';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={locked}
                  onClick={() => handleAnswer(idx)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border transition-colors flex items-center justify-between gap-4 min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${buttonClass}`}
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-mono font-semibold flex items-center justify-center shrink-0 ${
                        locked && isCorrectAnswer
                          ? 'bg-emerald-600 text-white'
                          : locked && isSelected
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-sm sm:text-base font-medium">{opt}</span>
                  </div>

                  {locked && isCorrectAnswer && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Correct</span>
                    </span>
                  )}
                  {locked && isSelected && !isCorrectAnswer && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 shrink-0">
                      <XCircle className="w-4 h-4" />
                      <span>Incorrect</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback & Syllabus Explanation */}
          {selectedOption !== null && (
            <div className="mt-6 pt-6 border-t border-slate-100 space-y-4">
              <div
                className={`rounded-xl p-4 border ${
                  isCorrectSelection
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                    : 'bg-rose-50/70 border-rose-200 text-rose-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    {isCorrectSelection ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span>Correct Answer</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-700" />
                        <span>{selectedOption === -1 ? 'Time Expired' : 'Incorrect Answer'}</span>
                      </>
                    )}
                  </span>
                  {isCorrectSelection && (
                    <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                      +{lastEarnedDelta} XP
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-700">{currentQuestion.explanation}</p>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 hidden sm:inline">
                  Press Enter to continue
                </span>
                <button
                  type="button"
                  onClick={handleNextOrFinish}
                  className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                >
                  <span>
                    {currentIdx + 1 < questions.length ? 'Next Question' : 'Complete Quiz'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // --- VIEW 3: ROUND SUMMARY ---
  const accuracy =
    questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
        <div>
          <p className="text-xs font-medium text-indigo-700">
            {activeQuiz?.subject.name} · {activeQuiz?.unit.title} ·{' '}
            {activeQuiz ? DIFFICULTY_CONFIG[activeQuiz.difficulty].label : ''}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            {accuracy >= 80
              ? 'Strong syllabus mastery.'
              : accuracy >= 60
              ? 'Solid chapter progress.'
              : 'Good calibration round.'}
          </h2>
        </div>

        <div className="text-right">
          <p className="text-xs font-medium text-slate-500">Status</p>
          <p className="text-sm font-semibold text-slate-900 mt-0.5">
            {isSavingResult
              ? 'Syncing online...'
              : sessionResult?.savedOnline
              ? 'Saved to Team Leaderboard'
              : 'Local Practice (Sign in to save)'}
          </p>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Accuracy</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {accuracy}%
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {correctCount} / {questions.length} correct
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total XP Awarded</p>
          <p className="mt-1 font-display text-2xl font-bold text-indigo-700 tabular-nums">
            +{(sessionResult?.totalXpAwarded ?? earnedXp).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {sessionResult?.consistencyBonusXp
              ? `Includes +${sessionResult.consistencyBonusXp} bonus`
              : 'Quiz performance XP'}
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Best Combo</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {maxCombo}x
          </p>
          <p className="text-xs text-slate-500">Consecutive hits</p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Daily Streak</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums inline-flex items-center gap-1.5">
            <Flame className="w-5 h-5" />
            <span>{sessionResult?.newStreak ?? profile?.currentStreak ?? 0}d</span>
          </p>
          <p className="text-xs text-slate-500">
            {sessionResult?.streakExtendedToday ? 'Extended today' : 'Daily cadence'}
          </p>
        </div>
      </div>

      {/* Newly Unlocked Badges */}
      {sessionResult && sessionResult.newlyUnlockedBadges.length > 0 && (
        <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-5">
          <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm mb-3">
            <Award className="w-4 h-4" />
            <span>New Consistency &amp; Mastery Badges Unlocked</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sessionResult.newlyUnlockedBadges.map((badge) => (
              <div
                key={badge.id}
                className="flex items-center gap-3 bg-white border border-amber-200 rounded-xl p-3"
              >
                <img
                  src={badge.imageUrl || ASSETS.streakMedallion}
                  alt={badge.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{badge.name}</p>
                  <p className="text-xs text-slate-600">{badge.description}</p>
                  <p className="text-xs font-mono font-medium text-amber-700 mt-0.5 tabular-nums">
                    +{badge.bonusXp} Consistency XP
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sign-in prompt if guest */}
      {!profile && (
        <div className="border border-indigo-200 bg-indigo-50/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-700">
            Sign in with Google to persist your syllabus progress, unlock streaks, and boost your team on the live leaderboard.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => activeQuiz && onStartQuiz({ ...activeQuiz })}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Play Again</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onExitQuiz();
            onNavigateTab('syllabus');
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors"
        >
          <span>Choose Another Unit</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onExitQuiz();
            onNavigateTab('leaderboard');
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors"
        >
          <Trophy className="w-4 h-4 text-amber-600" />
          <span>Team Leaderboard</span>
        </button>
      </div>
    </div>
  );
};

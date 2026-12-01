import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Share2, X } from 'lucide-react';
import { SUBJECTS } from './data/syllabusData';
import { auth, googleProvider } from './firebase';
import {
  createAndJoinTeam,
  createCustomTopic,
  createSharedReport,
  deleteCustomTopic,
  ensureUserProfile,
  getSharedReport,
  recordQuizCompletion,
  shareAllMyCustomTopics,
  subscribeCustomTopics,
  subscribeLeaderboard,
  subscribeSharedTopics,
  subscribeTeamFeed,
  subscribeTeams,
  subscribeUserAttempts,
  subscribeUserProfile,
  subscribeUserUnitProgress,
  switchUserTeam,
  updateCustomTopicVisibility,
} from './services/firestoreService';
import type {
  AppTab,
  CustomTopic,
  DifficultyLevel,
  LeaderboardEntry,
  QuizAttempt,
  QuizQuestion,
  QuizSessionResult,
  SharedReport,
  Subject,
  SubjectSummaryItem,
  SyllabusUnit,
  Team,
  TeamColorKey,
  TeamFeedEvent,
  TopicVisibility,
  UnitProgress,
  UserProfile,
} from './types/game';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar } from './components/TopBar';
import { QuizArena, type ActiveQuizConfig } from './components/QuizArena';
import { SyllabusExplorer } from './components/SyllabusExplorer';
import { TeamLeaderboard } from './components/TeamLeaderboard';
import { BadgesAndProgress } from './components/BadgesAndProgress';
import { ShareSubjectsModal } from './components/ShareSubjectsModal';
import { AiSyllabusModal } from './components/AiSyllabusModal';

function SyllabexApp() {
  const [activeTab, setActiveTab] = useState<AppTab>('arena');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [unitProgressMap, setUnitProgressMap] = useState<Record<string, UnitProgress>>({});
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [feedEvents, setFeedEvents] = useState<TeamFeedEvent[]>([]);
  const [customTopics, setCustomTopics] = useState<CustomTopic[]>([]);
  const [sharedTopics, setSharedTopics] = useState<CustomTopic[]>([]);

  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizConfig | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  // Incoming URL share params (?report=... or ?team=...)
  const [incomingReportId, setIncomingReportId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('report');
  });
  const [incomingTeamId, setIncomingTeamId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('team');
  });
  const [viewedReport, setViewedReport] = useState<SharedReport | null>(null);

  // Auth state observer
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        try {
          await ensureUserProfile(nextUser);
        } catch (err) {
          console.error('Failed to ensure user profile:', err);
        }
      } else {
        setProfile(null);
        setUnitProgressMap({});
        setAttempts([]);
        setTeams([]);
        setLeaderboard([]);
        setFeedEvents([]);
        setCustomTopics([]);
        setSharedTopics([]);
      }
    });
    return () => unsub();
  }, []);

  // Attach Firestore onSnapshot listeners only once user is authenticated
  useEffect(() => {
    if (!user) return;

    const unsubs = [
      subscribeUserProfile(user.uid, setProfile),
      subscribeUserUnitProgress(user.uid, setUnitProgressMap),
      subscribeUserAttempts(user.uid, setAttempts),
      subscribeTeams(setTeams),
      subscribeLeaderboard(setLeaderboard),
      subscribeTeamFeed(setFeedEvents),
      subscribeCustomTopics(user.uid, setCustomTopics),
      subscribeSharedTopics(setSharedTopics),
    ];

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user]);

  // Load incoming shared report or join invited team once authenticated
  useEffect(() => {
    if (!user) return;
    if (incomingReportId) {
      getSharedReport(incomingReportId)
        .then((rep) => {
          if (rep) setViewedReport(rep);
        })
        .catch(() => {});
    }
    if (incomingTeamId && profile && profile.teamId !== incomingTeamId) {
      switchUserTeam(user, incomingTeamId)
        .then(() => {
          setIncomingTeamId(null);
          setActiveTab('leaderboard');
        })
        .catch(() => setIncomingTeamId(null));
    }
  }, [user, profile, incomingReportId, incomingTeamId]);

  const allVisibleCustomTopics = useMemo(() => {
    const map = new Map<string, CustomTopic>();
    customTopics.forEach((t) => map.set(t.id, t));
    sharedTopics.forEach((t) => {
      if (!map.has(t.id)) map.set(t.id, t);
    });
    return Array.from(map.values());
  }, [customTopics, sharedTopics]);

  const mergedSubjects: Subject[] = useMemo(() => {
    if (allVisibleCustomTopics.length === 0) return SUBJECTS;

    const grouped = new Map<string, CustomTopic[]>();
    allVisibleCustomTopics.forEach((topic) => {
      const list = grouped.get(topic.subjectName) || [];
      list.push(topic);
      grouped.set(topic.subjectName, list);
    });

    const customSubjects: Subject[] = Array.from(grouped.entries()).map(([subjectName, topics]) => ({
      id: topics[0].subjectId,
      name: subjectName,
      code: 'CUSTOM',
      summary: 'Custom and shared syllabus units contributed by scholars and teammates.',
      accentClass: 'text-indigo-700',
      units: topics.map((t, index) => ({
        id: t.id,
        subjectId: t.subjectId,
        unitNumber: index + 1,
        title: t.title,
        description: t.description,
        isCustom: true,
        visibility: t.visibility,
        ownerId: t.ownerId,
        ownerName: t.ownerName,
        teamId: t.teamId,
        questions: t.questions,
      })),
    }));

    return [...SUBJECTS, ...customSubjects];
  }, [allVisibleCustomTopics]);

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
  }, []);

  const handleStartQuiz = useCallback((config: ActiveQuizConfig) => {
    setActiveQuiz(config);
    setActiveTab('arena');
  }, []);

  const handleExitQuiz = useCallback(() => {
    setActiveQuiz(null);
  }, []);

  const handleCompleteQuiz = useCallback(
    async (params: {
      subjectId: string;
      subjectName: string;
      unitId: string;
      unitTitle: string;
      difficulty: DifficultyLevel;
      correctCount: number;
      totalQuestions: number;
      quizXp: number;
      maxCombo: number;
    }): Promise<QuizSessionResult> => {
      const accuracy =
        params.totalQuestions > 0
          ? Math.round((params.correctCount / params.totalQuestions) * 100)
          : 0;

      if (!user) {
        return {
          ...params,
          accuracy,
          consistencyBonusXp: 0,
          totalXpAwarded: params.quizXp,
          newStreak: 0,
          streakExtendedToday: false,
          newlyUnlockedBadges: [],
          savedOnline: false,
        };
      }

      await ensureUserProfile(user);
      return await recordQuizCompletion({
        user,
        ...params,
      });
    },
    [user]
  );

  const handleSwitchTeam = useCallback(
    async (teamId: string) => {
      if (!user) return;
      await switchUserTeam(user, teamId);
    },
    [user]
  );

  const handleCreateTeam = useCallback(
    async (params: { name: string; motto: string; colorKey: TeamColorKey }) => {
      if (!user) return;
      await createAndJoinTeam({ user, ...params });
    },
    [user]
  );

  const handleCreateCustomTopic = useCallback(
    async (params: {
      subjectName: string;
      title: string;
      description: string;
      visibility: TopicVisibility;
      questions: QuizQuestion[];
    }) => {
      if (!user) return;
      await createCustomTopic({ user, profile, ...params });
    },
    [user, profile]
  );

  const handleSaveGeneratedUnit = useCallback(
    async (params: {
      subjectName: string;
      title: string;
      description: string;
      visibility: TopicVisibility;
      questions: QuizQuestion[];
      launchImmediately: boolean;
      initialDifficulty: DifficultyLevel;
    }) => {
      const cleanSubject = params.subjectName.trim().slice(0, 60) || 'Custom Syllabus';
      const subjectId = `custom_${cleanSubject.toLowerCase()}`
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 64);

      let unitId = `ai_unit_${Date.now().toString(36)}`;
      if (user) {
        unitId = await createCustomTopic({
          user,
          profile,
          subjectName: cleanSubject,
          title: params.title,
          description: params.description,
          visibility: params.visibility,
          questions: params.questions,
        });
      }

      if (params.launchImmediately) {
        const unit: SyllabusUnit = {
          id: unitId,
          subjectId,
          unitNumber: 1,
          title: params.title,
          description: params.description,
          isCustom: true,
          visibility: params.visibility,
          ownerId: user?.uid,
          ownerName: profile?.displayName || user?.displayName || 'Guest Scholar',
          teamId: profile?.teamId,
          questions: params.questions,
        };
        const subject: Subject = {
          id: subjectId,
          name: cleanSubject,
          code: 'AI',
          summary: params.description,
          accentClass: 'text-indigo-700',
          units: [unit],
        };
        handleStartQuiz({
          subject,
          unit,
          difficulty: params.initialDifficulty,
        });
      }
    },
    [user, profile, handleStartQuiz]
  );

  const handleToggleTopicVisibility = useCallback(
    async (topic: CustomTopic) => {
      if (!user) return;
      const nextVis: TopicVisibility = topic.visibility === 'public' ? 'private' : 'public';
      await updateCustomTopicVisibility({
        topicId: topic.id,
        visibility: nextVis,
        ownerName: profile?.displayName || user.displayName || 'Scholar',
        teamId: profile?.teamId || topic.teamId || 'team_apex_euclid',
      });
    },
    [user, profile]
  );

  const handleShareAllCustomTopics = useCallback(async () => {
    if (!user) return 0;
    return await shareAllMyCustomTopics({
      user,
      profile,
      topics: customTopics,
    });
  }, [user, profile, customTopics]);

  const handleCreateSharedReport = useCallback(
    async (summaries: SubjectSummaryItem[]) => {
      if (!user || !profile) {
        throw new Error('Sign in required to publish a shared report.');
      }
      return await createSharedReport({
        user,
        profile,
        subjectSummaries: summaries,
      });
    },
    [user, profile]
  );

  const handleDeleteCustomTopic = useCallback(async (topicId: string) => {
    await deleteCustomTopic(topicId);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab !== 'arena') {
            setActiveQuiz(null);
          }
          setActiveTab(tab);
        }}
        user={user}
        profile={profile}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {authError && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 text-center text-xs font-medium text-rose-800">
          {authError}
        </div>
      )}

      {(incomingReportId || incomingTeamId) && !user && !authLoading && (
        <div className="bg-indigo-50 border-b border-indigo-200 px-4 py-3 text-center text-xs sm:text-sm text-indigo-950 flex flex-wrap items-center justify-center gap-3">
          <span>
            {incomingReportId
              ? 'Sign in with Google to view the shared all-subjects mastery report.'
              : 'Sign in with Google to join the invited squad and sync your syllabus progress.'}
          </span>
          <button
            type="button"
            onClick={handleSignIn}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
          >
            Sign in with Google
          </button>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {viewedReport && (
          <section className="mb-8 bg-white border border-indigo-200 rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-medium text-indigo-700">
                  Shared All-Subjects Mastery Report · {viewedReport.teamName}
                </p>
                <h2 className="font-display text-xl font-bold text-slate-900 mt-1">
                  {viewedReport.displayName} — {viewedReport.totalXp.toLocaleString()} XP ·{' '}
                  {viewedReport.currentStreak}d Streak · {viewedReport.overallAccuracy}% Accuracy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewedReport(null);
                  setIncomingReportId(null);
                  window.history.replaceState({}, '', window.location.pathname);
                }}
                aria-label="Close shared report"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {viewedReport.subjectSummaries.map((sub) => (
                <div
                  key={sub.subjectId}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-medium text-slate-900 truncate">
                    {sub.subjectName}
                  </span>
                  <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums shrink-0">
                    {sub.masteryPct}% ({sub.clearedTiers}/{sub.totalTiers})
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'arena' && (
          <QuizArena
            subjects={mergedSubjects}
            profile={profile}
            unitProgressMap={unitProgressMap}
            teams={teams}
            activeQuiz={activeQuiz}
            onStartQuiz={handleStartQuiz}
            onExitQuiz={handleExitQuiz}
            onCompleteQuiz={handleCompleteQuiz}
            onNavigateTab={(t) => setActiveTab(t)}
            onOpenAiModal={() => setAiModalOpen(true)}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'syllabus' && (
          <SyllabusExplorer
            subjects={mergedSubjects}
            unitProgressMap={unitProgressMap}
            customTopics={allVisibleCustomTopics}
            currentUid={user?.uid || null}
            isSignedIn={Boolean(user)}
            onStartQuiz={handleStartQuiz}
            onCreateCustomTopic={handleCreateCustomTopic}
            onToggleTopicVisibility={handleToggleTopicVisibility}
            onDeleteCustomTopic={handleDeleteCustomTopic}
            onOpenShareModal={() => setShareModalOpen(true)}
            onOpenAiModal={() => setAiModalOpen(true)}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'leaderboard' && (
          <TeamLeaderboard
            teams={teams}
            leaderboard={leaderboard}
            feedEvents={feedEvents}
            profile={profile}
            isSignedIn={Boolean(user)}
            onSignIn={handleSignIn}
            onSwitchTeam={handleSwitchTeam}
            onCreateTeam={handleCreateTeam}
          />
        )}

        {activeTab === 'progress' && (
          <BadgesAndProgress
            profile={profile}
            subjects={mergedSubjects}
            unitProgressMap={unitProgressMap}
            attempts={attempts}
            isSignedIn={Boolean(user)}
            onOpenShareModal={() => setShareModalOpen(true)}
            onSignIn={handleSignIn}
          />
        )}
      </main>

      <ShareSubjectsModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        subjects={mergedSubjects}
        unitProgressMap={unitProgressMap}
        customTopics={customTopics}
        profile={profile}
        isSignedIn={Boolean(user)}
        onSignIn={handleSignIn}
        onCreateSharedReport={handleCreateSharedReport}
        onShareAllCustomTopics={handleShareAllCustomTopics}
      />

      <AiSyllabusModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        isSignedIn={Boolean(user)}
        onSignIn={handleSignIn}
        onSaveGeneratedUnit={handleSaveGeneratedUnit}
      />

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Syllabex · Multi-Subject Syllabus Quiz &amp; Team Consistency Arena</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-indigo-700 hover:underline font-medium"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share All Subjects</span>
            </button>
            <span>5 Core Subjects · 3 Hardness Tiers · Live Online Team Standings</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SyllabexApp />
    </ErrorBoundary>
  );
}

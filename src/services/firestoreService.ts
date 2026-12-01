import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_TEAMS } from '../data/syllabusData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CustomTopic,
  DifficultyLevel,
  LeaderboardEntry,
  QuizAttempt,
  QuizQuestion,
  QuizSessionResult,
  SharedReport,
  SubjectSummaryItem,
  Team,
  TeamColorKey,
  TeamFeedEvent,
  TopicVisibility,
  UnitProgress,
  UserProfile,
} from '../types/game';
import {
  computeNextStreak,
  evaluateNewBadges,
  getAccuracyPercent,
} from '../utils/gameLogic';

function sanitizeDisplayName(name: string | null | undefined, email: string | null | undefined): string {
  const raw = (name || email?.split('@')[0] || 'Scholar').trim();
  return raw.slice(0, 80) || 'Scholar';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || 'custom_id';
}

export async function ensureDefaultTeams(creatorUid: string): Promise<void> {
  const teamsPath = 'teams';
  try {
    const q = query(collection(db, teamsPath), where('isPublic', '==', true), limit(25));
    const snap = await getDocs(q);
    const existingIds = new Set(snap.docs.map((d) => d.id));

    for (const seed of DEFAULT_TEAMS) {
      if (!existingIds.has(seed.teamId)) {
        await setDoc(doc(db, teamsPath, seed.teamId), {
          teamId: seed.teamId,
          name: seed.name,
          motto: seed.motto,
          colorKey: seed.colorKey,
          creatorUid,
          totalXp: 0,
          consistencyXp: 0,
          totalStreakDays: 0,
          totalBadges: 0,
          quizzesCompleted: 0,
          memberCount: 0,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, teamsPath);
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const existingUserSnap = await getDoc(userRef);
    if (existingUserSnap.exists()) {
      return;
    }

    await ensureDefaultTeams(user.uid);

    // Deterministically assign initial squad from default teams
    const hash = user.uid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const defaultTeam = DEFAULT_TEAMS[hash % DEFAULT_TEAMS.length];

    const displayName = sanitizeDisplayName(user.displayName, user.email);
    const email = (user.email || 'user@example.com').slice(0, 160);
    const photoURL = (user.photoURL || '').slice(0, 500);

    await runTransaction(db, async (tx) => {
      const uSnap = await tx.get(userRef);
      if (uSnap.exists()) return;

      const teamRef = doc(db, 'teams', defaultTeam.teamId);
      const teamSnap = await tx.get(teamRef);
      if (!teamSnap.exists()) {
        throw new Error(`Missing team ${defaultTeam.teamId}`);
      }
      const teamData = teamSnap.data() as Team;

      const leaderboardRef = doc(db, 'leaderboard', user.uid);
      const feedId = `join_${user.uid}_${Date.now()}`.slice(0, 80);
      const feedRef = doc(db, 'teamFeed', feedId);

      tx.set(userRef, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        teamId: defaultTeam.teamId,
        teamName: teamData.name.slice(0, 60),
        totalXp: 0,
        consistencyXp: 0,
        currentStreak: 0,
        longestStreak: 0,
        lastActiveDate: '',
        activeDaysCount: 0,
        quizzesCompleted: 0,
        totalCorrect: 0,
        totalAnswered: 0,
        badges: [],
        subjectsStudied: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(leaderboardRef, {
        uid: user.uid,
        displayName,
        teamId: defaultTeam.teamId,
        teamName: teamData.name.slice(0, 60),
        totalXp: 0,
        consistencyXp: 0,
        currentStreak: 0,
        longestStreak: 0,
        badgeCount: 0,
        quizzesCompleted: 0,
        accuracyPct: 0,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });

      tx.update(teamRef, {
        memberCount: (teamData.memberCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      tx.set(feedRef, {
        uid: user.uid,
        displayName,
        teamId: defaultTeam.teamId,
        teamName: teamData.name.slice(0, 60),
        eventType: 'team_joined',
        summary: `${displayName} joined ${teamData.name}`.slice(0, 180),
        xpDelta: 0,
        isPublic: true,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeUserUnitProgress(
  uid: string,
  onData: (progressMap: Record<string, UnitProgress>) => void
): Unsubscribe {
  const path = `users/${uid}/unitProgress`;
  const q = query(collection(db, path), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, UnitProgress> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as UnitProgress;
        map[data.unitId] = data;
      });
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserAttempts(
  uid: string,
  onData: (attempts: QuizAttempt[]) => void
): Unsubscribe {
  const path = `users/${uid}/attempts`;
  const q = query(collection(db, path), where('uid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<QuizAttempt, 'id'>),
        }))
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        })
        .slice(0, 20);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeTeams(onData: (teams: Team[]) => void): Unsubscribe {
  const path = 'teams';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Team)
        .sort((a, b) => (b.totalXp || 0) - (a.totalXp || 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeLeaderboard(onData: (entries: LeaderboardEntry[]) => void): Unsubscribe {
  const path = 'leaderboard';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as LeaderboardEntry)
        .sort((a, b) => (b.totalXp || 0) - (a.totalXp || 0));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeTeamFeed(onData: (events: TeamFeedEvent[]) => void): Unsubscribe {
  const path = 'teamFeed';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const events = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamFeedEvent, 'id'>),
        }))
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        })
        .slice(0, 15);
      onData(events);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeCustomTopics(
  uid: string,
  onData: (topics: CustomTopic[]) => void
): Unsubscribe {
  const path = 'customTopics';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data() as Partial<CustomTopic>;
          return {
            id: d.id,
            ownerId: data.ownerId || uid,
            ownerName: data.ownerName || 'Scholar',
            teamId: data.teamId || 'team_apex_euclid',
            visibility: (data.visibility as TopicVisibility) || 'private',
            subjectId: data.subjectId || 'custom',
            subjectName: data.subjectName || 'Custom',
            title: data.title || 'Untitled Unit',
            description: data.description || '',
            questions: data.questions || [],
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          } as CustomTopic;
        })
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSharedTopics(onData: (topics: CustomTopic[]) => void): Unsubscribe {
  const path = 'customTopics';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CustomTopic, 'id'>),
        }))
        .sort((a, b) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function recordQuizCompletion(params: {
  user: User;
  subjectId: string;
  subjectName: string;
  unitId: string;
  unitTitle: string;
  difficulty: DifficultyLevel;
  correctCount: number;
  totalQuestions: number;
  quizXp: number;
  maxCombo: number;
}): Promise<QuizSessionResult> {
  const { user, subjectId, subjectName, unitId, unitTitle, difficulty, correctCount, totalQuestions, quizXp, maxCombo } =
    params;

  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const clampedQuizXp = Math.max(0, Math.min(3000, Math.round(quizXp)));
  const safeUnitId = sanitizeId(unitId);
  const safeSubjectId = sanitizeId(subjectId);

  const userRef = doc(db, 'users', user.uid);
  const leaderboardRef = doc(db, 'leaderboard', user.uid);
  const unitProgressRef = doc(db, 'users', user.uid, 'unitProgress', safeUnitId);
  const attemptId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const attemptRef = doc(db, 'users', user.uid, 'attempts', attemptId);

  let resultPayload: QuizSessionResult | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile missing during quiz completion.');
      }
      const profile = userSnap.data() as UserProfile;
      const teamRef = doc(db, 'teams', profile.teamId);
      const teamSnap = await tx.get(teamRef);
      const unitSnap = await tx.get(unitProgressRef);
      const lbSnap = await tx.get(leaderboardRef);

      const streakCalc = computeNextStreak(
        profile.lastActiveDate || '',
        profile.currentStreak || 0,
        profile.longestStreak || 0,
        profile.activeDaysCount || 0
      );

      // Daily streak bonus: +25 XP per consecutive day (capped at +250) on first quiz of the day
      const dailyStreakXp = streakCalc.streakExtendedToday
        ? Math.min(250, streakCalc.nextStreak * 25)
        : 0;

      const subjectsSet = new Set(profile.subjectsStudied || []);
      subjectsSet.add(safeSubjectId);
      const nextSubjects = Array.from(subjectsSet).slice(0, 32);

      const nextQuizzesCompleted = (profile.quizzesCompleted || 0) + 1;
      const prelimTotalXp = (profile.totalXp || 0) + clampedQuizXp + dailyStreakXp;

      const newBadges = evaluateNewBadges({
        existingBadges: profile.badges || [],
        newQuizzesCompleted: nextQuizzesCompleted,
        nextStreak: streakCalc.nextStreak,
        accuracy,
        difficulty,
        subjectsStudiedCount: nextSubjects.length,
        projectedTotalXp: prelimTotalXp,
      });

      const badgeBonusXp = Math.min(
        1750,
        newBadges.reduce((sum, b) => sum + b.bonusXp, 0)
      );
      const consistencyBonusXp = Math.min(2000, dailyStreakXp + badgeBonusXp);
      const totalXpAwarded = Math.min(5000, clampedQuizXp + consistencyBonusXp);

      const nextTotalXp = (profile.totalXp || 0) + totalXpAwarded;
      const nextConsistencyXp = (profile.consistencyXp || 0) + consistencyBonusXp;
      const nextTotalCorrect = (profile.totalCorrect || 0) + correctCount;
      const nextTotalAnswered = (profile.totalAnswered || 0) + totalQuestions;
      const nextBadges = Array.from(
        new Set([...(profile.badges || []), ...newBadges.map((b) => b.id)])
      ).slice(0, 32);

      const displayName = sanitizeDisplayName(user.displayName || profile.displayName, user.email);
      const accuracyPct = getAccuracyPercent({
        totalCorrect: nextTotalCorrect,
        totalAnswered: nextTotalAnswered,
      });

      tx.update(userRef, {
        displayName,
        photoURL: (user.photoURL || profile.photoURL || '').slice(0, 500),
        totalXp: nextTotalXp,
        consistencyXp: nextConsistencyXp,
        currentStreak: streakCalc.nextStreak,
        longestStreak: streakCalc.nextLongest,
        lastActiveDate: streakCalc.todayStr,
        activeDaysCount: streakCalc.nextActiveDays,
        quizzesCompleted: nextQuizzesCompleted,
        totalCorrect: nextTotalCorrect,
        totalAnswered: nextTotalAnswered,
        badges: nextBadges,
        subjectsStudied: nextSubjects,
        updatedAt: serverTimestamp(),
      });

      if (lbSnap.exists()) {
        tx.update(leaderboardRef, {
          displayName,
          totalXp: nextTotalXp,
          consistencyXp: nextConsistencyXp,
          currentStreak: streakCalc.nextStreak,
          longestStreak: streakCalc.nextLongest,
          badgeCount: nextBadges.length,
          quizzesCompleted: nextQuizzesCompleted,
          accuracyPct,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(leaderboardRef, {
          uid: user.uid,
          displayName,
          teamId: profile.teamId,
          teamName: profile.teamName,
          totalXp: nextTotalXp,
          consistencyXp: nextConsistencyXp,
          currentStreak: streakCalc.nextStreak,
          longestStreak: streakCalc.nextLongest,
          badgeCount: nextBadges.length,
          quizzesCompleted: nextQuizzesCompleted,
          accuracyPct,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      }

      if (unitSnap.exists()) {
        const existingUnit = unitSnap.data() as UnitProgress;
        const cleared = Array.from(
          new Set([...(existingUnit.clearedDifficulties || []), ...(accuracy >= 60 ? [difficulty] : [])])
        ).slice(0, 5);
        tx.update(unitProgressRef, {
          attemptsCount: (existingUnit.attemptsCount || 0) + 1,
          bestAccuracy: Math.max(existingUnit.bestAccuracy || 0, accuracy),
          xpEarned: (existingUnit.xpEarned || 0) + totalXpAwarded,
          clearedDifficulties: cleared,
          lastPracticedAt: serverTimestamp(),
        });
      } else {
        tx.set(unitProgressRef, {
          uid: user.uid,
          unitId: safeUnitId,
          subjectId: safeSubjectId,
          attemptsCount: 1,
          bestAccuracy: accuracy,
          xpEarned: totalXpAwarded,
          clearedDifficulties: accuracy >= 60 ? [difficulty] : [],
          lastPracticedAt: serverTimestamp(),
        });
      }

      tx.set(attemptRef, {
        uid: user.uid,
        subjectId: safeSubjectId,
        subjectName: subjectName.slice(0, 80),
        unitId: safeUnitId,
        unitTitle: unitTitle.slice(0, 100),
        difficulty,
        correctCount,
        totalQuestions,
        accuracy,
        xpEarned: totalXpAwarded,
        maxCombo,
        createdAt: serverTimestamp(),
      });

      if (teamSnap.exists()) {
        const team = teamSnap.data() as Team;
        const streakDelta = streakCalc.streakExtendedToday ? 1 : 0;
        tx.update(teamRef, {
          totalXp: (team.totalXp || 0) + totalXpAwarded,
          consistencyXp: (team.consistencyXp || 0) + consistencyBonusXp,
          totalStreakDays: (team.totalStreakDays || 0) + streakDelta,
          totalBadges: (team.totalBadges || 0) + newBadges.length,
          quizzesCompleted: (team.quizzesCompleted || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }

      const feedId = `quiz_${user.uid}_${Date.now()}`.slice(0, 80);
      const feedRef = doc(db, 'teamFeed', feedId);
      const feedSummary =
        newBadges.length > 0
          ? `${displayName} earned ${newBadges[0].name} on ${unitTitle} (${accuracy}%)`
          : `${displayName} completed ${unitTitle} · ${accuracy}% on ${difficulty}`;

      tx.set(feedRef, {
        uid: user.uid,
        displayName,
        teamId: profile.teamId,
        teamName: profile.teamName,
        eventType: newBadges.length > 0 ? 'badge_unlocked' : 'quiz_completed',
        summary: feedSummary.slice(0, 180),
        xpDelta: totalXpAwarded,
        isPublic: true,
        createdAt: serverTimestamp(),
      });

      resultPayload = {
        subjectId: safeSubjectId,
        subjectName,
        unitId: safeUnitId,
        unitTitle,
        difficulty,
        correctCount,
        totalQuestions,
        accuracy,
        quizXp: clampedQuizXp,
        consistencyBonusXp,
        totalXpAwarded,
        maxCombo,
        newStreak: streakCalc.nextStreak,
        streakExtendedToday: streakCalc.streakExtendedToday,
        newlyUnlockedBadges: newBadges,
        savedOnline: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  return resultPayload!;
}

export async function switchUserTeam(user: User, newTeamId: string): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', user.uid);
      const lbRef = doc(db, 'leaderboard', user.uid);
      const newTeamRef = doc(db, 'teams', newTeamId);

      const userSnap = await tx.get(userRef);
      const newTeamSnap = await tx.get(newTeamRef);
      if (!userSnap.exists() || !newTeamSnap.exists()) {
        throw new Error('User or target team does not exist.');
      }

      const profile = userSnap.data() as UserProfile;
      if (profile.teamId === newTeamId) return;

      const oldTeamRef = doc(db, 'teams', profile.teamId);
      const oldTeamSnap = await tx.get(oldTeamRef);
      const newTeam = newTeamSnap.data() as Team;

      tx.update(userRef, {
        teamId: newTeamId,
        teamName: newTeam.name.slice(0, 60),
        updatedAt: serverTimestamp(),
      });

      tx.update(lbRef, {
        teamId: newTeamId,
        teamName: newTeam.name.slice(0, 60),
        updatedAt: serverTimestamp(),
      });

      if (oldTeamSnap.exists()) {
        const oldTeam = oldTeamSnap.data() as Team;
        tx.update(oldTeamRef, {
          memberCount: Math.max(0, (oldTeam.memberCount || 0) - 1),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(newTeamRef, {
        memberCount: (newTeam.memberCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      const feedRef = doc(db, 'teamFeed', `join_${user.uid}_${Date.now()}`.slice(0, 80));
      tx.set(feedRef, {
        uid: user.uid,
        displayName: profile.displayName,
        teamId: newTeamId,
        teamName: newTeam.name.slice(0, 60),
        eventType: 'team_joined',
        summary: `${profile.displayName} joined ${newTeam.name}`.slice(0, 180),
        xpDelta: 0,
        isPublic: true,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAndJoinTeam(params: {
  user: User;
  name: string;
  motto: string;
  colorKey: TeamColorKey;
}): Promise<void> {
  const slug = params.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const teamId = `team_${slug || 'squad'}_${Date.now().toString(36)}`.slice(0, 64);

  try {
    // Step 1: Create the new team document cleanly (initial stats = 0)
    await setDoc(doc(db, 'teams', teamId), {
      teamId,
      name: params.name.trim().slice(0, 60),
      motto: params.motto.trim().slice(0, 120) || 'Consistent daily mastery together.',
      colorKey: params.colorKey,
      creatorUid: params.user.uid,
      totalXp: 0,
      consistencyXp: 0,
      totalStreakDays: 0,
      totalBadges: 0,
      quizzesCompleted: 0,
      memberCount: 0,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Step 2: Switch user into the newly created team
    await switchUserTeam(params.user, teamId);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teams/${teamId}`);
  }
}

export async function createCustomTopic(params: {
  user: User;
  profile: UserProfile | null;
  subjectName: string;
  title: string;
  description: string;
  visibility: TopicVisibility;
  questions: QuizQuestion[];
}): Promise<string> {
  const topicId = `topic_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  const subjectId = sanitizeId(`custom_${params.subjectName.toLowerCase()}`);
  const ownerName = sanitizeDisplayName(
    params.user.displayName || params.profile?.displayName,
    params.user.email
  );
  const teamId = sanitizeId(params.profile?.teamId || 'team_apex_euclid');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'customTopics', topicId), {
      ownerId: params.user.uid,
      ownerName,
      teamId,
      visibility: params.visibility,
      subjectId,
      subjectName: params.subjectName.trim().slice(0, 60),
      title: params.title.trim().slice(0, 100),
      description: params.description.trim().slice(0, 240),
      questions: params.questions.slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customTopics/${topicId}`);
  }
  return topicId;
}

export async function updateCustomTopicVisibility(params: {
  topicId: string;
  visibility: TopicVisibility;
  ownerName: string;
  teamId: string;
}): Promise<void> {
  const path = `customTopics/${params.topicId}`;
  try {
    await updateDoc(doc(db, 'customTopics', params.topicId), {
      visibility: params.visibility,
      ownerName: params.ownerName.slice(0, 80) || 'Scholar',
      teamId: sanitizeId(params.teamId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shareAllMyCustomTopics(params: {
  user: User;
  profile: UserProfile | null;
  topics: CustomTopic[];
}): Promise<number> {
  const privateTopics = params.topics.filter((t) => t.visibility !== 'public');
  if (privateTopics.length === 0) return 0;

  const ownerName = sanitizeDisplayName(
    params.user.displayName || params.profile?.displayName,
    params.user.email
  );
  const teamId = sanitizeId(params.profile?.teamId || 'team_apex_euclid');

  try {
    const batch = writeBatch(db);
    privateTopics.slice(0, 30).forEach((topic) => {
      batch.update(doc(db, 'customTopics', topic.id), {
        visibility: 'public',
        ownerName,
        teamId,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return privateTopics.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'customTopics');
  }
}

export async function deleteCustomTopic(topicId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customTopics', topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `customTopics/${topicId}`);
  }
}

export async function createSharedReport(params: {
  user: User;
  profile: UserProfile;
  subjectSummaries: SubjectSummaryItem[];
}): Promise<string> {
  const reportId = `rep_${params.user.uid.slice(0, 8)}_${Date.now().toString(36)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  const path = `sharedReports/${reportId}`;
  const overallAccuracy = getAccuracyPercent(params.profile);

  try {
    await setDoc(doc(db, 'sharedReports', reportId), {
      uid: params.user.uid,
      displayName: sanitizeDisplayName(
        params.user.displayName || params.profile.displayName,
        params.user.email
      ),
      teamId: sanitizeId(params.profile.teamId),
      teamName: (params.profile.teamName || 'Squad').slice(0, 60),
      totalXp: Math.round(params.profile.totalXp || 0),
      currentStreak: Math.round(params.profile.currentStreak || 0),
      longestStreak: Math.round(params.profile.longestStreak || 0),
      badgeCount: (params.profile.badges || []).length,
      overallAccuracy,
      subjectSummaries: params.subjectSummaries.slice(0, 32),
      isPublic: true,
      createdAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function getSharedReport(reportId: string): Promise<SharedReport | null> {
  const safeId = sanitizeId(reportId);
  const path = `sharedReports/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedReports', safeId));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<SharedReport, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

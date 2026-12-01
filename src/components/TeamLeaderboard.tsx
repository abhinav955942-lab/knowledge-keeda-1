import React, { useMemo, useState } from 'react';
import { Award, Flame, Plus, Shield, Users, X } from 'lucide-react';
import { ASSETS } from '../data/syllabusData';
import type {
  LeaderboardEntry,
  Team,
  TeamColorKey,
  TeamFeedEvent,
  UserProfile,
} from '../types/game';
import { formatRelativeTime } from '../utils/gameLogic';

interface TeamLeaderboardProps {
  teams: Team[];
  leaderboard: LeaderboardEntry[];
  feedEvents: TeamFeedEvent[];
  profile: UserProfile | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSwitchTeam: (teamId: string) => Promise<void>;
  onCreateTeam: (params: { name: string; motto: string; colorKey: TeamColorKey }) => Promise<void>;
}

const TEAM_SWATCHES: Record<TeamColorKey, string> = {
  cobalt: 'bg-indigo-600',
  emerald: 'bg-emerald-600',
  amber: 'bg-amber-600',
  crimson: 'bg-rose-600',
  slate: 'bg-slate-700',
};

export const TeamLeaderboard: React.FC<TeamLeaderboardProps> = ({
  teams,
  leaderboard,
  feedEvents,
  profile,
  isSignedIn,
  onSignIn,
  onSwitchTeam,
  onCreateTeam,
}) => {
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamMotto, setNewTeamMotto] = useState('');
  const [newTeamColor, setNewTeamColor] = useState<TeamColorKey>('cobalt');
  const [busyTeamId, setBusyTeamId] = useState<string | null>(null);
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [teamError, setTeamError] = useState('');
  const [crestFailed, setCrestFailed] = useState(false);

  const filteredPlayers = useMemo(() => {
    if (selectedTeamFilter === 'all') return leaderboard;
    return leaderboard.filter((entry) => entry.teamId === selectedTeamFilter);
  }, [leaderboard, selectedTeamFilter]);

  const handleJoin = async (teamId: string) => {
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setBusyTeamId(teamId);
    try {
      await onSwitchTeam(teamId);
    } finally {
      setBusyTeamId(null);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamError('');
    if (newTeamName.trim().length < 2) {
      setTeamError('Team name must be at least 2 characters.');
      return;
    }
    setCreatingTeam(true);
    try {
      await onCreateTeam({
        name: newTeamName.trim(),
        motto: newTeamMotto.trim() || 'Daily consistency wins the syllabus.',
        colorKey: newTeamColor,
      });
      setNewTeamName('');
      setNewTeamMotto('');
      setShowCreateModal(false);
    } catch {
      setTeamError('Could not create team. Please try again.');
    } finally {
      setCreatingTeam(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-2xl mx-auto">
        <div className="w-20 h-20 mx-auto rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 mb-5">
          {!crestFailed ? (
            <img
              src={ASSETS.teamCrest}
              alt="Syllabex varsity team crest"
              referrerPolicy="no-referrer"
              onError={() => setCrestFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-indigo-600">
              <Shield className="w-8 h-8" />
            </div>
          )}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Teamwise Online Leaderboard
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg mx-auto">
          Sign in with Google to view live team standings, join or create a squad, and stream real-time streak and badge contributions across teams.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
        >
          Sign in with Google to Join Live Standings
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-indigo-700">
            Online Live Sync · Consistency Rewards + Syllabus XP
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Teamwise Leaderboard
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Teams earn points from both quiz performance and consistency streaks or unlocked badges. Every quiz updates squad totals live.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Team</span>
        </button>
      </div>

      {/* Team Standings Grid */}
      <section aria-label="Team standings">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Squad Standings ({teams.length})
          </h2>
          <span className="text-xs text-slate-500">Ranked by total team XP</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {teams.map((team, idx) => {
            const isMyTeam = profile?.teamId === team.teamId;
            return (
              <div
                key={team.teamId}
                className={`bg-white rounded-2xl p-5 border transition-colors ${
                  isMyTeam ? 'border-indigo-400 ring-1 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl ${TEAM_SWATCHES[team.colorKey]} text-white font-display font-bold text-sm flex items-center justify-center shrink-0 tabular-nums`}
                    >
                      #{idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-base font-bold text-slate-900 truncate">
                          {team.name}
                        </h3>
                        {isMyTeam && (
                          <span className="text-xs font-semibold text-indigo-700 shrink-0">
                            · Your Squad
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{team.motto}</p>
                    </div>
                  </div>

                  {!isMyTeam && (
                    <button
                      type="button"
                      disabled={busyTeamId === team.teamId}
                      onClick={() => handleJoin(team.teamId)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {busyTeamId === team.teamId ? 'Joining...' : 'Join Team'}
                    </button>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-4 gap-3 text-left">
                  <div>
                    <p className="text-xs text-slate-500">Total XP</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {team.totalXp.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Streak Days</p>
                    <p className="font-mono text-sm font-semibold text-amber-700 tabular-nums mt-0.5">
                      {team.totalStreakDays}d
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Badges</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {team.totalBadges}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Members</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {team.memberCount}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Player Standings + Live Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Individual Player Rankings */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Player Standings
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedTeamFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                  selectedTeamFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Teams
              </button>
              {teams.slice(0, 4).map((t) => (
                <button
                  key={t.teamId}
                  type="button"
                  onClick={() => setSelectedTeamFilter(t.teamId)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                    selectedTeamFilter === t.teamId
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Scholar</th>
                  <th className="py-3 px-4">Team</th>
                  <th className="py-3 px-4 text-right">Streak</th>
                  <th className="py-3 px-4 text-right">Badges</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-right">Total XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      No scholars in this filter yet. Complete a quiz to claim the top spot.
                    </td>
                  </tr>
                ) : (
                  filteredPlayers.map((entry, idx) => {
                    const isSelf = profile?.uid === entry.uid;
                    return (
                      <tr
                        key={entry.uid}
                        className={isSelf ? 'bg-indigo-50/60 font-medium' : 'hover:bg-slate-50/60'}
                      >
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="py-3.5 px-4 text-slate-900">
                          {entry.displayName}
                          {isSelf && (
                            <span className="ml-1.5 text-xs text-indigo-700 font-semibold">(You)</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 text-xs">{entry.teamName}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-amber-700 tabular-nums">
                          <span className="inline-flex items-center gap-1 justify-end">
                            <Flame className="w-3.5 h-3.5" />
                            {entry.currentStreak}d
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                          <span className="inline-flex items-center gap-1 justify-end">
                            <Award className="w-3.5 h-3.5 text-indigo-600" />
                            {entry.badgeCount}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                          {entry.accuracyPct}%
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {entry.totalXp.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live Team Activity Feed */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Live Squad Activity
            </h2>
            <span className="text-xs text-emerald-700 font-medium">Real-time sync</span>
          </div>

          <div className="mt-4 space-y-4">
            {feedEvents.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Complete a syllabus quiz to broadcast your progress to the live team feed.
              </p>
            ) : (
              feedEvents.map((ev) => (
                <div key={ev.id} className="pb-3.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700 truncate">{ev.teamName}</span>
                    <span className="tabular-nums shrink-0">
                      {formatRelativeTime(ev.createdAt?.toDate ? ev.createdAt.toDate() : null)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-800 mt-1 leading-snug">{ev.summary}</p>
                  {ev.xpDelta > 0 && (
                    <p className="text-xs font-mono font-semibold text-indigo-700 mt-1 tabular-nums">
                      +{ev.xpDelta} XP
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Create Team Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="font-display text-lg font-bold text-slate-900">Create a Study Squad</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Name
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="e.g., Euler Collective"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Motto
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={newTeamMotto}
                  onChange={(e) => setNewTeamMotto(e.target.value)}
                  placeholder="e.g., Consistent chapters every morning"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Squad Accent
                </label>
                <div className="flex items-center gap-2">
                  {(['cobalt', 'emerald', 'amber', 'crimson', 'slate'] as TeamColorKey[]).map(
                    (ck) => (
                      <button
                        key={ck}
                        type="button"
                        onClick={() => setNewTeamColor(ck)}
                        className={`w-8 h-8 rounded-lg ${TEAM_SWATCHES[ck]} ${
                          newTeamColor === ck ? 'ring-2 ring-offset-2 ring-slate-900' : 'opacity-70'
                        }`}
                        aria-label={`Select ${ck} team color`}
                      />
                    )
                  )}
                </div>
              </div>

              {teamError && <p className="text-xs font-medium text-rose-700">{teamError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTeam}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {creatingTeam ? 'Creating...' : 'Create & Join'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

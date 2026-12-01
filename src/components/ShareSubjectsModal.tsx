import React, { useMemo, useState } from 'react';
import { Check, Copy, Globe, Link2, Share2, Users, X } from 'lucide-react';
import type {
  CustomTopic,
  Subject,
  SubjectSummaryItem,
  UnitProgress,
  UserProfile,
} from '../types/game';
import { getAccuracyPercent } from '../utils/gameLogic';

interface ShareSubjectsModalProps {
  open: boolean;
  onClose: () => void;
  subjects: Subject[];
  unitProgressMap: Record<string, UnitProgress>;
  customTopics: CustomTopic[];
  profile: UserProfile | null;
  isSignedIn: boolean;
  onSignIn: () => void;
  onCreateSharedReport: (summaries: SubjectSummaryItem[]) => Promise<string>;
  onShareAllCustomTopics: () => Promise<number>;
}

export const ShareSubjectsModal: React.FC<ShareSubjectsModalProps> = ({
  open,
  onClose,
  subjects,
  unitProgressMap,
  customTopics,
  profile,
  isSignedIn,
  onSignIn,
  onCreateSharedReport,
  onShareAllCustomTopics,
}) => {
  const [reportUrl, setReportUrl] = useState<string | null>(null);
  const [creatingLink, setCreatingLink] = useState(false);
  const [sharingCustom, setSharingCustom] = useState(false);
  const [sharedCustomMsg, setSharedCustomMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const subjectSummaries: SubjectSummaryItem[] = useMemo(() => {
    return subjects.map((sub) => {
      const totalTiers = sub.units.length * 3;
      let clearedTiers = 0;
      let bestAcc = 0;
      sub.units.forEach((u) => {
        const prog = unitProgressMap[u.id];
        if (prog) {
          clearedTiers += prog.clearedDifficulties.length;
          bestAcc = Math.max(bestAcc, prog.bestAccuracy || 0);
        }
      });
      const masteryPct = totalTiers > 0 ? Math.round((clearedTiers / totalTiers) * 100) : 0;
      return {
        subjectId: sub.id,
        subjectName: sub.name,
        clearedTiers,
        totalTiers,
        masteryPct,
        bestAccuracy: bestAcc,
      };
    });
  }, [subjects, unitProgressMap]);

  const privateCustomCount = useMemo(
    () => customTopics.filter((t) => t.visibility !== 'public').length,
    [customTopics]
  );

  if (!open) return null;

  const teamInviteUrl = profile
    ? `${window.location.origin}/?team=${encodeURIComponent(profile.teamId)}`
    : window.location.origin;

  const overallAccuracy = profile ? getAccuracyPercent(profile) : 0;

  const formattedSummaryText = [
    `Syllabex Report · ${profile?.displayName || 'Scholar'} (${profile?.teamName || 'Squad'})`,
    `Total XP: ${(profile?.totalXp ?? 0).toLocaleString()} · Streak: ${profile?.currentStreak ?? 0} days · Badges: ${profile?.badges.length ?? 0} · Accuracy: ${overallAccuracy}%`,
    '',
    'All Subjects Progress:',
    ...subjectSummaries.map(
      (s) => `- ${s.subjectName}: ${s.masteryPct}% mastery (${s.clearedTiers}/${s.totalTiers} tiers)`
    ),
    reportUrl ? `\nView online: ${reportUrl}` : `\nJoin squad: ${teamInviteUrl}`,
  ].join('\n');

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      setErrorMsg('Clipboard access was blocked. Copy the link directly from the field.');
    }
  };

  const handleGenerateReportLink = async () => {
    if (!isSignedIn || !profile) {
      onSignIn();
      return;
    }
    setErrorMsg('');
    setCreatingLink(true);
    try {
      const reportId = await onCreateSharedReport(subjectSummaries);
      const url = `${window.location.origin}/?report=${encodeURIComponent(reportId)}`;
      setReportUrl(url);
      await copyText('report', url);
    } catch {
      setErrorMsg('Could not publish shared report link right now.');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) {
      await copyText('summary', formattedSummaryText);
      return;
    }
    try {
      await navigator.share({
        title: `${profile?.displayName || 'Syllabex'} — All Subjects Mastery`,
        text: formattedSummaryText,
        url: reportUrl || teamInviteUrl,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleShareAllCustom = async () => {
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setErrorMsg('');
    setSharingCustom(true);
    try {
      const count = await onShareAllCustomTopics();
      setSharedCustomMsg(
        count > 0
          ? `${count} custom syllabus ${count === 1 ? 'unit is' : 'units are'} now shared with all teammates and scholars.`
          : 'All of your custom syllabus units are already shared.'
      );
    } catch {
      setErrorMsg('Failed to update sharing visibility on custom units.');
    } finally {
      setSharingCustom(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Share2 className="w-5 h-5 text-indigo-600" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Share All Subjects &amp; Progress
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isSignedIn ? (
          <div className="py-8 text-center space-y-4">
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Sign in with Google to generate a live online share link for all your subjects, publish custom syllabus units to your squad, and invite teammates.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-6">
            {/* Section 1: All Subjects Mastery Snapshot */}
            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/70 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-indigo-700">
                    {profile?.teamName || 'Squad'} · {profile?.currentStreak ?? 0}-day streak ·{' '}
                    <span className="tabular-nums">{(profile?.totalXp ?? 0).toLocaleString()} XP</span>
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                    {profile?.displayName}&apos;s All-Subjects Report
                  </h3>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                  {overallAccuracy}% accuracy
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {subjectSummaries.map((sub) => (
                  <div
                    key={sub.subjectId}
                    className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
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

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={creatingLink}
                  onClick={handleGenerateReportLink}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors"
                >
                  <Link2 className="w-4 h-4" />
                  <span>
                    {creatingLink
                      ? 'Publishing Link...'
                      : copiedKey === 'report'
                      ? 'Report Link Copied'
                      : 'Create & Copy Share Link'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => copyText('summary', formattedSummaryText)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-medium transition-colors"
                >
                  {copiedKey === 'summary' ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedKey === 'summary' ? 'Copied Summary' : 'Copy Text Summary'}</span>
                </button>

                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-medium transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                )}
              </div>

              {reportUrl && (
                <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-600 truncate">{reportUrl}</span>
                  <button
                    type="button"
                    onClick={() => copyText('report', reportUrl)}
                    className="text-xs font-semibold text-indigo-700 hover:underline shrink-0"
                  >
                    Copy
                  </button>
                </div>
              )}
            </div>

            {/* Section 2: Share Custom Syllabus Units & Squad Invite */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <Globe className="w-4 h-4 text-indigo-600" />
                    <span>Custom Syllabus Units</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {customTopics.length === 0
                      ? 'Create custom syllabus units in the Syllabus tab to share your own questions with teammates.'
                      : privateCustomCount > 0
                      ? `You have ${privateCustomCount} private custom ${privateCustomCount === 1 ? 'unit' : 'units'}. Publish all of them so teammates can practice too.`
                      : `All ${customTopics.length} of your custom syllabus units are shared publicly.`}
                  </p>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    disabled={sharingCustom || customTopics.length === 0 || privateCustomCount === 0}
                    onClick={handleShareAllCustom}
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold transition-colors"
                  >
                    {sharingCustom
                      ? 'Sharing...'
                      : privateCustomCount > 0
                      ? 'Share All My Custom Subjects'
                      : 'All Custom Subjects Shared'}
                  </button>
                  {sharedCustomMsg && (
                    <p className="mt-2 text-xs text-emerald-700 font-medium">{sharedCustomMsg}</p>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <Users className="w-4 h-4 text-indigo-600" />
                    <span>Invite Friends to Your Squad</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    Share your team invite link for <span className="font-semibold">{profile?.teamName}</span> so friends join the same leaderboard squad automatically.
                  </p>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => copyText('team', teamInviteUrl)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
                  >
                    {copiedKey === 'team' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Squad Invite Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Squad Invite Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}
          </div>
        )}
      </div>
    </div>
  );
};

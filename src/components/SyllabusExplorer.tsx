import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Globe, Lock, Play, Plus, Share2, Sparkles, Trash2, X } from 'lucide-react';
import type {
  CustomTopic,
  DifficultyLevel,
  QuizQuestion,
  Subject,
  SyllabusUnit,
  TopicVisibility,
  UnitProgress,
} from '../types/game';
import { DIFFICULTY_CONFIG } from '../utils/gameLogic';
import type { ActiveQuizConfig } from './QuizArena';

interface SyllabusExplorerProps {
  subjects: Subject[];
  unitProgressMap: Record<string, UnitProgress>;
  customTopics: CustomTopic[];
  currentUid: string | null;
  isSignedIn: boolean;
  onStartQuiz: (config: ActiveQuizConfig) => void;
  onCreateCustomTopic: (params: {
    subjectName: string;
    title: string;
    description: string;
    visibility: TopicVisibility;
    questions: QuizQuestion[];
  }) => Promise<void>;
  onToggleTopicVisibility: (topic: CustomTopic) => Promise<void>;
  onDeleteCustomTopic: (topicId: string) => Promise<void>;
  onOpenShareModal: () => void;
  onOpenAiModal: () => void;
  onSignIn: () => void;
}

export const SyllabusExplorer: React.FC<SyllabusExplorerProps> = ({
  subjects,
  unitProgressMap,
  customTopics,
  currentUid,
  isSignedIn,
  onStartQuiz,
  onCreateCustomTopic,
  onToggleTopicVisibility,
  onDeleteCustomTopic,
  onOpenShareModal,
  onOpenAiModal,
  onSignIn,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || 'mathematics');
  const [unitDifficultyMap, setUnitDifficultyMap] = useState<Record<string, DifficultyLevel>>({});
  const [showBuilder, setShowBuilder] = useState(false);

  // Custom topic form state
  const [customSubject, setCustomSubject] = useState('History');
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customVisibility, setCustomVisibility] = useState<TopicVisibility>('public');
  const [qPrompt, setQPrompt] = useState('');
  const [qDiff, setQDiff] = useState<DifficultyLevel>('foundation');
  const [qOpts, setQOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState<number>(0);
  const [qExplain, setQExplain] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<QuizQuestion[]>([]);
  const [savingTopic, setSavingTopic] = useState(false);
  const [formError, setFormError] = useState('');

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || subjects[0],
    [subjects, selectedSubjectId]
  );

  const getUnitDiff = (unitId: string): DifficultyLevel =>
    unitDifficultyMap[unitId] || 'foundation';

  const handleAddDraftQuestion = () => {
    setFormError('');
    if (!qPrompt.trim() || qOpts.some((o) => !o.trim())) {
      setFormError('Please enter the question prompt and all 4 answer choices.');
      return;
    }
    const newQ: QuizQuestion = {
      id: `cq_${Date.now()}_${draftQuestions.length}`,
      difficulty: qDiff,
      prompt: qPrompt.trim().slice(0, 240),
      options: [
        qOpts[0].trim().slice(0, 140),
        qOpts[1].trim().slice(0, 140),
        qOpts[2].trim().slice(0, 140),
        qOpts[3].trim().slice(0, 140),
      ],
      correctIndex: qCorrect,
      explanation: qExplain.trim().slice(0, 240) || 'Custom syllabus explanation.',
    };
    setDraftQuestions((prev) => [...prev, newQ]);
    setQPrompt('');
    setQOpts(['', '', '', '']);
    setQCorrect(0);
    setQExplain('');
  };

  const handleSaveCustomTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!customSubject.trim() || !customTitle.trim() || !customDesc.trim()) {
      setFormError('Please fill in subject, unit title, and short description.');
      return;
    }
    if (draftQuestions.length === 0) {
      setFormError('Add at least one question before saving this syllabus unit.');
      return;
    }

    setSavingTopic(true);
    try {
      await onCreateCustomTopic({
        subjectName: customSubject,
        title: customTitle,
        description: customDesc,
        visibility: customVisibility,
        questions: draftQuestions,
      });
      setCustomTitle('');
      setCustomDesc('');
      setCustomVisibility('public');
      setDraftQuestions([]);
      setShowBuilder(false);
    } catch {
      setFormError('Could not save custom syllabus unit. Please try again.');
    } finally {
      setSavingTopic(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-indigo-700">Structured Curriculum</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            Multi-Subject Syllabus &amp; Hardness Tiers
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Select a subject and clear every unit across Foundation, Intermediate, and Mastery levels to build complete syllabus coverage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAiModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Generate with AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4 text-indigo-600" />
            <span>Share All Subjects</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isSignedIn) {
                onSignIn();
                return;
              }
              setShowBuilder(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Custom Syllabus Unit</span>
          </button>
        </div>
      </div>

      {/* Subject Segmented Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl w-fit">
        {subjects.map((sub) => {
          const active = sub.id === activeSubject?.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubjectId(sub.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sub.name}
            </button>
          );
        })}
      </div>

      {/* Active Subject Units */}
      {activeSubject && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                {activeSubject.name}
              </h2>
              <p className="text-sm text-slate-600">{activeSubject.summary}</p>
            </div>
            <p className="text-xs font-medium text-slate-500 tabular-nums">
              {activeSubject.units.length} Syllabus Units ·{' '}
              {activeSubject.units.reduce((sum, u) => sum + u.questions.length, 0)} Questions
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {activeSubject.units.map((unit: SyllabusUnit) => {
              const prog = unitProgressMap[unit.id];
              const selectedTier = getUnitDiff(unit.id);
              const clearedSet = new Set(prog?.clearedDifficulties || []);
              const masteryPct = Math.round((clearedSet.size / 3) * 100);
              const customTopicMatch = customTopics.find((t) => t.id === unit.id);
              const isOwnedCustom = Boolean(
                customTopicMatch && currentUid && customTopicMatch.ownerId === currentUid
              );

              return (
                <article
                  key={unit.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                      <span>
                        Unit {String(unit.unitNumber).padStart(2, '0')} · {unit.questions.length} Qs
                        {prog ? ` · Best ${prog.bestAccuracy}%` : ''}
                      </span>
                      {customTopicMatch && isOwnedCustom && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleTopicVisibility(customTopicMatch)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-700 transition-colors"
                            title={
                              customTopicMatch.visibility === 'public'
                                ? 'Shared publicly — click to make private'
                                : 'Private — click to share with teammates and scholars'
                            }
                          >
                            {customTopicMatch.visibility === 'public' ? (
                              <>
                                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700">Shared</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>Private</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomTopic(customTopicMatch.id)}
                            aria-label={`Delete ${unit.title}`}
                            className="text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {unit.isCustom && !isOwnedCustom && unit.ownerName && (
                        <span className="text-xs text-indigo-700 font-medium truncate">
                          Shared by {unit.ownerName}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-lg font-semibold text-slate-900 mt-2">
                      {unit.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      {unit.description}
                    </p>

                    {/* Syllabus Mastery Progress Bar */}
                    <div className="mt-5">
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5 tabular-nums">
                        <span>Difficulty Tiers Cleared</span>
                        <span className="font-medium text-slate-700">{clearedSet.size} / 3 ({masteryPct}%)</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 transition-transform duration-300 origin-left"
                          style={{ transform: `scaleX(${Math.max(0.02, masteryPct / 100)})` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Difficulty Selector & Start */}
                  <div className="mt-6 pt-5 border-t border-slate-100 space-y-3">
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                      {(['foundation', 'intermediate', 'mastery'] as DifficultyLevel[]).map((tier) => {
                        const active = selectedTier === tier;
                        const isCleared = clearedSet.has(tier);
                        return (
                          <button
                            key={tier}
                            type="button"
                            onClick={() =>
                              setUnitDifficultyMap((prev) => ({ ...prev, [unit.id]: tier }))
                            }
                            className={`px-2 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {isCleared && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                            <span>{DIFFICULTY_CONFIG[tier].label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onStartQuiz({
                          subject: activeSubject,
                          unit,
                          difficulty: selectedTier,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Start {DIFFICULTY_CONFIG[selectedTier].label} Quiz</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Syllabus Builder Modal */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-indigo-600" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Create Custom Syllabus Unit
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomTopic} className="mt-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={customSubject}
                    onChange={(e) => setCustomSubject(e.target.value)}
                    placeholder="e.g., Economics"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Unit Title
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g., Macroeconomics & Monetary Policy"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Syllabus Description
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Key syllabus topics covered in this chapter"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Sharing Visibility</p>
                  <p className="text-xs text-slate-500">
                    Shared units appear for your teammates and other scholars to practice.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCustomVisibility('public')}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      customVisibility === 'public'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Shared
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomVisibility('private')}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      customVisibility === 'private'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Private
                  </button>
                </div>
              </div>

              {/* Add Question Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800">
                    Add Question ({draftQuestions.length} added)
                  </p>
                  <select
                    value={qDiff}
                    onChange={(e) => setQDiff(e.target.value as DifficultyLevel)}
                    className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-medium"
                  >
                    <option value="foundation">Foundation</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="mastery">Mastery</option>
                  </select>
                </div>

                <input
                  type="text"
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder="Enter question prompt..."
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {qOpts.map((val, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correct-opt"
                        checked={qCorrect === i}
                        onChange={() => setQCorrect(i)}
                        aria-label={`Mark option ${i + 1} correct`}
                      />
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => {
                          const next = [...qOpts] as [string, string, string, string];
                          next[i] = e.target.value;
                          setQOpts(next);
                        }}
                        placeholder={`Choice ${i + 1}`}
                        className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                      />
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  value={qExplain}
                  onChange={(e) => setQExplain(e.target.value)}
                  placeholder="Short explanation shown after answering (optional)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                />

                <button
                  type="button"
                  onClick={handleAddDraftQuestion}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors"
                >
                  + Append Question to Unit
                </button>
              </div>

              {formError && <p className="text-xs font-medium text-rose-700">{formError}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBuilder(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTopic}
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {savingTopic ? 'Saving...' : 'Save Syllabus Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

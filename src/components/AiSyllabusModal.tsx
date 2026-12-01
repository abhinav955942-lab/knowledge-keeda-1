import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DifficultyLevel,
  QuizQuestion,
  TopicVisibility,
} from '../types/game';
import { DIFFICULTY_CONFIG } from '../utils/gameLogic';

interface AiSyllabusModalProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  onSignIn: () => void;
  onSaveGeneratedUnit: (params: {
    subjectName: string;
    title: string;
    description: string;
    visibility: TopicVisibility;
    questions: QuizQuestion[];
    launchImmediately: boolean;
    initialDifficulty: DifficultyLevel;
  }) => Promise<void>;
}

interface GeneratedResult {
  unitTitle: string;
  description: string;
  questions: QuizQuestion[];
}

export const AiSyllabusModal: React.FC<AiSyllabusModalProps> = ({
  open,
  onClose,
  isSignedIn,
  onSignIn,
  onSaveGeneratedUnit,
}) => {
  const [subjectName, setSubjectName] = useState('');
  const [unitTitle, setUnitTitle] = useState('');
  const [syllabusText, setSyllabusText] = useState('');
  const [questionsPerDifficulty, setQuestionsPerDifficulty] = useState<number>(3);
  const [visibility, setVisibility] = useState<TopicVisibility>('public');

  const [attachmentName, setAttachmentName] = useState('');
  const [fileBase64, setFileBase64] = useState('');
  const [fileMimeType, setFileMimeType] = useState('');

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [generated, setGenerated] = useState<GeneratedResult | null>(null);
  const [startTier, setStartTier] = useState<DifficultyLevel>('foundation');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    if (file.size > 8 * 1024 * 1024) {
      setErrorMsg('Please choose a syllabus file smaller than 8 MB.');
      return;
    }

    if (file.type === 'text/plain' || file.name.endsWith('.md') || file.name.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        setSyllabusText((prev) => (prev ? `${prev}\n\n${text}` : text).slice(0, 18000));
        setAttachmentName(file.name);
        setFileBase64('');
        setFileMimeType('');
      };
      reader.readAsText(file);
      return;
    }

    const allowedBinary = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowedBinary.includes(file.type)) {
      setErrorMsg('Supported files: PNG, JPG, WebP, PDF, TXT, or Markdown.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.split(',')[1] || '';
      setFileBase64(base64);
      setFileMimeType(file.type);
      setAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const clearAttachment = () => {
    setAttachmentName('');
    setFileBase64('');
    setFileMimeType('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!subjectName.trim()) {
      setErrorMsg('Please enter the subject name (for example: Physics, History, or Data Structures).');
      return;
    }
    if (!syllabusText.trim() && !fileBase64) {
      setErrorMsg('Paste your syllabus topics or upload a syllabus image/PDF/text file.');
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch('/api/syllabus/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: subjectName.trim(),
          unitTitle: unitTitle.trim(),
          syllabusText: syllabusText.trim(),
          questionsPerDifficulty,
          fileBase64: fileBase64 || undefined,
          fileMimeType: fileMimeType || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate syllabus questions.');
      }

      setGenerated({
        unitTitle: data.unitTitle,
        description: data.description,
        questions: data.questions,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate questions right now.';
      setErrorMsg(message);
    } finally {
      setGenerating(false);
    }
  };

  const handleRemoveQuestion = (qId: string) => {
    if (!generated) return;
    setGenerated({
      ...generated,
      questions: generated.questions.filter((q) => q.id !== qId),
    });
  };

  const handleSave = async (launchImmediately: boolean) => {
    if (!generated || generated.questions.length === 0) {
      setErrorMsg('Keep at least one question before saving.');
      return;
    }
    setErrorMsg('');
    setSaving(true);
    try {
      await onSaveGeneratedUnit({
        subjectName: subjectName.trim(),
        title: generated.unitTitle,
        description: generated.description,
        visibility,
        questions: generated.questions,
        launchImmediately,
        initialDifficulty: startTier,
      });
      setGenerated(null);
      setSyllabusText('');
      setUnitTitle('');
      clearAttachment();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save generated questions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 sm:p-8 my-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                AI Syllabus Question Generator
              </h2>
              <p className="text-xs text-slate-500">
                Paste your syllabus or upload an image/PDF to create Foundation, Intermediate, and Mastery questions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI generator"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!generated ? (
          <form onSubmit={handleGenerate} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject Name
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="e.g., Microeconomics, Physics, Python"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chapter / Unit Title (optional)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={unitTitle}
                  onChange={(e) => setUnitTitle(e.target.value)}
                  placeholder="Auto-detected from syllabus if left blank"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Paste Syllabus Topics or Course Outline
                </label>
                <span className="text-xs text-slate-400 tabular-nums">
                  {syllabusText.length} / 18,000 chars
                </span>
              </div>
              <textarea
                rows={6}
                maxLength={18000}
                value={syllabusText}
                onChange={(e) => setSyllabusText(e.target.value)}
                placeholder="Paste your unit syllabus, chapter headings, formulas, or exam topics here..."
                className="w-full p-3 rounded-xl border border-slate-300 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            {/* File Attachment */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Or Upload Syllabus File (Image, PDF, TXT)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {attachmentName
                    ? `Attached: ${attachmentName}`
                    : 'Upload a screenshot or PDF of your syllabus sheet.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>{attachmentName ? 'Replace File' : 'Upload File'}</span>
                </button>
                {attachmentName && (
                  <button
                    type="button"
                    onClick={clearAttachment}
                    className="text-xs text-rose-700 hover:underline px-2"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            {/* Question Count & Visibility */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Questions per Hardness Tier
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {[2, 3, 4].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionsPerDifficulty(cnt)}
                      className={`py-1.5 rounded-md text-xs font-medium transition-colors tabular-nums ${
                        questionsPerDifficulty === cnt
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cnt} / tier ({cnt * 3})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Sharing Visibility
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                      visibility === 'public'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Share with Team &amp; Public
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('private')}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                      visibility === 'private'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Private Only
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Questions...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Syllabus Quiz</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Generated Unit Header */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 flex-1 min-w-[220px]">
                <p className="text-xs font-medium text-indigo-700">
                  {subjectName} · {generated.questions.length} Generated Questions
                </p>
                <input
                  type="text"
                  maxLength={100}
                  value={generated.unitTitle}
                  onChange={(e) =>
                    setGenerated({ ...generated, unitTitle: e.target.value })
                  }
                  className="w-full font-display text-lg font-bold text-slate-900 bg-white border border-slate-200 rounded-lg px-2.5 py-1"
                />
                <p className="text-xs text-slate-600">{generated.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setGenerated(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Edit Syllabus</span>
              </button>
            </div>

            {/* Generated Questions Preview */}
            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {generated.questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="border border-slate-200 rounded-xl p-4 bg-white space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-slate-500">
                      Q{idx + 1} · {DIFFICULTY_CONFIG[q.difficulty]?.label || q.difficulty}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      aria-label={`Remove question ${idx + 1}`}
                      className="text-slate-400 hover:text-rose-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-sm font-medium text-slate-900">{q.prompt}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = optIdx === q.correctIndex;
                      return (
                        <div
                          key={optIdx}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${
                            isCorrect
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-medium'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {isCorrect && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                          <span className="truncate">{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-500">{q.explanation}</p>
                </div>
              ))}
            </div>

            {!isSignedIn && (
              <div className="border border-indigo-200 bg-indigo-50/60 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-700">
                  Play right away as a guest, or sign in with Google to save this unit to your syllabus and share it with your team.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  Sign in with Google
                </button>
              </div>
            )}

            {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}

            {/* Save & Launch Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600">Play tier:</span>
                <select
                  value={startTier}
                  onChange={(e) => setStartTier(e.target.value as DifficultyLevel)}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                >
                  <option value="foundation">Foundation</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="mastery">Mastery</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isSignedIn && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save to Syllabus'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{isSignedIn ? 'Save & Start Quiz' : 'Start Quiz Now'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

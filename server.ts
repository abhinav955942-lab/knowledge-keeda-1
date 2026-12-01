import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface GenerateRequestBody {
  subjectName?: string;
  unitTitle?: string;
  syllabusText?: string;
  questionsPerDifficulty?: number;
  fileBase64?: string;
  fileMimeType?: string;
}

interface GeneratedQuestionRaw {
  difficulty?: string;
  prompt?: string;
  options?: string[];
  correctIndex?: number;
  explanation?: string;
}

interface GeneratedSyllabusPayload {
  unitTitle?: string;
  description?: string;
  questions?: GeneratedQuestionRaw[];
}

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/syllabus/generate', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Please set it in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body || {}) as GenerateRequestBody;
      const subjectName = (body.subjectName || '').trim().slice(0, 60);
      const requestedUnitTitle = (body.unitTitle || '').trim().slice(0, 100);
      const syllabusText = (body.syllabusText || '').trim().slice(0, 18000);
      const perTier = Math.max(1, Math.min(5, Math.round(Number(body.questionsPerDifficulty) || 3)));
      const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
      const fileMimeType = typeof body.fileMimeType === 'string' ? body.fileMimeType.trim() : '';

      if (!subjectName) {
        res.status(400).json({ error: 'Please provide a subject name.' });
        return;
      }

      if (!syllabusText && !fileBase64) {
        res.status(400).json({
          error: 'Please paste your syllabus text or attach a syllabus image/PDF.',
        });
        return;
      }

      if (fileBase64 && !ALLOWED_MIME_TYPES.has(fileMimeType)) {
        res.status(400).json({
          error: 'Unsupported attachment type. Please upload PNG, JPEG, WebP, or PDF.',
        });
        return;
      }

      const systemInstruction = [
        'You are an expert curriculum designer and assessment author.',
        'Generate accurate, unambiguous multiple-choice quiz questions strictly aligned to the provided syllabus.',
        'Create an equal number of questions across all three difficulty levels:',
        '- "foundation": core definitions, key terms, and fundamental concepts',
        '- "intermediate": applied problem solving, multi-step analysis, and comparisons',
        '- "mastery": deep synthesis, edge cases, derivations, and exam-level rigor',
        'Every question must have exactly 4 distinct answer options, one valid correctIndex (0, 1, 2, or 3), and a concise, educational explanation.',
      ].join('\n');

      const promptLines = [
        `Subject: ${subjectName}`,
        requestedUnitTitle ? `Preferred Unit Title: ${requestedUnitTitle}` : 'Infer a concise Unit Title from the syllabus.',
        `Generate ${perTier} questions for "foundation", ${perTier} questions for "intermediate", and ${perTier} questions for "mastery" (${perTier * 3} total questions).`,
      ];

      if (syllabusText) {
        promptLines.push('', 'Syllabus Content:', syllabusText);
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (fileBase64 && fileMimeType) {
        parts.push({
          inlineData: {
            mimeType: fileMimeType,
            data: fileBase64,
          },
        });
      }
      parts.push({ text: promptLines.join('\n') });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              unitTitle: {
                type: Type.STRING,
                description: 'Concise syllabus unit or chapter title (max 90 characters).',
              },
              description: {
                type: Type.STRING,
                description: 'Brief 1-sentence summary of topics covered (max 200 characters).',
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    difficulty: {
                      type: Type.STRING,
                      enum: ['foundation', 'intermediate', 'mastery'],
                    },
                    prompt: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['difficulty', 'prompt', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['unitTitle', 'description', 'questions'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText) as GeneratedSyllabusPayload;
      const validDiffs = new Set(['foundation', 'intermediate', 'mastery']);
      const sanitizedQuestions = (parsed.questions || [])
        .filter((q) => Array.isArray(q.options) && q.options.length >= 4 && typeof q.prompt === 'string')
        .slice(0, 30)
        .map((q, idx) => {
          const diff = validDiffs.has(String(q.difficulty))
            ? (q.difficulty as 'foundation' | 'intermediate' | 'mastery')
            : 'foundation';
          const opts: [string, string, string, string] = [
            String(q.options![0] || '').trim().slice(0, 180),
            String(q.options![1] || '').trim().slice(0, 180),
            String(q.options![2] || '').trim().slice(0, 180),
            String(q.options![3] || '').trim().slice(0, 180),
          ];
          const cIdx =
            typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
              ? Math.floor(q.correctIndex)
              : 0;
          return {
            id: `aiq_${Date.now()}_${idx}`,
            difficulty: diff,
            prompt: String(q.prompt || '').trim().slice(0, 300),
            options: opts,
            correctIndex: cIdx,
            explanation: String(q.explanation || 'Review the syllabus concept for details.')
              .trim()
              .slice(0, 300),
          };
        });

      if (sanitizedQuestions.length === 0) {
        res.status(502).json({
          error: 'Could not extract valid multiple-choice questions from that syllabus.',
        });
        return;
      }

      res.json({
        unitTitle: (requestedUnitTitle || parsed.unitTitle || `${subjectName} Unit`).slice(0, 100),
        description: (
          parsed.description || `AI-generated syllabus questions for ${subjectName}.`
        ).slice(0, 240),
        questions: sanitizedQuestions,
      });
    } catch (err) {
      console.error('Error generating syllabus questions:', err);
      const message = err instanceof Error ? err.message : 'Failed to generate questions.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Syllabex server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

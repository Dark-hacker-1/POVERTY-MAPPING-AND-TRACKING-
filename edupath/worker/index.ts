/**
 * EDUPATH Cloudflare Worker.
 *
 * Serves /api/* and hands everything else to the static assets binding, so the
 * app and its API share one origin (no CORS preflight, no second deployment).
 *
 * Every AI route follows the same shape:
 *   validate request -> build prompts -> generate (with schema) -> normalise -> JSON
 * so a badly formed model reply can never reach the UI as undefined fields.
 */
import { Buffer } from 'node:buffer';
import type { z } from 'zod';
import { generateJson, generateText, partsToText, streamChat, HttpError, activeModel, modelChain } from './ai';
import {
  DOCUMENT_SCHEMA,
  EVALUATION_SCHEMA,
  PRACTICE_SCHEMA,
  PROJECTS_SCHEMA,
  ROADMAP_SCHEMA,
  SKILL_GAP_SCHEMA,
  documentSchema,
  evaluationSchema as evaluationResultSchema,
  practiceSchema as practiceResultSchema,
  projectsSchema as projectsResultSchema,
  roadmapSchema as roadmapResultSchema,
  skillGapSchema as skillGapResultSchema,
  type PracticeResponse,
} from './schemas';
import {
  buildChatMessages,
  buildSystemPrompt,
  documentPrompt,
  evaluationPrompt,
  practicePrompt,
  projectsPrompt,
  roadmapPrompt,
  schedulePrompt,
  skillGapPrompt,
} from './prompts';
import {
  chatSchema,
  evaluationSchema,
  practiceSchema,
  projectsSchema,
  roadmapSchema,
  scheduleSchema,
  skillGapSchema,
} from './validation';
import type { Env } from './ai';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_JSON_CHARS = 1_000_000;
const RATE_LIMIT_RETRY_AFTER = 60;

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...BASE_HEADERS, ...extraHeaders } });
}

async function readBody<S extends z.ZodType>(request: Request, schema: S, message: string): Promise<z.output<S>> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_JSON_CHARS) throw new HttpError(413, 'Request is too large.');

  const raw = await request.text();
  if (raw.length > MAX_JSON_CHARS) throw new HttpError(413, 'Request is too large.');

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new HttpError(400, message);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, message);
  return parsed.data;
}

/** Similarity-free duplicate check: option text, lowercased, matched exactly. */
function distinctOptions(options: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const option of options) {
    const key = option.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    kept.push(option.trim());
  }
  return kept;
}

function ensureNonEmpty<T>(items: T[], label: string): T[] {
  if (items.length === 0) throw new HttpError(502, `The AI did not return any ${label}. Please try again.`);
  return items;
}

type Handler = (request: Request, env: Env) => Promise<Response>;

/* ------------------------------------------------------------------ */
/* Chat                                                                 */
/* ------------------------------------------------------------------ */

function chatMessagesFrom(payload: z.output<typeof chatSchema>) {
  const system = buildSystemPrompt({
    mode: payload.mode,
    learnerContext: payload.userContext,
    today: new Date().toISOString().slice(0, 10),
  });
  return buildChatMessages({
    system,
    history: payload.history ?? [],
    message: payload.message,
    attachmentText: payload.attachmentText,
    attachmentName: payload.attachmentName,
  });
}

const chat: Handler = async (request, env) => {
  const payload = await readBody(request, chatSchema, 'Invalid chat message.');
  const { text, model } = await generateText(env, { messages: chatMessagesFrom(payload) });
  return json({ reply: text, model, mode: payload.mode });
};

/** Token-by-token chat over Server-Sent Events, with a plain JSON fallback. */
const chatStream: Handler = async (request, env) => {
  const payload = await readBody(request, chatSchema, 'Invalid chat message.');
  const stream = await streamChat(env, { messages: chatMessagesFrom(payload) });
  return new Response(stream, {
    headers: {
      ...BASE_HEADERS,
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
};

/* ------------------------------------------------------------------ */
/* Document analysis                                                    */
/* ------------------------------------------------------------------ */

const analyzeDocument: Handler = async (request, env) => {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_FILE_BYTES + 200_000) throw new HttpError(413, 'File must be 5 MB or smaller.');

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || typeof file === 'string') throw new HttpError(400, 'Please attach a PDF, DOCX, TXT, or MD file.');
  if (file.size > MAX_FILE_BYTES) throw new HttpError(413, 'File must be 5 MB or smaller.');

  const name = file.name.slice(0, 200);
  let documentText: string;
  if (/\.pdf$/i.test(name)) {
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    documentText = await partsToText(env, [{ inlineData: { mimeType: 'application/pdf', data } }]);
  } else if (/\.(txt|md)$/i.test(name)) {
    // DOCX is converted to text in the browser before upload, so it arrives as .txt.
    const content = (await file.text()).trim().slice(0, 20000);
    if (!content) throw new HttpError(400, 'The uploaded file appears to be empty.');
    documentText = content;
  } else {
    throw new HttpError(400, 'Unsupported file format. Upload PDF, DOCX, TXT, or MD.');
  }

  const messages = documentPrompt(name);
  const last = messages[messages.length - 1];
  messages[messages.length - 1] = {
    ...last,
    content: `${last.content}\n\n<document>\n${documentText.slice(0, 20000)}\n</document>`,
  };

  const { data } = await generateJson(env, {
    messages,
    jsonSchema: DOCUMENT_SCHEMA,
    schema: documentSchema,
    label: 'document analysis',
  });

  return json({
    fileName: name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    analysis: ensureNonEmpty(data.extractedSkills, 'skills'),
  });
};

/* ------------------------------------------------------------------ */
/* Skill gap                                                            */
/* ------------------------------------------------------------------ */

const skillGap: Handler = async (request, env) => {
  const payload = await readBody(request, skillGapSchema, 'Please enter a valid target role.');
  const { data } = await generateJson(env, {
    messages: skillGapPrompt(payload),
    jsonSchema: SKILL_GAP_SCHEMA,
    schema: skillGapResultSchema,
    label: 'skill-gap analysis',
  });
  return json({ ...data, skills: ensureNonEmpty(data.skills, 'skills') });
};

/* ------------------------------------------------------------------ */
/* Roadmap                                                              */
/* ------------------------------------------------------------------ */

const roadmap: Handler = async (request, env) => {
  const payload = await readBody(request, roadmapSchema, 'Please provide a clear learning objective.');
  const { data } = await generateJson(env, {
    messages: roadmapPrompt({
      objective: payload.objective,
      targetRole: payload.targetRole,
      currentLevel: payload.currentLevel,
      weeklyHours: payload.weeklyHours ?? 8,
      existingSkills: payload.existingSkills ?? [],
      skillGaps: payload.skillGaps ?? [],
    }),
    jsonSchema: ROADMAP_SCHEMA,
    schema: roadmapResultSchema,
    label: 'roadmap',
  });
  return json({ ...data, phases: ensureNonEmpty(data.phases, 'roadmap phases') });
};

/* ------------------------------------------------------------------ */
/* Practice                                                             */
/* ------------------------------------------------------------------ */

/** Drops unusable quiz items rather than showing a broken question or a wrong answer key. */
export function normalisePracticeQuestions(
  questions: PracticeResponse['questions'],
  mode: string,
): Array<Record<string, unknown>> {
  const isMcq = mode === 'quiz';
  const usable: Array<Record<string, unknown>> = [];

  for (const question of questions) {
    if (isMcq) {
      const options = distinctOptions(question.options);
      const correct = question.correctIndex;
      if (options.length < 2 || !Number.isInteger(correct) || correct < 0 || correct >= options.length) continue;
      usable.push({ ...question, type: 'mcq', options, correctIndex: correct });
    } else {
      usable.push({ ...question, type: 'open', options: [], correctIndex: 0 });
    }
  }

  return usable.map((question, index) => ({ ...question, id: `q${index + 1}` }));
}

const practice: Handler = async (request, env) => {
  const payload = await readBody(request, practiceSchema, 'Invalid practice session settings.');
  const { data } = await generateJson(env, {
    messages: practicePrompt(payload),
    jsonSchema: PRACTICE_SCHEMA,
    schema: practiceResultSchema,
    label: 'practice set',
  });
  const questions = normalisePracticeQuestions(data.questions, payload.mode);
  ensureNonEmpty(questions, 'practice questions');
  return json({ ...data, questions });
};

/* ------------------------------------------------------------------ */
/* Evaluation                                                           */
/* ------------------------------------------------------------------ */

const evaluate: Handler = async (request, env) => {
  const payload = await readBody(request, evaluationSchema, 'Please enter an answer to evaluate.');
  const { data } = await generateJson(env, {
    messages: evaluationPrompt(payload),
    jsonSchema: EVALUATION_SCHEMA,
    schema: evaluationResultSchema,
    label: 'answer evaluation',
  });
  const score = Math.min(100, Math.max(0, Math.round(data.score)));
  return json({ ...data, score, isCorrect: score >= 70 });
};

/* ------------------------------------------------------------------ */
/* Projects                                                             */
/* ------------------------------------------------------------------ */

const projectIdeas: Handler = async (request, env) => {
  const payload = await readBody(request, projectsSchema, 'Invalid project request.');
  const { data } = await generateJson(env, {
    messages: projectsPrompt({
      targetRole: payload.targetRole,
      skills: payload.skills ?? [],
      difficulty: payload.difficulty,
    }),
    jsonSchema: PROJECTS_SCHEMA,
    schema: projectsResultSchema,
    label: 'project ideas',
  });
  return json({ ...data, projects: ensureNonEmpty(data.projects, 'project ideas') });
};

/* ------------------------------------------------------------------ */
/* Schedule                                                             */
/* ------------------------------------------------------------------ */

const schedule: Handler = async (request, env) => {
  const payload = await readBody(request, scheduleSchema, 'Invalid schedule request.');
  const suggestion = await generateText(env, { messages: schedulePrompt(payload) });
  return json({ suggestion });
};

/* ------------------------------------------------------------------ */
/* Router                                                               */
/* ------------------------------------------------------------------ */

const ROUTES: Record<string, Handler> = {
  '/api/ai/chat': chat,
  '/api/ai/chat/stream': chatStream,
  '/api/ai/analyze-document': analyzeDocument,
  '/api/ai/skill-gap': skillGap,
  '/api/ai/generate-roadmap': roadmap,
  '/api/ai/practice-generate': practice,
  '/api/ai/evaluate-answer': evaluate,
  '/api/ai/project-ideas': projectIdeas,
  '/api/ai/schedule-suggest': schedule,
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    try {
      if (url.pathname === '/api/health') {
        return json({
          status: 'ok',
          service: 'EDUPATH',
          version: '1.1.0',
          aiConfigured: Boolean(env.AI),
          model: activeModel(env),
          fallbackModels: modelChain(env).slice(1),
          streaming: true,
        });
      }

      const handler = ROUTES[url.pathname];
      if (!handler) return json({ error: 'API route not found.' }, 404);
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });

      // Same-origin only. Localhost is exempt so `npm run dev` keeps working.
      const origin = request.headers.get('origin');
      const host = request.headers.get('host');
      const localRequest = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? '');
      if (origin && host && new URL(origin).host !== host && !localRequest) {
        return json({ error: 'Cross-origin requests are not allowed.' }, 403);
      }

      if (env.AI_LIMITER) {
        const ip = request.headers.get('cf-connecting-ip') ?? 'local';
        const { success } = await env.AI_LIMITER.limit({ key: ip });
        if (!success) {
          return json(
            { error: 'That was a lot of requests. Please wait a minute and try again.' },
            429,
            { 'Retry-After': String(RATE_LIMIT_RETRY_AFTER) },
          );
        }
      }

      return await handler(request, env);
    } catch (err) {
      if (err instanceof HttpError) {
        return json(
          { error: err.message },
          err.status,
          err.retryAfterSeconds ? { 'Retry-After': String(err.retryAfterSeconds) } : {},
        );
      }
      console.error('[worker]', err);
      return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
    }
  },
};

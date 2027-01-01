/**
 * Cloudflare Workers AI client.
 *
 * Design goals:
 * - One place that knows how to talk to Workers AI (so route handlers stay thin).
 * - Real chat messages (system/user/assistant) instead of a flattened prompt blob.
 * - Model fallback: if the primary model errors or the account hits a limit, a
 *   smaller model still answers instead of showing the learner an error.
 * - Tolerant JSON parsing plus validation: truncated or chatty model output is
 *   repaired and checked against a schema, then repaired once with feedback.
 * - Streaming support so the chat UI can render tokens as they arrive.
 */
import type { z } from 'zod';

export interface Env {
  AI?: AiBinding;
  AI_MODEL?: string;
  AI_FALLBACK_MODEL?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
  AI_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
  toMarkdown(file: { name: string; blob: Blob }): Promise<{ format: string; data?: string }>;
}

export class HttpError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type Role = 'system' | 'user' | 'assistant';
export interface ChatMessage {
  role: Role;
  content: string;
}

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

const DEFAULT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const FALLBACK_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const TIMEOUT_MS = 90_000;
const CONNECT_TIMEOUT_MS = 30_000;
const MAX_PROMPT_CHARS = 48_000; // keeps prompt + reply inside the model context window
const MAX_DOC_CHARS = 18_000;
const MAX_OUTPUT_TOKENS = 4096;

/* ------------------------------------------------------------------ */
/* Promises helpers                                                     */
/* ------------------------------------------------------------------ */

function withTimeout<T>(work: Promise<T>, ms = TIMEOUT_MS, label = 'AI request timed out'): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

function requireAI(env: Env): AiBinding {
  if (!env.AI) {
    throw new HttpError(503, 'AI is not configured yet. Add the Workers AI binding named "AI" in wrangler.jsonc.');
  }
  return env.AI;
}

/** Primary model first, then the configured fallback, then the built-in fallback. */
export function modelChain(env: Env): string[] {
  const candidates = [env.AI_MODEL, env.AI_FALLBACK_MODEL, DEFAULT_MODEL, FALLBACK_MODEL]
    .map((model) => model?.trim())
    .filter((model): model is string => Boolean(model));
  return Array.from(new Set(candidates));
}

export function activeModel(env: Env): string {
  return modelChain(env)[0] ?? DEFAULT_MODEL;
}

/** Maps provider failures onto messages a learner can actually act on. */
function classifyFailure(err: unknown, model: string): HttpError {
  const detail = err instanceof Error ? err.message : String(err);
  console.error(`[ai] ${model} failed:`, detail);

  if (/daily free allocation|neurons|quota|out of capacity/i.test(detail)) {
    return new HttpError(429, 'The daily AI allowance has been used up. Please try again later.', 3600);
  }
  if (/rate limit|too many requests|429/i.test(detail)) {
    return new HttpError(429, 'EDUPATH AI is busy right now. Please try again in a few seconds.', 10);
  }
  if (/timed out|timeout|aborted/i.test(detail)) {
    return new HttpError(504, 'EDUPATH AI took too long to answer. Please try again.');
  }
  if (/needs to be run remotely|run remotely/i.test(detail)) {
    return new HttpError(
      503,
      'Workers AI must run remotely: deploy the Worker, or run "wrangler dev --remote" after "wrangler login".',
    );
  }
  if (/unauthori[sz]ed|authentication|token|10000/i.test(detail)) {
    return new HttpError(503, 'Workers AI rejected the request as unauthenticated. Run "wrangler login" and redeploy.');
  }
  if (/no such model|model .* not found|3046|5016/i.test(detail)) {
    return new HttpError(503, `The configured AI model "${model}" is unavailable. Check AI_MODEL in wrangler.jsonc.`);
  }
  return new HttpError(502, 'EDUPATH AI could not answer that. Please try again.');
}

/* ------------------------------------------------------------------ */
/* Tolerant JSON parsing                                                */
/* ------------------------------------------------------------------ */

function firstBracketIndex(text: string): number {
  const curly = text.indexOf('{');
  const square = text.indexOf('[');
  if (curly < 0) return square;
  if (square < 0) return curly;
  return Math.min(curly, square);
}

/** Walks the string and returns the first balanced JSON value, ignoring braces inside strings. */
function balancedSlice(text: string): string {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{' || char === '[') stack.push(char);
    else if (char === '}' || char === ']') {
      stack.pop();
      if (stack.length === 0) return text.slice(0, i + 1);
    }
  }
  return text;
}

/** Last-resort repair for truncated output: closes strings and brackets. */
function closeTruncatedJson(text: string): string {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') stack.push('}');
    else if (char === '[') stack.push(']');
    else if (char === '}' || char === ']') stack.pop();
  }

  let repaired = text;
  if (inString) repaired += '"';
  repaired = repaired.replace(/[,:]\s*$/, '');
  while (stack.length > 0) repaired += stack.pop();
  return repaired;
}

function stripComments(text: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      out += char;
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      out += char;
      continue;
    }
    if (char === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (char === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += char;
  }
  return out;
}

/**
 * Parses JSON that a language model produced: tolerates code fences, prose
 * around the object, trailing commas, comments and truncation.
 */
export function parseJsonLoose(raw: unknown): unknown {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return undefined;

  const cleaned = raw.replace(/^\uFEFF/, '').replace(/```[a-zA-Z]*/g, '');
  const start = firstBracketIndex(cleaned);
  if (start < 0) return undefined;
  const body = cleaned.slice(start);

  const candidates = [
    body,
    balancedSlice(body),
    stripComments(balancedSlice(body)).replace(/,\s*([}\]])/g, '$1'),
    closeTruncatedJson(stripComments(body)).replace(/,\s*([}\]])/g, '$1'),
  ];

  for (const candidate of candidates) {
    try {
      const value = JSON.parse(candidate);
      if (value && typeof value === 'object') return value;
    } catch {
      // try the next repair strategy
    }
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Streaming helpers (pure, unit tested)                                */
/* ------------------------------------------------------------------ */

/**
 * Splits an incremental SSE byte stream into complete `data:` payloads and
 * returns the unterminated remainder so callers can carry it to the next chunk.
 */
export function readSsePayloads(buffer: string): { payloads: string[]; rest: string } {
  const payloads: string[] = [];
  const normalised = buffer.replace(/\r\n/g, '\n');
  const lines = normalised.split('\n');
  const rest = lines.pop() ?? '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    payloads.push(payload);
  }
  return { payloads, rest };
}

/** Extracts the text delta from one Workers AI stream payload. */
export function deltaFromPayload(payload: string): string {
  try {
    const parsed = JSON.parse(payload) as { response?: unknown; choices?: Array<{ delta?: { content?: unknown } }> };
    if (typeof parsed.response === 'string') return parsed.response;
    const choice = parsed.choices?.[0]?.delta?.content;
    return typeof choice === 'string' ? choice : '';
  } catch {
    return '';
  }
}

/** Workers AI models reply as { response } or in the OpenAI { choices } shape. */
function readReply(data: unknown): unknown {
  const reply = data as { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> };
  return reply?.response ?? reply?.choices?.[0]?.message?.content;
}

/* ------------------------------------------------------------------ */
/* Prompt assembly                                                      */
/* ------------------------------------------------------------------ */

export function estimateChars(messages: ChatMessage[]): number {
  return messages.reduce((total, message) => total + message.content.length, 0);
}

/**
 * Keeps the newest turns and drops the oldest ones once the prompt budget is
 * reached, so a long chat never overflows the context window.
 */
export function trimMessages(messages: ChatMessage[], budget = MAX_PROMPT_CHARS): ChatMessage[] {
  if (estimateChars(messages) <= budget) return messages;
  const [system, ...rest] = messages[0]?.role === 'system' ? messages : [{ role: 'system' as Role, content: '' }, ...messages];
  const kept: ChatMessage[] = [];
  let used = system.content.length;
  for (let i = rest.length - 1; i >= 0; i--) {
    const size = rest[i].content.length;
    if (used + size > budget) break;
    kept.unshift(rest[i]);
    used += size;
  }
  if (kept.length === 0 && rest.length > 0) {
    const last = rest[rest.length - 1];
    kept.push({ ...last, content: last.content.slice(-budget) });
  }
  return [system, ...kept];
}

function buildInput(messages: ChatMessage[], jsonSchema?: unknown) {
  return {
    messages: trimMessages(messages),
    max_tokens: MAX_OUTPUT_TOKENS,
    ...(jsonSchema ? { response_format: { type: 'json_schema', json_schema: jsonSchema } } : {}),
  } as Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* Text generation with model fallback                                  */
/* ------------------------------------------------------------------ */

export interface TextResult {
  text: string;
  model: string;
}

export async function generateText(
  env: Env,
  options: { messages: ChatMessage[]; jsonSchema?: unknown },
): Promise<TextResult> {
  const ai = requireAI(env);
  let failure: HttpError | undefined;

  for (const model of modelChain(env)) {
    try {
      const reply = readReply(await withTimeout(ai.run(model, buildInput(options.messages, options.jsonSchema))));
      const text = typeof reply === 'string' ? reply.trim() : '';
      if (text) return { text, model };
      failure = new HttpError(502, 'EDUPATH AI returned an empty answer. Please try again.');
    } catch (err) {
      failure = classifyFailure(err, model);
      // A quota error is account wide: trying another model will not help.
      if (failure.status === 429 && failure.retryAfterSeconds === 3600) throw failure;
    }
  }
  throw failure ?? new HttpError(502, 'EDUPATH AI is unavailable right now. Please try again.');
}

export async function generate(
  env: Env,
  options: { messages: ChatMessage[] },
): Promise<string> {
  return (await generateText(env, options)).text;
}

/* ------------------------------------------------------------------ */
/* Structured generation with schema validation + one repair round      */
/* ------------------------------------------------------------------ */

export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    .join('; ');
}

export async function generateJson<T>(
  env: Env,
  options: {
    messages: ChatMessage[];
    jsonSchema: unknown;
    schema: z.ZodType<T>;
    label?: string;
  },
): Promise<{ data: T; model: string }> {
  const label = options.label ?? 'AI answer';
  let feedback = '';

  for (let round = 0; round < 2; round++) {
    const messages: ChatMessage[] = feedback
      ? [
          ...options.messages,
          {
            role: 'user',
            content: `Your previous reply could not be used (${feedback}). Reply again with ONE complete JSON object that matches the schema. No prose, no code fences.`,
          },
        ]
      : options.messages;

    const { text, model } = await generateText(env, {
      messages,
      // Ask for strict JSON only on the first round; retries rely on instructions.
      jsonSchema: round === 0 ? options.jsonSchema : undefined,
    });

    const parsed = parseJsonLoose(text);
    const result = options.schema.safeParse(parsed);
    if (result.success) return { data: result.data, model };

    feedback = parsed === undefined ? 'the reply was not valid JSON' : describeIssues(result.error);
    console.warn(`[ai] ${label} failed validation (round ${round + 1}): ${feedback}`);
  }

  throw new HttpError(502, `The ${label} was incomplete. Please try again.`);
}

/* ------------------------------------------------------------------ */
/* Attachments                                                          */
/* ------------------------------------------------------------------ */

async function partToText(ai: AiBinding, part: Part): Promise<string> {
  if ('text' in part) return part.text;
  const bytes = Uint8Array.from(atob(part.inlineData.data), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: part.inlineData.mimeType });
  const result = await withTimeout(ai.toMarkdown({ name: 'document.pdf', blob })).catch(() => null);
  const text = result && result.format !== 'error' ? result.data?.trim() : '';
  if (!text) throw new HttpError(422, 'Could not read this PDF. Try a DOCX or TXT file instead.');
  return `Document text:\n${text.slice(0, MAX_DOC_CHARS)}`;
}

export async function partsToText(env: Env, parts: Part[]): Promise<string> {
  const ai = requireAI(env);
  const texts = await Promise.all(parts.map((part) => partToText(ai, part)));
  return texts.join('\n\n');
}

/* ------------------------------------------------------------------ */
/* Streaming chat                                                       */
/* ------------------------------------------------------------------ */

const encoder = new TextEncoder();

function sseEvent(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * Streams a chat completion. Emits SSE events:
 *   event: delta  -> { text: "..." }
 *   event: done   -> { model: "..." }
 *   event: error  -> { message: "...", status: n }
 */
export async function streamChat(env: Env, options: { messages: ChatMessage[] }): Promise<ReadableStream<Uint8Array>> {
  const ai = requireAI(env);
  let failure: HttpError | undefined;

  for (const model of modelChain(env)) {
    try {
      const raw = await withTimeout(
        ai.run(model, { ...buildInput(options.messages), stream: true }),
        CONNECT_TIMEOUT_MS,
        'AI stream did not start in time',
      );
      const upstream = raw as ReadableStream<Uint8Array> | undefined;
      if (!upstream || typeof upstream.getReader !== 'function') {
        failure = new HttpError(502, 'Streaming is not available for this model.');
        continue;
      }

      return new ReadableStream<Uint8Array>({
        async start(controller) {
          const reader = upstream.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let sent = false;
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const { payloads, rest } = readSsePayloads(buffer);
              buffer = rest;
              for (const payload of payloads) {
                const delta = deltaFromPayload(payload);
                if (!delta) continue;
                sent = true;
                controller.enqueue(sseEvent('delta', { text: delta }));
              }
            }
            if (!sent) controller.enqueue(sseEvent('error', { message: 'EDUPATH AI returned an empty answer. Please try again.', status: 502 }));
            else controller.enqueue(sseEvent('done', { model }));
          } catch (err) {
            const detail = err instanceof Error ? err.message : String(err);
            console.error('[ai] stream failed:', detail);
            controller.enqueue(sseEvent('error', { message: 'The stream stopped early. Please try again.', status: 502 }));
          } finally {
            reader.releaseLock?.();
            controller.close();
          }
        },
      });
    } catch (err) {
      failure = classifyFailure(err, model);
      if (failure.status === 429 && failure.retryAfterSeconds === 3600) throw failure;
    }
  }

  throw failure ?? new HttpError(502, 'EDUPATH AI is unavailable right now. Please try again.');
}

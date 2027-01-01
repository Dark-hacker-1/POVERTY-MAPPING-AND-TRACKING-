/**
 * Browser API client.
 *
 * Guarantees:
 * - every failure surfaces as a readable message, never a JSON parse error;
 * - every request has a timeout, so a stalled connection cannot leave the UI
 *   spinning forever;
 * - chat can stream, and can be cancelled mid-answer.
 */

export class ApiError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, status = 0, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  /** Transient errors are worth offering a retry button for. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

const DEFAULT_TIMEOUT_MS = 120_000;

function timeoutSignal(external: AbortSignal | undefined, ms: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), ms);
  const forward = () => controller.abort(external?.reason);
  if (external) {
    if (external.aborted) forward();
    else external.addEventListener('abort', forward, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', forward);
    },
  };
}

async function readError(res: Response): Promise<ApiError> {
  const retryAfter = Number(res.headers.get('retry-after') ?? 0) || undefined;
  const data = (await res.json().catch(() => null)) as { error?: unknown } | null;
  const message =
    typeof data?.error === 'string'
      ? data.error
      : res.status === 404
        ? 'The AI endpoint is missing. Check that the Worker is deployed with the API routes.'
        : `The AI server could not answer (HTTP ${res.status}). Please try again shortly.`;
  return new ApiError(message, res.status, retryAfter);
}

async function request<T>(url: string, init: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const external = init.signal ?? undefined;
  const { signal, cleanup } = timeoutSignal(external, timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal });
  } catch (err) {
    if (external?.aborted) throw err;
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new ApiError('That request took too long. Please try again.', 0);
    }
    throw new ApiError('Cannot reach the server. Check your internet connection and try again.', 0);
  } finally {
    cleanup();
  }

  if (!res.ok) throw await readError(res);
  const data = (await res.json().catch(() => null)) as T | null;
  if (data === null) throw new ApiError('The server sent an unreadable reply. Please try again.', res.status);
  return data;
}

export function apiJson<T>(
  url: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<T> {
  return request<T>(
    url,
    {
      method: options.method ?? 'POST',
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    },
    options.timeoutMs,
  );
}

/** Converts DOCX to plain text in the browser, keeping the Worker light. */
async function toUploadable(file: File): Promise<File> {
  if (!/\.docx$/i.test(file.name)) return file;
  let text: string;
  try {
    const { default: mammoth } = await import('mammoth');
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value.trim();
  } catch {
    throw new ApiError('Could not read this DOCX file.', 400);
  }
  if (!text) throw new ApiError('Could not extract readable text from this DOCX file.', 400);
  return new File([text.slice(0, 20000)], `${file.name}.txt`, { type: 'text/plain' });
}

export async function apiUpload<T>(url: string, formData: FormData): Promise<T> {
  const original = formData.get('file');
  if (!(original instanceof File)) return request<T>(url, { method: 'POST', body: formData });

  if (original.size > 5 * 1024 * 1024) throw new ApiError('File must be 5 MB or smaller.', 413);
  const body = new FormData();
  body.append('file', await toUploadable(original));
  const result = await request<T>(url, { method: 'POST', body });
  return { ...result, fileName: original.name, mimeType: original.type, sizeBytes: original.size };
}

/* ------------------------------------------------------------------ */
/* EDUPATH AI chat                                                      */
/* ------------------------------------------------------------------ */

export interface ChatPayload {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  userContext?: string;
  attachmentText?: string;
  attachmentName?: string;
  mode?: 'balanced' | 'socratic' | 'interview' | 'debug';
}

export interface ChatReply {
  reply: string;
  model?: string;
}

export async function sendEdupathAIMessage(payload: ChatPayload, signal?: AbortSignal): Promise<ChatReply> {
  const data = await apiJson<{ reply?: string; model?: string }>('/api/ai/chat', { body: payload, signal });
  if (!data.reply?.trim()) throw new ApiError('EDUPATH AI returned an empty answer. Please try again.', 502);
  return { reply: data.reply, model: data.model };
}

/** Splits an SSE buffer into complete event blocks plus the unterminated remainder. */
export function splitSseEvents(buffer: string): { events: string[]; rest: string } {
  const normalised = buffer.replace(/\r\n/g, '\n');
  const parts = normalised.split('\n\n');
  const rest = parts.pop() ?? '';
  return { events: parts.filter((part) => part.trim().length > 0), rest };
}

export function parseSseEvent(block: string): { event: string; data: unknown } | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return null;
  try {
    return { event, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return { event, data: { text: dataLines.join('\n') } };
  }
}

/**
 * Streams an answer token by token. Falls back to the non-streaming endpoint
 * when the Worker (or the browser) cannot stream, so the chat always works.
 */
export async function streamEdupathAIMessage(
  payload: ChatPayload,
  handlers: { onDelta: (text: string) => void; signal?: AbortSignal },
): Promise<ChatReply> {
  const { signal, cleanup } = timeoutSignal(handlers.signal, DEFAULT_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch('/api/ai/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    cleanup();
    if (handlers.signal?.aborted) throw err;
    // A network-level failure on the stream endpoint still allows a plain retry.
    return sendEdupathAIMessage(payload, handlers.signal);
  }

  if (!res.ok) {
    cleanup();
    const error = await readError(res);
    // Streaming unsupported (proxy, old Worker) -> use the JSON endpoint instead.
    if (res.status === 404 || res.status === 405 || res.status === 501) return sendEdupathAIMessage(payload, handlers.signal);
    throw error;
  }
  if (!res.body) {
    cleanup();
    return sendEdupathAIMessage(payload, handlers.signal);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let reply = '';
  let model: string | undefined;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = splitSseEvents(buffer);
      buffer = rest;

      for (const block of events) {
        const parsed = parseSseEvent(block);
        if (!parsed) continue;
        if (parsed.event === 'delta') {
          const text = (parsed.data as { text?: unknown }).text;
          if (typeof text === 'string' && text) {
            reply += text;
            handlers.onDelta(text);
          }
        } else if (parsed.event === 'done') {
          model = (parsed.data as { model?: string }).model;
        } else if (parsed.event === 'error') {
          const data = parsed.data as { message?: string; status?: number };
          throw new ApiError(data.message ?? 'The stream stopped early. Please try again.', data.status ?? 502);
        }
      }
    }
  } finally {
    cleanup();
    reader.releaseLock?.();
  }

  if (!reply.trim()) throw new ApiError('EDUPATH AI returned an empty answer. Please try again.', 502);
  return { reply, model };
}

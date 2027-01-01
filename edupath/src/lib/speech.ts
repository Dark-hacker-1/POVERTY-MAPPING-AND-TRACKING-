/**
 * Voice layer for EDUPATH AI.
 *
 * Uses the browser's Web Speech API (no audio ever leaves the device for
 * speech-to-text in Chrome/Edge/Safari) and `speechSynthesis` for replies, so
 * hands-free conversations cost nothing to run. Everything is feature-detected:
 * if a browser has no recognition, the mic button simply explains why instead
 * of failing silently.
 *
 * The pure helpers (`cleanForSpeech`, `chunkForSpeech`, `speechLang`) are unit
 * tested, because "reading Markdown aloud" is where TTS usually sounds broken.
 */

/* ------------------------------------------------------------------ */
/* Minimal Web Speech API types (not in lib.dom for recognition)        */
/* ------------------------------------------------------------------ */

interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface RecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: RecognitionAlternative;
}

interface RecognitionResultList {
  length: number;
  [index: number]: RecognitionResult;
}

export interface RecognitionEvent {
  resultIndex: number;
  results: RecognitionResultList;
}

export interface RecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onspeechend: (() => void) | null;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function canListen(): boolean {
  return recognitionCtor() !== null;
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

export function createRecognition(lang: string): SpeechRecognitionLike | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

/* ------------------------------------------------------------------ */
/* Language selection                                                   */
/* ------------------------------------------------------------------ */

const LANGUAGE_TAGS: Array<[RegExp, string]> = [
  [/tamil/i, 'ta-IN'],
  [/hindi/i, 'hi-IN'],
  [/telugu/i, 'te-IN'],
  [/kannada/i, 'kn-IN'],
  [/malayalam/i, 'ml-IN'],
  [/marathi/i, 'mr-IN'],
  [/bengali/i, 'bn-IN'],
  [/gujarati/i, 'gu-IN'],
  [/punjabi/i, 'pa-IN'],
  [/urdu/i, 'ur-IN'],
  [/french/i, 'fr-FR'],
  [/german/i, 'de-DE'],
  [/spanish/i, 'es-ES'],
  [/portuguese/i, 'pt-BR'],
  [/japanese/i, 'ja-JP'],
  [/korean/i, 'ko-KR'],
  [/chinese|mandarin/i, 'zh-CN'],
  [/arabic/i, 'ar-SA'],
];

/**
 * Maps the learner's preferred language (a human name from the profile) to a
 * BCP-47 tag. Indian English is the default because the cohort is in India and
 * it is noticeably more accurate there than generic `en-US`.
 */
export function speechLang(preferred?: string): string {
  const value = (preferred ?? '').trim();
  if (!value) return 'en-IN';
  if (/^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(value)) return value;
  for (const [pattern, tag] of LANGUAGE_TAGS) if (pattern.test(value)) return tag;
  return /english/i.test(value) ? 'en-IN' : 'en-IN';
}

/* ------------------------------------------------------------------ */
/* Markdown -> speech                                                   */
/* ------------------------------------------------------------------ */

/**
 * Turns a Markdown answer into something worth hearing: code blocks become a
 * short spoken cue instead of punctuation soup, links keep their label, tables
 * and headings are flattened, and marker characters are removed.
 */
export function cleanForSpeech(markdown: string): string {
  let text = markdown ?? '';

  text = text.replace(/```[a-zA-Z0-9+#-]*\n?([\s\S]*?)```/g, (_match, code: string) => {
    const firstLine = String(code).trim().split('\n')[0]?.trim() ?? '';
    return firstLine ? ` Code sample: ${firstLine.slice(0, 60)}. ` : ' A code sample. ';
  });
  text = text.replace(/`([^`]+)`/g, '$1');
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  text = text.replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, '$1');
  text = text.replace(/^#{1,6}\s*/gm, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  text = text.replace(/^\s*\d+[.)]\s+/gm, '');
  text = text.replace(/^\s*>\s?/gm, '');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/(?<!\w)_([^_]+)_(?!\w)/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  // Table pipes and separator rows read terribly aloud.
  text = text.replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, '');
  text = text.replace(/\|/g, ', ');
  text = text.replace(/<[^>]+>/g, '');
  text = text.replace(/[ \t]+/g, ' ');
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

/** Splits text into utterance-sized chunks on sentence, then clause, boundaries. */
export function chunkForSpeech(text: string, maxChars = 220): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [clean];
  const chunks: string[] = [];
  let current = '';

  const push = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if ((current + ' ' + piece).trim().length <= maxChars) {
      current = `${current} ${piece}`.trim();
      continue;
    }
    push();
    if (piece.length <= maxChars) {
      current = piece;
      continue;
    }
    // A single long sentence: fall back to clause boundaries, then hard splits.
    for (const clause of piece.split(/(?<=[,;:])\s+/)) {
      if ((current + ' ' + clause).trim().length <= maxChars) {
        current = `${current} ${clause}`.trim();
        continue;
      }
      push();
      if (clause.length <= maxChars) current = clause;
      else
        for (let i = 0; i < clause.length; i += maxChars) {
          const slice = clause.slice(i, i + maxChars);
          if (slice.trim()) chunks.push(slice.trim());
        }
    }
  }
  push();
  return chunks;
}

/* ------------------------------------------------------------------ */
/* Speaking                                                             */
/* ------------------------------------------------------------------ */

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  if (!canSpeak()) return null;
  const voices = window.speechSynthesis.getVoices();
  const base = lang.split('-')[0];
  const exact = voices.filter((voice) => voice.lang?.replace('_', '-') === lang);
  const family = voices.filter((voice) => voice.lang?.toLowerCase().startsWith(base));
  const pool = exact.length ? exact : family;
  if (!pool.length) return null;
  return pool.find((voice) => voice.localService) ?? pool[0];
}

export interface SpeakOptions {
  lang?: string;
  rate?: number;
  onChunk?: (index: number, total: number) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

/** Speaks text chunk by chunk so the learner can interrupt between sentences. */
export class Speaker {
  private chunks: string[] = [];
  private index = 0;
  private cancelled = false;
  private lang: string;

  constructor(lang = 'en-IN') {
    this.lang = lang;
  }

  get speaking(): boolean {
    return this.index < this.chunks.length && !this.cancelled;
  }

  speak(text: string, options: SpeakOptions = {}): void {
    this.cancel();
    if (!canSpeak()) {
      options.onError?.('This browser cannot read answers aloud.');
      return;
    }
    this.chunks = chunkForSpeech(cleanForSpeech(text));
    this.index = 0;
    this.cancelled = false;
    this.lang = options.lang ?? this.lang;
    if (!this.chunks.length) {
      options.onEnd?.();
      return;
    }
    this.speakNext(options);
  }

  private speakNext(options: SpeakOptions): void {
    if (this.cancelled || this.index >= this.chunks.length) {
      if (!this.cancelled) options.onEnd?.();
      return;
    }
    const chunk = this.chunks[this.index];
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = this.lang;
    utterance.rate = options.rate ?? 1;
    utterance.pitch = 1;
    const voice = pickVoice(this.lang);
    if (voice) utterance.voice = voice;
    utterance.onend = () => {
      this.index += 1;
      this.speakNext(options);
    };
    utterance.onerror = (event) => {
      // `interrupted` and `canceled` are expected when the learner stops playback.
      const reason = (event as unknown as { error?: string }).error ?? '';
      if (reason === 'interrupted' || reason === 'canceled' || this.cancelled) return;
      options.onError?.('Playback was blocked by the browser.');
    };
    options.onChunk?.(this.index, this.chunks.length);
    window.speechSynthesis.speak(utterance);
  }

  cancel(): void {
    this.cancelled = true;
    this.chunks = [];
    this.index = 0;
    if (canSpeak()) window.speechSynthesis.cancel();
  }
}

/** Short chime-free status text used by the UI while the mic is open. */
export function describeRecognitionError(error: string): string {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was blocked. Allow the microphone in your browser settings and try again.';
    case 'no-speech':
      return 'I did not hear anything. Tap the mic and try again.';
    case 'audio-capture':
      return 'No microphone was found. Connect one or type your message instead.';
    case 'network':
      return 'Speech recognition needs a connection. Type your message instead.';
    case 'aborted':
      return '';
    default:
      return 'Voice input stopped unexpectedly. Please try again.';
  }
}

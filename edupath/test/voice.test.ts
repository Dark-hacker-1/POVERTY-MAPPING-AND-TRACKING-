import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { chunkForSpeech, cleanForSpeech, describeRecognitionError, speechLang } from '../src/lib/speech.ts';
import { DEFAULT_VOICE_PREFS, clampRate, loadVoicePrefs, saveVoicePrefs } from '../src/lib/voice-prefs.ts';

/* ------------------------------ speechLang ------------------------------ */

test('speechLang falls back to Indian English', () => {
  assert.equal(speechLang(), 'en-IN');
  assert.equal(speechLang('English'), 'en-IN');
});

test('speechLang maps profile language names to BCP-47 tags', () => {
  assert.equal(speechLang('Tamil'), 'ta-IN');
  assert.equal(speechLang('Hindi'), 'hi-IN');
  assert.equal(speechLang('Japanese'), 'ja-JP');
});

test('speechLang keeps an explicit tag untouched', () => {
  assert.equal(speechLang('en-GB'), 'en-GB');
});

/* ----------------------------- cleanForSpeech ---------------------------- */

test('code blocks become a short spoken cue', () => {
  const spoken = cleanForSpeech('Try this:\n```js\nconst x = 1; // set\nreturn x;\n```\nIt works.');
  assert.ok(!spoken.includes('```'));
  assert.ok(!spoken.includes('return x'));
  assert.match(spoken, /Code sample: const x = 1;/);
});

test('links keep their label and drop the URL', () => {
  assert.equal(cleanForSpeech('Read [MDN](https://developer.mozilla.org) first.'), 'Read MDN first.');
});

test('markdown markers are removed', () => {
  const spoken = cleanForSpeech('## Steps\n- **Install** Node\n- Run `npm ci`\n> quoted');
  assert.ok(!/[#*`>]/.test(spoken));
  assert.match(spoken, /Steps/);
  assert.match(spoken, /Install Node/);
  assert.match(spoken, /Run npm ci/);
});

test('table pipes and separators are not read aloud', () => {
  const spoken = cleanForSpeech('| Skill | Level |\n| --- | --- |\n| Go | new |');
  assert.ok(!spoken.includes('|'));
  assert.ok(!spoken.includes('---'));
});

test('images and html are dropped', () => {
  assert.equal(cleanForSpeech('Hi ![chart](a.png) <b>there</b>'), 'Hi   there'.replace(/\s+/g, ' ').trim() || 'Hi there');
});

/* ----------------------------- chunkForSpeech --------------------------- */

test('empty answers produce no utterances', () => {
  assert.deepEqual(chunkForSpeech(''), []);
  assert.deepEqual(chunkForSpeech('   \n  '), []);
});

test('short answers stay in one chunk', () => {
  assert.deepEqual(chunkForSpeech('TLS encrypts the connection.'), ['TLS encrypts the connection.']);
});

test('long answers are split on sentence boundaries within the limit', () => {
  const sentence = 'This sentence is here to pad the answer out for testing purposes. ';
  const chunks = chunkForSpeech(sentence.repeat(8), 120);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) assert.ok(chunk.length <= 120, `chunk too long: ${chunk.length}`);
});

test('a single very long sentence is still split', () => {
  const chunks = chunkForSpeech('word '.repeat(120), 100);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks) assert.ok(chunk.length <= 100);
});

/* --------------------------- recognition errors ------------------------- */

test('permission errors are explained in plain language', () => {
  assert.match(describeRecognitionError('not-allowed'), /microphone access was blocked/i);
  assert.equal(describeRecognitionError('aborted'), '');
  assert.match(describeRecognitionError('no-speech'), /did not hear/i);
});

/* ------------------------------ preferences ----------------------------- */

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
}

beforeEach(() => {
  (globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();
});

test('voice preferences default to off and are remembered', () => {
  assert.deepEqual(loadVoicePrefs(), DEFAULT_VOICE_PREFS);
  const saved = saveVoicePrefs({ autoSpeak: true, rate: 1.15 });
  assert.equal(saved.autoSpeak, true);
  assert.equal(saved.handsFree, false);
  assert.equal(loadVoicePrefs().rate, 1.15);
});

test('hands-free implies spoken replies', () => {
  const saved = saveVoicePrefs({ handsFree: true });
  assert.equal(saved.autoSpeak, true);
});

test('speech rate is clamped to a usable range', () => {
  assert.equal(clampRate(5), 1.4);
  assert.equal(clampRate(0.1), 0.7);
  assert.equal(clampRate(Number.NaN), 1);
  assert.equal(saveVoicePrefs({ rate: 9 }).rate, 1.4);
});

test('corrupt stored preferences fall back to defaults', () => {
  (globalThis as unknown as { localStorage: MemoryStorage }).localStorage.setItem('edupath_voice_v1', '{not json');
  assert.deepEqual(loadVoicePrefs(), DEFAULT_VOICE_PREFS);
});

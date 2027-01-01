import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deltaFromPayload, parseJsonLoose, readSsePayloads, trimMessages, type ChatMessage } from '../worker/ai.ts';
import { parseSseEvent, splitSseEvents } from '../src/lib/api.ts';
import { normalisePracticeQuestions } from '../worker/index.ts';
import { ROADMAP_SCHEMA, roadmapSchema, practiceSchema } from '../worker/schemas.ts';
import { chatSchema } from '../worker/validation.ts';

/* ---------------------------- JSON recovery ---------------------------- */

test('parses JSON wrapped in code fences', () => {
  const value = parseJsonLoose('```json\n{"a":1}\n```');
  assert.deepEqual(value, { a: 1 });
});

test('parses JSON surrounded by model chatter', () => {
  const value = parseJsonLoose('Sure! Here is the roadmap you asked for:\n{"title":"x"}\nHope that helps.');
  assert.deepEqual(value, { title: 'x' });
});

test('repairs trailing commas and comments', () => {
  const value = parseJsonLoose('{\n  "a": 1, // first\n  "b": [1, 2,],\n}');
  assert.deepEqual(value, { a: 1, b: [1, 2] });
});

test('closes JSON truncated by the token limit', () => {
  const value = parseJsonLoose('{"title":"Go","phases":[{"phaseTitle":"Basics","topics":["vars","loops"');
  assert.equal((value as { title: string }).title, 'Go');
  const phases = (value as { phases: Array<{ topics: string[] }> }).phases;
  assert.deepEqual(phases[0].topics, ['vars', 'loops']);
});

test('does not mistake braces inside strings for structure', () => {
  const value = parseJsonLoose('{"code":"function x() { return 1 }"}');
  assert.deepEqual(value, { code: 'function x() { return 1 }' });
});

test('returns undefined for non-JSON replies', () => {
  assert.equal(parseJsonLoose('I cannot help with that.'), undefined);
  assert.equal(parseJsonLoose(undefined), undefined);
});

/* ------------------------------- Streaming ------------------------------ */

test('splits SSE payloads and keeps the partial line', () => {
  const { payloads, rest } = readSsePayloads('data: {"response":"Hel"}\ndata: {"response":"lo"}\ndata: {"resp');
  assert.deepEqual(payloads, ['{"response":"Hel"}', '{"response":"lo"}']);
  assert.equal(rest, 'data: {"resp');
});

test('ignores the DONE sentinel', () => {
  const { payloads } = readSsePayloads('data: [DONE]\n');
  assert.deepEqual(payloads, []);
});

test('reads deltas from both provider shapes', () => {
  assert.equal(deltaFromPayload('{"response":"hi"}'), 'hi');
  assert.equal(deltaFromPayload('{"choices":[{"delta":{"content":"yo"}}]}'), 'yo');
  assert.equal(deltaFromPayload('not json'), '');
});

test('browser SSE parser handles split events', () => {
  const first = splitSseEvents('event: delta\ndata: {"text":"a"}\n\nevent: del');
  assert.equal(first.events.length, 1);
  assert.deepEqual(parseSseEvent(first.events[0]), { event: 'delta', data: { text: 'a' } });

  const second = splitSseEvents(`${first.rest}ta\ndata: {"text":"b"}\n\nevent: done\ndata: {"model":"m"}\n\n`);
  assert.equal(second.events.length, 2);
  assert.deepEqual(parseSseEvent(second.events[1]), { event: 'done', data: { model: 'm' } });
});

/* --------------------------- Prompt budgeting --------------------------- */

test('trimMessages keeps the system prompt and the newest turns', () => {
  const messages: ChatMessage[] = [
    { role: 'system', content: 'S'.repeat(50) },
    { role: 'user', content: 'old'.repeat(100) },
    { role: 'assistant', content: 'mid'.repeat(100) },
    { role: 'user', content: 'newest question' },
  ];
  const trimmed = trimMessages(messages, 600);
  assert.equal(trimmed[0].role, 'system');
  assert.equal(trimmed[trimmed.length - 1].content, 'newest question');
  assert.ok(trimmed.length < messages.length);
});

test('trimMessages leaves small conversations untouched', () => {
  const messages: ChatMessage[] = [{ role: 'user', content: 'hi' }];
  assert.equal(trimMessages(messages, 100), messages);
});

/* ------------------------------- Practice ------------------------------- */

test('drops unusable quiz items and renumbers the rest', () => {
  const questions = normalisePracticeQuestions(
    [
      { id: 'a', question: 'Q1', type: 'mcq', options: ['Yes', 'yes ', 'No'], correctIndex: 1, hint: '', explanation: '', skillTag: 'x' },
      { id: 'b', question: 'Q2', type: 'mcq', options: ['Only'], correctIndex: 0, hint: '', explanation: '', skillTag: 'x' },
      { id: 'c', question: 'Q3', type: 'mcq', options: ['A', 'B'], correctIndex: 5, hint: '', explanation: '', skillTag: 'x' },
    ],
    'quiz',
  );
  assert.equal(questions.length, 1);
  assert.equal(questions[0].id, 'q1');
  assert.deepEqual(questions[0].options, ['Yes', 'No']);
  assert.equal(questions[0].correctIndex, 1);
});

test('forces open questions into a safe shape', () => {
  const questions = normalisePracticeQuestions(
    [{ id: 'a', question: 'Explain closures', type: 'mcq', options: ['A', 'B'], correctIndex: 1, hint: '', explanation: '', skillTag: 'js' }],
    'concept',
  );
  assert.equal(questions[0].type, 'open');
  assert.deepEqual(questions[0].options, []);
  assert.equal(questions[0].correctIndex, 0);
});

/* -------------------------------- Schemas ------------------------------- */

test('roadmap JSON Schema is derived from the zod schema', () => {
  const properties = ROADMAP_SCHEMA.properties as Record<string, { type?: string }>;
  assert.equal(ROADMAP_SCHEMA.type, 'object');
  assert.ok(properties.phases);
  assert.equal('$schema' in ROADMAP_SCHEMA, false);
});

test('roadmap schema repairs a partly complete model reply', () => {
  // Missing lists become [], coerced numbers are parsed, and impossible numbers
  // fall back to a sane default instead of failing the whole roadmap.
  const parsed = roadmapSchema.safeParse({
    title: 'Cloud basics',
    summary: 'Start with Networking.',
    estimatedWeeks: '16',
    phases: [{ phaseTitle: 'Foundations', objectives: [{ title: 'VPC', description: 'Build one', estimatedMinutes: '45' }] }],
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data?.estimatedWeeks, 16);
  assert.equal(parsed.data?.phases[0].objectives[0].estimatedMinutes, 45);
  assert.deepEqual(parsed.data?.phases[0].topics, []);
});

test('roadmap schema falls back when a number is impossible', () => {
  const parsed = roadmapSchema.safeParse({ title: 't', summary: 's', estimatedWeeks: 9999, phases: [] });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data?.estimatedWeeks, 12);
});

test('practice schema rejects a non-object reply', () => {
  assert.equal(practiceSchema.safeParse('nope').success, false);
});

test('chat validation defaults the tutor mode and trims history', () => {
  const history = Array.from({ length: 30 }, (_, index) => ({ role: 'user' as const, content: `m${index}` }));
  const parsed = chatSchema.parse({ message: '  hello  ', history });
  assert.equal(parsed.mode, 'balanced');
  assert.equal(parsed.message, 'hello');
  assert.equal(parsed.history?.length, 20);
  assert.equal(parsed.history?.[0].content, 'm10');
});

test('chat validation rejects an empty message', () => {
  assert.equal(chatSchema.safeParse({ message: '   ' }).success, false);
});

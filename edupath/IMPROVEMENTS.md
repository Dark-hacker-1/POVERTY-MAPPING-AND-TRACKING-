# EDUPATH — fixes, AI upgrade and what to improve next

Date: 2027-01-01 · Version: 1.1.0

This document records what was wrong, what changed in this update, and — most
importantly — the ranked list of what still needs work before EDUPATH can be
opened up to real learners.

---

## 1. Bugs fixed

### 1.1 The landing page and onboarding were dead code (highest impact)

`LandingPage.tsx` (31 kB) and `OnboardingWizard.tsx` (18 kB) were written,
type-checked and shipped — but nothing ever rendered them. `App.tsx` went
straight to the dashboard, and `createDefaultProfile()` set
`onboardingCompleted: true`, so even a wired-up wizard would have been skipped.

Effect: every first-time visitor landed on an empty dashboard with no
explanation of what EDUPATH is, no profile, no target role and therefore a
much weaker AI experience (the AI is personalised from that profile).

Fix:
- `App.tsx` now has an explicit `landing -> onboarding -> workspace` phase state.
- `db.ts` exports `hasStoredProfile()`; the landing page only appears for a
  browser that has never used EDUPATH.
- `createDefaultProfile()` sets `onboardingCompleted: false`.
- `completeOnboarding()` saves the answers *and* seeds the skills the learner
  listed as `self_reported` (never `demonstrated` — that would break the
  platform's honesty model).
- Settings gained **Restart onboarding** and **Delete all local data** so the
  flow can be re-tested without devtools.

### 1.2 Regenerate duplicated messages instead of replacing the answer

`handleRegenerate` re-sent the last user message with `skipSaveUser`, so the
stale assistant answer stayed in the transcript and the old answer was also fed
back to the model as conversation history. Two answers appeared, one of them
based on itself.

Fix: the trailing answer is truncated from state *and* storage
(`overwriteMessages()`), then the turn is replayed against the history that
excludes both the last user message and the discarded answer.

### 1.3 Enter key sent the message during IME composition

`e.key === 'Enter'` fires while a Japanese/Chinese/Korean IME is still
composing, so learners typing non-Latin text sent half-finished sentences.
Now guarded with `e.nativeEvent.isComposing`, plus `Escape` stops generation.

### 1.4 Chat attachments silently garbled binary files

The composer accepted `.txt,.md,.csv,.json,.js,.ts,.py` but read *any* file with
`file.text()`; a PDF or DOCX produced replacement characters that were then
sent to the model as 9.5 kB of noise. Now non-text files are rejected with a
pointer to Document Intelligence, and the specifier list covers common code and
data files.

### 1.5 No request timeouts, and failures were unkillable

`fetch` had no timeout, so a stalled Worker left the chat spinner forever with
no way out. `src/lib/api.ts` now wraps every request in an `AbortController`
with timeout, forwards caller aborts, and throws a typed `ApiError`
(`status`, `retryAfterSeconds`, `retryable`) so the UI can offer a **Retry**
button for 429/5xx only.

### 1.6 Smaller fixes

| Bug | Fix |
| --- | --- |
| Composer `rows={1}` clipped long prompts | textarea auto-grows up to 144 px |
| Transcript force-scrolled on every message, yanking learners who scrolled up | auto-scroll only when already within 80 px of the bottom |
| `writeJson` swallowed quota errors: data silently vanished after reload | `storageHealthy()` + a visible warning banner, and export hint |
| `main.tsx` had no `StrictMode` | enabled, so effect bugs surface in development |
| `deleteConversation` left orphans (already fixed upstream) | verified; transcripts are removed with the conversation |
| Model output was trusted if any array existed (`requireList`) | every reply is validated with zod (see 2.3) |
| `parseJson` used `indexOf('{')`, breaking on prose containing `{` | string-aware, bracket-balanced, truncation-repairing parser |
| 429 had no `Retry-After`, streaming errors were unobservable | proper headers and `event: error` SSE frames |
| 992 kB / 265 kB gzip initial bundle | 503 kB / 149 kB gzip (see 2.5) |

---

## 2. What changed in the AI layer

### 2.1 Real multi-turn conversations

Previously the whole history was flattened into one string
(`"Learner: ...\nEDUPATH AI: ..."`) and sent as a single user message. That
breaks corrections ("no, I meant X"), makes the model think *it* said the
quoted text, and wastes context.

Now `buildChatMessages()` produces a genuine `system` / `user` / `assistant`
message array, trimmed from the oldest turn to a character budget so long chats
never overflow the window (newest message always survives).

### 2.2 Streaming answers

New endpoint `POST /api/ai/chat/stream` proxies Workers AI's token stream as
Server-Sent Events (`delta` / `done` / `error`). The chat UI renders tokens as
they arrive with a typing cursor and a **Stop** button that aborts the request
and keeps the partial answer. If streaming is unavailable (old Worker, proxy,
unsupported model) the client transparently falls back to the JSON endpoint.

### 2.3 Validated structured output with a repair round

Zod is now the single source of truth (`worker/schemas.ts`): the same schema
validates the model's JSON *and* is converted with `z.toJSONSchema()` into the
`response_format` sent to the model. If validation fails, the worker re-asks
once with the exact zod issues ("phases.0.objectives: Required") instead of
returning a half-empty roadmap. Tolerant parsing repairs code fences, prose
wrappers, trailing commas, comments and replies truncated by `max_tokens`.

### 2.4 Model fallback, honest errors, tenant-safe limits

- `AI_MODEL` then `AI_FALLBACK_MODEL` then a built-in fallback: one bad model or
  a bad day at the provider no longer equals a blank screen.
- Provider failures map to actionable messages (quota exhausted → 429 with
  `Retry-After: 3600`; unknown model → 503 naming the model; timeout → 504).
- System prompt is in one place (`worker/prompts.ts`) with explicit rules for
  honesty (no invented certifications/URLs/prices), skill classification, and
  prompt-injection isolation: attachments and learner context are fenced in
  `<attachment>` / `<learner_profile>` blocks and marked as data, not
  instructions.

### 2.5 Tutor modes and a smarter learner context

- Four modes — **Balanced, Socratic, Interview, Debug** — change *how* the model
  teaches, not just what it says. Socratic withholds the answer; Interview grades
  an answer out of 10; Debug asks for the smallest failing snippet.
- `src/lib/ai-context.ts` replaces the ad-hoc string concatenation with a
  budgeted (2.5 kB) context packet: verified vs self-reported skills, active
  phase, next objectives, assessment trend, overdue tasks, project progress and
  a real day-streak. The model gets signal, not a profile dump.
- Every view is code-split; the dashboard chart is pure CSS, so opening EDUPATH
  no longer downloads a 450 kB charting library.

### 2.6 Voice: dictation, spoken answers and hands-free conversation

The chat is now usable without typing:

- **Mic button** in the composer with live interim transcript, IME-safe and
  cancelable; recognition language follows the learner's profile
  (`English -> en-IN`, `Tamil -> ta-IN`, …).
- **Auto-speak** reads each finished answer aloud; **Listen / Stop** on any
  message replays or interrupts it.
- **Hands-free** closes the loop: speak → auto-send when you stop talking →
  answer streams → answer is spoken → microphone reopens. Sending, pressing Stop
  or opening the mic cancels playback (barge-in), and leaving the view stops both
  mic and synthesis.
- `cleanForSpeech()` turns Markdown into something worth hearing (code fences
  become "Code sample: …", links keep their label, tables and markers removed)
  and `chunkForSpeech()` splits long answers on sentence boundaries so playback
  can be interrupted and browsers do not truncate long utterances.
- Everything is feature-detected: no recognition support explains itself instead
  of failing silently, and microphone/permission errors are translated into plain
  language (`describeRecognitionError`).

### 2.7 Tests and CI

`npm test` runs 41 unit tests on the parts that are easy to get wrong and hard
to notice: JSON recovery, SSE framing (both sides), prompt budgeting, quiz
normalisation, schema repairs and context budgeting. CI now runs
typecheck → tests → build on every push.

---

## 3. What to improve next (ranked)

### P0 — before inviting real learners

1. **Persistence and accounts.** Everything lives in `localStorage`: one browser,
   no backup, no multi-device, lost in private mode. Move to Cloudflare D1 or KV
   behind the existing Worker (it already owns `/api/*`), keyed by a real user id
   (Cloudflare Access, or email magic links). Keep `db.ts` as the only module
   that touches storage so the swap is one file.
2. **Authentication and per-user rate limits.** The AI routes are public; the
   `AI_LIMITER` is per IP and 40 req/min, which one shared campus NAT eats in
   seconds. Add identity, per-user quotas, a daily token budget per account, and
   log cost per conversation.
3. **No admin/abuse story.** Public AI endpoints also mean prompt-abuse and
   content risk. Add an input length cap per user per day, a moderation pass on
   flagged conversations, and a way to disable a model remotely.
4. **Data export/import contract.** `Export Workspace JSON` exists but there is no
   import. A versioned schema plus `Import` makes local data portable and makes
   the D1 migration testable.

### P1 — quality of the learning loop

5. **Achievements are dead code.** `Achievement` is typed and rendered, but
   nothing ever awards one (`loadLearnerWorkspace` always returns `[]`). Either
   implement (first roadmap, first passed assessment, 7-day streak, 3 projects)
   or delete the type and the empty UI state.
6. **Scheduled reminders are claimed, not done.** `studyReminders` and
   `platformNotifications` are saved but no notification is ever produced. Wire
   due-task reminders through `Notification` records, or relabel the toggles.
7. **Spaced repetition.** Practice results are stored but never rescheduled. A
   simple Leitner box per `skillTag` (1/3/7/21 days) would make the Practice Lab
   compound instead of reset.
8. **Retrieval for the AI.** Answers are grounded in a profile summary only. Index
   the learner's saved resources and roadmap topics (Workers AI embeddings +
   Vectorize) so answers cite *their* material.
9. **Evaluation rigour.** MCQ answers are graded exactly; open answers depend on a
   single LLM score. Add a rubric pass (2 cheap checks + 1 grader) and store the
   rubric with `AssessmentResult` so scores are auditable.
10. **Server-side voice for every browser.** Recorder capture → `POST /api/ai/transcribe`
    (Workers AI Whisper) so voice input works in Firefox, plus `@cf/myshell-ai/melotts`
    for a consistent voice and for screen-free playback on devices without
    `speechSynthesis`. Client-side voice (2.6) covers Chrome, Edge and Safari today.
11. **Offline queue.** A dropped connection loses a drafted prompt. Queue the
    last message and replay it when `online` returns.

### P2 — engineering hygiene

12. **No E2E tests.** Unit tests cover logic; nothing covers "onboard → generate
    roadmap → practice → submit". Add Playwright with the Worker mocked, in CI.
13. **Bundle still large-ish.** `index` is 503 kB because `react-markdown` +
    `remark-gfm` ship with the chat view. Lazy-load the chat module or use a
    lighter renderer to get the shell under 200 kB.
14. **Accessibility pass.** Streaming text uses `aria-live` now, but focus is not
    managed when a view changes, modals lack focus traps, and the sidebar
    collapses without a keyboard path. Audit with axe, target WCAG AA.
15. **Model choice per task.** Roadmap generation deserves the 70B model; title
    generation, schedule suggestions and evaluation could run on a small model
    at a fraction of the cost. Route by task in `modelChain()`.
16. **Observability.** `observability` is enabled but nothing is structured.
    Emit one log line per AI call (`route, model, ms, tokens, ok`) and alert on
    error rate; that is the difference between "AI feels broken" and a fix.
17. **Internationalisation.** Learners in India will not all want English; the
    UI is hard-coded English while the model already mirrors the learner's
    language. `preferredLanguage` exists in the profile — use it for the UI too.
18. **Pin the toolchain.** `typescript ^7`, `vite ^8`, `react 19`: fine, but add
    `.nvmrc`-driven `npm ci` in CI (done) and Dependabot for security patches.

---

## 4. Verify this update

```bash
npm ci
npm run typecheck     # tsc --noEmit
npm test              # 24 unit tests, no network
npm run build         # vite build
npm run dev           # http://localhost:3000 (Worker on 8787)
```

Live checks after deploying the Worker:

```bash
curl https://<worker>.workers.dev/api/health
# {"status":"ok","aiConfigured":true,"model":"@cf/meta/llama-3.3-70b-instruct-fp8-fast","streaming":true,...}
```

Then in the browser: landing page → onboarding (3 steps) → dashboard. In
EDUPATH AI, the Stop button should cut a long answer; **Regenerate** should
replace the last answer rather than add a second one; switching to **Socratic**
should make the next answer ask a question instead of giving the solution.

Voice (Chrome/Edge/Safari, microphone allowed): tap the mic and speak a question
— the interim transcript should appear in the composer. Toggle the speaker to
hear answers, and **Hands-free** to be asked for the next question automatically
after each spoken answer.

# EDUPATH

AI-powered learning platform: React + Vite front end, Cloudflare Worker API, Workers AI.

A learner gets a personal workspace: onboarding, skill-gap analysis, a phased
roadmap, a practice lab, a project workspace and a schedule — all coached by
**EDUPATH AI**, a streaming tutor grounded in their own profile.

EDUPATH AI is also **voice-first**: tap the mic and speak your question, turn on
**Hands-free** and it listens, answers out loud, then listens again, so a learner
can study without typing.

## Run locally

```bash
npm ci
npx wrangler login               # Workers AI runs on your Cloudflare account, even locally
npm run build                    # first run only: wrangler needs dist/
npm run dev                      # http://localhost:3000 (Vite) + http://localhost:8787 (Worker)
```

Just the UI, without a Worker: `npm run dev:web`.

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm test            # 41 unit tests (node:test, no network)
npm run build       # production bundle
npm run check       # typecheck + tests
```

CI runs typecheck → tests → build on every push and pull request.

## Deploy to Cloudflare (Workers, not Pages)

**Dashboard:** Workers & Pages → Create → Import a repository → select the repo.

- Project name: `edupath` (must match `name` in `wrangler.jsonc`)
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

**Or from your computer:**

```bash
npx wrangler login
npm run deploy
```

## Verify

Open `https://<your-worker>.workers.dev/api/health`. It should return:

```json
{
  "status": "ok",
  "service": "EDUPATH",
  "aiConfigured": true,
  "model": "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "fallbackModels": ["@cf/meta/llama-3.1-8b-instruct"],
  "streaming": true
}
```

Then send a message in the AI chat. AI runs on Cloudflare Workers AI (no API
key). Usage beyond the free daily allowance needs a paid plan. To change models,
set `AI_MODEL` and optionally `AI_FALLBACK_MODEL` in `wrangler.jsonc`.

## API

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Liveness, configured model, streaming support |
| `POST /api/ai/chat` | Chat reply (JSON) |
| `POST /api/ai/chat/stream` | Same request, streamed as SSE (`delta` / `done` / `error`) |
| `POST /api/ai/analyze-document` | Resume / certificate / project PDF, DOCX, TXT, MD |
| `POST /api/ai/skill-gap` | Honest, evidence-based gap analysis |
| `POST /api/ai/generate-roadmap` | 4-phase roadmap with trackable objectives |
| `POST /api/ai/practice-generate` | Quiz or open practice set |
| `POST /api/ai/evaluate-answer` | Graded answer with feedback |
| `POST /api/ai/project-ideas` | Portfolio projects with milestones |
| `POST /api/ai/schedule-suggest` | Reschedule missed tasks realistically |

All AI responses are validated with zod before they reach the UI; a malformed
model reply triggers one automatic repair round instead of an error dialog.

## Voice

- **Speak** — the mic button dictates your question (interim words appear in the
  composer); recognition is on-device in Chrome, Edge and Safari.
- **Listen back** — the speaker toggle makes every answer read aloud; any answer
  also has a per-message **Listen / Stop** button.
- **Hands-free** — one switch for the whole loop: speak → answer streams → answer
  is read aloud → the mic reopens for the next question.
- **Barge-in** — sending a message, pressing Stop, or opening the mic cancels
  playback immediately; leaving the view cancels both mic and voice.
- Markdown is converted to speech, not read literally: code blocks become a short
  cue ("Code sample: const x = 1"), links keep their label, tables and markers
  are dropped, and long answers are chunked on sentence boundaries.
- Language follows the profile's `preferredLanguage` (Tamil → `ta-IN`,
  English → `en-IN`, …). Preferences live under `edupath_voice_v1` in
  localStorage.
- Browsers without `SpeechRecognition` (currently Firefox) can still type; a
  server-side Whisper/TTS fallback is the next step in `IMPROVEMENTS.md`.

## Architecture notes

- `worker/ai.ts` — Workers AI client: model fallback, timeouts, tolerant JSON
  parsing, schema validation, SSE streaming.
- `worker/prompts.ts` — every system prompt and prompt template, including the
  four tutor modes (Balanced, Socratic, Interview, Debug).
- `worker/schemas.ts` — zod schemas that both validate output and generate the
  JSON Schema used for structured generation.
- `src/lib/ai-context.ts` — the budgeted learner context sent with each message.
- `src/lib/speech.ts` — dictation, speech synthesis, Markdown-to-speech and
  chunking; `src/lib/voice-prefs.ts` — voice preferences.
- `src/lib/db.ts` — the only module that touches storage (localStorage today).

## Notes and current limitations

- Learner data is stored in each browser's localStorage. There is no login and no
  cloud sync, so data does not follow the learner between devices. Moving this
  to D1/KV behind the Worker is the top item in `IMPROVEMENTS.md`.
- The AI endpoints are public. The rate limit slows abuse but does not stop it;
  add authentication or Cloudflare Access before sharing widely.
- Never commit `.dev.vars` or an API key.

See `IMPROVEMENTS.md` for the full audit: what was fixed in 1.1.0 and the ranked
list of what to build next.

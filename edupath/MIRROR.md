# EDUPATH 1.1.0 — mirror with voice + AI fixes

This folder is a **mirror of `aswin-srcyber/edupath`** (main @ `78314fa`) plus five
commits of bug fixes, an AI rewrite and the new voice layer.

It lives here because the Arena GitHub integration token can read
`aswin-srcyber/edupath` but cannot write to it (`403 Permission denied`,
`Resource not accessible by integration` on every write endpoint), while this
repository is writable. It is a transport — the authoritative project is still
`aswin-srcyber/edupath`.

## Get the commits into the real repository

The original history is preserved in `patches/edupath-1.1.0.patch`:

```bash
git clone https://github.com/aswin-srcyber/edupath.git
cd edupath
git checkout -b edupath-1.1.0
git am /path/to/edupath/patches/edupath-1.1.0.patch
git push origin edupath-1.1.0     # then open a PR into main
```

Verified against a pristine clone of `aswin-srcyber/edupath`:
patch applies cleanly → `tsc --noEmit` passes → 41/41 unit tests pass → `vite build` succeeds.

If you only need the working tree, copy the files from this folder instead
(`src/`, `worker/`, `test/`, `package.json`, `vite.config.ts`, `tsconfig.json`,
`README.md`, `IMPROVEMENTS.md`).

## The five commits

| Commit | What it does |
| --- | --- |
| `fix(app): show the landing page and onboarding to new learners` | LandingPage/OnboardingWizard were never rendered and new profiles were marked onboarded; now a real `landing → onboarding → workspace` flow, plus reset/restart actions |
| `feat(ai): streamed chat, tutor modes, validated output and model fallback` | Real multi-turn messages, SSE streaming with Stop, zod-validated structured output with one repair round, tolerant JSON parsing, model fallback chain, tutor modes, budgeted learner context |
| `perf, tests and docs` | Dashboard chart is CSS and views are code-split (911 kB → 503 kB initial, 265 → 149 kB gzip), 24 unit tests, CI runs them, rewritten README + `IMPROVEMENTS.md` |
| `fix(worker): explain when Workers AI cannot run in local dev` | "Binding AI needs to be run remotely" / auth failures become a 503 that names the fix |
| `feat(voice): dictation, spoken answers and hands-free conversation` | Mic dictation with live interim text, spoken answers with Listen/Stop, hands-free loop (speak → answer aloud → listen again), Markdown-to-speech, profile-aware recognition language, 17 new tests |

## Run it

```bash
cd edupath
npm ci
npm run typecheck && npm test && npm run build
npx wrangler login        # Workers AI needs your Cloudflare account, even locally
npm run dev               # http://localhost:3000 (Vite) + Worker on 8787
```

See `README.md` for the API surface and `IMPROVEMENTS.md` for the audit:
what was fixed, what was upgraded in the AI layer, and the ranked list of what
to improve next (persistence/auth first, then achievements, spaced repetition,
server-side Whisper/TTS for Firefox, E2E tests).

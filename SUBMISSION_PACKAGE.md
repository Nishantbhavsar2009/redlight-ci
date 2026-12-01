# SUBMISSION PACKAGE: RedLight (GenHacks)

- **Devpost:** https://genhacks-open.devpost.com/
- **Deadline:** 26 Dec 2026 5:00 PM EST = **Sun 27 Dec 2026, 03:30 IST**
- **Repo (public):** https://github.com/Nishantbhavsar2009/redlight-ci
- **Live demo:** https://genhacks-open.vercel.app  (no login; click a chip)
- **Test login:** none needed
- **Track to select:** AI, Agentic Systems, Cybersecurity & Dev Tools
- **Optional prize:** "Best Use of Deployxa" is NOT claimed (app is on Vercel). Owner may redeploy `dist/` on Deployxa only if its free tier needs no card.

## Project name
RedLight

## Tagline
Paste a failing CI log, get the one line that broke the build, why, and how to fix it.

## Inspiration
Every student who has pushed to GitHub has stared at a red X and 3,000 lines of log, unsure which line matters. The last line says "Process completed with exit code 1", which is useless. We wanted the 3-second answer.

## What it does
RedLight takes CI output (pasted, uploaded, or one of 14 saved real failed runs from public repos) and finds the failing step, then the first real error inside it. It shows the root-cause line with context, the file and line number, a plain-English explanation, fix steps with copyable commands, a map of where findings sit in the log, and a searchable full-log viewer that jumps to the exact line. It understands npm, pnpm, Yarn, pip, pytest, Jest, Vitest, Playwright, TypeScript, ESLint, Prettier, ruff, mypy, Docker, Go, Rust, Maven/Gradle and GitHub Actions problems (disk full, permissions, timeouts, repo policy checks). When it does not recognise a tool it says so instead of guessing.

## How we built it
A static TypeScript app (Vite) with no backend and no AI API. A normaliser strips ANSI codes, timestamps, BOMs, CLI prefixes and echoed command blocks; it locates the failing step from GitHub's markers; about 30 deterministic parsers emit findings with a confidence tier so specific errors beat wrappers; the UI renders everything with textContent only under a strict CSP. For GitHub URLs we use the public API for run/job metadata and annotations, and an optional user-pasted token (memory only) for logs. 58 tests, including golden tests over 14 real logs, drove the parsers.

## Challenges we ran into
GitHub does not serve job logs to anonymous callers even for public repos, so a "paste a URL, get the cause" flow cannot be fully keyless. We built the honest version: metadata and annotations without a token, full logs by paste or optional in-memory token. Ranking was also hard: real logs contain many error-looking lines, so we scope to the failing step and rank by specificity.

## Accomplishments that we're proud of
Real logs from vuejs/core, Next.js, pytest, Vite, Terraform, rust-analyzer and more resolve to the correct root cause in about 10 ms in the browser, with no keys or sign-up. Logs never leave the browser.

## What we learned
Most CI triage is pattern recognition that does not need an LLM; deterministic parsers are faster, free, private and testable. Being explicit about limits builds more trust than a flashy demo.

## What's next
More parsers (Gradle/Kotlin depth, .NET, Swift), a GitHub Action that comments the root cause on the PR, zip log-archive upload, and an optional LLM layer for unrecognised tools.

## Built with (tags)
typescript, vite, vitest, playwright, vercel, github-api, github-actions, html, css
**Tools, libraries and AI used:** TypeScript, Vite, Vitest, Playwright (smoke tests), Vercel (hosting), GitHub CLI and REST API. No runtime libraries. AI: Built with Claude Code and Codex; the team reviewed, directed and tested all code. No AI model runs inside the app.

## Testing instructions for judges
1. Open https://genhacks-open.vercel.app.
2. Click any chip, e.g. "hashicorp/terraform staticcheck" or "vuejs/core TypeScript". Result appears in about a second; use "Jump to line" to see the line in the full log.
3. Try "moby/moby PR policy check" (not a code error) and "docker/build-push-action" (infra).
4. Paste your own failed log, or a GitHub run URL (you get the failed job/step/annotations; the page explains why the full log needs a token).
5. Run tests: `npm install && npm test`.

## Honesty notes (keep in write-up)
Sample logs are real public CI output, saved and shown for demonstration with attribution. Explanations are hand-written per rule. Token-based log fetch is implemented but was verified only at HTTP/CORS level, not with a real token in the browser.

---
# Demo video script (target 2:40, limit 3:00; upload to YouTube/Vimeo, embedding on)

| Time | Shot | Say (exact words) |
|---|---|---|
| 0:00-0:15 | Screen: a real GitHub failed run page scrolled to a long log, cut to RedLight home | "This is a failed CI run. Thousands of lines, and the last one just says exit code 1. Which line actually broke the build? RedLight answers that." |
| 0:15-0:45 | Click "hashicorp/terraform staticcheck". Zoom on stats "1,913 lines scanned, 1 root cause" and the red tick on the log map | "I click a real failed run from Terraform's repo. Nineteen hundred lines scanned in a few milliseconds, one root cause. The red marker shows where it sits in the log." |
| 0:45-1:15 | Scroll the verdict card: title, file:line, message, What happened, How to fix, command copy | "It tells me the file and line, explains in plain English that staticcheck found unused code, and gives me the fix and a command to copy. No AI call: these are deterministic parsers." |
| 1:15-1:35 | Click "Jump to line" and show the flash in the full log; type in search box | "One click jumps to that exact line in the full log, which has search and an errors-only filter." |
| 1:35-2:00 | Click chips quickly: vuejs/core (TypeScript), pytest, rust-analyzer, moby policy | "Same tool, different ecosystems: a TypeScript type error, a pytest assertion, a Rust compiler error. And this one is not code at all: a repository policy check, and RedLight says so." |
| 2:00-2:20 | Paste a GitHub run URL, show the note about tokens | "Honest limit: GitHub does not give out job logs without authentication, even for public repos. With a URL you get the failed job, step and annotations; for the full analysis paste the log or your own read-only token, kept only in memory." |
| 2:20-2:40 | README / repo on screen, test run `npm test` 58 passing | "It is a static app, no backend, logs never leave your browser, and 58 tests including 14 real logs. Built with Claude Code and Codex; the team reviewed, directed and tested all code. That is RedLight." |

Shot list tips: 1280x800 browser, zoom 110%, dark mode as is; pre-load the site; record with the cursor visible; keep the Terraform chip first.

---
# Owner checklist (deadline Sun 27 Dec 2026, 03:30 IST)
- [ ] Register for GenHacks on Devpost and accept terms (owner only)
- [ ] Record the demo video (<= 3:00) following the script; upload to YouTube/Vimeo, set public/unlisted with embedding on
- [ ] Create the Devpost project; paste fields above; add built-with tags; paste the AI/tools line
- [ ] Select track: AI, Agentic Systems, Cybersecurity & Dev Tools
- [ ] Add repo link https://github.com/Nishantbhavsar2009/redlight-ci and live link; add screenshots from `docs/screenshots/`
- [ ] Add all team members on Devpost
- [ ] Open the live URL once more and click 3 chips; then click Submit (owner only)

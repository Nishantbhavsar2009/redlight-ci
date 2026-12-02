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
Find the first actionable error in a failing CI log, with its location, explanation and suggested next steps.

## Inspiration
A student's first pull request fails. The log ends with "Process completed with exit code 1", but the actionable error is hundreds of lines above it. RedLight highlights that diagnostic, explains it, and jumps straight to the evidence.

## What it does
RedLight takes CI output (pasted, uploaded, or one of 14 saved real failed runs from public repos), finds the failing step, then the first actionable error inside it. Generic findings are labelled "Best lead" or "Likely cause" rather than presented as proven root causes. It shows the root-cause line with context, the file and line number, a plain-English explanation, fix steps with copyable commands, a map of where findings sit in the log, and a searchable full-log viewer that jumps to the exact line. It understands npm, pnpm, Yarn, pip, pytest, Jest, Vitest, Playwright, TypeScript, ESLint, Prettier, ruff, mypy, Docker, Go, Rust, Maven/Gradle and GitHub Actions problems (disk full, permissions, timeouts, repo policy checks). When it does not recognise a tool it says so instead of guessing.

## How we built it
A static TypeScript app (Vite) with no backend and no AI API. A normaliser strips ANSI codes, timestamps, BOMs, CLI prefixes and echoed command blocks; it locates the failing step from GitHub's markers; about 30 deterministic parsers emit findings with a confidence tier so specific errors beat wrappers; the UI renders everything with textContent only under a strict CSP. For GitHub URLs we use the public API for run/job metadata and annotations, and an optional user-pasted token (memory only) for logs. 118 tests (golden tests over 14 real logs, security and regression tests) and a headless browser suite drove the parsers. Reviews found specific command-output, input-retention, request-state and diagnostic-suppression regressions, now covered by tests. This verifies those cases, not every unfamiliar log format.

## Challenges we ran into
GitHub does not serve job logs to anonymous callers even for public repos, so a "paste a URL, get the cause" flow cannot be fully keyless. We built the honest version: metadata and annotations without a token, full logs by paste or optional in-memory token. Ranking was also hard: real logs contain many error-looking lines, so we scope to the failing step and rank by specificity.

## Accomplishments that we're proud of
14 saved real logs (vuejs/core, Next.js, pytest, Vite, Terraform, rust-analyzer and more) each resolve to the expected diagnostic in our tests, in roughly 10 ms of parser time on the author's laptop. No keys or sign-up; logs never leave the browser. This is fixture success, not a measured accuracy rate on arbitrary logs; no user study was run. Exploratory log checks found a Rust panic-format bug and led to a regression fix. Those examples were then used for development; the historical aggregate tally needs an audit, so we do not present it as a held-out accuracy result (docs/HELDOUT.md).

## What we learned
Most CI triage is pattern recognition that does not need an LLM; deterministic parsers are faster, free, private and testable. Being explicit about limits builds more trust than a flashy demo.

## What's next
More parsers (Gradle/Kotlin depth, .NET, Swift), a GitHub Action that comments the root cause on the PR, zip log-archive upload, and an optional LLM layer for unrecognised tools.

## Built with (tags)
typescript, vite, vitest, playwright, vercel, github-api, github-actions, html, css
**Tools, libraries and AI used:** TypeScript, Vite, Vitest, Playwright (smoke tests), Vercel (hosting), GitHub CLI and REST API. No runtime libraries. AI: Built with Claude Code and Codex; the team reviewed, directed and tested all code. No AI model runs inside the app.

## Testing instructions for judges
1. Open https://genhacks-open.vercel.app.
2. Click "No log handy? Try a real 1,913-line failure" (or any chip, e.g. "hashicorp/terraform staticcheck") or "vuejs/core TypeScript". Result appears in about a second; use "Jump to line" to see the line in the full log.
3. Try "moby/moby PR policy check" (not a code error) and "docker/build-push-action" (infra).
4. Paste your own failed log (raw log, `gh run view --log-failed` output, or text copied from GitHub's web log viewer), or a GitHub run URL (you get the failed job/step/annotations; the page explains why the full log needs a token).
5. Run tests: `npm install && npm test` (118 tests). For browser checks, install Chromium with `npx playwright install chromium`, then run `npm run build && npm run e2e` (starts a local preview on port 4179). Set `BASE_URL=https://genhacks-open.vercel.app npm run e2e` to check the deployment. GitHub API cases are mocked.

## Honesty notes (keep in write-up)
Sample logs are saved public CI output shown for demonstration with attribution; CLI prefixes were removed and sensitive test fixtures redacted where noted (berry-jest only). Explanations are hand-written per rule. Token-based log fetch is implemented but was verified only at HTTP/CORS level, not with a real token in the browser. The current 118 tests and production build pass locally; this session could not launch Playwright because of a macOS sandbox permission denial. Local changes have not been deployed or checked for parity with the live demo. Do not call the current version submission-ready until those checks and the video are complete.

---
# Demo video script (target 2:30, limit 3:00; upload to YouTube/Vimeo, embedding on)

| Time | Shot | Say (exact words) |
|---|---|---|
| 0:00-0:12 | A long failed GitHub log scrolled to its "exit code 1" footer, then RedLight home | "A student's first pull request fails. The log just says exit code 1, and the actionable error is hundreds of lines above it. RedLight finds that error, explains it, and jumps to the evidence." |
| 0:12-0:35 | Click "No log handy? Try a real 1,913-line failure" (loads the Terraform run). Show the card (message, file:line), then click "Jump to line" and show the highlighted row in the full log | "I click a real failed Terraform run. RedLight scanned nineteen hundred lines, found the staticcheck diagnostic with its file and line, and one click shows it in the full log. The parser took about ten milliseconds on my laptop." |
| 0:35-1:00 | Scroll the card: What happened, How to fix, copy a command | "It explains in plain English that this is unused code, and gives fix steps and a command I can copy. Captured values are filtered before they enter a suggested command. I still check the package and command before running it." |
| 1:00-1:25 | Click vuejs/core (TypeScript) then moby (policy check); then paste a made-up unfamiliar log and show the "no match" or "Best lead" fallback | "Another ecosystem: a TypeScript type error. This one is a repository policy check, not code. And for a format it does not know, it says so and shows only a lead, instead of guessing." |
| 1:25-1:45 | Paste a GitHub run URL; show the failed job/step note | "For GitHub URLs the public API gives the failed job, step and annotations. GitHub does not serve job logs without authentication, even for public repos, so for the full analysis you paste the log or your own read-only token. I will not show a token here." |
| 1:45-2:10 | Repo on screen, terminal `npm test` (118 passing), README limits section | "It is a static app: no backend, no AI API, logs never leave the browser. The repo has 118 tests including fourteen attributed real logs, and reviews led to regression fixes for command suggestions, input state and diagnostic ranking. Supported rules match diagnostics; unfamiliar formats may only give a lead." |
| 2:10-2:30 | Home page and repo URL | "That is RedLight. Demo and code links are below. Built with Claude Code and Codex; the team reviewed, directed and tested all code." |

Do not claim users, time savings, accuracy rates, or that authenticated fetching was verified in a browser. Shot list tips: 1280x800, zoom 110%, pre-load the site, cursor visible, Terraform chip first.

---
# Owner checklist (deadline Sun 27 Dec 2026, 03:30 IST)
- [ ] Register for GenHacks on Devpost and accept terms (owner only)
- [ ] Record the demo video (<= 3:00) following the script; upload to YouTube/Vimeo, set public/unlisted with embedding on
- [ ] Create the Devpost project; paste fields above; add built-with tags; paste the AI/tools line
- [ ] Select track: AI, Agentic Systems, Cybersecurity & Dev Tools
- [ ] Add repo link https://github.com/Nishantbhavsar2009/redlight-ci and live link; add screenshots from `docs/screenshots/`
- [ ] Add all team members on Devpost
- [ ] Verify the approved current build on the deployed URL from a clean desktop and a real narrow/mobile device; check paste/upload, Jump/search and GitHub error states
- [ ] Optionally run a timed triage trial with 3–5 students; report method, correctness, failures and time without inflating the result
- [ ] Open the live URL once more and click 3 chips; then click Submit (owner only)

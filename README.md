# RedLight: why did my CI fail?

Find the first actionable error in a failing CI log, with its location, explanation and suggested next steps. RedLight skips the noise, highlights the diagnostic, and jumps to the exact line in the full log. Parsing a ~2,600-line log takes roughly 10 ms in the browser on the author's laptop (parser time only, not rendering or network), and nothing is uploaded.

**Live:** https://genhacks-open.vercel.app  ·  **Track:** AI, Agentic Systems, Cybersecurity & Dev Tools (GenHacks 2026)

![RedLight on a real failed vuejs/core run](docs/screenshots/02-vue-tsc.png)

## Try it
Open the live site and click **"No log handy? Try a real 1,913-line failure"**, or any chip under "real failed runs" (14 saved logs from public repos: vuejs/core, vercel/next.js, pytest, vite, yarn berry, node, flask, requests, gin, terraform, rust-analyzer, docker/build-push-action, django, moby). Or paste your own log.

## Works with your AI assistant
After the verdict, **Copy AI-ready brief** gives ChatGPT, Claude or a coding agent a short prompt with only the evidence lines (real line numbers, key line marked), the finding and its confidence label, and instructions not to invent locations, with credential-looking values masked. On the 14 saved logs the brief is 97.3% smaller than the full logs in total (1,190,670 → 32,575 characters). Design, measurements and why we did not ship an in-browser model: [docs/AI_BRIEF.md](docs/AI_BRIEF.md). No model runs in the app and nothing is sent anywhere.

## What it understands
npm, pnpm, Yarn, pip/uv/Poetry, Python tracebacks, pytest, Jest, Vitest, Playwright, TypeScript, ESLint, Prettier, ruff/flake8/isort/black/pre-commit, mypy/pyright, Docker/BuildKit, Go (build, test, lint, panic), Rust/Cargo, Maven/Gradle/Kotlin, Bazel, Terraform, shell errors, and GitHub Actions/runner problems (disk full, permissions, timeouts, missing secrets, OOM). It also reads logs copied straight from GitHub's web viewer ("Run …" / "Error: Process completed…"), connects evidence across steps (an npm EBADENGINE warning about an old Node.js is surfaced when the build later dies on modern syntax), and for unknown tools points at the first error-looking line in the failing step, labelled as a lead. It first finds the failing step, then ranks specific errors above wrappers like "Process completed with exit code 1" or `ELIFECYCLE`.

## Honest limits
- **GitHub job logs need authentication, even for public repos.** Without a token, a pasted run/job URL gives you the failed job, failed step and check-run annotations (public API, 60 requests/hour). For the full analysis paste the log text, or paste your own fine-grained read-only token (kept in tab memory, sent only to api.github.com; reload forgets it). The token path was verified at HTTP/CORS level with curl but not end-to-end in a browser with a real token during the build.
- RedLight finds *matching diagnostics*, not proven causes: supported rules are matched by pattern, unfamiliar formats may produce only a lead (labelled "Best lead") or no match. 14 passing real-log fixtures are not a measured accuracy rate on arbitrary CI logs, and no user study has been run.
- Historical exploratory evaluation notes: [docs/HELDOUT.md](docs/HELDOUT.md). Some examples were used to repair the parsers, so this is not an untouched held-out benchmark. Its aggregate tally needs an audit against per-case labels before it can support a submission claim.
- Suggested commands restrict interpolated log values; npm install suggestions exclude URLs, paths and archive-like names, and Python import suggestions require a dotted module identifier. Unexpected values are omitted or replaced by placeholders. Verify the package and command before running it.
- Unknown tools fall back to the `##[error]` annotation or the exit code, and the UI says it is only a wrapper.
- Explanations are hand-written per rule, not generated. They can be wrong for unusual setups; verify before merging.
- Parser unit fixtures in `tests/parsers.test.ts` are hand-assembled from documented tool output; `tests/seeds.test.ts` uses the 14 real logs.
- Sample logs are saved public CI output belonging to their projects, shown for demonstration; CLI prefixes were removed and, in `berry-jest.log` only, throwaway test TLS keys/certs were redacted (attribution in the app footer and `src/samples.ts`).

## Run locally
```sh
npm install
npm test        # 141 unit/regression tests (includes 14 real-log fixtures, AI-brief and secret-masking tests, handler-state tests)
npm run build && npm run e2e   # headless browser suite on a local preview (port 4179); BASE_URL=<url> targets a deployment instead. Needs `npx playwright install chromium`
npm run dev     # http://localhost:5173
npm run build   # static output in dist/
```

The browser suite mocks GitHub API responses; it does not establish authenticated integration. On 2 Dec (later session) all 141 tests, the production build and the 50-check desktop + 375px browser suite passed locally; see [IMPROVEMENTS_2DEC.md](IMPROVEMENTS_2DEC.md) for the deployed check.

## Architecture
`src/core/normalize.ts` cleans lines and finds failing step regions → `src/core/parsers/*` each return findings (tier 3 specific, 2 tool-level, 1 wrapper) → `src/core/analyze.ts` scopes to the failing step, then dedupes, groups and ranks → `src/ui/*` renders the verdict card, log map and a virtualised log viewer. All log text is rendered via `textContent` (no `innerHTML`); a strict CSP is set in `vercel.json`. `src/github.ts` parses URLs and talks to api.github.com only.

## Tools, libraries and AI used
TypeScript, Vite, Vitest, Playwright (smoke tests), Vercel (hosting), GitHub CLI (to save sample logs), GitHub REST API. No runtime dependencies. No AI model runs inside the app; the optional "AI-ready brief" is text the user may paste into their own assistant.
**Built with Claude Code and Codex; the team reviewed, directed and tested all code.**

## Built during the hackathon
Everything here was written after 1 Nov 2026 in this fresh repository.

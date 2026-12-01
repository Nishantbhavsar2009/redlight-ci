# RedLight: why did my CI fail?

Paste a failing CI log (or GitHub Actions log text). RedLight skips the noise, highlights the **one line** that broke the build, explains it in plain English, tells you how to fix it, and jumps to the exact line in the full log. 2,600 lines in about 10 ms, entirely in your browser.

**Live:** https://genhacks-open.vercel.app  ·  **Track:** AI, Agentic Systems, Cybersecurity & Dev Tools (GenHacks 2026)

![RedLight on a real failed vuejs/core run](docs/screenshots/02-vue-tsc.png)

## Try it
Open the live site and click any chip under "real failed runs" (14 saved logs from public repos: vuejs/core, vercel/next.js, pytest, vite, yarn berry, node, flask, requests, gin, terraform, rust-analyzer, docker/build-push-action, django, moby). Or paste your own log.

## What it understands
npm, pnpm, Yarn, pip/uv/Poetry, Python tracebacks, pytest, Jest, Vitest, Playwright, TypeScript, ESLint, Prettier, ruff/flake8/isort/black/pre-commit, mypy/pyright, Docker/BuildKit, Go (build, test, lint, panic), Rust/Cargo, Maven/Gradle/Kotlin, Bazel, Terraform, shell errors, and GitHub Actions/runner problems (disk full, permissions, timeouts, missing secrets, OOM). It first finds the failing step, then ranks specific errors above wrappers like "Process completed with exit code 1" or `ELIFECYCLE`.

## Honest limits
- **GitHub job logs need authentication, even for public repos.** Without a token, a pasted run/job URL gives you the failed job, failed step and check-run annotations (public API, 60 requests/hour). For the full analysis paste the log text, or paste your own fine-grained read-only token (kept in tab memory, sent only to api.github.com; reload forgets it). The token path was verified at HTTP/CORS level with curl but not end-to-end in a browser with a real token during the build.
- Unknown tools fall back to the `##[error]` annotation or the exit code, and the UI says it is only a wrapper.
- Explanations are hand-written per rule, not generated. They can be wrong for unusual setups; verify before merging.
- Parser unit fixtures in `tests/parsers.test.ts` are hand-assembled from documented tool output; `tests/seeds.test.ts` uses the 14 real logs.
- Sample logs are public CI output belonging to their projects, shown for demonstration (attribution in the app footer and `src/samples.ts`). `berry-jest.log` had throwaway test TLS keys/certs redacted.

## Run locally
```sh
npm install
npm test        # 58 tests
npm run dev     # http://localhost:5173
npm run build   # static output in dist/
```

## Architecture
`src/core/normalize.ts` cleans lines and finds failing step regions → `src/core/parsers/*` each return findings (tier 3 specific, 2 tool-level, 1 wrapper) → `src/core/analyze.ts` dedupes, scopes to the failing step, groups, ranks → `src/ui/*` renders the verdict card, log map and a virtualised log viewer. All log text is rendered via `textContent` (no `innerHTML`); a strict CSP is set in `vercel.json`. `src/github.ts` parses URLs and talks to api.github.com only.

## Tools, libraries and AI used
TypeScript, Vite, Vitest, Playwright (smoke tests), Vercel (hosting), GitHub CLI (to save sample logs), GitHub REST API. No runtime dependencies. No AI model runs inside the app.
**Built with Claude Code and Codex; the team reviewed, directed and tested all code.**

## Built during the hackathon
Everything here was written after 1 Nov 2026 in this fresh repository.

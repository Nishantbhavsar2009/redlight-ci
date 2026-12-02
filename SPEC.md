# SPEC: RedLight ("why did my CI fail?")

**Problem.** A failed CI job dumps hundreds to thousands of log lines. The one line that matters is buried, and newcomers (students, first-time contributors) cannot tell a root cause from a wrapper message like "Process completed with exit code 1".

**Target user.** Students and junior developers, and anyone triaging a red build on someone else's repo.

**Wow moment (<30 s).** Click a sample chip (a real failed run from hashicorp/terraform): "1,913 lines scanned, 1 specific diagnostic, reported parser timing". The log map shows a red tick where the cause sits; the card shows file:line, plain-English reason, fix steps and copyable commands; one click jumps to the exact line in the full log.

## Features mapped to judging criteria
| Criterion | Features |
|---|---|
| Impact | Intended to reduce triage time (not measured in a user study); zero setup, no keys, no sign-up; explains in plain English for beginners; works on logs pasted from any CI or a terminal |
| Technical execution | Log normaliser (BOM, ANSI incl. caret form, timestamps, `gh` prefix, BuildKit prefix, echoed command blocks); failing-step detection; ~30 deterministic parsers across npm/pnpm/yarn, pip/uv/poetry, Python tracebacks, pytest, Jest/Vitest/Playwright, tsc, ESLint, Prettier, ruff/flake8/isort/black/pre-commit, mypy/pyright, Docker/BuildKit, Go, Rust, Maven/Gradle/Kotlin, GitHub Actions/runner/infra, shell, Bazel, Terraform; tier ranking (specific error beats wrapper); Unit, regression, handler-state, renderer and export tests incl. 14 real logs, plus a headless browser suite; virtualised log viewer (large logs); strict CSP |
| Creativity | "Log map" with finding ticks; wrapper-vs-root ranking; honest handling of GitHub's logs-need-auth limit; Shared cited evidence and pattern-masked Markdown/assistant exports, with a labelled synthetic sharing example |
| Presentation | One-click real samples; polished dark UI; demo script; README with screenshots |

## Design decisions
- Static Vite + TypeScript app on Vercel. No backend, no LLM, no keys. Logs never leave the browser.
- GitHub URLs: run/job metadata + check-run annotations unauthenticated; full log only with a user-pasted token kept in memory and sent only to api.github.com (the redirect to Azure blob storage was verified to allow CORS). Otherwise, instructions to paste the log.
- Explanations are templates per rule (written by us), not generated per log.

## Non-goals
Auto-fix PRs, a GitHub App, persistent storage/accounts, parsing non-text artifacts, zip log archives (paste the text instead), claiming to understand every tool (unknown tools fall back to annotation/exit code and say so).

## Time budget
Build 30 Nov to 1 Dec 2026 (done well before the 10 Dec cut-off; Devpost deadline 27 Dec 03:30 IST).

## Sponsor tech
None required. Not deployed on Deployxa (optional prize; owner may redeploy the static `dist/` there if its free tier needs no card).

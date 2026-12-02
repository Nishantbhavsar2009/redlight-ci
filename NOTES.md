# NOTES (RedLight, genhacks-open)

## Status: feature complete, deployed. Ready for Codex review.
- Repo: https://github.com/Nishantbhavsar2009/redlight-ci  Live: https://genhacks-open.vercel.app (Vercel project name "genhacks-open")
- 58 tests pass (`npm test`); live smoke via headless Playwright (script lived in /tmp/rl-smoke, not committed) passed: 6 samples, XSS payload inert, URL flow shows honest no-token note, no console errors.

## Decisions
- Vite + TS, vanilla DOM, no backend, no LLM, no keys. Strict CSP in vercel.json.
- GitHub logs need auth even for public repos (curl 403). Token path: 302 to blob host, CORS allow-origin * on both (curl verified). NOT tested in a browser with a real token (rule: no real credentials entered into forms).
- 14 real seed logs from `gh run view --log-failed` (prefix stripped). berry-jest.log redacted for test TLS keys/certs (secret scanner hook blocked commit).
- Synthetic parser fixtures are hand-assembled from documented tool formats; disclosed in README.

## Possible follow-ups
- Codex review items; gh-run `--log-failed` multi-job paste uses job prefix per line (supported in normalize); zip upload not supported; Deployxa not used.
- scripts/report.ts prints primary finding per seed (`npx vite-node scripts/report.ts`).

## Codex review fixes (REVIEW.md, 6.5/10) - done 1 Dec
- MUST FIX 1 (command injection): `sh` tagged template + `isSafeArg`/`ph` in src/core/util.ts; unsafe values omit the command / become placeholders (commands AND prose). Tests: tests/regressions.test.ts.
- MUST FIX 2 (re-analyse lost the log): src/inputState.ts keeps the full text; textarea shows preview only.
- MUST FIX 3: scope to failing step before dedupe/grouping; blocks stop at `##[group]`/job boundaries; pnpm dedupe per step; generic pre-commit hook failure is tier 1 (wrapper) with bounded block, nested ruff/flake8 diagnostic wins; review examples are tests.
- SHOULD FIX done: 1 stale results (request generation + resetOutput, errors/success clear old result), 2 browser suite (`npm run e2e`, playwright devDep, desktop + 375px), 3 Go verbose assertions, 4 locationless TS errors, 5 attempts/pagination/annotation errors/explicit job, 6 alternates list (ranked minus selected, scroll to card), tier labels (Root cause / Likely cause / Best lead).
- Write-up/video/README edits applied (new tagline, softened claims, sample wording, 2:30 script).
- SKIPPED: #7 user study (cannot be done autonomously; docs say no study was run). Item 4 owner gate (video, Devpost) remains owner work. Live walkthrough by a human not done. Token path still verified only at HTTP/CORS level.

## Round 2 (REVIEW2.md, 6.75/10) - done 2 Dec
- MUST FIX 1: `bump()` in main.ts is the only place gen advances and always re-enables Analyze; only a URL request disables it (after bumping). User `input` events bump + mark the result stale; empty input clears the verdict. e2e covers URL->sample->edit->Analyze, typing during sample load, stale marker, empty input, file upload.
- MUST FIX 2: removed every parser-local `seen` suppression (jest, vitest, pnpm); grouping/dedupe happen centrally after failing-step scoping; equal-tier look-alikes no longer cover each other (only test reports echoing node/python exceptions do); jest suites are grouped per file; pip `subprocess-exited-with-error` is now a tier-1 wrapper with no wheel/compiler claim. Review examples are tests (tests/regressions.test.ts).
- Top-3 improvements: (1) held-out evaluation done, docs/HELDOUT.md (found + fixed ripgrep cargo-test and lead bug); (2) user study NOT done (cannot be done autonomously, docs say none run); (3) video/Devpost are owner tasks.
- Other SHOULD FIX done: e2e reproducible (`npm run build && npm run e2e`, port 4179, BASE_URL optional), pagination truncation notices, npm/pip install-target validation (registry names only), docs counts (102 tests).
- Port 4173 on this Mac had a stale preview server from another process; e2e uses 4179.

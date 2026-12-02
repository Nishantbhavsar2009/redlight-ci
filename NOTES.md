# NOTES (RedLight, genhacks-open)

## Checkpoint — REVIEW4 local repairs (2 Dec 2026)

- **Context:** Owner preapproved local fixes and win-focused docs/code work; no deployment or external submission.
- **Decisions:** Shared root-anchored evidence selection; exact location and engine citations; selected-job metadata; full-source masking and masked-source export derivation; equivalent Markdown handling; synthetic sharing example. Manual assistant handoff, no runtime AI or measured answer-quality claim.
- **Current state:** See CODEX_CHANGES.md for final tests/build and docs/AI_BRIEF.md for current size measurements (97.0% fewer characters, not tokens or benefit). Whole-log Docker scan is 35 supported-pattern matches in public test values; all 14 briefs have zero selected-evidence matches. Earlier 17 was also a separate whole-log scan.
- **Open threads:** Browser suite cannot start local preview (`listen EPERM` on 127.0.0.1:4179). Current screenshots, live parity, real public GitHub behavior and owner-token integration remain unverified. Video, real-device clipboard and user study need humans.
- **Next actions:** Owner-approved release and docs/RELEASE_CHECKLIST.md, then record/upload final video and complete owner submission steps.
- **Watchouts:** Pattern masking can miss secrets; source match counts are not distinct/valid credentials. No frozen benchmarks or sample logs changed. No user-benefit or general-accuracy result claimed.

## Historical (2 Dec 2026, earlier win-focused pass)
Added AI-ready brief (src/core/aibrief.ts) + secret masking; 141 tests, 50/50 e2e local and live; deployed via `vercel --prod --yes`. See IMPROVEMENTS_2DEC.md and docs/AI_BRIEF.md.

## Earlier status (2 Dec 2026)
Local review repairs verified with 118 passing tests and a production build. No deployment during this session; live parity and browser execution remain unverified. Video, user study and Devpost actions remain owner work. See CODEX_CHANGES.md.

## Original build status (historical)
- Repo: https://github.com/Nishantbhavsar2009/redlight-ci  Live: https://genhacks-open.vercel.app (Vercel project name "genhacks-open")
- At the original build: 58 tests passed (`npm test`); live smoke via headless Playwright (script lived in /tmp/rl-smoke, not committed) passed: 6 samples, XSS payload inert, URL flow shows honest no-token note, no console errors.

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

## Codex follow-up checkpoint (2 Dec 2026)
- Existing round-two fixes were already present at session start (commit 1903bb3). This session adds targeted repairs rather than claiming those earlier changes as new work.
- Remaining diagnostic suppression reproduced and repaired: pytest summary fallback, rustfmt first-diff suppression, Maven cross-step detail lookup.
- Python import install targets now validate the complete dotted identifier; npm archive-like targets are omitted. File read errors/oversize selection invalidate prior work; alternate finding navigation preserves stale warnings.
- Tests include actual main.ts handlers with stubbed rendering (not browser proof), and additional Playwright transitions/error states.
- Historical exploratory tally is not a verified accuracy measurement; per-case evidence audit/new untouched evaluation remains open. No new logs were downloaded.
- Browser launch is blocked by macOS Mach-port permission denial here. Coverage percentage is not measured; no lint script is configured.

## Round 3 (REVIEW3.md) - done
- MUST FIX 1: crossHints (src/core/analyze.ts) now uses only the nearest EBADENGINE warning BEFORE the error in the SAME job, requires the printed `required` range, and evaluates it (engineVerdict). Satisfied range -> no hint; current below range -> conditional hint quoting the printed range (no invented versions); too new/disjoint/unparseable -> "may or may not be related" lead, no upgrade advice. Tests in tests/regressions.test.ts (ROUND 3).
- #2 (live verification / current browser run) and #3 (video, Devpost) are owner gates; untouched.

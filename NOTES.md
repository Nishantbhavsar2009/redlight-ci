# NOTES (RedLight, genhacks-open)

## Checkpoint — ECC pass, branch `ecc-pass-4dec` (4 Dec 2026, local only, not deployed)

- **Cross-CI logs:** GitLab CI traces, Jenkins Pipeline console, CircleCI step output and Azure Pipelines task logs. `detectCi()` in src/core/normalize.ts names the system from markers only it prints; step headers are applied only after detection (GitHub logs unchanged). Shared `EXIT_MARK`/`exitCodeOf`. Brief adds `- CI system:` for non-GitHub logs only (brief-eval stays 97.0%). Tests: tests/cross-ci.test.ts (15, synthetic fixtures from documented formats; 12 failed before the change), e2e GitLab check.
- **Copy-paste fields:** SUBMISSION_PACKAGE Devpost fields no longer carry dated session notes or repo-relative links; dated status is kept in the header and readiness notes.
- **Verification:** see IMPROVEMENTS_4DEC.md. **Owner:** deploy the branch before pasting fields that mention cross-CI support.
- **Hardening (code review):** quadratic regexes fixed (OOM rule, Go path, masker scheme/name affixes); lines >4,000 chars are masked, then analysed as head+tail with a marker; detectCi scores markers (strong GitHub signals win); `-u/--user user:pass` masking (Docker whole-log scan 35 -> 37). Tests: tests/hardening.test.ts (21, incl. 2 MB < 1 s cases).

## Checkpoint — REVIEW5 fixes (3 Dec 2026)

- **Fixed (tests in tests/round5.test.ts, 17 cases; 13 fail on the pre-fix source):**
  1. Python parse-time errors (`File "...", line N` / source / caret / `SyntaxError|IndentationError|TabError:`) without a `Traceback` header: new `pySyntax` parser in src/core/parsers/python.ts, tier 3, category compile, block = File line..error so source and caret reach the card, Markdown and AI brief. Skipped when the block sits inside a real traceback (traceback parser owns it). Fixtures are real `python3` stderr (paths shortened to /w/).
  2. Same-parser/same-code findings in different jobs no longer merge: `groupKey(f, lines)` prefixes job + failed-step index. Grouping still collapses repeats within one job/step.
  3. Headerless logs: `findRegions` walks back only within the current job's contiguous block, so the second job gets its own region; a headerless region's title is "unknown (no step header in the pasted log)" instead of the first error line.
  4. SUBMISSION_PACKAGE "How we built it" now dates the preview block to the 2 Dec session and points to this dated record; README notes the re-run.
- **Decisions:** kept the app's `shortPath` convention (short absolute paths stay as printed). `py_compile` command offered only when the path passes `isSafeArg`. Item 5 (hosted video) remains an owner gate; untouched.
- **Verification:** `npm test` 193/193; `npm run build` ok; brief-eval unchanged (1,190,670 -> 35,882, 97.0%). Browser suite on `python3 -m http.server` over dist/: 74/74. Deployed `vercel --prod --yes`; live smoke 74/74; live asset hash `index-C7YRGW8p.js` matches local build. No Devpost actions.

## Checkpoint: judge-ready presentation polish (3 Dec 2026, autonomous overnight)

- **Media:** `media/gallery/` has six 1600×900 PNGs and a 1080×1080 thumbnail from the live site, with CAPTIONS.md (1.6 MB total, committed). `media/hero.gif` is 800×450, 8 s, 1.0 MB (committed). `media/video/` (git-ignored, never uploaded) has `draft-demo.mp4` (silent, 150 s, 1920×1080), `draft-demo.srt` (29 cues, the package's spoken lines verbatim), and `draft-demo-captioned.mp4` (captions burned in as PNG overlays, because this ffmpeg has no libass/freetype). Scripts: `scripts/media/gallery.mjs`, `scripts/media/demo-video.mjs`.
- **Accessibility/performance, measured on the live URL:**
  - Lighthouse before: desktop perf 99, a11y 100, BP 100, SEO 100; mobile perf 97, a11y/BP/SEO 100. After: 100 on all four, both form factors.
  - The perf gain is run-to-run variance: the before run was taken under heavy CPU load (load average ~16), and my changes do not affect load performance.
  - axe-core (from Lighthouse's bundle) found 0 violations in 10 states (home, Terraform result, log jump, masking example, URL message; desktop and 375 px), both before and after.
- **Fixed (manual findings, not flagged by the tools):**
  1. The Upload control was unreachable by keyboard (`<input hidden>` inside a non-focusable label). It is now visually hidden but focusable, and the label shows a focus ring. Covered by an e2e Tab check.
  2. JS smooth scrolls ignored prefers-reduced-motion. Fixed via `src/ui/motion.ts`, with unit tests.
  3. Bug found while capturing: the global `.row { flex-wrap: wrap; gap }` leaked into log-viewer rows, so every line wider than the viewer overlapped the rows below (6 rows on desktop, 45 at 375 px on the Terraform sample). Scoped fix, with an e2e check that fails on the old build.
  4. On mobile, the location Copy button wrapped to "Co/py". Fixed, with an e2e check.
- **Copy accuracy:** the Terraform log's error footer says exit code **2**, not 1. Corrected in README, the write-up and the video line.
- **Verification:**
  - `npm test`: 176/176. `npm run build` passes.
  - Browser suite on a local `python3 -m http.server` over dist/: 74/74.
  - Deployed with `vercel --prod --yes` (three times, after each fix). Live smoke: 74/74. Live asset hash matches the local build.
- **Not done / owner:** record your narration (the draft is only a guide) and upload it yourself; upload the gallery to Devpost; real-device clipboard and owner-token GitHub path are still unverified. No Devpost actions taken.
- **Gotcha:** `new URL(import.meta.url).pathname` keeps `%20` for this folder's space. Use `fileURLToPath`.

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

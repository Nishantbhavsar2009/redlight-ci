# Codex changes — 2 December 2026

## Scope and starting state

Read the parent CLAUDE.md and AGENTS.md, REVIEW.md, REVIEW2.md, NOTES.md, and current implementation/tests. The working tree was clean at the start, at commit `1903bb3`. Most round-two repairs were already present; this session verified them and repaired additional instances of the same remaining review findings. No new product feature or dependency was introduced.

Work was ordered by likely score gain per hour: incorrect/stale diagnoses and unsafe install targets first, regression coverage next, then accurate judge instructions and claims.

## Changes and files

| Files | Change and reason |
|---|---|
| `src/main.ts` | File selection now invalidates prior requests before size validation; failed reads produce an error instead of an unhandled rejection; late failures cannot overwrite newer work. Selecting an alternate finding after editing retains the stale-result warning. Pagination notice now says additional jobs *may* exist rather than asserting there are more than 500. |
| `src/core/parsers/python.ts` | Preserve pytest summary candidates even when another step printed a detailed fixture failure. Validate the entire dotted Python import name before deriving a PyPI suggestion, use own-property lookup for known import/distribution mappings, and apply the same validation to requirements-file advice. URL/path/version-like import strings no longer produce install suggestions. |
| `src/core/parsers/systems.ts` | Preserve every rustfmt diff until central failed-step scoping. Associate Maven test summaries with details in their own step/job and summary section instead of the first detail anywhere earlier in the log. |
| `src/core/util.ts` | Reject archive-like npm targets (`.tar`, `.tar.gz`, `.tgz`) that could be interpreted as local archives rather than registry package names. Both commands and install prose use this check. See [npm install documentation](https://docs.npmjs.com/cli/install/). |
| `tests/regressions.test.ts` | Added regressions for Python import-target validation, pytest summary suppression, rustfmt first-diff suppression and Maven cross-step attribution; extended npm registry-target assertions to cover archives and prose. Assert selected message/location/failed region where applicable. |
| `tests/main.test.ts` | Added 11 tests against actual `main.ts` handlers with rendering/DOM stubs: obsolete URL ownership, edits/Clear during sample/file loads, URL-to-file/paste transitions, oversize/rejected reads, empty input and stale alternate navigation. These are state tests, not browser evidence. |
| `tests/e2e/smoke.mjs` | Added desktop/narrow browser regressions for delayed URL-to-file/paste transitions, URL not-found and rate-limit states. These cases mock GitHub responses. |
| `README.md`, `SUBMISSION_PACKAGE.md` | Updated test count to 118, corrected browser-test setup, disclosed blocked current browser verification and lack of deployment parity, tightened command/review claims, and removed the unaudited exploratory tally from submission claims. Preserved no-user-study, token-path and AI-use disclosures. |
| `SPEC.md`, `NOTES.md` | Updated current test/status information; separated historical build results from current verification and recorded a checkpoint. |
| `docs/HELDOUT.md` | Marked the previous evaluation report as historical and its aggregate tally as unverified: the correct-finding count conflicts with its examples and per-case labels are not committed. Post-fix cases used in development are not an untouched held-out benchmark. |
| `CODEX_CHANGES.md` | This handoff and verification record. |

## Verification

| Check | Result |
|---|---|
| Baseline `npm test` | PASS — 102 tests across 5 files. |
| Targeted regressions before fixes | Reproduced the Python target, oversized-upload, rejected-read, stale-navigation, pytest, rustfmt and Maven failures; then verified their repairs. |
| Final `npm test` | PASS — **118/118 tests across 6 files**, including all 14 existing real-log golden fixtures. |
| `npm run build` | PASS — TypeScript checking and Vite production build. |
| `node --check tests/e2e/smoke.mjs` | PASS — syntax only. |
| `npm run e2e` | BLOCKED before browser tests: installed Chromium exits on macOS `bootstrap_check_in … MachPortRendezvousServer … Permission denied (1100)`. Attempted before and after additions; no browser assertions from this session are claimed as passing. |
| `git diff --check` | PASS. |
| Limited current-code secret-pattern scan | 25 source/test files checked, no common private-key/GitHub-token/AWS-access-key patterns flagged. Not a history audit or security certification. |
| Coverage/lint | Coverage percentage not measured; coverage provider is not installed. No lint script is configured. No 80% coverage claim. |

The unit/regression suite is green. The full browser suite is **not verified green** because of the execution restriction; installing dependencies or retrying the same blocked launch does not establish browser correctness.

## Review disposition and skipped work

| Review item | Disposition |
|---|---|
| Round-two MUST FIX 1/3: operation ownership, edits and stale results | Existing repairs retained; file/error/alternate gaps repaired here and covered by handler regressions. Additional browser cases committed as working-tree changes, execution pending. |
| Round-two MUST FIX 2 and original wrapper/suppression cases | Existing Jest/Vitest/pip repairs pass; additional pytest/rustfmt/Maven losses repaired here. This is evidence for the tested cases, not a promise that all formats are handled. |
| Other SHOULD FIX: install targets, browser command, pagination disclosure, internal docs | Extended/corrected here; prior Go, TypeScript, attempt/pagination and alternate-finding fixes retained. |
| Top-three #1: unfamiliar-log evaluation | Existing exploratory notes preserved with limitations; unaudited outcome totals removed from public claims. A fresh evaluation with frozen parsers and per-case expected findings remains open. No datasets/logs downloaded or models trained. |
| MUST FIX submission gate / top-three #3: final demo video and Devpost page | SKIPPED — owner must record/upload the <=3-minute video, verify embedding, registration/terms, track/team, project page and final submission. No registration, draft saving, forms or submission performed. |
| Top-three #2 / original SHOULD FIX 7: 3–5-person timed triage study | SKIPPED — needs human participants, comparable logs, correctness/time measurements and an honest report. No users or impact metrics invented. |
| Real-device and deployed walkthrough | SKIPPED — no deployment authorized; browser execution blocked here. Owner must verify approved build parity, desktop/mobile layout, clipboard, uploads, Jump/search, console/CSP and GitHub flows. Headless narrow-viewport tests do not replace a real-device test. |
| Authenticated GitHub log flow | SKIPPED — requires an owner-controlled credential/browser test. No credentials read or entered; historical HTTP/CORS verification is not browser integration proof. |
| Clinician/language review | Not applicable to this developer-log tool; no such validation claimed. |

No git commit/push, deployment, external messages, account changes, paid jobs, dataset downloads or retraining were performed. Existing review reports were left intact. The live URL must not be assumed to contain these local changes.

## Next verification outside this sandbox

Run `npm test`, `npm run build`, install Chromium if needed (`npx playwright install chromium`), then `npm run e2e` in an environment that permits browser launch. After an owner-approved deployment, repeat with `BASE_URL=https://genhacks-open.vercel.app npm run e2e` and a real desktop/mobile walkthrough. Complete the owner checklist in SUBMISSION_PACKAGE.md; this session does not declare the project ready to submit.

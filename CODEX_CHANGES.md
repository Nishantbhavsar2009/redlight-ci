# CODEX changes — REVIEW4 repair pass

Date: 2 December 2026. Scope: local code/docs only, under the owner's preapproved plan in [docs/REVIEW4_PLAN.md](docs/REVIEW4_PLAN.md). Read the parent CLAUDE.md/AGENTS.md, REVIEW.md through REVIEW4.md, NOTES.md and existing implementation before editing. No registration, submission, terms acceptance, commit, push or deployment.

## Result

All locally actionable REVIEW4 MUST FIX items are repaired. **173/173 tests pass across nine files; TypeScript and production build pass.** Browser/release verification is still open: the local preview cannot bind a port in this sandbox. This is not a claim that the deployed site is down or that this revision is ready to submit.

## Changes and rationale

| Review item | Implemented change | Acceptance evidence |
|---|---|---|
| MUST FIX 1: missing selected diagnostic | Shared root-anchored evidence selector for card, brief and Markdown. Preserve full selected diagnostic and exact reported location frame, including distant user frames; cite gaps and supplemental engine warnings. Label normalized/redacted/truncated text explicitly. | Deep 40-frame traceback, distant user frame, line 1 versus 10, similarly named files, line versus column, long root and long location regressions. |
| MUST FIX 2: wrong selected-job metadata | Resolve the selected finding's own region/job and local exit marker. Use it in card legend and both exports. Scope excerpts to that job/step; remove misleading “lower ranked” heading. | Second-job pytest after first-job TypeScript: job second, step pytest, exit 2, matching diagnostic and no first-job output in selected evidence. No borrowed global exit when context has none. |
| MUST FIX 3: masking weakened by clipping/formats | Mask complete normalized source before selecting/clipping. Preserve newline citations through multiline redaction. Support quoted spaces, JSON and case variants. Derive export titles/notes/step metadata from masked source so earlier parser shortening cannot expose token fragments; final pass covers derived/source text. Apply equivalent handling to Markdown. | Token at clipping boundary, private key header outside excerpt, quoted/JSON/case assignments, derived-title/step/alternate leaks and source/notes masking regressions. Both copy formats exercised through actual renderer handlers. |
| MUST FIX 3: misleading reassurance/counts | Zero-match UI: “No supported patterns matched; review before sharing.” Counts explicitly cover selected source occurrences before context truncation plus final derived matches, not distinct/valid secrets. Original card/log remains unmasked locally. | Renderer wording, preview/copy payload and source-scope regressions. Credential-heavy newline and single-line cases preserve citations and idempotence. |
| MUST FIX 4: unsupported AI/security story | Describe a manual assistant handoff. Correct track interpretation using the official Requirements section. Remove better-answer/guaranteed-security language, separate whole-log public-test-value scans from brief counts, rerun size measurement. | README, AI_BRIEF, IMPROVEMENTS_2DEC, submission draft and in-app copy updated. No measured benefit or general-accuracy claim. |
| MUST FIX 5: release/submission gates | Prepare an exact release walkthrough and owner checklist; leave external verification/video/submission open. | [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) and SUBMISSION_PACKAGE.md. These do not substitute for completion of the gates. |

Additional review repairs: avoid quadratic newline accounting in credential-heavy logs; match location paths and source line numbers precisely; report “more characters” when a brief is larger than a tiny input. Read-only planning/review assistance was used per the supplied ECC instructions. Final review found no remaining HIGH/MEDIUM issues in the inspected changes; that is not a complete security audit.

## Highest-impact improvements, in review order

1. **Dependable evidence contract — implemented locally.** One selector across all three presentation paths, correct selected-job metadata, cited engine evidence and specificity wording. Deployment verification remains open.
2. **Concrete bounded sharing demo — implemented locally.** New **Try a synthetic sharing example** button with a labelled fictional password beside a TypeScript diagnostic. Local original versus masked export preview/copy is testable without real credentials. Full browser/native clipboard verification remains open.
3. **Beginner/assistant outcome measurement — skipped.** Needs participants or an authorized fixed-model evaluation. No study, diagnosis-quality improvement, time saving or assistant-answer result is invented. Method requirements are listed in the handoff.
4. **Coherent rescue video — script/shot plan updated; recording skipped.** Target 2:30, Terraform and Jump by 0:25, brief by 0:45, synthetic sharing, second ecosystem, honest fallback and disclosure. Actual recording, runtime, upload and embedding need the owner.
5. **Write-up proving the differentiator — implemented in docs.** Lead with novice triage, attached evidence, optional handoff and bounded measurements. Link exact current verification and measurement records. New screenshots were skipped because the local browser server is blocked; existing captures are explicitly labelled as older UI.

## Files touched

- Evidence and exports: `src/core/evidence.ts` (new), `src/core/secrets.ts` (new), `src/core/aibrief.ts`, `src/core/analyze.ts`, `src/core/types.ts`, `src/report.ts`, `src/ui/result.ts`.
- Synthetic demo: `src/sharingExample.ts` (new), `src/main.ts`, `index.html`.
- Tests: `tests/evidence-export.test.ts` (new), `tests/result.test.ts` (new), `tests/aibrief.test.ts`, `tests/main.test.ts`, `tests/e2e/smoke.mjs`.
- Measurements/docs: `scripts/brief-eval.ts`, `docs/AI_BRIEF.md`, `docs/REVIEW4_PLAN.md` (new), `docs/RELEASE_CHECKLIST.md` (new), `README.md`, `SUBMISSION_PACKAGE.md`, `IMPROVEMENTS_2DEC.md`, `SPEC.md`, `NOTES.md`, this file.

REVIEW4.md was already untracked at session start and was not edited. Earlier review reports, sample logs, frozen evaluation material, `tests/seeds.test.ts` and `docs/HELDOUT.md` were not changed. No dependencies, credentials, environment variables or deployment settings changed. Build output is generated under ignored `dist/`.

## Verification — actual results

| Command/check | Result |
|---|---|
| Initial outcome regressions before repairs | 17/18 export checks failed; 4/4 renderer checks failed. Later title/location/stat probes also reproduced their failures before repairs. |
| Final `npm test` | **PASS: 173/173, nine test files**, 1.27 s reported run duration. |
| Final `npm run build` | **PASS:** `tsc --noEmit` and Vite production build (24 modules). Final JS artifact: `dist/assets/index-Bt-Et5_t.js`. |
| `npx vite-node scripts/brief-eval.ts` | **PASS:** all 14 unchanged development fixtures measured; 1,190,670 log chars → 35,882 brief chars, **97.0% fewer**. All generated briefs: zero masking matches. Separate whole-Docker-log scan: **35 pattern matches in public test values**, not valid/distinct secrets. |
| `node --check tests/e2e/smoke.mjs` | **PASS:** expanded browser script parses. Includes new deep-frame, alternate-job, synthetic masking/copy/Markdown and clipping cases on desktop and 375px. |
| `npm run e2e` | **BLOCKED/exit 1 before browser assertions:** preview never becomes ready; captured Vite error `listen EPERM: operation not permitted ::1:4179`. No current browser pass is claimed. |
| Direct preview diagnostic | `npx vite preview --host 127.0.0.1 --port 4179 --strictPort` also exits with `listen EPERM: operation not permitted 127.0.0.1:4179`. |
| `git diff --check` | **PASS.** |
| Protected-fixture diff check | No diff for `public/samples`, `tests/seeds.test.ts`, `docs/HELDOUT.md`; no frozen sets edited. |

Test counts: normalize 7, GitHub 6, evidence/export 24, renderer 5, main handlers 12, saved seeds 14, regressions 55, brief/masking 19, parsers 31 = 173. Renderer/handler tests use a minimal DOM or stubs; they prove tested state/text/copy payloads, not layout or native clipboard. The browser suite mocks GitHub API responses and its copy tests inspect a stubbed clipboard payload. Coverage percentage was not measured; no lint script is configured. Historical 141-test/50-browser-check reports do not verify this revision.

## Remaining skips, risks and next action

- **Approved release and deployed desktop/narrow walkthrough:** no deployment authorized; local server binding is forbidden here. Run the current browser suite and manual checklist in an environment that can serve the approved build, then verify the exact release revision.
- **Real public GitHub integration and owner-token path:** mocked tests do not close either gate. No credentials were supplied/used. Validate with owner-controlled access separately if continuing to advertise the optional authenticated path.
- **Real-device clipboard/layout and refreshed screenshots:** need a working browser/device. Current local tests inspect copy payloads only.
- **User study / assistant comparison:** need participants or authorized model access plus predefined labels/settings. Existing development fixtures are not untouched evaluation evidence.
- **Final video and Devpost page/team/track/submission:** owner only. A script is not the required hosted video; no registration, terms acceptance or submission action was taken.
- **Pattern masking remains heuristic.** It can miss formats and mask harmless text. Review exports before sharing; a rule match is not verified causation. Very long key/location lines remain complete rather than falsely claiming a clipped diagnostic is complete.

Next recommended action: follow [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) on a separately approved release, then record the final video. The local code/test/build work is complete; release, human validation and submission readiness remain open.

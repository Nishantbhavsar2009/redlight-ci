# RedLight — ROUND-5 bug-hunt review

Reviewed **3 December 2026**, local revision **`57826df`**. Followed `../../AGENTS.md` and `../../CLAUDE.md`; read `BRIEF.md`, `SPEC.md`, `REVIEW4.md`, `CODEX_CHANGES.md`, current README/submission package, gallery captions/images, relevant implementation and tests. Scope: defects reachable through a quick paste/sample/export workflow, stale claims and submission-rule gaps. No implementation changes.

**Material defects remain:** three reproduced parser/selection defects below. No critical defect or new masking regression was established in this pass. The existing suite passes; it does not cover these three cases.

## Verification and limits

- Copied source, existing dependencies, tests and saved fixtures to `/private/tmp/redlight-review5.AioS2z`; ran verification there to avoid changing project caches/build artifacts. No installation, dataset download or retraining.
- **`npm test`: 176/176 passed across 10 files. `npm run build`: passed**, including TypeScript checking.
- **`npx vite-node scripts/brief-eval.ts`: reproduced 1,190,670 → 35,882 characters, 97.0% fewer.** All 14 generated briefs have zero selected-source masking matches; the separate complete Docker-log scan has 35 pattern matches. Current README/submission measurement claims match these results.
- Added three temporary desired-behavior tests only in the isolated copy: **3/3 failed**, reproducing findings 1–3 through the actual analyzer and result renderer with the existing minimal-DOM approach. Also generated real Python stderr by running a malformed script, rather than relying only on a hand-written fixture. These tests exercise content/selection, not browser layout.
- Inspected all seven gallery PNGs against their captions: Terraform line **1,878**, fictional-password masking, anonymous GitHub metadata, mobile composite and home/sample count are supported by the images. Captures do not establish today's deployment health.
- **Live URL could not be reached from this environment.** `curl -IL --max-time 15 https://genhacks-open.vercel.app` failed with `Could not resolve host`; web retrieval also failed. Chrome navigation was blocked because approval is unavailable. Local `npm run e2e` stopped before browser assertions on `listen EPERM … ::1:4179`; deployment-targeted E2E stopped before navigation on Chromium's `MachPortRendezvousServer … Permission denied (1100)`. These are review-environment limitations, **not evidence of an outage**. The reported earlier 74/74 live checks were not independently reproduced; current release parity, native clipboard and authenticated GitHub downloads remain unverified here.

## Numbered findings

### 1. Medium — a normal Python syntax error produces “could not find an error”

**Location:** `src/core/parsers/python.ts:60–74,110–113`; no-match rendering in `src/ui/result.ts`.

**Exact repro:** paste this complete Python stderr and click **Find the root cause**:

```text
  File "/w/judge_syntax.py", line 1
    print(
         ^
SyntaxError: '(' was never closed
```

To produce it independently, create a temporary `judge_syntax.py` containing `print(` followed by a newline and run `python3 judge_syntax.py`. I did this in the isolated copy: Python exited **1** and emitted the same four-line diagnostic, with its temporary absolute path.

**Observed:** `analyzeLines(stderr)` returns no primary finding and an empty ranked list. The actual renderer says **“RedLight could not find an error in this text”** and **“none matched a known failure pattern.”** Adding `Run python judge_syntax.py` above it and the normal `##[error]Process completed with exit code 1.` footer below yields only the exit-code wrapper, without the Python file/location diagnosis.

**Why:** the traceback parser requires the `Traceback (most recent call last):` header, which Python does not print for this parse-time failure. The standalone Python parser handles only ImportError/ModuleNotFoundError; the generic fallback's word-boundary `error` match also misses `SyntaxError`.

**Suggested fix:** recognize Python parse-time `File …, line …` / source / caret / SyntaxError or IndentationError blocks without requiring a traceback header. Retain the source location and actual error line in card and exports. Add regressions using actual interpreter output, both alone and inside a failed Actions step. This is a basic input for the stated student/novice audience, reachable with one paste.

### 2. Medium — two failing TypeScript jobs collapse into one unselectable finding

**Location:** `src/core/analyze.ts:17–20,142–150`; alternate controls in `src/ui/result.ts` use only `a.ranked`.

**Exact repro:** paste the following, replacing each `<TAB>` with one literal tab, then analyze:

```text
linux<TAB>typecheck<TAB>Run npm run typecheck
linux<TAB>typecheck<TAB>src/linux.ts(1,1): error TS2322: linux mismatch
linux<TAB>typecheck<TAB>##[error]Process completed with exit code 1.
windows<TAB>typecheck<TAB>Run npm run typecheck
windows<TAB>typecheck<TAB>src/windows.ts(2,1): error TS2322: windows mismatch
windows<TAB>typecheck<TAB>##[error]Process completed with exit code 2.
```

Programmatically, construct the same input with `'linux\ttypecheck\tRun npm run typecheck'` etc. joined with `\n` and call `analyzeLines(log)`.

**Observed:** both failed regions and both TypeScript findings are detected. Grouping then leaves **one ranked finding**, belonging to `linux`, with `more: 1`. Rendering produces **zero alternate-selection buttons**. The map and brief expose only the Linux finding; Windows' different file, diagnostic and exit code cannot be selected/exported through the advertised workflow. The full log still contains the Windows output.

**Why:** the grouping key contains neither job nor step identity; for TypeScript it also omits title/file. The first group member becomes the only selectable representative. The mixed TypeScript/pytest regression passes because those findings have different parser keys.

**Suggested fix:** scope grouping to each finding's job and failed region before combining equivalent diagnostics. Keep at least one selectable representative per failed job/step; if aggregating further, expose the members. Test two same-parser/same-code jobs with different files and exit codes, including selecting/exporting the second. This limits the current README/submission promise that users can select another job's finding.

### 3. Medium — missing step headers cause an entire second failed job to disappear

**Location:** `src/core/normalize.ts:99–114`, then `src/core/analyze.ts:139–140`.

**Exact repro:** paste these four tab-separated lines, replacing `<TAB>` as above:

```text
first<TAB>UNKNOWN STEP<TAB>a.ts(1,1): error TS2322: first mismatch
first<TAB>UNKNOWN STEP<TAB>##[error]Process completed with exit code 1.
second<TAB>UNKNOWN STEP<TAB>FAILED tests/test_pay.py::test_pay - AssertionError: expected 42
second<TAB>UNKNOWN STEP<TAB>##[error]Process completed with exit code 2.
```

**Observed:** the combined input creates only `{start: 0, end: 1, job: 'first'}` as a failed region. Only the first TypeScript diagnostic survives scoping; pytest has no alternate control. Analyzing the final two lines alone correctly finds the pytest failure, so this is a region-selection defect rather than an unsupported pytest format. Unlike finding 2, the parsers/codes differ here.

**Why:** when no recognized step header exists, backward scanning falls back to global index **0**, even for the second job. `seenStart` treats that index as an already-recorded region and skips the second failure. Region scoping then discards its diagnostic. The first diagnostic text is also incorrectly presented as a failing-step name despite no step header being supplied.

**Suggested fix:** stop backward scanning at the current job's boundary; use that job-local start when a header is absent, and deduplicate regions using job/region identity. Leave the step unknown instead of inventing it from an error line. Add this headerless two-job regression alongside the existing headed mixed-tool example. A pasted excerpt should not lose an explicitly identified failed job.

### 4. Low — the submission's build description still presents the old browser block as current

**Location:** `SUBMISSION_PACKAGE.md:41`, contradicted by its lines **8 and 81**, `README.md:5,46` and the dated 3 December checkpoint in `NOTES.md`.

**Exact repro:** read the **How we built it** paragraph intended for the project page. It says **“current execution is blocked by local preview permissions”** and links `CODEX_CHANGES.md` as current verification. The package's current readiness paragraph and README instead report 74/74 local/live checks on 3 December; `CODEX_CHANGES.md` describes the earlier 2 December repair session.

**Observed:** mutually inconsistent current-status statements exist in the same submission draft. This review's own environment block does not prove the earlier reported run failed, and it should not be substituted for that run's dated status.

**Suggested fix:** label the preview restriction as the **2 December repair-session limitation**, then reference the dated 3 December verification record and preserve the real remaining limits: mocked API cases, stubbed clipboard, and unverified owner-token/native-device paths. Use a single dated status in the copy-paste Devpost fields.

### 5. High at submission time — required hosted demo video is still absent from the handoff

**Status:** existing, openly disclosed submission gate; not a newly discovered runtime bug or a claim that the draft has already violated the deadline.

**Location:** `SUBMISSION_PACKAGE.md:10,98,109`; [official submission requirements](https://genhacks-open.devpost.com/#requirements).

**Exact repro:** follow the package's **Draft video** entry. It points to local, git-ignored MP4/SRT files and explicitly says they were never uploaded. The owner checklist still leaves recording/upload unchecked. No YouTube/Vimeo playback URL is supplied. I confirmed the local draft files exist; their existence does not satisfy the hosting requirement.

**Rule and impact:** the official page requires a working demonstration of up to three minutes hosted on YouTube or Vimeo with embedding enabled. A live app, script, gallery or local silent draft does not complete that requirement. Submitting the package as it stands would leave the required hosted-video field unresolved.

**Suggested fix:** owner completes/approves the final recording, verifies duration, uploads to the required host with embedding enabled, and adds the anonymously playable URL to the handoff. Verify playback before submission. No upload, registration or submission action was taken in this review.

## Remaining claims and rule check

The current local README's compression arithmetic is reproducible, AI assistance is disclosed, sample attribution and the fictional masking example are explicit, and no measured user benefit/general accuracy is claimed. No material mismatch was found between gallery captions and their images. The [official Requirements section](https://genhacks-open.devpost.com/) expressly includes tools that help developers build, so no runtime model is needed for this track. Deployxa is optional and is not claimed. The code repository was anonymously readable through web retrieval; that does not verify release parity. No additional eligibility, provenance or sponsor violation was established; actual team/registration state cannot be inferred from repository files. The deadline remains **26 December 2026, 17:00 EST = 27 December 2026, 03:30 IST** per the [official rules](https://genhacks-open.devpost.com/rules).

Only `REVIEW5.md` was added to this project. Existing untracked `REVIEW4.md` was left untouched. No other project file was modified; no commit, push, deploy, credential use, dataset download, retraining or external submission occurred.

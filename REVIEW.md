# RedLight — GenHacks review

Reviewed **1 December 2026**, local commit `f055747`. Scope: independent hackathon judging, correctness, security, submission readiness, and presentation. No implementation changes made.

**Verdict: promising track contender after fixes; not ready to submit.** The useful part is concrete: a private, free, deterministic way for a junior developer to find a CI diagnostic. The saved-log experience is well designed, and the implementation has substance. However, the main action can discard the very error it previously found, some parsers promote wrappers over diagnostics, and suggested shell commands accept unsafe log content. These undermine the project's central promise.

## Judging score

The [official criteria](https://genhacks-open.devpost.com/#judging-criteria) give each category 25%. These are reviewer estimates, not organizer scores; presentation is provisional because the final video and live interaction could not be assessed.

| Criterion | Score | Reason |
|---|---:|---|
| Impact | **7/10** | Clear developer pain, immediate use, no account or runtime API cost; no observed user study or measured triage-time improvement yet. |
| Technical execution | **6/10** | Real normalization, ranking, virtualization, 14 attributed logs, and passing tests; data loss and incorrect root selection materially weaken reliability. |
| Creativity | **6/10** | The log map, local processing, and explicit handling of GitHub authentication form a coherent approach, but log-pattern diagnosis alone is not a strong originality claim. |
| Presentation | **7/10, provisional** | Clear opening, useful screenshots, accessible sample workflow, and an honest script; the final recording is missing and deployment behavior remains unverified here. |
| **Weighted total** | **6.5/10** | Fix trust and correctness before expanding tool coverage. |

## What was verified

- Read `../../AGENTS.md`, `../../CLAUDE.md`, `BRIEF.md`, `SPEC.md`, `README.md`, `SUBMISSION_PACKAGE.md`, `NOTES.md`, source, and tests.
- Used existing installed dependencies in an isolated `/private/tmp` copy to avoid project writes. **`npm test`: 58/58 passed across four files**, including all 14 seed tests. **`npm run build`: passed**, including TypeScript checking. A fresh dependency installation was not attempted.
- Executed additional parser and GitHub-client probes using in-memory esbuild bundles. Exercised main-module state transitions with a minimal in-memory DOM harness. These are code-level reproductions, not browser E2E tests.
- Inspected the supplied Vue screenshot for presentation. Current working-tree scanning found no obvious unredacted private-key blocks or common token formats; this is not a comprehensive secret/history audit.
- Independently opened the official event rules and the public GitHub repository through web access.

**Verification limitation:** the supplied [live URL](https://genhacks-open.vercel.app) could not be exercised. Web retrieval failed, shell DNS could not resolve Vercel, Chrome tooling required approval unavailable under this session's policy, and the alternate browser host was unavailable. Local startup was also blocked by `listen EPERM` on `127.0.0.1:5173`. These are environment limitations, **not evidence that the deployment is broken**. Existing smoke-test claims in `NOTES.md` were not independently reproduced. Authenticated log download, live CSP/redirect behavior, clipboard behavior, mobile layout, and browser console errors remain unverified. No real credentials were used.

## MUST FIX

### 1. High — untrusted log content becomes executable syntax in suggested commands

**Evidence:** `src/core/parsers/node.ts:175–179`, `src/core/parsers/python.ts:8–11`, and hook-command construction around `python.ts:194–202`.

Paste this harmless demonstration string:

```text
Error: Cannot find module '$(printf REDLIGHT_PROBE)'
```

The analyzer returns this copyable command:

```sh
npm install $(printf REDLIGHT_PROBE)
```

Likewise, a pip missing-requirement diagnostic containing `foo;printf${IFS}REDLIGHT_PROBE` is interpolated into a suggested command with an additional shell statement. These commands were inspected, not executed. An attacker-controlled log can therefore supply shell syntax that runs if a user follows the suggested fix. **This requires user execution; it is not automatic browser code execution.** Text-only DOM rendering does not protect this output channel.

**Required change:** validate package names and other captured identifiers against the actual supported syntax, quote arguments safely, prevent option injection where relevant, and omit executable suggestions when the input is unexpected. Audit every command assembled from filenames, test names, package names, and hook IDs; also fix equivalent command text in prose. Add regression cases covering substitutions, separators, quotes, newlines, and leading options, alongside valid scoped packages.

### 2. High — pressing the main action again loses the full log

**Evidence:** `src/main.ts:60`, `103–108`, `111–127`.

Sample/file/large-paste handlers analyze the complete text once but store only its first **60,000 characters** in the textarea. The main button and Ctrl/Cmd+Enter later analyze `input.value`, including the artificial truncation notice. There is no retained full input used by `go()`.

**Reproduction:** click `hashicorp/terraform staticcheck`, then click **Find the root cause** again. The first analysis processes 1,913 lines and finds `go-lint` at line 1,878. The second processes only 463 lines and finds no error. Direct probes using the same prefix construction show the finding disappears for **six supplied samples**: Next.js, pytest, Vite, Terraform, rust-analyzer, and Docker. Yarn is also shortened, although a finding survives.

**Required change:** retain the authoritative full input separately from its preview, with explicit handling of user edits and Clear. Alternatively, keep the full textarea value if performance permits. Re-analyzing an unchanged sample, upload, or paste must preserve line count and result. Add a regression with the only error after character 60,000.

### 3. High — wrapper ranking and deduplication can erase the real diagnostic or select the wrong step

**Evidence:** `src/core/parsers/python.ts:191–202`, `src/core/parsers/node.ts:121–135`, `src/core/analyze.ts:25–32,51–55`.

This ordinary pre-commit output demonstrates the first failure:

```text
ruff.....................................................................Failed
- hook id: ruff
- exit code: 1

src/app.py:1:1: F401 `os` imported but unused
Found 1 error.
```

**Expected:** the F401 diagnostic, `src/app.py:1:1`, and the unused import. **Actual:** `pre-commit hook "ruff" failed`, message `Found 1 error.`, without file or location. The tier-3 hook block covers the tier-2 lint finding, so dedupe removes the useful diagnostic entirely.

A second verified case defeats failing-step selection:

```text
##[group]Run ./test-parser.sh
./test-parser.sh
##[endgroup]
ERR_PNPM_OUTDATED_LOCKFILE Expected error fixture
##[group]Run pnpm install
pnpm install
##[endgroup]
ERR_PNPM_OUTDATED_LOCKFILE Cannot install with frozen-lockfile
##[error]Process completed with exit code 1.
```

The primary points to the earlier fixture in the passing step. pnpm suppresses repeated codes globally; the earlier block extends across the next step and suppresses its exit wrapper; the empty scoped pool falls back to the earlier finding.

**Required change:** preserve specific nested diagnostics, classify generic hook failures below their concrete tool errors, bound blocks to steps/jobs, and scope before global suppression/grouping can remove candidates. Keep genuine formatting-modified-files explanations. Add regressions asserting the selected message, file, location, and failed-step membership—not just parser name.

### 4. Submission gate — complete the required video and owner-only submission steps

The package contains a script but no uploaded video URL. The [official submission requirements](https://genhacks-open.devpost.com/) require a working demo video of at most three minutes on YouTube/Vimeo with embedding enabled, a code link, a selected track, and all team members added. Record and verify the final video after the fixes; confirm the project page and team membership before submission. Registration and final submission remain owner actions. Their completion is not established by this repository.

## SHOULD FIX — ordered by expected score improvement per hour

| Priority | Change | Evidence / acceptance check | Estimated effort |
|---|---|---|---|
| 1 | Keep old results from appearing current; cancel or ignore obsolete work. | In-memory main-module reproduction: click a sample, click Clear before fetch completes, then resolve fetch—the result reappears. An analyzed failed log also remains visible after a different URL reports a successful run. `main.ts:42–65,72–100,130` has no request-generation guard and does not invalidate previous results on these paths. Clear and newer input must win; errors/success messages must not leave a previous diagnosis looking current. | 45–90 min |
| 2 | Add a small, reproducible browser regression suite and run it against the deployment. | Current committed tests cover parsers, normalization, URL parsing, and seeds, not UI or HTTP behavior. The Playwright script referenced in NOTES lived in `/tmp`; Playwright is not declared in this project's package. Cover sample → re-analyze, paste/upload, jump/search, Clear during fetch, URL success/failure/rate limit, and inert HTML payloads. Check desktop and a narrow viewport. | 1–2 h |
| 3 | Repair verbose Go assertion extraction. | `systems.ts:64–70` searches after `--- FAIL`, while the existing fixture in `tests/parsers.test.ts:186–192` prints `add_test.go:12: got 3, want 4` before it. Actual result has an empty message and no file/line. Associate the preceding test block and strengthen the test beyond `{ parser: 'go-test' }`. | 30–60 min |
| 4 | Parse locationless TypeScript errors. | `error TS5083: Cannot read file './missing/tsconfig.json'.` followed by an exit-code marker returns only the generic wrapper. `node.ts:243` requires a source location despite having a TS5083 explanation. Add a locationless `error TSxxxx:` path and regression. | 20–40 min |
| 5 | Respect GitHub attempt links and pagination; expose annotation failures. | `github.ts:14` accepts `/attempts/1` but discards the attempt; `fetchRun` always requests latest jobs and only the first 100. Stubbed fetch confirmed the attempt link requests the ordinary run/latest endpoints. Annotation retrieval stops at 50 and catches all errors as `[]`. Follow pagination and requested attempts, honor explicit job selection, and distinguish no annotations from retrieval failure. | 1–2 h |
| 6 | Make alternate findings navigable without losing the original diagnosis. | `result.ts:58,100–104` always builds from `a.others`, even after selecting one of them. The selected finding appears again, the original primary is omitted, and selection scrolls to page top. Build choices from all findings excluding the current selection and scroll to the result card. | 20–40 min |
| 7 | Collect modest evidence of usefulness. | Have 3–5 students triage unfamiliar logs manually and with RedLight; record time, correct diagnosis, and mistakes. Report the sample size and method. This supports Impact more than adding another ten parser names. | 1–2 h |

Estimates are planning judgments, not measured implementation times. Do not add an LLM, accounts, a backend, or auto-fix PRs before these fixes.

## Rule and claim compliance

| Check | Assessment |
|---|---|
| Eligibility | The [official rules](https://genhacks-open.devpost.com/rules) allow students aged 13+, including international students subject to standard exceptions. The supplied student context appears consistent; actual registration/team eligibility remains owner-verified. |
| Track | **AI, Agentic Systems, Cybersecurity, and Dev Tools** fits a developer tool; an in-app AI model is not required. |
| Fresh work | Rules require starting after the opening. Local history begins 1 December 2026, within the stated window; that supports the claim but cannot independently prove provenance of every line. Attributed samples and fixture disclosures help. |
| Required sponsor technology | None specified. Vercel is acceptable. **Do not opt into Best Use of Deployxa** without an actual qualifying Deployxa deployment. |
| Public code | [The supplied GitHub repository](https://github.com/Nishantbhavsar2009/redlight-ci) was publicly readable without login. |
| AI/tools disclosure | Present in README, UI footer, and the prepared submission description. Preserve it when copying fields into Devpost. |
| Deadline | Official close is **26 December 2026, 5:00 PM EST**, correctly converted in the package to **27 December 2026, 03:30 IST**. |
| Tests/performance claims | 58 tests and 14 seed cases are verified. “About 10 ms” should describe parser time on a specified machine/log, not network load, rendering, or a universal triage-time guarantee. No coverage threshold was measured; passing tests do not establish 80% coverage. |
| Privacy/security claims | Inspection supports local processing of pasted logs and text-node rendering. Browser token redirects/CORS were not independently tested. Do not imply a complete security audit. |
| Sample integrity | `main.ts:61` says saved logs are “unmodified apart from removing the CLI line prefix,” but README/footer acknowledge TLS fixture redaction in `berry-jest.log`. Qualify the per-sample notice as well. |
| Live readiness | Unverified in this environment; repeat a real three-minute judge walkthrough after fixes and redeployment. |

## Write-up and video script edits

**Keep:** the concrete red-X problem, attributed real samples, deterministic architecture, privacy, honest no-token behavior, and AI-use disclosure. These make the submission credible.

**Replace the absolute tagline** with: “Find the first actionable error in a failing CI log—with its location, explanation, and suggested next steps.” “The one line that broke the build” currently implies more causal certainty than regex-based findings justify. Similarly, label generic tool-level findings as leads rather than proven root causes where appropriate.

**Sharpen the opening:** “A student's first pull request fails. The log says exit code 1, but the actionable error is 1,800 lines above it. RedLight highlights that diagnostic, explains it, and jumps straight to the evidence.” This establishes who benefits and why the UI matters.

**Replace broad accuracy claims:** “The repository includes 58 passing tests and 14 attributed public-log fixtures. Supported rules identify matching diagnostics; unfamiliar formats may produce only a lead or no match.” Do not treat fixture success as demonstrated accuracy on arbitrary CI logs.

**Fix sample wording:** “Saved public CI log; CLI prefixes removed and sensitive test fixtures redacted where noted.” Preserve the README disclosure that authenticated fetching was not tested end to end with a real token during the build.

**Re-cut the video to show value sooner:** the existing script spends 45 seconds reaching and describing its first sample. Reach the selected diagnostic within 20 seconds. Suggested sequence:

| Time | Show / say |
|---|---|
| 0:00–0:12 | A long failed log and its unhelpful exit-code footer; introduce the student contributor problem. |
| 0:12–0:35 | Click Terraform, show the actual diagnostic and location, then jump to the evidence. State parser time separately from total interaction time. |
| 0:35–1:00 | Explain the suggested fix and copy a safe command after the command-output fix. |
| 1:00–1:25 | Demonstrate a second ecosystem and a genuinely unrecognized log, including the honest fallback. |
| 1:25–1:45 | Briefly show the URL metadata path and explain that full logs need paste or authentication. Do not demonstrate or reveal a real token. |
| 1:45–2:10 | Show the local architecture, attributed fixtures, and passing test run. Explain wrapper ranking after its regression fixes. |
| 2:10–2:30 | State any measured user result with sample size, or simply the intended benefit; close with demo/repo links and AI/tools disclosure. |

Do not claim users, time savings, accuracy rates, or authenticated-browser verification that have not been measured. A 2:30 recording leaves editing room under the three-minute limit.

## Final placement verdict

I would consider RedLight for a track shortlist once the security, full-input preservation, and ranking failures are fixed and the deployed walkthrough is verified. I would not currently choose it for an overall podium: usefulness is credible, but originality is moderate and the evidence for reliable diagnosis is thinner than the presentation suggests. The best improvement is a trustworthy before/after demonstration on unfamiliar logs, backed by targeted regressions and a small user trial. More parser names or an AI layer would add less value than making the existing promise dependable.

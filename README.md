# RedLight: why did my CI fail?

A student's first pull request is red. The log has 1,913 lines; its error footer only says exit code 2. RedLight highlights a matching diagnostic, explains the next step, and jumps to its file and log line. An optional assistant brief carries selected evidence into the developer's own coding assistant. Parsing stays in the browser.

**Demo URL:** https://genhacks-open.vercel.app · **Track:** AI, Agentic Systems, Cybersecurity & Dev Tools (GenHacks 2026). `main` is deployed there; the browser suite passed 74/74 checks against it on 3 Dec 2026, re-run after the round-5 parser fixes (see NOTES.md). Branch `ecc-pass-4dec` (GitLab CI, Jenkins, CircleCI and Azure Pipelines logs) passes 76/76 locally and is not yet deployed.

![RedLight: one click on a saved 1,913-line Terraform failure shows the staticcheck diagnostic, its file and line, and the fix](media/hero.gif)

*Live site, bundled sample, 8 seconds. More screenshots: [media/gallery](media/gallery/CAPTIONS.md).*

## Try the workflow

1. Click **No log handy? Try a real 1,913-line failure** for the saved Terraform run. Inspect the diagnostic, then **Jump to line** in the searchable full log.
2. Open **Preview the brief** to inspect the selected evidence and line citations. **Copy AI-ready brief** prepares a manual handoff to your own assistant. No model runs in the app.
3. Click **Try a synthetic sharing example** for a clearly labelled fictional password beside a TypeScript error. The original stays visible locally; both the brief and Markdown exports mask supported patterns. Review before sharing.
4. Paste or upload your own log, or try another of the 14 attributed public samples. If multiple findings appear, selecting another uses that finding's job, step and evidence.

## What is different from searching for “error”?

The normalizer handles CI prefixes and tool formats; failing-step scoping and specificity ranking distinguish diagnostics from wrappers. A shared evidence selector retains the selected error and location frame even in a deep traceback, and separately cites engine warnings when the explanation uses them. The log map and Jump connect the suggestion to its source. Specific diagnostic / Tool-level error / Best lead describe the matched rule, not proof of causation.

The manual assistant handoff includes normalized evidence with original line numbers, selected job/step/exit, rule-based notes and instructions to ask for context instead of inventing locations. On **14 saved development logs**, the current briefs total **35,882 characters versus 1,190,670 input characters (97.0% fewer)**. This measures size; assistant quality and user time savings have not been measured. [Method, per-log results and masking scope](docs/AI_BRIEF.md).

## Supported formats

npm, pnpm, Yarn, pip/uv/Poetry, Python tracebacks and SyntaxError/IndentationError output, pytest, Jest, Vitest, Playwright, TypeScript, ESLint, Prettier, ruff/flake8/isort/black/pre-commit, mypy/pyright, Docker/BuildKit, Go, Rust/Cargo, Maven/Gradle/Kotlin, Bazel, Terraform, shell and GitHub Actions/runner problems. Unknown formats can produce only a wrapper lead or no match.

**CI systems:** GitHub Actions (raw logs, web-viewer copies and `gh run view --log-failed`), plus GitLab CI job traces, Jenkins Pipeline console output, CircleCI step output and Azure Pipelines task logs. For these, RedLight strips the system's timestamps and section markers, uses its step headers (`$ cmd`, `+ cmd`, the CircleCI shell shebang, `##[section]Starting:`) to find the failing command, and reads its exit line (`ERROR: Job failed: exit code 2`, `ERROR: script returned exit code 1`, `Exited with code exit status 1`, `Bash exited with code '2'.`). The non-GitHub formats are tested on synthetic logs built from each system's documented format (`tests/cross-ci.test.ts`), not yet on saved real runs.

## Honest limits

- **Pattern masking is a review aid.** Both exports mask full normalized source before clipping, re-derive notes from masked source when needed, and check final text. Formats can be missed or harmless strings masked. The unmasked card and full log remain in your local tab. Check exports before sharing.
- **GitHub job logs need authentication.** A run/job URL without a token uses public metadata and annotations, subject to API rate limits. Paste the full log for local analysis, or use the optional in-memory read-only token path. That path was previously checked only at HTTP/CORS level, not end to end in a browser with an owner-controlled token; current real API behavior remains a release gate.
- **A diagnostic is not a proven cause.** Explanations are hand-written per rule and may be wrong for unusual setups. Commands restrict interpolated values; verify the package, command and proposed fix before running anything.
- **Fixture success is not general accuracy.** The 14 saved logs are development fixtures. [Historical exploratory evaluation](docs/HELDOUT.md) was used for repairs and is not an untouched held-out benchmark; its aggregate tally needs an audit. No user study has been run.
- Samples are attributed public CI output; CLI prefixes were removed and throwaway test TLS fixtures were redacted in `berry-jest.log`. Synthetic fixtures and the sharing demo are explicitly labelled. No frozen evaluation inputs were changed in this repair pass.

## Run locally

```sh
npm install
npm test                       # unit, regression, handler, renderer and 14 real-log fixture checks
npm run build                  # TypeScript check + static output in dist/
npm run dev                    # local development server
npm run build && npm run e2e    # desktop + 375px on local preview port 4179
```

The browser suite needs Chromium (`npx playwright install chromium`). `BASE_URL=<url> npm run e2e` targets an existing deployment. GitHub cases use mocked responses; copy tests inspect a stubbed browser clipboard payload, not the system clipboard. Without `BASE_URL` the suite starts `vite preview` on port 4179; any static server over `dist/` also works (`BASE_URL=http://127.0.0.1:<port>`). On 3 Dec 2026 it passed 74/74 locally and against the live URL; on 4 Dec 2026 branch `ecc-pass-4dec` passed 76/76 locally (not yet run against a deployment). Real-device clipboard and authenticated GitHub log download remain **unverified**.

## Architecture

Vite + TypeScript, no runtime dependencies or backend. `normalize.ts` cleans input and finds failed regions; parsers emit findings; `analyze.ts` scopes, deduplicates and ranks them. `evidence.ts` shares evidence selection across the card and exports; `secrets.ts` masks supported patterns while preserving line citations. `ui/` renders a virtualized log viewer using text nodes. `github.ts` handles the optional GitHub API path. A strict CSP is configured in `vercel.json`.

## Tools, libraries and AI use

TypeScript, Vite, Vitest, Playwright, Vercel hosting, GitHub CLI (saved public samples) and GitHub REST API. No AI model runs inside the app; the optional brief is text for the user's own assistant.

**Built with Claude Code and Codex; the team reviewed, directed and tested all code.** Work was created during the hackathon in this repository. [Submission draft and owner checklist](SUBMISSION_PACKAGE.md).

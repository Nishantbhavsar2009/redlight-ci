# SUBMISSION PACKAGE: RedLight (GenHacks)

Draft only. `main` (d6325cb) was deployed on 3 Dec 2026. Local branch `ecc-pass-4dec` (4 Dec) adds GitLab CI / Jenkins / CircleCI / Azure Pipelines log support and is **not deployed**: the fields below mention it, so deploy that branch before pasting them, or delete the cross-CI sentences. No registration, terms acceptance, Devpost draft or submission has been performed.

- **Event:** https://genhacks-open.devpost.com/
- **Deadline:** 26 Dec 2026 5:00 PM EST = **Sun 27 Dec 2026, 03:30 IST** ([official requirements](https://genhacks-open.devpost.com/)).
- **Code:** https://github.com/Nishantbhavsar2009/redlight-ci
- **Demo URL:** https://genhacks-open.vercel.app (`main` deployed 3 Dec 2026, browser suite 74/74 against it; `ecc-pass-4dec` passes 76/76 locally, not yet deployed)
- **Gallery:** upload `media/gallery/` in the order listed in [CAPTIONS.md](media/gallery/CAPTIONS.md); thumbnail is `media/gallery/thumbnail.png` (1:1). Captions are in that file.
- **Draft video:** `media/video/draft-demo.mp4` (silent, 2:30), `draft-demo.srt` (the lines below, timed), `draft-demo-captioned.mp4`. Local only, git-ignored, never uploaded. Regenerate with `node scripts/media/demo-video.mjs`.
- **Test login:** none needed
- **Track:** AI, Agentic Systems, Cybersecurity & Dev Tools. The official Requirements section includes projects that help developers build; no runtime AI is required for that fit.
- **Optional prize:** Best Use of Deployxa is not claimed; hosting is on Vercel.

## Project name

RedLight

## Tagline

Find an actionable CI diagnostic, jump to its evidence, and prepare a brief for your coding assistant.

## Inspiration

A student's first pull request is red. The log has 1,913 lines, and its error footer only says exit code 2. The actionable error is buried above it. We built RedLight to make that first debugging step inspectable: show the matching diagnostic, explain the rule and jump to the source.

## What it does

Paste or upload CI output, or click one of 14 attributed saved public failures. RedLight finds failed regions, ranks specific tool diagnostics above wrappers, and shows a file/line, explanation, fix ideas, a finding map and a searchable full log. A match is not proof of causation: findings are labelled Specific diagnostic, Tool-level error or Best lead.

The evidence stays attached to the selected finding. Deep tracebacks retain the exception and reported user frame. Selecting another job switches the job/step/exit metadata and evidence. When an engine warning informs the explanation, its lines are separately cited.

**Optional manual assistant handoff:** Preview or copy an AI-ready brief containing selected normalized log evidence, original line numbers and rule-based notes. No model runs in RedLight. Both the brief and Markdown export mask supported credential patterns before clipping; the original stays local. A labelled synthetic example lets judges inspect a fictional password being masked beside a retained TypeScript diagnostic. Masking can miss secrets; review before sharing.

Supported formats include npm/pnpm/Yarn, pip/pytest/Python tracebacks, TypeScript, Jest/Vitest/Playwright, lint/format tools, Docker, Go, Rust, Maven/Gradle and GitHub Actions. Logs pasted from GitLab CI, Jenkins, CircleCI and Azure Pipelines are recognised too: RedLight reads each system's step headers, timestamps and exit lines, so it can name the failing command and exit code (tested on synthetic logs in each documented format, not yet on saved real runs). Unknown tools can yield only a wrapper lead or no match.

## How we built it

A static Vite + TypeScript app with no backend or runtime model. Normalization handles CI prefixes, timestamps and ANSI; parsers return structured findings; failing-step scoping precedes ranking. A shared evidence selector serves the card, brief and Markdown. Full-source pattern masking preserves line citations; export notes are derived from masked source when patterns match, avoiding token fragments from parser shortening. Text-node rendering and a strict CSP constrain HTML injection.

GitHub URLs optionally use the REST API for metadata/annotations, or a user-provided read-only token held in memory for logs. Public metadata does not substitute for the full log. Regression tests cover command-output safety, input retention, async ownership, diagnostic selection and the evidence/export repairs. A browser suite drives the real build at desktop and 375px widths, locally and against the live URL, with mocked GitHub API responses. Limits: API cases are mocked, clipboard tests inspect a stubbed payload, and the owner-token GitHub path and real-device clipboard are unverified.

## Challenges we ran into

The obvious-looking error is often a wrapper. Long tracebacks can separate a selected user frame from the exception. Multiple jobs need independent attribution. Clipping before masking can weaken a token detector, including when a parser shortens a derived title. Reviews exposed those cases; we repaired them with regressions that check evidence text and metadata together.

GitHub logs require authentication even for public repositories. Without a token, the app explains that it is showing public metadata/annotations and asks for pasted log text for full analysis. The authenticated path has not been verified end to end in a browser with an owner-controlled token.

## Accomplishments and evidence

The 14 saved public development fixtures resolve to their expected diagnostics in tests. Current briefs total **35,882 characters versus 1,190,670 log characters (97.0% fewer)**. This is a size measurement, not a general accuracy result, token count or proof of improved assistant answers. [Per-case method/results](docs/AI_BRIEF.md).

All 14 generated briefs report **zero** masking matches in their selected evidence/derived text. Separately scanning the complete saved Docker log gives **37 supported-pattern matches in public test values** with the current masker; two are `curl -u admin:…` basic-auth test values that the 4 Dec `-u`/`--user` rule catches. Earlier maskers gave 17, then 35, whole-log matches. Neither count represents verified live credentials, distinct secrets, or redactions demonstrated in the shipped briefs.

No user study or assistant-quality comparison has been run. [Historical exploratory checks](docs/HELDOUT.md) informed repairs and must not be presented as an untouched held-out accuracy result. 
## What we learned

The evidence contract matters as much as recognizing an error pattern: the right diagnostic needs its right job, location and context. A compact assistant handoff is a design hypothesis for a better debugging workflow; assistant-answer quality remains unmeasured. Being explicit about limits helps users decide what to verify.

## What's next

First, run a small counterbalanced beginner-triage trial on authorized unfamiliar logs with expected diagnoses labelled beforehand, reporting correctness, wrong confident answers, abstentions and time. Then check the GitLab, Jenkins, CircleCI and Azure support against saved real failures, and verify the optional token path end to end. Broader parser coverage comes after evidence of user benefit.

## Built with

Tags: typescript, vite, vitest, playwright, vercel, github-api, github-actions, html, css.

Tools/libraries: TypeScript, Vite, Vitest, Playwright, Vercel, GitHub CLI and REST API. No runtime libraries or model. **Built with Claude Code and Codex; the team reviewed, directed and tested all code.** Sample logs belong to their attributed projects; CLI prefixes were removed and throwaway TLS fixtures were redacted in `berry-jest.log`. Other synthetic fixtures and the sharing example are labelled.

## Testing instructions for judges

1. Open the demo. Click **No log handy? Try a real 1,913-line failure**. Inspect the Terraform diagnostic and **Jump to line**.
2. Open **Preview the brief**. It includes selected evidence with line numbers and rule-based notes. You choose whether to paste it into an assistant.
3. Click **Try a synthetic sharing example**. Compare the fictional password in the local log with the masked preview. Both copy formats use pattern masking; review before sharing.
4. Try vuejs/core for TypeScript and paste an unfamiliar log to see a lead or no match. Paste a multi-job log and select another finding to inspect attribution. Paste a GitLab CI or Jenkins console log: the card names the CI system, and the brief gives the failing command and exit code.
5. Run `npm install`, `npm test`, `npm run build`. Browser checks: install Chromium, then `npm run e2e`; `BASE_URL=<approved-demo-url> npm run e2e` targets a release. API cases are mocked and clipboard tests inspect handler payloads, not a real device clipboard.

## Honesty / readiness notes

[CODEX_CHANGES.md](CODEX_CHANGES.md) records the 2 Dec repair session; [NOTES.md](NOTES.md) holds the dated 3 Dec verification record; [release walkthrough](docs/RELEASE_CHECKLIST.md) lists remaining gates. On 3 Dec 2026 `main` was deployed; `npm test` (193, after the round-5 parser fixes), `npm run build` and the browser suite (74/74, local and live) passed, and gallery screenshots were captured from the live site. On 4 Dec 2026 branch `ecc-pass-4dec` passed `npm test` (229), `npm run build` and the browser suite 76/76 locally; it is not deployed, and live checks of it have not been run ([IMPROVEMENTS_4DEC.md](IMPROVEMENTS_4DEC.md)). Owner-token integration, real-device clipboard and the final narrated video remain unverified. No user time savings, users, testimonials, general accuracy or improved assistant quality are claimed.

---

# Demo script (target 2:30; owner must record and verify actual duration)

| Time | Shot | Say |
|---|---|---|
| 0:00–0:10 | Long log at exit-code footer, then home | “A student's first pull request is red. The footer says exit code two. The actionable error is buried above it.” |
| 0:10–0:25 | Click Terraform, show diagnostic and Jump | “RedLight selects this staticcheck diagnostic from 1,913 lines. Here is its file and line, and one click jumps to the evidence.” |
| 0:25–0:45 | Open brief preview and show key marker | “The explanation is rule-based. If I want my coding assistant's help, this brief carries selected evidence and real line numbers. No AI runs here.” |
| 0:45–1:10 | Synthetic sharing button; compare original and preview | “This labelled example contains a fictional password. The original stays in this tab. Both exports mask supported patterns before shortening context. I still review before sharing: masking cannot certify a log as safe.” |
| 1:10–1:35 | Deep traceback or select second-job pytest | “The brief keeps the selected exception and its location evidence. Selecting another job also switches its step, exit code and cited lines.” |
| 1:35–1:55 | TypeScript example, then unfamiliar text | “A second ecosystem: TypeScript. For a format it cannot recognize, RedLight gives a lead or no match. A rule match is not proof of the cause.” |
| 1:55–2:15 | README measurement and current test output | “On fourteen development logs, briefs contain 97 percent fewer characters in total. We have not measured user time savings or assistant-answer quality. These tests verify specific cases.” |
| 2:15–2:30 | Demo and code links, disclosure | “RedLight is a local developer tool with an optional assistant handoff. Built with Claude Code and Codex; the team reviewed, directed and tested all code. Demo and code links are below.” |

**Draft recording (3 Dec 2026):** `scripts/media/demo-video.mjs` drives the live site through these eight shots on exact timings (silent, 2:30, 1920×1080). Differences from the table: shot 5 pastes a short synthetic two-job log (labelled in the script) rather than a saved sample; shot 7 shows the page's How it works section, which states the measurement and its limits, instead of the README and terminal output. Record or splice terminal `npm test` output yourself if you want it in frame. Narrate over `draft-demo.mp4` using `draft-demo.srt` as the prompt; replace the draft with your own recording before uploading.

If there is no completed user study, do not narrate a user result. Keep optional GitHub authentication details on the project page. Use the live approved revision only after parity checks. Refresh screenshots showing the brief and synthetic masking preview; keep synthetic labels in frame.

---

# Owner checklist

- [ ] Verify eligibility, team and registration/terms (owner only).
- [ ] Approve any release separately; merge/deploy `ecc-pass-4dec` (or drop its cross-CI sentences from the fields) and verify with docs/RELEASE_CHECKLIST.md and `BASE_URL=https://genhacks-open.vercel.app npm run e2e`.
- [ ] Check desktop/narrow walkthrough and real-device clipboard; validate optional authentication with an owner-controlled token.
- [ ] Record an actual ≤3-minute video; upload to YouTube/Vimeo with embedding enabled and verify playback.
- [ ] Create the Devpost project and paste approved fields, tools/AI disclosure, chosen track, code/demo links and refreshed screenshots (owner only).
- [ ] Add every team member.
- [ ] Optionally complete the described user study; report sample sizes, method and all outcomes honestly.
- [ ] Check the final live demo/video once more; submit before Sun 27 Dec 2026, 03:30 IST (owner only).

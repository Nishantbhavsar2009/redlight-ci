# RedLight: mock-judge report (GenHacks 2026)

Date: 1 Dec 2026. Live app judged: https://genhacks-open.vercel.app (before: commit f23b7a7; after: commit 8a5126f, deployed automatically from GitHub).
These scores are our own strict estimates, not the organisers' scores.

## Official criteria (checked on the Devpost overview and rules pages)
Each criterion is worth 25%:
- **Impact:** how well the project solves a real problem for the people its track covers.
- **Technical execution:** whether it works, and how much was built during the hackathon.
- **Creativity:** how original the idea or approach is.
- **Presentation:** how clearly the demo video (3 minutes max) and project page show what it does.

Judges score each project within its track first. The top projects then compete for 1st to 3rd overall. Organisers may move a project to a different track.

**Track:** "AI, Agentic Systems, Cybersecurity, and Dev Tools". Its description includes projects that "help developers build", so RedLight fits as a dev tool even though no AI model runs inside the app. Keep this track.

**Sponsor prizes:** only "Best Use of Deployxa", which requires the project to be deployed on Deployxa (prize details are not published yet). RedLight runs on Vercel, so it does not qualify unless the owner also deploys the static `dist/` folder on Deployxa, and only if that needs no payment card. Every other sponsor perk (Momen, Formaloo, MojoAuth, CodeCrafters, Adaption Lab, Mobbin) is bundled with the placing prizes and has no separate entry.

## Test method
- Headless Playwright (my own scratch scripts) against the live site at 1280x800 and at 375px mobile.
- 9 new realistic failing logs that had never been used to build the parsers: npm ERESOLVE, pytest assertion, pytest conftest `ModuleNotFoundError`, Docker COPY not found, AWS credentials missing, old Node + modern syntax, tsc TS2345, Jest assertion, and an unknown tool.
- Empty-input and wrong-URL states.
- axe-core accessibility scans on the home page and on a result page.
- Lighthouse in mobile and desktop modes.

## Findings before the fixes
| Check | Result |
|---|---|
| First load | 175 ms. The sample chips are above the fold on desktop; on mobile they are below the fold. |
| Time to "wow" | One click on a chip gives a verdict in about 230 ms. But the first chip was a 354-line log, not the impressive 1,913-line one, and there was no single obvious "try it" button. |
| New logs | 6/9 good. **Missed 3:** (1) a pytest conftest `ModuleNotFoundError` (one of the most common Python CI failures) returned "No root cause found"; (2) a log copied from GitHub's web log viewer (`Run x` / `Error: Process completed with exit code 7.`) with an unknown tool returned no result at all, not even the exit code; (3) a Docker log whose `##[group]` was never closed hid every line, so it found nothing. Weak: the AWS credentials error was only a generic "Best lead", and the old-Node `SyntaxError` ignored the EBADENGINE warning that explained it. |
| Wrong URL | Pasting a PR link gave "could not find an error". |
| Accessibility (axe) | Home page clean. Result page: 70 colour-contrast failures (white on the red "Root cause" tag, dim line numbers) and a code excerpt that keyboard users could not scroll. |
| Lighthouse (mobile / desktop) | Performance 98 / 100, Accessibility 100 / 100, Best practices 100 / 100, SEO 100 / 100 |
| Console errors / mobile overflow | None / none (the code boxes scroll inside themselves) |

## What was fixed (commit 8a5126f)
1. **Logs copied from GitHub's web viewer:** "Error: Process completed with exit code N" and "Run x" step headers are now recognised, so the app can find the failing step in this format.
2. **Unclosed `##[group]`:** a log echo block that never closes no longer hides the real error.
3. **Python import errors without a traceback** (pytest conftest or collection errors) are now caught, with the file and line. The suggested `pip install` uses the real PyPI name for common mismatches (cv2 → opencv-python, yaml → PyYAML, and so on).
4. **Cloud login failures** (AWS, Azure, GCP credentials or OIDC) now get a specific root cause, an explanation and fixes.
5. **Unknown tools:** the app now shows the first error-looking line in the failing step, clearly labelled "Best lead" rather than a diagnosis.
6. **Cross-step evidence:** an npm EBADENGINE warning about an old Node.js is now shown on a later syntax error, as the top fix ("runner uses v16.20.2 but vite@6.0.0 requires newer").
7. **One-click demo:** a "No log handy? Try a real 1,913-line failure" button next to the main button.
8. **PR, repo and other non-Actions GitHub links** now get a message explaining which URL to paste instead.
9. **Accessibility:** contrast fixes; the log excerpt can now be focused and scrolled with the keyboard. axe reports 0 violations on both pages.
10. **Tests:** unit tests went from 86 to 94, all passing, with all 14 real-log fixtures still green. The e2e checks went from 18 to 22, all passing against the live site.

## Results after the fixes (live, commit 8a5126f)
| Check | Result |
|---|---|
| New logs | **9/9** give a specific root cause or a correctly labelled lead |
| Live e2e suite | 22/22 PASS |
| axe | 0 violations (home and result pages) |
| Lighthouse (mobile / desktop) | Performance 99 / 100, Accessibility 100 / 100, Best practices 100 / 100, SEO 100 / 100. Largest Contentful Paint 0.9 s / 0.2 s |

## Scores (out of 10)
| Criterion (25% each) | Before | After | Why |
|---|---:|---:|---|
| Impact | 7 | 7.5 | Real beginner pain, zero setup, and it now handles the most common things students paste (web-viewer copies, Python import errors, cloud secrets). Still no user study. |
| Technical execution | 7 | 8 | 9/9 on held-out logs, 94 + 22 tests, axe and Lighthouse clean, all verified live. |
| Creativity | 6 | 6.5 | The cross-step old-Node hint and the honestly labelled leads are a step beyond simple pattern matching. Underneath, it is still a log-pattern tool. |
| Presentation | 7 (provisional) | 7.5 (provisional) | The wow moment is now one click away and labelled, and there are no confusing dead ends. The video is not recorded yet. |
| **Weighted** | **6.75** | **7.4** | Realistic chance of the track prize; a podium finish depends on the video and evidence of real use. |

## What remains
- **Owner:** record the video (3 minutes max) and upload it to YouTube or Vimeo with embedding on. Register, create the Devpost project, choose the AI/Dev Tools track, and submit by **Sun 27 Dec 2026, 03:30 IST**.
- **Biggest score lever left:** a small timed test with 3 to 5 students (manual triage vs RedLight), reported honestly with the number of people and logs. This is the main missing evidence for Impact.
- **Not done here (out of scope or owner-only):** the Deployxa deployment (owner decision; needs a free tier with no card), and a browser test of the token path with a real token.
- REVIEW2.md (Codex re-review) items such as the Analyze button staying disabled after a URL request, Jest/Vitest de-duplication, and the pip wrapper ranking were being fixed by a separate session in this folder at the same time. Those edits were not part of 8a5126f; check that they were committed and deployed.

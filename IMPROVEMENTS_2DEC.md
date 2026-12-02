# RedLight improvements, 2 Dec 2026 (win-focused pass)

Scores are our own strict estimates, not the organisers'.

## Official criteria and track (checked on https://genhacks-open.devpost.com/ today)
Impact, Technical execution, Creativity, Presentation: 25% each. Track wording: "AI, Agentic Systems, Cybersecurity, and Dev Tools. **Does your project integrate AI, or make software more secure?**" Several judges work at AI companies (one at an AI code-review company). Before this pass RedLight's own page said "no AI API", so the honest answer to the track question was "neither". That was the biggest avoidable risk.

## Strategic decision: AI layer
Considered: an in-browser small model (transformers.js / WebLLM) that explains the error or suggests a fix, evaluated on the 14 fixtures.
Rejected for today because: a useful model is a 300 MB+ download before the first answer (kills the one-click demo); it needs a looser CSP (model CDN, WASM eval); a sub-1B model's fix advice on these logs would be generic; and an honest labelled evaluation could not be finished robustly in this session.
Shipped instead: **"Copy AI-ready brief"**, an evidence-first, secret-masked prompt for the AI assistant or coding agent the developer already uses. It answers both halves of the track question (AI integration as a grounding layer; security via masking credentials before they are pasted into a chatbot), keeps the no-key/no-upload principles, and is measurable today.

## Mock panel (3 strict judges, 3 minutes each)
| Judge | Lens | Before | After |
|---|---|---:|---:|
| A: AI-startup founder | "Where is the AI?" | 6.5 | 7.5 |
| B: Senior platform engineer | Does it work on real logs, is it honest? | 8.0 | 8.0 |
| C: Product/design | First 30 s, clarity, polish | 7.0 | 7.5 |

| Criterion (25% each) | Before | After | Why |
|---|---:|---:|---|
| Impact | 7 | 7.5 | Now covers the real workflow (find line, then ask AI) and the credential-leak risk of pasting raw logs. Still no user study. |
| Technical execution | 8 | 8 | 141 tests, 50/50 browser checks on the live site; brief measured on 14 real logs. |
| Creativity | 6 | 7 | "Deterministic finder feeds the LLM" with masking is a clear, defensible design rather than "regex tool, no AI". |
| Presentation | 7 (prov.) | 7.5 (prov.) | Hero line and a visible violet AI box explain the AI-track fit in seconds; video still not recorded. |
| **Weighted** | **7.0** | **7.5** | Earlier JUDGE_REPORT said 7.4 but did not weigh the track's "integrate AI or make software more secure" wording; re-scored with it, before = 7.0. |

## Five highest-value changes for a 3-minute judge
1. Answer "where's the AI?" inside the product, next to the verdict. **Done** (AI-ready brief box on every result).
2. Say it in the first 10 seconds: hero subtitle now mentions handing your AI assistant a short, secret-masked brief. **Done.**
3. A security angle that fits the track wording: pattern-based secret masking, with a real example (17 unmasked test credentials in the docker/build-push-action log). **Done.**
4. Video's first 30 s: Try button → verdict → brief. **Script updated**; owner records.
5. Measured usefulness: a small timed student trial, and/or a comparison of assistant answers from brief vs raw log on the 14 logs. **Not done** (needs people / an AI account; owner).

## Changes (commits on main)
- `d4783eb` feat: `src/core/aibrief.ts` (brief builder + secret masker), violet "Ask your AI assistant" box in `src/ui/result.ts` with copy button, live stats (log lines → brief lines, % fewer characters, masked count) and a keyboard-scrollable preview; `tests/aibrief.test.ts` (masking positives/negatives, no cross-line false positives, one brief test per real seed log).
- `2f3b3bc` copy: hero and "How it works" explain the AI hand-off; "Rules, not guesses" + confidence labels (REVIEW3 wording item).
- `8bb0420` test: e2e checks the brief on desktop and 375px; preview server is killed on any failure and readiness is checked (REVIEW3 runner-hygiene item); `scripts/brief-eval.ts`.
- docs commit: `docs/AI_BRIEF.md` (design, why no in-browser model, measurement table), README and SUBMISSION_PACKAGE.md updated (tagline, What it does, How we built it, Accomplishments, What's next, judge steps, video 0:35-1:00, counts 141).

## Measurements (reproducible: `npx vite-node scripts/brief-eval.ts`)
14/14 briefs quote the key line verbatim with its real line number; total 1,190,670 log characters → 32,575 brief characters (97.3% fewer; per-log 68.4%-99.2%). Not measured: whether assistants answer better from the brief.

## Verification
- `npm test`: 141/141 pass. `npm run build`: OK.
- Local browser suite (`npm run e2e`, Playwright launched fine this time): 50/50 PASS, desktop 1280 and 375px, no console errors.
- Deployed with `vercel --prod --yes` (also pushed to GitHub). Live https://genhacks-open.vercel.app serves the new bundle (hero text and "Copy AI-ready brief" present) and `BASE_URL=https://genhacks-open.vercel.app npm run e2e` → 50/50 PASS.
- No axe/Lighthouse rerun this session (axe-core not installed locally); the new box uses dark text on violet and existing muted text colours.

## Left for the owner
- Record the video using the updated script (show the brief at 0:35-1:00). Upload, Devpost fields, track, Submit: owner only, by Sun 27 Dec 2026 03:30 IST.
- Optional but the biggest remaining lever: paste 3-5 briefs and the matching raw logs into the same assistant, record which answers name the right cause, and report the count with its denominator; or a timed trial with 3-5 students.
- Check on a real phone that "Copy AI-ready brief" copies (clipboard permissions vary by browser).
- Re-take `docs/screenshots/` if you want the AI box shown on Devpost.

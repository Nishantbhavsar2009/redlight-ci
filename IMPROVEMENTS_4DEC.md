# RedLight, 4 December 2026 — ECC improvement pass (branch `ecc-pass-4dec`)

Local branch only. Nothing was pushed or deployed; no Devpost, GitHub-remote or Vercel action was taken. The live site still runs `main` (d6325cb).

## Changes and the judging criterion each targets

1. **Logs from other CI systems** (Technical execution, Impact). RedLight previously understood GitHub Actions logs only; a Jenkins log with timestamper prefixes produced only a generic lead from the final exit line. It now recognises GitLab CI job traces, Jenkins Pipeline console output, CircleCI step output and Azure Pipelines task logs: it strips their timestamp prefixes and GitLab section markers, finds the failing command from each system's step headers, and reads its exit line. The system is detected from markers only it prints, and step-header rules are applied only after detection, so GitHub logs behave exactly as before. The result card notes the recognised system; the AI brief adds a `CI system` line for non-GitHub logs only.
2. **Copy-paste Devpost fields without dated status** (Presentation; REVIEW5 item 4 follow-up). "How we built it", "Accomplishments", "What's next" and the judge testing-instructions heading no longer contain session dates, "in this pass" wording or repo-relative links that break on Devpost. Dated status now lives in the package header and the readiness notes. README, the in-app "How it works" text and the meta description list the new CI systems.

3. **Hardening after code review** (Technical execution; security-track credibility).
   - Three regexes took quadratic time on long lines, and a 2 MB single line hung the tab. These were the OOM rule (from before this branch), the Go path prefix, and the masker's URL-scheme and assignment-name parts. All three are now linear.
   - As a backstop, any line over 4,000 characters is masked first. Parsers then see its first 2,000 and last 2,000 characters, with an explicit "characters not analysed" marker. The log viewer keeps the full line.
   - CI detection now scores markers instead of taking the first match. Strong GitHub signals always win, so one echoed `##[section]` or `[Pipeline]` line can't relabel a GitHub log.
   - A new `-u`/`--user user:pass` rule masks basic-auth credentials (numeric uid:gid is left alone). On the saved Docker log it found two real `curl -u admin:…` test-registry logins. The whole-log scan count therefore went from 35 to 37, and the docs now say 37.

## Evidence (measured on this machine, 4 Dec 2026)

- `npx vitest run tests/cross-ci.test.ts` before the change: **12 of 15 failed** (RED, commit ddeae99).
- `npm test`: **229/229** in 13 files (was 193/193 in 11; 208 after change 1). The hardening RED run: the 2 MB cases did not finish within 3 minutes, and 7 functional cases failed.
- Perf regression tests: a 2 MB single line of spaces, `A`, `x `, `a.`, `a/`, `TOKEN` or a Go-lint prefix plus spaces analyses and exports in under 1 s each. With the cap bypassed, every parser stays under 15 ms on a matrix of 22 line prefixes × 12 fillers at 20,000 characters. The masker takes 8 ms or less on 200,000-character lines.
- `npm run build`: passes (TypeScript check plus Vite build).
- `npm run build && npm run e2e`: **76/76** locally (desktop and 375px; was 74/74). Adds a GitLab trace check. Not run against a deployment.
- `npx vite-node scripts/brief-eval.ts`: unchanged, **1,190,670 → 35,882 characters (97.0% fewer)**. All briefs still have 0 selected-source matches. The whole-Docker-log scan is now 37 (was 35).
- `npx vite-node scripts/heldout.ts`: output byte-identical before and after.
- All 14 saved samples: same primary parser as before; all detected as GitHub Actions.
- Security check: token-shaped values and `-u user:pass` in a Jenkins `+ curl` step header are masked in both the brief and the Markdown export (fictional values built from pieces). The local card still shows the original, by design.

## Limits

- The four new formats are tested on **synthetic** logs built from each system's documented console format, not on saved real runs. The write-up says this.
- The 4,000-character cap means a diagnostic hidden in the middle of a single huge line is not analysed. The marker in the card says so.
- No real GitLab/Jenkins/CircleCI/Azure logs were added. Downloading third-party logs into the repo needs the owner's approval, so the new formats remain tested on synthetic logs only.
- OOM detection keeps its earlier limits on purpose; the tests pin them. `Killed` must end the line, and `exit code 137.` with a trailing period is caught only by the exit-code wrapper.
- Owner: deploy this branch before pasting the fields that mention cross-CI support, or delete those sentences. Then run `BASE_URL=https://genhacks-open.vercel.app npm run e2e`.

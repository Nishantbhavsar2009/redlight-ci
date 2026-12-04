# RedLight, 4 December 2026 — ECC improvement pass (branch `ecc-pass-4dec`)

Local branch only. Nothing was pushed or deployed; no Devpost, GitHub-remote or Vercel action was taken. The live site still runs `main` (d6325cb).

## Changes and the judging criterion each targets

1. **Logs from other CI systems** (Technical execution, Impact). RedLight previously understood GitHub Actions logs only; a Jenkins log with timestamper prefixes produced only a generic lead from the final exit line. It now recognises GitLab CI job traces, Jenkins Pipeline console output, CircleCI step output and Azure Pipelines task logs: it strips their timestamp prefixes and GitLab section markers, finds the failing command from each system's step headers, and reads its exit line. The system is detected from markers only it prints, and step-header rules are applied only after detection, so GitHub logs behave exactly as before. The result card notes the recognised system; the AI brief adds a `CI system` line for non-GitHub logs only.
2. **Copy-paste Devpost fields without dated status** (Presentation; REVIEW5 item 4 follow-up). "How we built it", "Accomplishments", "What's next" and the judge testing-instructions heading no longer contain session dates, "in this pass" wording or repo-relative links that break on Devpost. Dated status now lives in the package header and the readiness notes. README, the in-app "How it works" text and the meta description list the new CI systems.

## Evidence (measured on this machine, 4 Dec 2026)

- `npx vitest run tests/cross-ci.test.ts` before the change: **12 of 15 failed** (RED, commit ddeae99).
- `npm test`: **208/208** in 12 files (was 193/193 in 11).
- `npm run build`: passes (TypeScript check plus Vite build).
- `npm run build && npm run e2e`: **76/76** locally (desktop and 375px; was 74/74). Adds a GitLab trace check. Not run against a deployment.
- `npx vite-node scripts/brief-eval.ts`: unchanged, **1,190,670 → 35,882 characters (97.0% fewer)**.
- `npx vite-node scripts/heldout.ts`: output byte-identical before and after.
- All 14 saved samples: same primary parser as before; all detected as GitHub Actions.
- Security check: a token-shaped value in a Jenkins `+ curl` step header is masked in both the brief and the Markdown export (test value built from split strings, not committed). The new regexes are anchored; 2 MB lines aimed at the new timestamp and section-marker patterns analysed in 78 ms and 5 ms, and 10,000-character lines aimed at the new exit/header patterns took 0–41 ms, the same as the old code.

## Limits

- The four new formats are tested on **synthetic** logs built from each system's documented console format, not on saved real runs. The write-up says this.
- Pre-existing, not changed: analysis time grows quadratically with one very long run of spaces on a single line (10,000 spaces ≈ 60 ms both before and after; a 2 MB run of spaces did not finish within two minutes).
- Owner: deploy this branch before pasting the fields that mention cross-CI support, or delete those sentences. Then run `BASE_URL=https://genhacks-open.vercel.app npm run e2e`.

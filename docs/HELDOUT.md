# Exploratory evaluation notes (2 Dec 2026)

## Evidence status

The section below records an earlier session's report, not a fresh evaluation in the current verification session. The raw logs, per-case labels and mapping from jobs to distinct failures are not committed here. The reported “8 correct” count also conflicts with the number of examples listed in that row. The aggregate outcome tally is therefore **unverified and must not be quoted as an accuracy result**; README and submission text no longer cite it.

Some examples led to parser changes, so the post-fix results are development feedback rather than an untouched held-out benchmark. To establish one, freeze the parser version, label an existing authorized set of unfamiliar logs before running it, retain case IDs and expected evidence, and report correct findings, wrong findings and abstentions separately. No new logs were downloaded for this follow-up.

## Earlier session report (historical; tally requires audit)

After the parsers were written, we pulled the latest failed jobs from 18 public repositories that were **not** used while developing them (babel, webpack, rollup, storybook, redux, axios, scikit-learn, matplotlib, pydantic, celery, sqlalchemy, hugo, caddy, etcd, serde, ripgrep, tailwindcss, prisma; some had no recent failures). 36 run logs gave 56 failed jobs; they collapse to **19 distinct failures**. Reproduce: `gh run view <id> -R <repo> --log-failed`, then `npx vite-node scripts/heldout.ts <dir>`.

Grading is ours (one person reading the log), not independent. Counts are small and say little about accuracy on arbitrary logs.

| Outcome | Distinct failures | Examples |
|---|---:|---|
| Correct actionable finding (right file/test/message) | 8 | caddy Go compile error and lint; celery and scikit-learn pytest; tailwind Vitest; webpack Jest; matplotlib pre-commit; storybook token permissions; ripgrep cargo test (after fix below) |
| Honest, correctly labelled "lead" (not a diagnosis) | 6 | etcd fetch error; matplotlib merge-blocking-label check; prisma custom lint ratchet; rollup release fetch; ripgrep `tar` error; scikit-learn status summary |
| Generic wrapper only / abstained | 4 | babel custom "packages must exist" script (x2); scikit-learn exit code; Dependabot errors |
| Partially right | 1 | serde trybuild: reports the compiler diagnostic that is printed, not that the UI-snapshot test mismatched |
| Wrong | 0 after fixes (2 before) | see below |

## Bugs this found (fixed, with regression test)
1. **ripgrep (19 of 56 jobs):** newer Rust prints `thread 'x' (8152) panicked at ...`; our regex required no thread id, so the `cargo test` failure was missed and the fallback "lead" picked a *passing* line (`should panic ... ok`). Fixed the regex and excluded `... ok` / `should panic` lines from leads.

Because we fixed these after seeing them, ripgrep is no longer a clean held-out case.

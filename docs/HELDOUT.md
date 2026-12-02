# Held-out check (2 Dec 2026)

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

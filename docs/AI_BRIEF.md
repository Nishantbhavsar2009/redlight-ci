# Manual assistant handoff: evidence contract and measurements

Updated 2 December 2026 after REVIEW4. No model runs in RedLight. The brief is text the user may copy into their own assistant; it is not an integrated AI service. The [official track requirements](https://genhacks-open.devpost.com/) include tools that help developers build. A runtime model is not required for that fit.

## Intended benefit and limits

Students and first-time contributors need to distinguish actionable diagnostics from exit-code wrappers. RedLight selects a matching diagnostic, explains its rule, and jumps to the evidence. The optional brief carries that evidence into an assistant conversation. Better assistant answers and faster user triage are hypotheses: neither has been measured. Character reduction measures size only, not correctness, prompt tokens, user benefit or security.

## Evidence contract

- The card, brief and Markdown use the same selection rules. A bounded main window is anchored on the selected diagnostic; `>` marks its original 1-based log line in exports.
- The selected finding's own job, failed region and exit code are used. No exit code is borrowed from another job. Other findings are not described as lower ranked when selecting an alternate.
- A distant reported file/line frame and engine warnings used by the explanation are separately cited, including gaps. The root diagnostic and location evidence are kept complete, except supported-pattern redaction in exports.
- Evidence is **selected and normalized**, not universally verbatim: ANSI, timestamps and prefixes are removed. Redaction is visible as `[REDACTED …]`; shortened context ends in `[truncated]`. The original unmasked card/log stays in the local tab.
- Rule specificity is not confidence in causation. Notes are generic suggestions; the prompt asks for more context when necessary and treats log contents as untrusted data.

## Bounded pattern masking

Both **Copy AI-ready brief** and **Copy as Markdown** mask the complete normalized source before excerpts or clipping. This also covers multiline private-key content whose opening header is outside the displayed window. If the source has matches, export notes/titles are re-derived from masked lines so parser-shortened titles cannot retain token fragments. A final pass covers derived text and source metadata.

Supported patterns include private keys, GitHub/npm/GitLab/Slack/API tokens, AWS access-key IDs, JWTs, bearer tokens, URL credentials, and named secret/password/token assignments (case variants, quoted spaces and JSON). Matching a pattern does not validate a credential. False positives and missed secrets remain possible.

The UI reports **supported-pattern occurrences in selected source lines before context truncation, plus final derived-text matches**. This is not a count of distinct secrets, and a masked occurrence may be in subsequently shortened context. With zero matches it says: **“No supported patterns matched; review before sharing.”** Always inspect the preview and review Markdown before sharing.

To inspect a bounded demonstration, click **Try a synthetic sharing example**. It contains a fictional password beside a TypeScript diagnostic. The local original remains visible; the exported preview masks the password and retains the diagnostic. This is synthetic behavior evidence, not proof of credential validity or guaranteed safe sharing.

## Reproducible development-fixture size measurement

Run `npx vite-node scripts/brief-eval.ts`. Inputs are the existing 14 attributed saved public logs; they were not changed. These are development fixtures, not a frozen unseen benchmark. Log characters use the script's raw-line-plus-newline convention, including timestamps. The whole-log scan is separate from exported evidence.

| Seed | Log lines | Log chars | Brief lines | Brief chars | Reduction | Masked selected-source matches | Whole-log pattern matches (separate scan) |
|---|---:|---:|---:|---:|---:|---:|---:|
| vue-tsc | 354 | 28128 | 38 | 3177 | 88.7% | 0 | 0 |
| nextjs-pnpm | 1197 | 84558 | 41 | 2721 | 96.8% | 0 | 0 |
| pytest | 847 | 132628 | 41 | 2594 | 98.0% | 0 | 0 |
| vite-vitest | 610 | 144491 | 41 | 2800 | 98.1% | 0 | 0 |
| berry-jest | 819 | 65666 | 51 | 3627 | 94.5% | 0 | 0 |
| node-eslint | 369 | 29238 | 31 | 1673 | 94.3% | 0 | 0 |
| flask-mypy | 291 | 25976 | 37 | 2855 | 89.0% | 0 | 0 |
| requests-ruff | 298 | 25767 | 35 | 2243 | 91.3% | 0 | 0 |
| gin-golangci | 394 | 32710 | 43 | 3438 | 89.5% | 0 | 0 |
| terraform-staticcheck | 1913 | 206861 | 31 | 1922 | 99.1% | 0 | 0 |
| rust-analyzer | 2638 | 202321 | 48 | 3083 | 98.5% | 0 | 0 |
| docker-registry | 2015 | 163207 | 26 | 1774 | 98.9% | 0 | 37 |
| django-docs | 484 | 44062 | 35 | 2184 | 95.0% | 0 | 0 |
| moby-policy | 112 | 5057 | 26 | 1791 | 64.6% | 0 | 0 |

Total: 1190670 log chars -> 35882 brief chars (97.0% fewer).

All 14 current briefs have **zero** masking matches in their selected evidence/derived text. The separate whole-Docker-log scan has **37 pattern matches in public test values**, not 37 verified live or distinct credentials (35 before the 4 Dec `curl -u user:pass` rule, which adds two `-u admin:…` test-registry logins). The earlier masker reported 17 whole-log matches; that was also a separate scan, never 17 redactions in a shipped brief. The expanded assignment syntax changes that scan count. Neither number establishes safe sharing.

The seed tests now assert the actual normalized/masked key diagnostic text and its `>` marker, not just the finding title. Additional regressions cover deep tracebacks, distant/exact file frames, alternate jobs with different exits, engine citations, multiline secrets, quoted/JSON/case variants and token fragments from clipping. All remain bounded to tested cases.

## Why a manual handoff

Reusing the developer's assistant preserves a static, keyless local tool and avoids adding model downloads, accounts or inference costs. We did not evaluate an in-browser model, so we make no claim about its download size or answer quality. See [CODEX_CHANGES.md](../CODEX_CHANGES.md) for current verification and open release gates.

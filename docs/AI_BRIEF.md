# AI-ready brief: design and measurements (2 Dec 2026)

## Why this exists (AI-track fit)
The GenHacks track asks: "Does your project integrate AI, or make software more secure?" RedLight's answer is a division of labour:

- **Finding the one actionable line in thousands is a search problem.** Deterministic rules do it in milliseconds, cite real line numbers, cost nothing and can be tested. A language model given a raw 200 KB log spends its context on noise and can quote line numbers that do not exist.
- **Proposing a code change is where an AI assistant helps.** So RedLight does not replace the assistant; it feeds it. "Copy AI-ready brief" builds a short prompt for ChatGPT, Claude, Copilot or a coding agent containing: the finding and its confidence label, the verbatim evidence lines with their real line numbers (key line marked with `>`), the tool's reported file:line, the failing step, RedLight's rule-based notes (marked "may be generic"), lower-ranked findings, and instructions not to invent locations and to ask for more context if the evidence is insufficient.
- **Security:** CI logs often contain values GitHub did not mask (test passwords, tokens echoed by tools). The brief is passed through a pattern-based secret masker (private keys, GitHub/npm/GitLab/Slack/OpenAI-style/Google API tokens, AWS key ids, JWTs, bearer tokens, URL credentials, `*_SECRET`/`*_PASSWORD`/`*_TOKEN` assignments) before it can be copied.

No model runs on the page and nothing is sent anywhere; the user decides whether to paste the brief into an assistant.

### Why not an in-browser model?
We considered running a small model in the browser (transformers.js / WebLLM). We did not ship it because: (1) a useful instruction model is a 300 MB+ download before the first answer, which breaks the "one click, result in a second" demo; (2) it would need a looser Content-Security-Policy (model CDN, WASM eval); (3) a sub-1B model's fix suggestions for these logs would be generic, and we had no time to evaluate it honestly. Handing a grounded brief to the assistant the developer already trusts gives better answers with none of those costs.

## Measurements on the 14 saved real logs
Produced by `npx vite-node scripts/brief-eval.ts` (deterministic; re-run to reproduce). "Chars" counts the text as supplied, including timestamps. These are size measurements only: we did **not** measure whether an AI assistant gives better answers from the brief than from the full log (that needs a model and a labelled study; not done).

| Seed | Log lines | Log chars | Brief lines | Brief chars | Reduction | Masked in brief | Masked if whole log were pasted |
|---|---:|---:|---:|---:|---:|---:|---:|
| vue-tsc | 354 | 28128 | 36 | 2927 | 89.6% | 0 | 0 |
| nextjs-pnpm | 1197 | 84558 | 39 | 2430 | 97.1% | 0 | 0 |
| pytest | 847 | 132628 | 39 | 2329 | 98.2% | 0 | 0 |
| vite-vitest | 610 | 144491 | 39 | 2523 | 98.3% | 0 | 0 |
| berry-jest | 819 | 65666 | 49 | 3312 | 95.0% | 0 | 0 |
| node-eslint | 369 | 29238 | 30 | 1481 | 94.9% | 0 | 0 |
| flask-mypy | 291 | 25976 | 35 | 2598 | 90.0% | 0 | 0 |
| requests-ruff | 298 | 25767 | 33 | 2008 | 92.2% | 0 | 0 |
| gin-golangci | 394 | 32710 | 41 | 3143 | 90.4% | 0 | 0 |
| terraform-staticcheck | 1913 | 206861 | 30 | 1747 | 99.2% | 0 | 0 |
| rust-analyzer | 2638 | 202321 | 46 | 2801 | 98.6% | 0 | 0 |
| docker-registry | 2015 | 163207 | 26 | 1678 | 99.0% | 0 | 17 |
| django-docs | 484 | 44062 | 33 | 1998 | 95.5% | 0 | 0 |
| moby-policy | 112 | 5057 | 24 | 1600 | 68.4% | 0 | 0 |

Total: 1190670 log chars -> 32575 brief chars (97.3% fewer).

Notes:
- "Masked if whole log were pasted" runs the same masker over the entire saved log. In `docker-registry` it finds 17 values (a registry test password and other `*_PASSWORD` / `*_SECRET` assignments printed in the job's environment) that GitHub did not mask. These are public test values from a public repo, but they show the risk of pasting raw logs into a chatbot.
- Masking is pattern-based and can miss secrets in unusual formats or mask harmless strings; the UI says so and shows a preview.
- Every brief contains the key evidence line verbatim with its real line number and the finding title (unit tests `tests/aibrief.test.ts`, one per seed log), and stays under 80 lines.
- Character reduction is a proxy for prompt-token reduction (tokenisers differ), not a token count.

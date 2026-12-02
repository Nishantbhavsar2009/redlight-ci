# PRD / plan: dependable evidence and bounded sharing

Preapproved by the owner's orchestrator in this task; implementation needs no further sign-off.

1. **Problem / users:** Students triaging failed CI can receive an excerpt without its selected error, another job's metadata, or incompletely masked exported text.
2. **Goal:** The card, assistant brief and Markdown retain the selected diagnostic and location evidence, with job/step attribution and explicit transformations.
3. **Success:** Regressions assert actual evidence text/markers, deep frames, selected second-job metadata/exit, supplemental engine evidence, and masking before clipping for quoted/JSON/case variants. All tests and production build pass.
4. **Scope:** Shared bounded evidence selection; structured supplemental citations; pattern masking on untruncated source plus final export pass; labelled synthetic sharing example; accurate docs and refreshed local screenshots if browser execution works.
5. **Existing system:** Extend the deterministic analyzer, existing brief builder, DOM renderer, Markdown exporter and Vitest/Playwright suites. No backend, model or dependencies required.
6. **Constraints:** Never alter frozen evaluation sets or sample logs. No secrets, fabricated benefit claims, commit/push, deployment, registration or submission.
7. **Approach / implementation:** Write failing outcome regressions; implement shared evidence and masking helpers; connect the three presentation paths; update tests, demo script and claims; run the full suite/build and local browser checks; record exact results in CODEX_CHANGES.md.
8. **Risks:** Masking is heuristic and may miss formats; normalization/redaction/truncation must remain labelled. Full-source masking must preserve source line numbers. Metadata must not cross jobs. Historical size measurements will change and must be rerun.
9. **Open human work:** User/assistant outcome study, final video/upload, real-device clipboard, owner-token integration, approved deployment and live parity, Devpost actions. These remain explicit open gates.
10. **Approval:** Already provided by the current user request. Review reports remain historical evidence; new verification belongs in CODEX_CHANGES.md.

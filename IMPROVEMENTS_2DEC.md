# RedLight, 2 December 2026 — corrected improvement record

The earlier version of this document overstated AI integration, track risk and credential evidence. Those claims are corrected here after REVIEW4. Internal mock-panel scores were estimates, not independent judging or evidence of winning odds.

## Track and product scope

The [official Requirements → Pick one track](https://genhacks-open.devpost.com/) explicitly includes projects that help developers build. RedLight fits as a developer tool without running a model. “Copy AI-ready brief” is a **manual assistant handoff**, not an integrated AI service. It prepares selected evidence for the assistant the user chooses. Improved assistant answers remain a hypothesis.

A runtime model was not evaluated or shipped. We make no measured claim about model download sizes, model quality or costs avoided. No need to inflate this feature to justify track fit.

## Work shipped earlier (historical)

The earlier pass added the brief builder, supported-pattern masker, handoff preview/copy UI and the development-fixture size script. That session reported 141 passing tests, a production build, 50/50 desktop+narrow browser checks locally and on the deployment, and a deployment/push. Those are **historical reports**, not current-revision verification. This repair pass did not deploy, commit or push.

## Current local repairs

- One root-anchored evidence contract for card, brief and Markdown, including a distant exact location frame and separately cited engine warnings.
- Selected job/failed step/exit attribution rather than first-region metadata.
- Full-source masking before clipping and export-note derivation from masked source; final text pass. Expanded quoted/JSON/case assignment handling and equivalent Markdown protection.
- Explicit normalized/redacted/truncated wording, rule-specificity labels and bounded no-match language.
- A labelled synthetic sharing example: fictional password in the local original, masked export preview beside the retained diagnostic.
- Outcome regressions, expanded browser cases and corrected README/submission story.

[Exact verification, files and open gates](CODEX_CHANGES.md).

## Measurements and limits

Current run: **1,190,670 log characters → 35,882 brief characters (97.0% fewer)** across the existing 14 development fixtures. This measures size only. All current generated briefs report **zero** masking matches in selected evidence/derived text.

The older masker gave **17 whole-log pattern matches in public Docker test values**; the current expanded masker gives **35**. These are separate scans of the complete saved log, not 17 or 35 redactions in a brief, verified live credentials or distinct secrets. Pattern matching requires review and can miss values. [Per-log results and methodology](docs/AI_BRIEF.md).

No user study, assistant-answer comparison or time-savings measurement has been run. More parser families or runtime AI would not close that gap.

## Remaining high-impact work

1. Run approved release verification and native-device clipboard checks; current local browser execution is blocked by preview-port permissions.
2. Have 3–5 students triage comparable authorized unfamiliar logs in varied manual/tool order. Label expected diagnoses beforehand; report correct diagnoses, wrong confident answers, abstentions and time.
3. Record the coherent 2:30 rescue story in SUBMISSION_PACKAGE.md, verify actual runtime/embedding and refresh screenshots from the approved build.
4. Complete owner-only video upload, Devpost page/team/track and final submission steps. No automated registration/submission is authorized.

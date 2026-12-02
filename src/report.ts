import type { Analysis, Finding } from './core/types';
import { exportedEvidence } from './core/evidence';
import { redactSecrets } from './core/secrets';

/** Markdown summary for a PR / issue: same selected evidence and masking as the assistant brief. */
export function toMarkdown(a: Analysis, selected: Finding, source?: string): string {
  const evidence = exportedEvidence(a, selected);
  const f = evidence.finding;
  const ctx = evidence.context;
  const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}${f.col ? ':' + f.col : ''}` : undefined;
  return redactSecrets([
    `### CI failure: ${f.title}`,
    source ? `Source: ${source}` : '', loc ? `Location: \`${loc}\`` : '',
    ctx.job ? `Job: ${ctx.job}` : '', ctx.region ? `Failing step: ${ctx.region.title.split('\n')[0]}` : '',
    ctx.exitCode !== undefined ? `Exit code: ${ctx.exitCode}` : '',
    `Log line: ${a.lines[f.root].n} (">" marks the key line)`,
    'Evidence: selected, normalized log lines; supported patterns masked as [REDACTED]; shortened context marked [truncated]. Gaps are separately cited.',
    evidence.text,
    `**Why (rule-based, not verified causation):** ${f.explain}`,
    '**Fix ideas (verify before running):**', ...f.fix.map((s, i) => `${i + 1}. ${s}`),
    f.commands?.length ? '\n```sh\n' + f.commands.join('\n') + '\n```' : '',
    '_Found with RedLight (deterministic log parsers). Pattern masking can miss secrets; review before sharing._',
  ].filter((x) => x !== '').join('\n')).text;
}

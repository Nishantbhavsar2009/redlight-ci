import type { Analysis, Finding } from './core/types';

/** Markdown summary suitable for pasting into a PR / issue. Pure text, no HTML. */
export function toMarkdown(a: Analysis, f: Finding, source?: string): string {
  const root = a.lines[f.root];
  const block = a.lines.slice(Math.max(f.start, f.root - 3), Math.min(a.lines.length, Math.max(f.end, f.root) + 3)).slice(0, 18);
  const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}${f.col ? ':' + f.col : ''}` : undefined;
  return [
    `### CI failure: ${f.title}`,
    source ? `Source: ${source}` : '',
    loc ? `Location: \`${loc}\`` : '',
    `Log line: ${root.n}`,
    '',
    '```text',
    ...block.map((l) => `${String(l.n).padStart(5)}  ${l.text}`),
    '```',
    '',
    `**Why:** ${f.explain}`,
    '',
    '**Fix:**',
    ...f.fix.map((s, i) => `${i + 1}. ${s}`),
    f.commands?.length ? '\n```sh\n' + f.commands.join('\n') + '\n```' : '',
    '',
    '_Found with RedLight (deterministic log parsers)._',
  ].filter((x) => x !== '').join('\n');
}

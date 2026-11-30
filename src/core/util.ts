import type { Ctx, Finding, LogLine } from './types';

export function clip(s: string, n = 240): string {
  s = s.trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/** Iterate non-echo lines matching re. */
export function* scan(ctx: Ctx, re: RegExp): Generator<[number, RegExpExecArray, LogLine]> {
  const { lines } = ctx;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const m = re.exec(l.text);
    if (m) yield [i, m, l];
  }
}

/** Extend a block from `from` while `keep` holds, at most `max` extra lines. Returns last included index. */
export function extend(lines: LogLine[], from: number, max: number, keep: (l: LogLine, i: number) => boolean): number {
  let e = from;
  for (let k = from + 1; k < lines.length && k <= from + max; k++) {
    if (!keep(lines[k], k)) break;
    e = k;
  }
  return e;
}

export const blank = (l: LogLine) => l.text.trim() === '';

/** Join the text of lines[a..b] (inclusive), skipping blanks. */
export function textOf(lines: LogLine[], a: number, b: number, max = 4): string {
  const out: string[] = [];
  for (let i = a; i <= b && out.length < max; i++) if (!blank(lines[i])) out.push(lines[i].text.trim());
  return out.join(' ');
}

export function f(partial: Partial<Finding> & Pick<Finding, 'parser' | 'tier' | 'category' | 'title' | 'root' | 'message' | 'explain' | 'fix'>): Finding {
  return { start: partial.root, end: partial.root, ...partial } as Finding;
}

/** File path heuristics: strip the GitHub runner workspace prefix for readability. */
export function shortPath(p: string): string {
  return p
    .replace(/^\/home\/runner\/work\/[^/]+\/[^/]+\//, '')
    .replace(/^[A-Za-z]:\\a\\[^\\]+\\[^\\]+\\/, '')
    .replace(/^\/Users\/runner\/work\/[^/]+\/[^/]+\//, '')
    .replace(/^file:\/\//, '');
}

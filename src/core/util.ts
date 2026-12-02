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
    if (lines[k].text.startsWith('##[group]') || lines[k].job !== lines[from].job) break;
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

/**
 * Untrusted log text must never become shell syntax. An argument is only interpolated into a
 * suggested command when it is a plain word (letters, digits and a few path/package characters,
 * no leading '-', no whitespace/quotes/$/`/;/|/&/newlines). Otherwise the command is omitted.
 */
const SAFE_ARG = /^(?:\.\/)?[A-Za-z0-9_@~][A-Za-z0-9_@~./:+%=,-]{0,200}$/;
export const isSafeArg = (s: unknown): s is string => typeof s === 'string' && SAFE_ARG.test(s) && !/(^|\/)\.\.(\/|$)/.test(s);
/** npm registry package names only (optionally scoped); rejects URLs, paths, git specs and tags. */
export const isNpmName = (s: string): boolean => /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]{0,213}$/.test(s) && !/^(?:node_modules|favicon\.ico)$/.test(s) && !/\.(?:tar(?:\.gz)?|tgz)$/.test(s);
/** pip requirement: a PyPI name with an optional simple version specifier. */
export const isPipSpec = (s: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}(?:(?:==|>=|<=|~=|!=|<|>)[A-Za-z0-9.*+!_-]{1,40})?$/.test(s);
/** Placeholder for prose: show the value only when it is a safe plain word. */
export const ph = (s: string | undefined, name: string): string => (isSafeArg(s) ? s : `<${name}>`);
/** Tagged template building a shell command; returns undefined when any value is unsafe. */
export function sh(strings: TemplateStringsArray, ...vals: (string | undefined)[]): string | undefined {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (!isSafeArg(v)) return undefined;
    out += v + strings[i + 1];
  }
  return out;
}

type FindingInput = Omit<Partial<Finding>, 'commands'> & Pick<Finding, 'parser' | 'tier' | 'category' | 'title' | 'root' | 'message' | 'explain' | 'fix'> & { commands?: (string | undefined)[] };
export function f(partial: FindingInput): Finding {
  const commands = partial.commands?.filter((c): c is string => !!c);
  return { start: partial.root, end: partial.root, ...partial, commands: commands?.length ? commands : undefined } as Finding;
}

/** File path heuristics: strip the GitHub runner workspace prefix for readability. */
export function shortPath(p: string): string {
  return p
    .replace(/^\/home\/runner\/work\/[^/]+\/[^/]+\//, '')
    .replace(/^[A-Za-z]:\\a\\[^\\]+\\[^\\]+\\/, '')
    .replace(/^\/Users\/runner\/work\/[^/]+\/[^/]+\//, '')
    .replace(/^file:\/\//, '');
}

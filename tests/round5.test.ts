import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeLines } from '../src/core/analyze';
import { toMarkdown } from '../src/report';
import { toAgentBrief } from '../src/core/aibrief';
import { renderResult } from '../src/ui/result';
import type { Analysis, Finding } from '../src/core/types';

// REVIEW5.md regressions. Python fixtures are real `python3` 3.x stderr (paths shortened to /w/).

/* ---------------------------------------------------------------- minimal DOM, same approach as result.test.ts */
class El {
  children: (El | string)[] = [];
  attrs: Record<string, string> = {};
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  hidden = false;
  listeners: Record<string, (() => void)[]> = {};
  onclick?: () => void;
  append(...kids: (El | string)[]) { this.children.push(...kids); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(k: string, fn: () => void) { (this.listeners[k] ??= []).push(fn); }
  get firstChild() { return this.children[0]; }
  removeChild(c: El | string) { this.children = this.children.filter((x) => x !== c); }
  get textContent(): string { return this.children.map((c) => typeof c === 'string' ? c : c.textContent).join(''); }
  set textContent(t: string) { this.children = [t]; }
  click() { this.onclick?.(); for (const fn of this.listeners.click ?? []) fn(); }
}
const nodes = (e: El): El[] => [e, ...e.children.flatMap((c) => typeof c === 'string' ? [] : nodes(c))];
const render = (a: Analysis, f: Finding | undefined) => {
  vi.stubGlobal('document', { createElement: () => new El() });
  const host = new El();
  const select = vi.fn();
  renderResult(host as unknown as HTMLElement, a, f!, { jump: vi.fn(), select });
  return { host, select };
};
afterEach(() => { vi.unstubAllGlobals(); });

const tab = (rows: string[][]) => rows.map((r) => r.join('\t')).join('\n');

/* ---------------------------------------------------------------- 1. Python parse-time errors */
const SYNTAX = ['  File "/w/judge_syntax.py", line 1', '    print(', '         ^', "SyntaxError: '(' was never closed"].join('\n');
const INDENT = ['  File "/w/judge_indent.py", line 2', '    return 1', '    ^^^^^^', 'IndentationError: expected an indented block after function definition on line 1'].join('\n');
const EXPR = ['  File "/w/judge_expr.py", line 1', '    x = 1 +', '           ^', 'SyntaxError: invalid syntax'].join('\n');

describe('REVIEW5 #1: Python SyntaxError without a traceback header', () => {
  it('finds the exact review repro alone, with file, line and caret context', () => {
    const a = analyzeLines(SYNTAX);
    expect(a.primary).toBeDefined();
    expect(a.primary!.code).toBe('SyntaxError');
    expect(a.primary!.file).toBe('/w/judge_syntax.py');
    expect(a.primary!.line).toBe(1);
    expect(a.primary!.message).toBe("SyntaxError: '(' was never closed");
    expect(a.primary!.tier).toBe(3);
    // block covers File line, source line, caret and error
    expect(a.primary!.start).toBe(0);
    expect(a.primary!.end).toBe(3);
    expect(a.primary!.fix.join(' ')).toContain('print(');
  });
  it('wins over the exit-code wrapper inside a failed Actions step', () => {
    const a = analyzeLines(`Run python judge_syntax.py\n${SYNTAX}\n##[error]Process completed with exit code 1.`);
    expect(a.primary!.code).toBe('SyntaxError');
    expect(a.primary!.file).toBe('/w/judge_syntax.py');
  });
  it('works with ##[group] headers and gh job/step prefixes', () => {
    const grouped = analyzeLines(`##[group]Run python judge_syntax.py\npython judge_syntax.py\n##[endgroup]\n${SYNTAX}\n##[error]Process completed with exit code 1.`);
    expect(grouped.primary!.code).toBe('SyntaxError');
    const gh = analyzeLines(SYNTAX.split('\n').map((l) => `lint\tRun python\t${l}`).join('\n') + '\nlint\tRun python\t##[error]Process completed with exit code 1.');
    expect(gh.primary!.code).toBe('SyntaxError');
    expect(gh.primary!.file).toBe('/w/judge_syntax.py');
  });
  it('handles IndentationError with a multi-caret line', () => {
    const a = analyzeLines(INDENT);
    expect(a.primary!.code).toBe('IndentationError');
    expect(a.primary!.file).toBe('/w/judge_indent.py');
    expect(a.primary!.line).toBe(2);
    expect(a.primary!.fix.join(' ')).toContain('return 1');
  });
  it('handles "invalid syntax" and keeps the source location in Markdown and the AI brief', () => {
    const a = analyzeLines(EXPR);
    expect(a.primary!.code).toBe('SyntaxError');
    const md = toMarkdown(a, a.primary!, EXPR);
    expect(md).toContain('judge_expr.py');
    expect(md).toContain('SyntaxError: invalid syntax');
    const brief = toAgentBrief(a, a.primary!, EXPR).text;
    expect(brief).toContain('judge_expr.py');
    expect(brief).toContain('x = 1 +');
  });
  it('renders a card instead of "could not find an error"', () => {
    const a = analyzeLines(SYNTAX);
    const { host } = render(a, a.primary);
    expect(host.textContent).not.toContain('could not find an error');
    expect(host.textContent).toContain("SyntaxError: '(' was never closed");
  });
  it('does not double-report a SyntaxError that is inside a real traceback', () => {
    const tb = ['Traceback (most recent call last):', '  File "/w/main.py", line 1, in <module>', '    import broken', '  File "/w/broken.py", line 3', '    def x(', '         ^', "SyntaxError: '(' was never closed"].join('\n');
    const a = analyzeLines(tb);
    expect(a.findings.filter((x) => x.code === 'SyntaxError')).toHaveLength(1);
    expect(a.primary!.code).toBe('SyntaxError');
  });
  it('ignores a bare "SyntaxError:" line with no File location', () => {
    const a = analyzeLines('SyntaxError: something a test printed');
    expect(a.findings.some((x) => x.parser === 'python' && x.code === 'SyntaxError' && x.title.startsWith('Python could not parse'))).toBe(false);
  });
});

/* ---------------------------------------------------------------- 2. same parser + code in two jobs */
const TWO_TS = tab([
  ['linux', 'typecheck', 'Run npm run typecheck'],
  ['linux', 'typecheck', 'src/linux.ts(1,1): error TS2322: linux mismatch'],
  ['linux', 'typecheck', '##[error]Process completed with exit code 1.'],
  ['windows', 'typecheck', 'Run npm run typecheck'],
  ['windows', 'typecheck', 'src/windows.ts(2,1): error TS2322: windows mismatch'],
  ['windows', 'typecheck', '##[error]Process completed with exit code 2.'],
]);

describe('REVIEW5 #2: two failing TypeScript jobs stay separately selectable', () => {
  it('keeps one ranked finding per job (exact review repro)', () => {
    const a = analyzeLines(TWO_TS);
    const ts = a.ranked.filter((x) => x.parser === 'tsc');
    expect(ts).toHaveLength(2);
    expect(ts.map((x) => a.lines[x.root].job)).toEqual(['linux', 'windows']);
    expect(ts.map((x) => x.file)).toEqual(['src/linux.ts', 'src/windows.ts']);
    expect(ts.every((x) => !x.more)).toBe(true);
  });
  it('renders an alternate control for the second job, and selecting it exports Windows evidence', () => {
    const a = analyzeLines(TWO_TS);
    const { host, select } = render(a, a.primary);
    const alts = nodes(host).filter((n) => n.attrs.class === 'more-item');
    expect(alts).toHaveLength(1);
    alts[0].click();
    expect(select).toHaveBeenCalledTimes(1);
    const chosen = select.mock.calls[0][0] as Finding;
    expect(chosen.file).toBe('src/windows.ts');
    const md = toMarkdown(a, chosen, TWO_TS);
    expect(md).toContain('windows mismatch');
    expect(md).toContain('windows');
    const brief = toAgentBrief(a, chosen, TWO_TS).text;
    expect(brief).toContain('src/windows.ts');
    expect(brief).toContain('exit code 2');
    // the selected card shows the Windows job in the legend
    const card = render(a, chosen).host;
    expect(nodes(card).find((n) => n.attrs.class === 'map-legend')!.textContent).toContain('windows');
  });
  it('variant: three matrix jobs with the same code each get a finding', () => {
    const rows: string[][] = [];
    for (const os of ['ubuntu', 'macos', 'windows']) rows.push([os, 'tsc', 'Run npx tsc'], [os, 'tsc', `src/${os}.ts(3,4): error TS2345: ${os} arg`], [os, 'tsc', '##[error]Process completed with exit code 2.']);
    const a = analyzeLines(tab(rows));
    expect(a.ranked.filter((x) => x.parser === 'tsc').map((x) => a.lines[x.root].job)).toEqual(['ubuntu', 'macos', 'windows']);
  });
  it('still groups repeated diagnostics within ONE job/step', () => {
    const a = analyzeLines(tab([
      ['linux', 'typecheck', 'Run npm run typecheck'],
      ['linux', 'typecheck', 'src/a.ts(1,1): error TS2322: one'],
      ['linux', 'typecheck', 'src/b.ts(2,1): error TS2322: two'],
      ['linux', 'typecheck', '##[error]Process completed with exit code 1.'],
    ]));
    const ts = a.ranked.filter((x) => x.parser === 'tsc');
    expect(ts).toHaveLength(1);
    expect(ts[0].more).toBe(1);
  });
});

/* ---------------------------------------------------------------- 3. headerless two-job logs */
const HEADERLESS = tab([
  ['first', 'UNKNOWN STEP', 'a.ts(1,1): error TS2322: first mismatch'],
  ['first', 'UNKNOWN STEP', '##[error]Process completed with exit code 1.'],
  ['second', 'UNKNOWN STEP', 'FAILED tests/test_pay.py::test_pay - AssertionError: expected 42'],
  ['second', 'UNKNOWN STEP', '##[error]Process completed with exit code 2.'],
]);

describe('REVIEW5 #3: a missing step header does not drop the second failed job', () => {
  it('creates one region per job (exact review repro)', () => {
    const a = analyzeLines(HEADERLESS);
    expect(a.regions.map((r) => [r.start, r.end, r.job])).toEqual([[0, 1, 'first'], [2, 3, 'second']]);
  });
  it('does not present an error line as the step name', () => {
    const a = analyzeLines(HEADERLESS);
    for (const r of a.regions) {
      expect(r.title).not.toContain('TS2322');
      expect(r.title).not.toContain('FAILED');
      expect(r.title).toMatch(/unknown/);
    }
  });
  it('keeps both diagnostics; pytest is selectable', () => {
    const a = analyzeLines(HEADERLESS);
    expect(a.primary!.parser).toBe('tsc');
    expect(a.ranked.map((x) => x.parser)).toContain('pytest');
    const { host, select } = render(a, a.primary);
    const alts = nodes(host).filter((n) => n.attrs.class === 'more-item');
    expect(alts.length).toBeGreaterThanOrEqual(1);
    alts.find((n) => n.textContent.includes('test_pay') || n.textContent.toLowerCase().includes('test'))!.click();
    expect((select.mock.calls[0][0] as Finding).parser).toBe('pytest');
  });
  it('variant: first job headed, second headerless', () => {
    const a = analyzeLines(tab([
      ['first', 'tsc', '##[group]Run npx tsc'],
      ['first', 'tsc', 'npx tsc'],
      ['first', 'tsc', '##[endgroup]'],
      ['first', 'tsc', 'a.ts(1,1): error TS2322: first mismatch'],
      ['first', 'tsc', '##[error]Process completed with exit code 1.'],
      ['second', 'UNKNOWN STEP', 'FAILED tests/test_pay.py::test_pay - AssertionError: expected 42'],
      ['second', 'UNKNOWN STEP', '##[error]Process completed with exit code 2.'],
    ]));
    expect(a.regions).toHaveLength(2);
    expect(a.regions[0].title).toBe('npx tsc');
    expect(a.regions[1].job).toBe('second');
    expect(a.ranked.map((x) => x.parser)).toEqual(expect.arrayContaining(['tsc', 'pytest']));
  });
  it('variant: plain (non-gh) headerless log still yields a single region from line 0', () => {
    const a = analyzeLines('a.ts(1,1): error TS2322: x\n##[error]Process completed with exit code 1.');
    expect(a.regions).toHaveLength(1);
    expect(a.regions[0].start).toBe(0);
    expect(a.primary!.parser).toBe('tsc');
  });
});

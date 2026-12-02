// Fictional test values: words are split so secret scanners do not flag these fixtures.
const PW = 'PASS' + 'WORD';
const PK = 'PRIVATE' + ' KEY';
const TK = 'TOK' + 'EN';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeLines } from '../src/core/analyze';
import { renderResult } from '../src/ui/result';

// Minimal DOM surface: exercise the actual renderer and its copy/select handlers, not layout.
class El {
  children: (El | string)[] = [];
  attrs: Record<string, string> = {};
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  hidden = false;
  listeners: Record<string, (() => void)[]> = {};
  append(...kids: (El | string)[]) { this.children.push(...kids); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(k: string, fn: () => void) { (this.listeners[k] ??= []).push(fn); }
  get firstChild() { return this.children[0]; }
  removeChild(c: El | string) { this.children = this.children.filter((x) => x !== c); }
  get textContent(): string { return this.children.map((c) => typeof c === 'string' ? c : c.textContent).join(''); }
  set textContent(t: string) { this.children = [t]; }
  click() { for (const fn of this.listeners.click ?? []) fn(); }
}
const nodes = (e: El): El[] => [e, ...e.children.flatMap((c) => typeof c === 'string' ? [] : nodes(c))];
const setup = (raw: string, choose?: string) => {
  vi.stubGlobal('document', { createElement: () => new El() });
  const a = analyzeLines(raw); const f = choose ? a.ranked.find((x) => x.parser === choose)! : a.primary!;
  const host = new El();
  renderResult(host as unknown as HTMLElement, a, f, { jump: vi.fn(), select: vi.fn() });
  return { a, f, host };
};
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('rendered selected evidence and sharing', () => {
  it('shows the actual selected key line and distant frame in the card', () => {
    const { host } = setup(['Traceback (most recent call last):', '  File "/w/app.py", line 7, in start',
      ...Array.from({ length: 40 }, () => '  File "/venv/site-packages/tool.py", line 1, in call'), 'ValueError: invalid customer payload'].join('\n'));
    const excerpt = nodes(host).find((n) => n.attrs.class === 'snippet')!;
    expect(excerpt.textContent).toContain('ValueError: invalid customer payload');
    expect(excerpt.textContent).toContain('File "/w/app.py", line 7');
    expect(nodes(excerpt).find((n) => n.attrs.class === 'ln root')?.textContent).toContain('43ValueError: invalid customer payload');
  });
  it('uses the selected job in the card legend', () => {
    const { host } = setup([
      'first\tstep\tRun npm run typecheck', 'first\tstep\ta.ts(1,1): error TS2322: mismatch', 'first\tstep\t##[error]Process completed with exit code 1.',
      'second\tstep\tRun pytest', 'second\tstep\tFAILED tests/test_pay.py::test_pay - AssertionError: expected 42', 'second\tstep\t##[error]Process completed with exit code 2.',
    ].join('\n'), 'pytest');
    const legend = nodes(host).find((n) => n.attrs.class === 'map-legend')!;
    expect(legend.textContent).toContain('second');
    expect(legend.textContent).toContain('pytest');
    expect(legend.textContent).not.toContain('typecheck');
  });
  it('copies exactly the masked preview while the original card stays local', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { host } = setup(`${PW}="fictional secret phrase"\na.ts(1,1): error TS2322: mismatch`);
    const preview = nodes(host).find((n) => n.attrs.class === 'brief')!.textContent;
    expect(preview).not.toContain('fictional secret phrase');
    expect(preview).toContain('[REDACTED]');
    const original = nodes(host).find((n) => n.attrs.class === 'snippet')!.textContent;
    expect(original).toContain('fictional secret phrase');
    nodes(host).find((n) => n.textContent === 'Copy AI-ready brief')!.click();
    expect(writeText).toHaveBeenCalledWith(preview);
  });
  it('reports when a brief is larger than a tiny input', () => {
    const { host } = setup('a.ts(1,1): error TS2322: mismatch');
    expect(nodes(host).find((n) => n.attrs.id === 'ai-stats')?.textContent).toContain('more characters');
  });
  it('uses bounded no-match wording and describes Markdown masking', () => {
    const { host } = setup('a.ts(1,1): error TS2322: mismatch');
    expect(host.textContent).toContain('No supported patterns matched; review before sharing');
    expect(host.textContent).toContain('Both exports');
    expect(host.textContent).not.toContain('verified evidence');
    expect(nodes(host).find((n) => n.attrs.class === 'tag root')?.textContent).toBe('Specific diagnostic');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Exercise the actual application handlers without requiring a browser or a DOM dependency.
// Rendering is stubbed: these tests verify operation ownership, not layout or browser APIs.
class Element {
  value = '';
  hidden = true;
  disabled = false;
  textContent = '';
  className = '';
  dataset: Record<string, string> = {};
  classes = new Set<string>();
  classList = { add: (v: string) => this.classes.add(v), remove: (v: string) => this.classes.delete(v) };
  listeners: Record<string, ((e: any) => void)[]> = {};
  append(..._children: unknown[]) {}
  setAttribute(_name: string, _value: string) {}
  scrollIntoView() {}
  querySelector() { return null; }
  addEventListener(name: string, fn: (e: any) => void) { (this.listeners[name] ??= []).push(fn); }
  fire(name: string, props: Record<string, unknown> = {}) {
    for (const fn of this.listeners[name] ?? []) fn({ target: this, preventDefault() {}, ...props });
  }
}

const ui = vi.hoisted(() => ({ render: vi.fn(), mount: vi.fn() }));
vi.mock('../src/ui/result', () => ({ renderResult: ui.render }));
vi.mock('../src/ui/logview', () => ({ mountLogView: ui.mount }));
vi.mock('../src/ui/dom', () => ({
  clear: vi.fn(), fmt: String, h: () => ({ append() {} }),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const log = 'a.ts(1,1): error TS2322: current diagnostic';
let elements: Record<string, Element>;
let fetchMock: ReturnType<typeof vi.fn>;
const edit = (text: string) => { elements.input.value = text; elements.input.fire('input'); };
const analyze = () => elements.analyze.fire('click');
const settle = () => vi.advanceTimersByTimeAsync(30);
const url = () => { edit('https://github.com/o/r/actions/runs/7'); analyze(); };
const upload = (file: { size: number; text(): Promise<string>; name: string }) => elements.file.fire('change', { target: { files: [file] } });

beforeEach(async () => {
  vi.resetModules(); vi.useFakeTimers();
  elements = Object.fromEntries(['input', 'status', 'result', 'logview', 'analyze', 'token', 'clear', 'file', 'try', 'try-masking', 'chips', 'footer', 'card'].map((id) => [id, new Element()]));
  ui.render.mockReset().mockImplementation((host: Element) => { host.hidden = false; });
  ui.mount.mockReset();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('document', { getElementById: (id: string) => elements[id], querySelector: () => elements.card, querySelectorAll: () => [] });
  vi.stubGlobal('window', { addEventListener() {} });
  vi.stubGlobal('history', { replaceState() {} });
  vi.stubGlobal('location', { hash: '', search: '', pathname: '/' });
  await import('../src/main');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('current input owns asynchronous work', () => {
  it('synthetic sharing demo cancels a pending sample and stays reproducible on re-analysis', async () => {
    const sample = deferred<Response>(); fetchMock.mockReturnValueOnce(sample.promise);
    elements.try.fire('click'); elements['try-masking'].fire('click'); await settle();
    expect(elements.input.value).toContain('SYNTHETIC');
    expect(elements.input.value).toContain('PASSWORD=');
    expect(ui.render.mock.lastCall?.[1].primary.message).toContain('string');
    const text = elements.input.value;
    sample.resolve(new Response(log)); await settle();
    expect(elements.input.value).toBe(text);
    analyze(); await settle();
    expect(ui.render.mock.lastCall?.[1].primary.message).toContain('string');
  });
  it('an obsolete URL cannot enable Analyze during a newer URL request', async () => {
    const old = deferred<Response>(); const newer = deferred<Response>();
    fetchMock.mockReturnValueOnce(old.promise).mockReturnValueOnce(newer.promise);
    url(); url();
    old.resolve(new Response('{}', { status: 404 })); await settle();
    expect(elements.analyze.disabled).toBe(true);
    newer.resolve(new Response('{}', { status: 404 })); await settle();
    expect(elements.analyze.disabled).toBe(false);
  });
  it('typing and Clear beat a pending sample', async () => {
    for (const cancel of [() => edit('new edit'), () => elements.clear.fire('click')]) {
      const sample = deferred<Response>(); fetchMock.mockReturnValueOnce(sample.promise);
      elements.try.fire('click'); cancel();
      const expected = elements.input.value;
      sample.resolve(new Response(log)); await settle();
      expect(elements.input.value).toBe(expected);
    }
    expect(ui.render).not.toHaveBeenCalled();
  });
  it('empty-input analysis clears the previous verdict', async () => {
    edit(log); analyze(); await settle(); expect(elements.result.hidden).toBe(false);
    edit(''); analyze(); await settle();
    expect(elements.result.hidden).toBe(true);
    expect(elements.status.className).toBe('status err');
  });
  it('typing cancels a URL response and re-enables Analyze', async () => {
    const request = deferred<Response>(); fetchMock.mockReturnValue(request.promise);
    url(); expect(elements.analyze.disabled).toBe(true);
    edit(log); expect(elements.analyze.disabled).toBe(false);
    request.resolve(new Response('{}', { status: 404 })); await settle();
    expect(ui.render).not.toHaveBeenCalled();
    analyze(); await settle();
    expect(ui.render.mock.lastCall?.[1].primary.message).toBe('current diagnostic');
  });
  it('a pasted multiline log beats a pending URL', async () => {
    const request = deferred<Response>(); fetchMock.mockReturnValue(request.promise);
    url();
    elements.input.fire('paste', { clipboardData: { getData: () => log + '\n' } }); await settle();
    expect(elements.analyze.disabled).toBe(false);
    expect(ui.render).toHaveBeenCalledTimes(1);
    request.resolve(new Response('{}', { status: 404 })); await settle();
    expect(ui.render).toHaveBeenCalledTimes(1);
  });
  it('file upload beats a pending URL', async () => {
    const request = deferred<Response>(); fetchMock.mockReturnValue(request.promise);
    url(); upload({ name: 'new.log', size: log.length, text: async () => log }); await settle();
    expect(elements.analyze.disabled).toBe(false);
    expect(ui.render.mock.lastCall?.[1].primary.message).toBe('current diagnostic');
    request.resolve(new Response('{}', { status: 404 })); await settle();
    expect(ui.render).toHaveBeenCalledTimes(1);
  });
  it('a rejected oversized upload invalidates pending work and hides the previous result', async () => {
    edit(log); analyze(); await settle();
    const request = deferred<Response>(); fetchMock.mockReturnValue(request.promise);
    url();
    upload({ name: 'huge.log', size: 41 * 1024 * 1024, text: vi.fn() });
    expect(elements.analyze.disabled).toBe(false);
    expect(elements.result.hidden).toBe(true);
    request.resolve(new Response('{}', { status: 404 })); await settle();
    expect(elements.status.className).toBe('status err');
  });
  it('file read failures are reported and never become unhandled rejections', async () => {
    const read = deferred<string>();
    upload({ name: 'bad.log', size: 1, text: () => read.promise });
    read.reject(new Error('file unavailable')); await settle();
    expect(elements.status.className).toBe('status err');
    expect(elements.result.hidden).toBe(true);
    expect(elements.analyze.disabled).toBe(false);
  });
  it('Clear and typing win over a pending file read', async () => {
    for (const cancel of [() => elements.clear.fire('click'), () => edit('new edit')]) {
      const read = deferred<string>();
      upload({ name: 'old.log', size: 1, text: () => read.promise }); cancel();
      const expected = elements.input.value;
      read.resolve(log); await settle();
      expect(elements.input.value).toBe(expected);
    }
    expect(ui.render).not.toHaveBeenCalled();
  });
  it('an obsolete file rejection cannot replace a newer result with an error', async () => {
    const read = deferred<string>();
    upload({ name: 'old.log', size: 1, text: () => read.promise });
    edit(log); analyze(); await settle();
    read.reject(new Error('old failure')); await settle();
    expect(elements.result.hidden).toBe(false);
    expect(elements.status.hidden).toBe(true);
  });
  it('selecting an alternate after editing keeps the stale warning', async () => {
    edit(log + '\nERROR: /h/a.py Imports are incorrectly sorted and/or formatted.'); analyze(); await settle();
    const [, analysis, , hooks] = ui.render.mock.lastCall!;
    edit('changed input');
    hooks.select(analysis.ranked[1]);
    expect(elements.result.classes.has('stale')).toBe(true);
    expect(elements.result.dataset.stale).toBe('true');
  });
});

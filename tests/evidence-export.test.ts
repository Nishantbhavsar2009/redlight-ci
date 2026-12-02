// Fictional test values: words are split so secret scanners do not flag these fixtures.
const PW = 'PASS' + 'WORD';
const PK = 'PRIVATE' + ' KEY';
const TK = 'TOK' + 'EN';
import { describe, expect, it } from 'vitest';
import { analyzeLines } from '../src/core/analyze';
import { toAgentBrief } from '../src/core/aibrief';
import { toMarkdown } from '../src/report';
import { isLocationEvidence } from '../src/core/evidence';

export const deepTrace = (distant = false) => [
  'Traceback (most recent call last):',
  '  File "/w/app.py", line 7, in start',
  ...Array.from({ length: 40 }, (_, i) => `  File "${distant ? '/venv/lib/site-packages' : '/w'}/frame${i}.py", line ${i + 1}, in call`),
  'ValueError: invalid customer payload',
].join('\n');

const multiJob = [
  'first\tUNKNOWN STEP\tRun npm run typecheck',
  'first\tUNKNOWN STEP\ta.ts(1,1): error TS2322: first job type mismatch',
  'first\tUNKNOWN STEP\t##[error]Process completed with exit code 1.',
  'second\tUNKNOWN STEP\tRun pytest',
  'second\tUNKNOWN STEP\tFAILED tests/test_pay.py::test_pay - AssertionError: expected 42',
  'second\tUNKNOWN STEP\t##[error]Process completed with exit code 2.',
].join('\n');

const exportsFor = (raw: string, source?: string) => {
  const a = analyzeLines(raw); const f = a.primary!;
  return [toAgentBrief(a, f, source).text, toMarkdown(a, f, source)];
};

describe('selected evidence contract in both exports', () => {
  it('matches a source line rather than a column or filename substring', () => {
    const f = analyzeLines('foo.ts(1,1): error TS2322: mismatch').primary!;
    expect(isLocationEvidence('foo.ts:2:1', f)).toBe(false);
    expect(isLocationEvidence('notfoo.ts:1:1', f)).toBe(false);
    expect(isLocationEvidence('    at call (foo.ts:1:2)', f)).toBe(true);
  });
  it.each([false, true])('keeps the complete deep exception and chosen frame (distant=%s)', (distant) => {
    const a = analyzeLines(deepTrace(distant)); const f = a.primary!;
    for (const text of [toAgentBrief(a, f).text, toMarkdown(a, f)]) {
      expect(text).toContain(`${String(a.lines[f.root].n).padStart(5)} > ValueError: invalid customer payload`);
      expect(text).toContain(`File "${f.file}", line ${f.line}`);
      expect(text).toContain('normalized');
      expect(text).not.toContain('verbatim');
    }
  });
  it('retains the exact location frame, not a line-number prefix match', () => {
    const raw = ['Traceback (most recent call last):', '  File "/w/app.py", line 10, in wrong',
      '  File "/w/app.py", line 1, in selected',
      ...Array.from({ length: 40 }, () => '  File "/venv/site-packages/tool.py", line 2, in call'),
      'ValueError: invalid payload'].join('\n');
    for (const text of exportsFor(raw)) expect(text).toContain('File "/w/app.py", line 1, in selected');
  });
  it('does not substitute a similarly named file for the exact selected frame', () => {
    const raw = ['Traceback (most recent call last):', '  File "/w/app.py.old", line 1, in wrong',
      '  File "/w/app.py", line 1, in selected',
      ...Array.from({ length: 40 }, () => '  File "/venv/site-packages/tool.py", line 2, in call'),
      'ValueError: invalid payload'].join('\n');
    for (const text of exportsFor(raw)) expect(text).toContain('File "/w/app.py", line 1, in selected');
  });
  it('keeps location evidence complete even when it is inside the main window', () => {
    const path = '/w/' + 'nested/'.repeat(70) + 'app.py';
    const raw = ['Traceback (most recent call last):', `  File "${path}", line 7, in selected`, 'ValueError: invalid payload'].join('\n');
    for (const text of exportsFor(raw)) expect(text).toContain(`File "${path}", line 7, in selected`);
  });
  it('uses the selected second job, step, exit and evidence together', () => {
    const a = analyzeLines(multiJob); const f = a.ranked.find((x) => x.parser === 'pytest')!;
    expect(f).toBeDefined();
    for (const text of [toAgentBrief(a, f).text, toMarkdown(a, f)]) {
      expect(text).toContain('Job: second');
      expect(text).toContain('Failing step: pytest');
      expect(text).toContain('Exit code: 2');
      const evidence = text.split('```text')[1].split('```')[0];
      expect(evidence).toContain('expected 42');
      expect(evidence).not.toContain('first job');
      expect(evidence).not.toContain('npm run typecheck');
      expect(text).not.toContain('lower ranked');
    }
  });
  it('does not borrow an exit code for a finding outside failed regions', () => {
    const a = analyzeLines(multiJob);
    const f = { ...a.primary!, root: 0, start: 0, end: 0 };
    const isolated = { ...a, regions: [], lines: a.lines.map((l, i) => i === 0 ? { ...l, job: 'isolated' } : l) };
    expect(toAgentBrief(isolated, f).text).not.toContain('Exit code:');
  });
  it('includes separately cited engine evidence when the explanation uses it', () => {
    const a = analyzeLines([
      "npm WARN EBADENGINE package: 'modern-tool@1.0.0',",
      "npm WARN EBADENGINE required: { node: '>=20' },",
      "npm WARN EBADENGINE current: { node: 'v18.0.0', npm: '9.0.0' }",
      ...Array.from({ length: 60 }, () => 'ordinary build progress'),
      'SyntaxError: Unexpected token ?', '    at /w/src/x.js:3:1',
    ].join('\n'));
    expect(a.primary!.explain).toContain('>=20');
    for (const text of [toAgentBrief(a, a.primary!).text, toMarkdown(a, a.primary!)]) {
      expect(text).toContain("required: { node: '>=20' }");
      expect(text).toContain("current: { node: 'v18.0.0'");
      expect(text).toContain('Supplemental');
    }
  });
  it('does not infer requirements from an adjacent different job', () => {
    const a = analyzeLines([
      "other\tstep\tnpm WARN EBADENGINE required: { node: '>=24' },",
      "actual\tstep\tnpm WARN EBADENGINE current: { node: 'v18.0.0' }",
      'actual\tstep\tSyntaxError: Unexpected token ?', 'actual\tstep\t    at /w/src/x.js:3:1',
    ].join('\n'));
    expect(a.primary!.explain).not.toContain('>=24');
  });
  it('preserves a long key diagnostic while explicitly clipping context', () => {
    const diagnostic = 'a.ts(1,1): error TS2322: ' + 'long type '.repeat(60) + 'final diagnostic detail';
    for (const text of exportsFor('x'.repeat(500) + '\n' + diagnostic)) {
      expect(text).toContain(diagnostic);
      expect(text).toContain('[truncated]');
    }
  });
});

describe('pattern masking before excerpt construction', () => {
  const fakeGh = 'ghp_' + 'A'.repeat(36);
  it('never exposes token fragments created by clipping', () => {
    for (const text of exportsFor('x'.repeat(280) + ' ' + fakeGh + '\na.ts(1,1): error TS2322: mismatch')) {
      expect(text).not.toContain('ghp_');
      expect(text).toContain('[REDACTED');
      expect(text).toContain('mismatch');
    }
  });
  it.each([
    `${PW}="correct horse battery staple"`,
    `${PW.toLowerCase()}='correct horse battery staple'`,
    '"API_KEY": "ExampleFictionalValue123456"',
    `${PW.toLowerCase()}=ExampleFictionalPassword123`,
    "'token': 'ExampleFictionalValue123456'",
    `PaSs${"WoRd"}="tiny"`,
    `${PW.toLowerCase()}="has \\"escaped\\" quotes"`,
  ])('masks common assignment syntax: %s', (assignment) => {
    const value = assignment.split(/[=:]/).slice(1).join(':').trim();
    for (const text of exportsFor(assignment + '\na.ts(1,1): error TS2322: mismatch')) {
      expect(text).not.toContain(value);
      expect(text).toContain('[REDACTED]');
    }
  });
  it('masks multiline private keys even when their header is outside the excerpt', () => {
    const raw = [`-----BEGIN ${PK}-----`, ...Array.from({ length: 40 }, () => 'FICTIONALKEYBODY'),
      `-----END ${PK}-----`, 'a.ts(1,1): error TS2322: mismatch'].join('\n');
    for (const text of exportsFor(raw)) {
      expect(text).not.toContain('FICTIONALKEYBODY');
      expect(text).toContain('43 > a.ts');
    }
  });
  it('does not leak recognized token fragments from parser-clipped derived titles', () => {
    const raw = ['Traceback (most recent call last):', '  File "/w/app.py", line 1, in start',
      `ModuleNotFoundError: No module named '${'x'.repeat(65)} ${fakeGh}'`].join('\n');
    for (const text of exportsFor(raw)) {
      expect(text).not.toContain('ghp_');
      expect(text).toContain('[REDACTED');
    }
  });
  it('does not leak fragments from a shortened failing-step title or alternate finding', () => {
    const raw = [
      `##[group]Run ${'x'.repeat(145)} ${fakeGh}`, '##[endgroup]',
      'a.ts(1,1): error TS2322: mismatch',
      'Traceback (most recent call last):', '  File "/w/app.py", line 1, in start',
      `ModuleNotFoundError: No module named '${'x'.repeat(65)} ${fakeGh}'`,
      '##[error]Process completed with exit code 1.',
    ].join('\n');
    for (const text of exportsFor(raw)) expect(text).not.toContain('ghp_');
  });
  it('also masks derived notes and source metadata', () => {
    const a = analyzeLines('a.ts(1,1): error TS2322: mismatch');
    const f = { ...a.primary!, explain: `token ${fakeGh}`, title: `${PW}="fictional secret phrase"` };
    for (const text of [toAgentBrief(a, f, `https://user:${fakeGh}@example.test`).text, toMarkdown(a, f, `${PW.toLowerCase()}=${fakeGh}`)]) {
      expect(text).not.toContain(fakeGh);
      expect(text).not.toContain('fictional secret phrase');
    }
  });
  it('does not count whole-log matches outside the exported evidence', () => {
    const a = analyzeLines([`${PW}="fictional secret phrase"`, ...Array(60).fill('progress'), 'a.ts(1,1): error TS2322: mismatch'].join('\n'));
    expect(toAgentBrief(a, a.primary!).redactions).toBe(0);
  });
});

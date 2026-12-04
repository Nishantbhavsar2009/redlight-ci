import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeLines } from '../src/core/analyze';
import { normalize } from '../src/core/normalize';
import { toAgentBrief } from '../src/core/aibrief';
import { toMarkdown } from '../src/report';
import { renderResult } from '../src/ui/result';
import type { Analysis, Finding } from '../src/core/types';

// Logs from CI systems other than GitHub Actions. SYNTHETIC fixtures, hand-assembled from each system's
// documented console format (GitLab runner trace, Jenkins Pipeline console, CircleCI step output, Azure
// Pipelines task log). The tool output inside them (tsc, Jest, pytest) uses formats the parsers already know.

const ESC = '\x1b';
const TSC = "src/app.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.";

const GITLAB = [
  `${ESC}[0KRunning with gitlab-runner 17.2.0 (6428c282)${ESC}[0;m`,
  `${ESC}[0K  on blue-3.saas-linux-small-amd64 zxwgkjAP, system ID: s_d5d3abbdfb0b${ESC}[0;m`,
  `section_start:1733300000:prepare_executor\r${ESC}[0K${ESC}[0K${ESC}[36;1mPreparing the "docker+machine" executor${ESC}[0;m`,
  `${ESC}[0KUsing Docker executor with image node:22 ...${ESC}[0;m`,
  `section_end:1733300010:prepare_executor\r${ESC}[0K`,
  `section_start:1733300010:step_script\r${ESC}[0K${ESC}[0K${ESC}[36;1mExecuting "step_script" stage of the job script${ESC}[0;m`,
  `${ESC}[32;1m$ npm ci${ESC}[0;m`,
  'added 312 packages, and audited 313 packages in 9s',
  `${ESC}[32;1m$ npx tsc --noEmit${ESC}[0;m`,
  TSC,
  `section_end:1733300030:step_script\r${ESC}[0K`,
  `section_start:1733300030:cleanup_file_variables\r${ESC}[0K${ESC}[0K${ESC}[36;1mCleaning up project directory and file based variables${ESC}[0;m`,
  `section_end:1733300031:cleanup_file_variables\r${ESC}[0K`,
  `${ESC}[31;1mERROR: Job failed: exit code 2`,
  `${ESC}[0;m`,
].join('\n');

const JENKINS = [
  'Started by user admin',
  '[Pipeline] Start of Pipeline',
  '[Pipeline] node',
  'Running on Jenkins in /var/jenkins_home/workspace/demo',
  '[Pipeline] {',
  '[Pipeline] stage',
  '[Pipeline] { (Test)',
  '[Pipeline] sh',
  '[2026-12-04T10:00:01.123Z] + npm ci',
  '[2026-12-04T10:00:09.456Z] added 312 packages in 8s',
  '[Pipeline] sh',
  '[2026-12-04T10:00:10.001Z] + npm test',
  '[2026-12-04T10:00:12.002Z] FAIL src/sum.test.js',
  '[2026-12-04T10:00:12.003Z]   ● sum › adds numbers',
  '[2026-12-04T10:00:12.004Z] ',
  '[2026-12-04T10:00:12.005Z]     expect(received).toBe(expected) // Object.is equality',
  '[2026-12-04T10:00:12.006Z] ',
  '[2026-12-04T10:00:12.007Z]     Expected: 4',
  '[2026-12-04T10:00:12.008Z]     Received: 3',
  '[2026-12-04T10:00:12.009Z] ',
  '[2026-12-04T10:00:12.010Z]       3 | test(\'adds numbers\', () => {',
  '[2026-12-04T10:00:12.011Z]     > 4 |   expect(sum(1, 2)).toBe(4);',
  '[2026-12-04T10:00:12.012Z]         |                     ^',
  '[2026-12-04T10:00:12.013Z] ',
  '[2026-12-04T10:00:12.014Z]       at Object.toBe (src/sum.test.js:4:21)',
  '[Pipeline] }',
  '[Pipeline] // stage',
  '[Pipeline] }',
  '[Pipeline] // node',
  '[Pipeline] End of Pipeline',
  'ERROR: script returned exit code 1',
  'Finished: FAILURE',
].join('\n');

const CIRCLE = [
  '#!/bin/bash -eo pipefail',
  'pytest -q',
  '.F                                                                       [100%]',
  '=================================== FAILURES ===================================',
  '___________________________________ test_add ___________________________________',
  '',
  '    def test_add():',
  '>       assert add(1, 2) == 4',
  'E       assert 3 == 4',
  '',
  'tests/test_math.py:5: AssertionError',
  '=========================== short test summary info ============================',
  'FAILED tests/test_math.py::test_add - assert 3 == 4',
  '1 failed, 1 passed in 0.03s',
  '',
  'Exited with code exit status 1',
].join('\n');

const AZURE = [
  '2026-12-04T10:00:00.1234567Z ##[section]Starting: Install',
  '2026-12-04T10:00:05.1234567Z added 312 packages in 5s',
  '2026-12-04T10:00:05.2234567Z ##[section]Finishing: Install',
  '2026-12-04T10:00:05.3234567Z ##[section]Starting: Type check',
  '2026-12-04T10:00:05.4234567Z ========================== Starting Command Output ===========================',
  '2026-12-04T10:00:05.5234567Z [command]/usr/bin/bash /home/vsts/work/_temp/a1b2.sh',
  `2026-12-04T10:00:09.1234567Z ${TSC}`,
  "2026-12-04T10:00:09.2234567Z ##[error]Bash exited with code '2'.",
  '2026-12-04T10:00:09.3234567Z ##[section]Finishing: Type check',
].join('\n');

describe('GitLab CI job traces', () => {
  it('scopes to the failing `$ command`, finds the tsc diagnostic and reads the GitLab exit marker', () => {
    const a = analyzeLines(GITLAB);
    expect(a.ci).toBe('gitlab');
    expect(a.primary?.parser).toBe('tsc');
    expect(a.primary?.file).toBe('src/app.ts');
    expect(a.primary?.line).toBe(3);
    expect(a.exitCode).toBe(2);
    expect(a.regions).toHaveLength(1);
    expect(a.regions[0].title).toBe('npx tsc --noEmit');
  });
  it('strips GitLab section markers and the runner timestamp/stream prefix (FF_TIMESTAMPS)', () => {
    const ts = GITLAB.split('\n').map((l, i) => `2026-12-04T10:00:${String(i).padStart(2, '0')}.123456Z 00O ${l}`).join('\n');
    const lines = normalize(ts);
    expect(lines.find((l) => l.text.startsWith('src/app.ts'))?.text).toBe(TSC);
    expect(lines.some((l) => /section_(?:start|end):/.test(l.text))).toBe(false);
    const a = analyzeLines(ts);
    expect(a.primary?.parser).toBe('tsc');
    expect(a.exitCode).toBe(2);
  });
  it('gives the exit-code wrapper (not a step header) when the failing tool is unknown', () => {
    const a = analyzeLines(['Running with gitlab-runner 17.2.0', '$ ./deploy.sh', 'uploading bundle', 'ERROR: Job failed: exit code 3'].join('\n'));
    expect(a.primary?.parser).toBe('exit-code');
    expect(a.primary?.code).toBe('3');
    expect(a.primary?.title).toBe('The step exited with code 3');
  });
  it('treats a Kubernetes-executor "command terminated" marker as the exit code', () => {
    const a = analyzeLines(['Running with gitlab-runner 17.2.0', '$ npx tsc --noEmit', TSC, 'ERROR: Job failed: command terminated with exit code 2'].join('\n'));
    expect(a.exitCode).toBe(2);
    expect(a.primary?.parser).toBe('tsc');
  });
  it('picks a lead from tool output, never from the `$ command` echo line', () => {
    const a = analyzeLines(['Running with gitlab-runner 17.2.0', '$ ./check --fail-on-error', 'frobnicator: could not open widget cache', 'ERROR: Job failed: exit code 1'].join('\n'));
    expect(a.primary?.parser).toBe('lead');
    expect(a.primary?.message).toBe('frobnicator: could not open widget cache');
  });
});

describe('Jenkins Pipeline console output', () => {
  it('strips timestamper prefixes, scopes to the failing `+ command` and finds the Jest assertion', () => {
    const a = analyzeLines(JENKINS);
    expect(a.ci).toBe('jenkins');
    expect(a.primary?.parser).toBe('jest');
    expect(a.exitCode).toBe(1);
    expect(a.regions).toHaveLength(1);
    expect(a.regions[0].title).toBe('npm test');
    expect(a.lines.find((l) => l.text.startsWith('FAIL '))?.text).toBe('FAIL src/sum.test.js');
  });
  it('the Jenkins exit line becomes the wrapper when nothing else matched', () => {
    const a = analyzeLines(['[Pipeline] sh', '+ ./build.sh', 'building', 'ERROR: script returned exit code 4', 'Finished: FAILURE'].join('\n'));
    expect(a.primary?.parser).toBe('exit-code');
    expect(a.primary?.code).toBe('4');
  });
});

describe('CircleCI step output', () => {
  it('names the step after the command under the pipefail shebang and reads "exit status"', () => {
    const a = analyzeLines(CIRCLE);
    expect(a.ci).toBe('circleci');
    expect(a.primary?.parser).toBe('pytest');
    expect(a.exitCode).toBe(1);
    expect(a.regions[0]?.title).toBe('pytest -q');
  });
});

describe('Azure Pipelines task logs', () => {
  it('uses ##[section]Starting as the step and the "Bash exited with code" marker for the exit code', () => {
    const a = analyzeLines(AZURE);
    expect(a.ci).toBe('azure');
    expect(a.primary?.parser).toBe('tsc');
    expect(a.exitCode).toBe(2);
    expect(a.regions).toHaveLength(1);
    expect(a.regions[0].title).toBe('Type check');
    // the Bash exit line is a wrapper, not a separate "workflow reported an error" annotation
    expect(a.findings.some((x) => x.parser === 'annotation')).toBe(false);
  });
});

describe('exports and UI name the detected CI system', () => {
  it('brief and Markdown carry the failing step and exit code for a GitLab trace', () => {
    const a = analyzeLines(GITLAB);
    const brief = toAgentBrief(a, a.primary!).text;
    expect(brief).toContain('- CI system: GitLab CI');
    expect(brief).toContain('- Failing step: npx tsc --noEmit');
    expect(brief).toContain('- Exit code: 2');
    const md = toMarkdown(a, a.primary!);
    expect(md).toContain('Failing step: npx tsc --noEmit');
    expect(md).toContain('Exit code: 2');
  });
  it('GitHub Actions logs keep their existing brief (no CI-system line, so measured sizes are unchanged)', () => {
    const a = analyzeLines(`##[group]Run npx tsc\n${TSC}\n##[endgroup]\n##[error]Process completed with exit code 2.`);
    expect(a.ci).toBe('github');
    expect(toAgentBrief(a, a.primary!).text).not.toContain('CI system');
  });
  it('a `+ line` in a GitHub log is program output, not a Jenkins step header', () => {
    const a = analyzeLines(`##[group]Run ./diff.sh\n+ added line\n${TSC}\n##[error]Process completed with exit code 2.`);
    expect(a.ci).toBe('github');
    expect(a.regions[0].title).toBe('./diff.sh');
  });
  it('plain pasted tool output stays unlabelled', () => {
    expect(analyzeLines(TSC).ci).toBeUndefined();
  });
});

/* ---------------------------------------------------------------- renderer: minimal DOM, same approach as result.test.ts */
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
}
afterEach(() => { vi.unstubAllGlobals(); });
const render = (a: Analysis, f: Finding) => {
  vi.stubGlobal('document', { createElement: () => new El() });
  const host = new El();
  renderResult(host as unknown as HTMLElement, a, f, { jump: vi.fn(), select: vi.fn() });
  return host.textContent;
};

describe('result card', () => {
  it('shows which CI system was recognised for a non-GitHub log', () => {
    const a = analyzeLines(JENKINS);
    expect(render(a, a.primary!)).toContain('Jenkins log');
  });
  it('adds nothing for GitHub Actions logs', () => {
    const a = analyzeLines(`##[group]Run npx tsc\n${TSC}\n##[endgroup]\n##[error]Process completed with exit code 2.`);
    expect(render(a, a.primary!)).not.toMatch(/GitHub Actions log|log format/);
  });
});

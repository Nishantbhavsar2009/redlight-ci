import { describe, expect, it } from 'vitest';
import { analyzeLines } from '../src/core/analyze';
import { normalize } from '../src/core/normalize';
import { redactSecrets } from '../src/core/secrets';
import { toAgentBrief } from '../src/core/aibrief';
import { toMarkdown } from '../src/report';

// Code-review hardening for branch ecc-pass-4dec: pathological single lines, CI-detection conflicts and
// credential forms in step commands. All credential-like values are FICTIONAL and assembled from pieces.

const timeIt = (fn: () => void) => { const t = performance.now(); fn(); return performance.now() - t; };
const full = (text: string) => {
  const a = analyzeLines(text);
  if (a.primary) { toAgentBrief(a, a.primary); toMarkdown(a, a.primary); }
  return a;
};

describe('pathological single lines cannot hang the tab', () => {
  const MB2 = 2 * 1024 * 1024;
  for (const [name, line] of [
    ['spaces', ' '.repeat(MB2)], ['A', 'A'.repeat(MB2)], ['x-space', 'x '.repeat(MB2 / 2)], ['a.', 'a.'.repeat(MB2 / 2)],
    ['a/', 'a/'.repeat(MB2 / 2)], ['TOKEN', 'TOKEN'.repeat(MB2 / 5)], ['go lint', 'a.go:1:2: x (' + ' '.repeat(MB2)],
  ] as const) {
    it(`a 2 MB line of ${name} analyses and exports in under 1 s`, () => {
      // with an exit marker so every parser and the export path run
      expect(timeIt(() => full(`${line}\n##[error]Process completed with exit code 1.`))).toBeLessThan(1000);
    });
  }
  it('20k-character adversarial lines stay fast in every parser (no quadratic regex)', () => {
    for (const s of [' '.repeat(20000), '\t'.repeat(20000), 'x '.repeat(10000), 'a/'.repeat(10000), 'a.'.repeat(10000), 'TOKEN'.repeat(4000)]) {
      expect(timeIt(() => full(s))).toBeLessThan(60);
    }
  });
  it('a long line is analysed through its head and tail with an explicit omission marker', () => {
    const long = 'src/app.ts(3,7): error TS2322: head ' + 'x'.repeat(10000) + ' tail end';
    const [l] = normalize(long);
    expect(l.text.length).toBeLessThan(4200);
    expect(l.text.startsWith('src/app.ts(3,7): error TS2322: head')).toBe(true);
    expect(l.text.endsWith('tail end')).toBe(true);
    expect(l.text).toMatch(/characters not analysed/);
    expect(l.raw).toBe(long); // the log viewer keeps the original line
    expect(analyzeLines(long).primary?.parser).toBe('tsc');
  });
  it('a supported secret straddling the cut is masked before the line is shortened', () => {
    const tok = 'gh' + 'p_' + 'FICTIONALfictionalFICTIONALfictional0123456789';
    const line = 'x'.repeat(1990) + ' ' + tok + ' ' + 'y'.repeat(9000);
    const [l] = normalize(line);
    expect(l.text).not.toContain(tok.slice(0, 12));
  });
  it('short lines are untouched', () => {
    expect(normalize('a'.repeat(3000))[0].text).toBe('a'.repeat(3000));
  });
});

describe('OOM / exit 137 detection is unchanged by the regex rewrite', () => {
  const oom = (text: string) => analyzeLines(text).findings.some((x) => x.code === '137');
  it('detects the usual forms', () => {
    expect(oom('Killed')).toBe(true);
    expect(oom('make: *** [all] Killed')).toBe(true);
    expect(oom('##[error]Process completed with exit code 137.')).toBe(true);
    expect(oom('Error: command exited with exit code 137')).toBe(true);
  });
  it('keeps the pre-rewrite limits (pinned so the rewrite is behaviour-neutral)', () => {
    // "Killed" must end the line, and a trailing "." after 137 only matches via the exit-code wrapper
    expect(oom('/bin/sh: line 1:  1234 Killed                  node build.js')).toBe(false);
    expect(oom('error Command failed with exit code 137.  ')).toBe(false);
  });
  it('ignores look-alikes', () => {
    expect(oom('OOMKilled: false')).toBe(false);
    expect(oom('Killed 3 stale workers, continuing')).toBe(false);
    expect(oom('##[error]Process completed with exit code 1.')).toBe(false);
  });
});

describe('CI detection: GitHub signals beat weak markers from other systems', () => {
  const TSC = "src/app.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.";
  it('##[group]Run + Process completed is GitHub even with an echoed ##[section] line', () => {
    const a = analyzeLines(['##[group]Run ./ci.sh', '##[endgroup]', '##[section]Starting: x', TSC, '##[error]Process completed with exit code 1.'].join('\n'));
    expect(a.ci).toBe('github');
    expect(a.regions[0].title).toBe('./ci.sh');
  });
  it('a GitHub web-viewer copy that prints `[Pipeline]` text stays GitHub; `+ cmd` is output, not a step', () => {
    const a = analyzeLines(['Run npm test', '[Pipeline] echo hi', '+ npm test', TSC, 'Error: Process completed with exit code 1.'].join('\n'));
    expect(a.ci).toBe('github');
    expect(a.regions[0].title).toBe('npm test');
    expect(a.lines.some((l) => l.stepTitle !== undefined)).toBe(false);
  });
  it('a gh --log-failed paste (job prefixes) is GitHub even if a job echoes "Running with gitlab-runner"', () => {
    const a = analyzeLines(['build\tstep\tRunning with gitlab-runner 17', `build\tstep\t${TSC}`, 'build\tstep\t##[error]Process completed with exit code 2.'].join('\n'));
    expect(a.ci).toBe('github');
  });
  it('without GitHub signals, the system with the most markers wins', () => {
    // a Jenkins console whose build output mentions a GitLab runner once
    const a = analyzeLines(['Started by user admin', '[Pipeline] node', '[Pipeline] sh', '+ ./build.sh', 'Running with gitlab-runner 17 (mirror check)', 'ERROR: script returned exit code 1', 'Finished: FAILURE'].join('\n'));
    expect(a.ci).toBe('jenkins');
    expect(a.regions[0].title).toBe('./build.sh');
  });
});

describe('credentials in commands are masked in exports', () => {
  const pw = 'fict' + 'ional-' + 'pass' + '-42';
  it('curl -u / --user user:pass', () => {
    for (const cmd of [`curl -u demo:${pw} https://example.invalid`, `curl --user demo:${pw} https://example.invalid`, `curl --user=demo:${pw} https://example.invalid`, `curl -u "demo:${pw}" https://example.invalid`]) {
      const r = redactSecrets(cmd);
      expect(r.text).not.toContain(pw);
      expect(r.text).toContain('demo:[REDACTED]');
    }
  });
  it('leaves uid:gid and git -u alone', () => {
    expect(redactSecrets('docker run -u 1000:1000 node').count).toBe(0);
    expect(redactSecrets('git push -u origin main').count).toBe(0);
  });
  it('a Jenkins step `+ curl -u` and a URL with user:pass never reach the brief or Markdown', () => {
    const url = 'https://demo:' + pw + '@example.invalid/repo.git';
    const log = ['[Pipeline] sh', `+ curl -u demo:${pw} ${url}`, 'curl: (6) Could not resolve host: example.invalid', 'ERROR: script returned exit code 6'].join('\n');
    const a = analyzeLines(log);
    expect(a.regions[0].title).toContain('curl -u demo:'); // local view keeps the original
    for (const text of [toAgentBrief(a, a.primary!).text, toMarkdown(a, a.primary!)]) {
      expect(text).not.toContain(pw);
      expect(text).toContain('Failing step: curl -u demo:[REDACTED]');
    }
  });
});

import type { Finding, Parser } from '../types';
import { blank, clip, extend, f, sh, shortPath } from '../util';

/* Jest, Vitest and Playwright test failures. */

const FRAME = /(?:\(|\s)((?:[A-Za-z]:)?[^\s()]+?\.(?:[cm]?[jt]sx?|vue|svelte)):(\d+):(\d+)\)?\s*$/;
const VITEST_LOC = /^\s*❯\s+(?:\S+\s+)?((?:[A-Za-z]:)?[^\s()]+?\.(?:[cm]?[jt]sx?|vue|svelte)):(\d+):(\d+)/;

function explainTest(msg: string): { explain: string; fix: string[] } {
  if (/Exceeded timeout|Timeout waiting|timed? ?out|Test timed out/i.test(msg)) {
    return { explain: 'A test waited for something (an async call, an event, a browser log) that did not happen before the timeout. This is common on slow CI runners and for flaky tests.', fix: ['Re-run once to see whether it is flaky.', 'Raise the timeout for slow tests or make the awaited condition deterministic.', 'Check the log lines just before the failure for the real cause (crash, server not started).'] };
  }
  if (/Cannot find module|Failed to resolve import|Does the file exist/i.test(msg)) {
    return { explain: 'The test file imports something that cannot be resolved (missing dependency, wrong path or alias).', fix: ['Install the missing package or fix the import path.', 'Check moduleNameMapper / resolve.alias in the test config.'] };
  }
  if (/toMatchSnapshot|Snapshot .* mismatched|snapshot/i.test(msg)) {
    return { explain: 'The output no longer matches the stored snapshot.', fix: ['If the change is intended, update snapshots (`-u`) and review the diff.', 'If not, the code change broke the output.'] };
  }
  if (/expect\(|Expected|Received|AssertionError|toBe|toEqual|assert/i.test(msg)) {
    return { explain: 'An assertion failed: the value the code produced is not what the test expected. Compare "Expected" and "Received" in the output.', fix: ['Compare Expected vs Received below the failing line.', 'Decide whether the code or the test is wrong, then fix that one.', 'Run just this test locally to iterate quickly.'] };
  }
  return { explain: 'A test threw an error or failed. The first error line below the test name is the reason; the first stack frame in your code shows where.', fix: ['Run only this test locally.', 'Read the first error line and the first stack frame in your own code.'] };
}

const jest: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const m = /^\s{0,4}● (.+)$/.exec(l.text);
    if (!m || /^Console\b/.test(m[1])) continue;
    const name = m[1].trim();
    if (seen.has(name)) continue;
    const end = extend(lines, i, 40, (x) => !/^\s{0,4}● /.test(x.text) && !/^(Test Suites:|Tests:|Snapshots:|FAIL |PASS )/.test(x.text));
    // trim trailing blanks
    let e = end;
    while (e > i && blank(lines[e])) e--;
    seen.add(name);
    const body = lines.slice(i + 1, e + 1);
    const firstMsg = body.find((x) => !blank(x))?.text.trim() ?? '';
    const loc = body.map((x) => FRAME.exec(x.text)).find((x) => x && !/node_modules/.test(x[1]));
    const suiteFail = /^Test suite failed to run/.test(name);
    const msgBlob = body.slice(0, 12).map((x) => x.text).join(' ');
    const k = explainTest(msgBlob);
    // snapshot summary line `FAIL path` preceding?
    let file = loc ? shortPath(loc[1]) : undefined;
    for (let b = i - 1; b >= Math.max(0, i - 400) && !file; b--) {
      const ff = /^FAIL\s+(\S+)/.exec(lines[b].text);
      if (ff) file = ff[1];
    }
    out.push(f({
      parser: 'jest', tier: 3, category: 'test', title: suiteFail ? 'Jest test suite failed to run' : `Test failed: ${clip(name.replace(/\s+›\s+/g, ' › '), 120)}`,
      code: suiteFail ? 'SUITE_FAILED' : undefined, file, line: loc ? Number(loc[2]) : undefined, col: loc ? Number(loc[3]) : undefined,
      root: i, start: i, end: e, message: clip(firstMsg, 300),
      explain: suiteFail ? 'Jest could not even start this test file: usually a syntax/transform problem or an import that cannot be resolved.' : k.explain,
      fix: suiteFail ? ['Read the first line under the heading: it names the missing module or the unexpected token.', 'Check the Jest transform/moduleNameMapper config for that file type.'] : k.fix,
      commands: [file ? sh`npx jest --runInBand ${file.replace(/\\/g, '/')}` : 'npx jest --runInBand'],
    }));
  }
  return out;
};

const vitest: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const m = /^\s*FAIL\s+(.+)$/.exec(l.text);
    if (!m) continue;
    const head = m[1].trim();
    if (!/ > |\.(?:test|spec)\.[cm]?[jt]sx?/.test(head)) continue;
    // detail form: next non-blank line is an error line
    let nx = i + 1;
    while (nx < lines.length && blank(lines[nx])) nx++;
    const msgLine = lines[nx]?.text.trim() ?? '';
    if (!/^(?:[A-Z]\w*)?(?:Error|Exception)\b|^AssertionError|^expected |^Snapshot|^Test timed out|^Timeout/.test(msgLine)) continue;
    const key = head;
    if (seen.has(key)) continue;
    seen.add(key);
    let e = extend(lines, nx, 40, (x) => !/^\s*FAIL\s/.test(x.text) && !/^\s*⎯{5,}/.test(x.text) && !/^\s*Test Files\s/.test(x.text));
    while (e > i && blank(lines[e])) e--;
    const body = lines.slice(nx, e + 1);
    const loc = body.map((x) => VITEST_LOC.exec(x.text)).find((x) => x && !/node_modules/.test(x[1]));
    const parts = head.split(' > ');
    const file = parts[0].split(/\s+/).pop();
    const k = explainTest(msgLine + ' ' + body.slice(0, 6).map((x) => x.text).join(' '));
    out.push(f({
      parser: 'vitest', tier: 3, category: 'test', title: `Test failed: ${clip(parts.slice(1).join(' › ') || head, 120)}`,
      file: loc ? shortPath(loc[1]) : file, line: loc ? Number(loc[2]) : undefined, col: loc ? Number(loc[3]) : undefined,
      root: nx, start: i, end: e, message: clip(msgLine, 300), explain: k.explain, fix: k.fix, commands: [file ? sh`npx vitest run ${file.replace(/\\/g, '/')}` : 'npx vitest run'],
    }));
  }
  return out;
};

const playwright: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].echo) continue;
    const m = /^\s+(\d+)\) \[([\w -]+)\] › (.+?):(\d+):(\d+) › (.*)$/.exec(lines[i].text);
    if (!m) continue;
    let e = extend(lines, i, 30, (x) => !/^\s+\d+\) \[/.test(x.text) && !/^\s+\d+ (?:failed|passed|flaky)/.test(x.text));
    while (e > i && blank(lines[e])) e--;
    const msg = lines.slice(i + 1, e + 1).find((x) => /Error|expect\(|Timeout/.test(x.text))?.text.trim() ?? '';
    const k = explainTest(msg);
    out.push(f({ parser: 'playwright', tier: 3, category: 'test', title: `Playwright test failed: ${clip(m[6], 110)}`, file: m[3], line: Number(m[4]), col: Number(m[5]), root: i, start: i, end: e, message: clip(msg, 300), explain: 'An end-to-end browser test failed. ' + k.explain, fix: [...k.fix.slice(0, 2), 'Download the Playwright trace/screenshot artifact from the run for a visual replay.'], commands: [sh`npx playwright test --headed ${m[3]}`] }));
  }
  return out;
};

export const jsTestParsers: Record<string, Parser> = { jest, vitest, playwright };
export type { Finding };

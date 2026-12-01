import { describe, it, expect } from 'vitest';
import { analyzeLines } from '../src/core/analyze';

/**
 * Fixtures below are hand-assembled from the documented output format of each tool
 * (the real-run fixtures live in tests/seeds.test.ts). They are intentionally small.
 */
const run = (s: string) => analyzeLines(s.trim());
const wrap = (body: string, cmd = 'npm test') =>
  `##[group]Run ${cmd}\n${cmd}\n##[endgroup]\n${body}\n##[error]Process completed with exit code 1.\nPost job cleanup.\n`;

describe('npm', () => {
  it('ERESOLVE', () => {
    const a = run(wrap(`npm error code ERESOLVE
npm error ERESOLVE could not resolve
npm error
npm error While resolving: react-dom@18.2.0
npm error Found: react@19.0.0
npm error Could not resolve dependency:
npm error peer react@"^18.2.0" from react-dom@18.2.0
npm error A complete log of this run can be found in: /home/runner/.npm/_logs/x-debug-0.log`, 'npm ci'));
    expect(a.primary?.parser).toBe('npm');
    expect(a.primary?.code).toBe('ERESOLVE');
    expect(a.primary?.fix.join(' ')).toMatch(/legacy-peer-deps/);
  });
  it('E404 old style ERR!', () => {
    const a = run(wrap(`npm ERR! code E404
npm ERR! 404 Not Found - GET https://registry.npmjs.org/@acme%2fprivate - Not found
npm ERR! 404  '@acme/private@^1.0.0' is not in this registry.`, 'npm ci'));
    expect(a.primary?.code).toBe('E404');
    expect(a.primary?.message).toMatch(/404 Not Found/);
  });
  it('npm ci lock mismatch (EUSAGE)', () => {
    const a = run(wrap(`npm error code EUSAGE
npm error
npm error \`npm ci\` can only install packages when your package.json and package-lock.json are in sync. Please update your lock file with \`npm install\` before continuing.
npm error
npm error Missing: left-pad@1.3.0 from lock file`, 'npm ci'));
    expect(a.primary?.code).toBe('EUSAGE');
    expect(a.primary?.title).toMatch(/out of sync/);
  });
  it('missing script', () => {
    const a = run(wrap('npm error Missing script: "build"\nnpm error\nnpm error To see a list of scripts, run:\nnpm error   npm run', 'npm run build'));
    expect(a.primary?.code).toBe('MISSING_SCRIPT');
  });
  it('ELIFECYCLE is only a wrapper: real error wins', () => {
    const a = run(wrap(`src/a.ts(3,7): error TS2304: Cannot find name 'foo'.
npm error code ELIFECYCLE
npm error errno 2
npm error app@1.0.0 build: \`tsc\``, 'npm run build'));
    expect(a.primary?.parser).toBe('tsc');
  });
});

describe('typescript', () => {
  it('classic format with code and column', () => {
    const a = run("src/index.ts(10,5): error TS2307: Cannot find module './missing' or its corresponding type declarations.");
    expect(a.primary).toMatchObject({ parser: 'tsc', code: 'TS2307', file: 'src/index.ts', line: 10, col: 5 });
  });
  it('pretty format', () => {
    const a = run(`src/app.tsx:12:3 - error TS2339: Property 'foo' does not exist on type 'Props'.

12   props.foo();
     ~~~
Found 1 error in src/app.tsx:12`);
    expect(a.primary).toMatchObject({ code: 'TS2339', line: 12, col: 3 });
  });
});

describe('python', () => {
  it('traceback ModuleNotFoundError', () => {
    const a = run(wrap(`Traceback (most recent call last):
  File "/home/runner/work/app/app/main.py", line 3, in <module>
    import requests
ModuleNotFoundError: No module named 'requests'`, 'python main.py'));
    expect(a.primary).toMatchObject({ parser: 'python', code: 'ModuleNotFoundError', line: 3 });
    expect(a.primary?.title).toMatch(/requests/);
    expect(a.primary?.fix.join(' ')).toMatch(/requirements/);
  });
  it('pip no matching distribution', () => {
    const a = run(wrap(`ERROR: Could not find a version that satisfies the requirement numpy==9.9.9 (from versions: 1.0, 1.1)
ERROR: No matching distribution found for numpy==9.9.9`, 'pip install -r requirements.txt'));
    expect(a.primary).toMatchObject({ parser: 'pip', code: 'NO_VERSION' });
  });
  it('pytest FAILURES section picks first E line + location', () => {
    const a = run(`============================= FAILURES =============================
_______________________ test_add _______________________

    def test_add():
>       assert add(1, 2) == 4
E       assert 3 == 4
E        +  where 3 = add(1, 2)

tests/test_math.py:5: AssertionError
=========================== short test summary info ============================
FAILED tests/test_math.py::test_add - assert 3 == 4`);
    expect(a.primary).toMatchObject({ parser: 'pytest', file: 'tests/test_math.py', line: 5 });
    expect(a.lines[a.primary!.root].text).toContain('assert 3 == 4');
  });
  it('pytest collection error', () => {
    const a = run(`==================================== ERRORS ====================================
_____________ ERROR collecting tests/test_x.py _____________
ImportError while importing test module '/w/tests/test_x.py'.
E   ModuleNotFoundError: No module named 'yaml'
=========================== short test summary info ============================
ERROR tests/test_x.py`);
    // the import error inside the collection block is more actionable than the summary line
    expect(a.primary).toMatchObject({ parser: 'python', code: 'ModuleNotFoundError' });
    expect(a.primary?.title).toContain('yaml');
    expect(a.primary?.commands).toEqual(['pip install PyYAML']);
  });
  it('flake8 style lines', () => {
    const a = run(wrap('./pkg/mod.py:12:80: E501 line too long (101 > 79 characters)', 'flake8'));
    expect(a.primary).toMatchObject({ parser: 'ruff-flake8', code: 'E501', line: 12 });
  });
  it('isort', () => {
    const a = run(wrap('ERROR: /home/runner/work/x/x/a.py Imports are incorrectly sorted and/or formatted.', 'isort --check .'));
    expect(a.primary?.parser).toBe('isort');
  });
});

describe('js tests', () => {
  it('jest assertion with frame', () => {
    const a = run(wrap(`FAIL src/sum.test.js
  ● sum › adds numbers

    expect(received).toBe(expected) // Object.is equality

    Expected: 4
    Received: 3

      3 | test('adds numbers', () => {
    > 4 |   expect(sum(1, 2)).toBe(4);
        |                     ^

      at Object.<anonymous> (src/sum.test.js:4:21)

Tests:       1 failed, 1 total`, 'npx jest'));
    expect(a.primary).toMatchObject({ parser: 'jest', file: 'src/sum.test.js', line: 4 });
    expect(a.primary?.message).toMatch(/expect\(received\)/);
  });
  it('jest suite failed to run', () => {
    const a = run(wrap(`FAIL src/a.test.ts
  ● Test suite failed to run

    Cannot find module 'ts-jest' from 'jest.config.js'`, 'npx jest'));
    expect(a.primary?.code).toBe('SUITE_FAILED');
  });
  it('playwright', () => {
    const a = run(wrap(`  1) [chromium] › tests/login.spec.ts:8:5 › login works ──────

    Error: expect(locator).toBeVisible()

    Locator: getByText('Welcome')
    Expected: visible
    Timeout: 5000ms`, 'npx playwright test'));
    expect(a.primary).toMatchObject({ parser: 'playwright', file: 'tests/login.spec.ts', line: 8 });
  });
});

describe('docker', () => {
  it('buildkit step: inner npm error beats the docker wrapper', () => {
    const a = run(`#9 [4/6] RUN npm ci
#9 3.512 npm error code E404
#9 3.512 npm error 404 Not Found - GET https://registry.npmjs.org/nope - Not found
#9 ERROR: process "/bin/sh -c npm ci" did not complete successfully: exit code: 1
------
ERROR: failed to build: failed to solve: process "/bin/sh -c npm ci" did not complete successfully: exit code: 1
##[error]buildx failed with: ERROR: failed to build: failed to solve: process "/bin/sh -c npm ci" did not complete successfully: exit code: 1`);
    expect(a.primary?.parser).toBe('npm');
    expect(a.others.some((o) => o.parser === 'docker')).toBe(true);
  });
  it('base image not found', () => {
    const a = run('ERROR: failed to solve: node:99-alpine: failed to resolve source metadata for docker.io/library/node:99-alpine: docker.io/library/node:99-alpine: not found');
    expect(a.primary?.parser).toBe('docker');
    expect(a.primary?.code).toBe('BASE_IMAGE');
  });
  it('COPY file missing', () => {
    const a = run('ERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref abc::def: "/dist": not found');
    expect(a.primary?.code).toBe('COPY_NOT_FOUND');
  });
});

describe('go / rust / jvm', () => {
  it('go compile error', () => {
    const a = run(wrap('# example.com/app/cmd\ncmd/main.go:14:2: undefined: Foo', 'go build ./...'));
    expect(a.primary).toMatchObject({ parser: 'go-build', file: 'cmd/main.go', line: 14 });
  });
  it('go test failure', () => {
    const a = run(`=== RUN   TestAdd
    add_test.go:12: got 3, want 4
--- FAIL: TestAdd (0.00s)
FAIL
FAIL	example.com/app	0.004s`);
    expect(a.primary).toMatchObject({ parser: 'go-test' });
  });
  it('rustc error with code and location', () => {
    const a = run(`error[E0425]: cannot find value \`x\` in this scope
 --> src/main.rs:4:20
  |
4 |     println!("{}", x);
  |                    ^ not found in this scope

error: could not compile \`app\` (bin "app") due to 1 previous error`);
    expect(a.primary).toMatchObject({ parser: 'rustc', code: 'E0425', file: 'src/main.rs', line: 4, col: 20 });
  });
  it('cargo test panic', () => {
    const a = run(`running 1 test
test tests::adds ... FAILED

failures:

---- tests::adds stdout ----
thread 'tests::adds' panicked at src/lib.rs:9:9:
assertion \`left == right\` failed
  left: 3
 right: 4`);
    expect(a.primary).toMatchObject({ parser: 'cargo-test', file: 'src/lib.rs', line: 9 });
  });
  it('maven compile error', () => {
    const a = run('[ERROR] /home/runner/work/a/a/src/main/java/App.java:[12,9] cannot find symbol');
    expect(a.primary).toMatchObject({ parser: 'maven', line: 12 });
  });
});

describe('actions / infra / fallbacks', () => {
  it('command not found', () => {
    const a = run(wrap('/home/runner/work/_temp/x.sh: line 2: jq: command not found', 'jq .'));
    expect(a.primary).toMatchObject({ parser: 'shell', code: '127' });
  });
  it('disk full', () => {
    const a = run(wrap('write /tmp/x: No space left on device', 'docker build .'));
    expect(a.primary?.code).toBe('ENOSPC');
  });
  it('permissions', () => {
    const a = run(wrap('RequestError [HttpError]: Resource not accessible by integration', 'gh pr comment'));
    expect(a.primary?.code).toBe('PERMISSIONS');
  });
  it('unknown tool: falls back to the exit code wrapper honestly', () => {
    const a = run(wrap('doing a thing\nwhoops something custom', './weird.sh'));
    expect(a.primary?.parser).toBe('exit-code');
    expect(a.primary?.tier).toBe(1);
  });
  it('empty input does not crash', () => {
    const a = analyzeLines('');
    expect(a.primary).toBeUndefined();
    expect(a.lineCount).toBe(0);
  });
  it('lines inside echoed command blocks are ignored', () => {
    const a = run(`##[group]Run ./check.sh
echo "ERROR: Imports are incorrectly sorted and/or formatted." && npm ERR! code E404
##[endgroup]
all good`);
    expect(a.primary).toBeUndefined();
  });
  it('is fast on big logs', () => {
    const noise = Array.from({ length: 60000 }, (_, i) => `2026-11-30T17:00:00.0000000Z compiling module ${i}`).join('\n');
    const a = analyzeLines(noise + "\nsrc/a.ts(1,1): error TS2322: Type 'a' is not assignable to type 'b'.");
    expect(a.primary?.code).toBe('TS2322');
    expect(a.ms).toBeLessThan(2000);
  });
});

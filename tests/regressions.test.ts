import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { analyzeLines } from '../src/core/analyze';
import { createInputState, PREVIEW_CHARS } from '../src/inputState';
import { parseGithubUrl, fetchRun, fetchAnnotations } from '../src/github';
import { isSafeArg } from '../src/core/util';

const wrap = (body: string, cmd = 'run') => `##[group]Run ${cmd}\n${cmd}\n##[endgroup]\n${body}\n##[error]Process completed with exit code 1.\n`;
const allCommands = (log: string) => {
  const a = analyzeLines(log);
  return [...(a.ranked.length ? a.ranked : []), ...a.findings].flatMap((f) => f.commands ?? []);
};
const allText = (log: string) => analyzeLines(log).findings.flatMap((f) => [f.explain, ...f.fix, ...(f.commands ?? [])]).join('\n');

describe('MUST FIX 1: untrusted log text never becomes shell syntax', () => {
  const evil = ['$(printf REDLIGHT_PROBE)', '`id`', 'foo;printf${IFS}REDLIGHT_PROBE', 'a&&b', 'a|b', '-rf', '--registry=http://evil', 'x"y', 'a b', '../../etc/passwd', 'a>b'];
  for (const e of evil) {
    it(`node module ${JSON.stringify(e)}`, () => {
      const log = wrap(`Error: Cannot find module '${e}'\nRequire stack:\n- /w/x.js`, 'node x.js');
      expect(allCommands(log).join('\n')).not.toMatch(/REDLIGHT_PROBE|\$\(|`|;|&&|\||>|["']/);
      expect(allCommands(log).some((c) => c.startsWith('npm install'))).toBe(false);
      expect(allText(log)).not.toContain('REDLIGHT_PROBE');
    });
  }
  it('valid scoped package still gets a command', () => {
    const a = analyzeLines(wrap("Error: Cannot find module '@scope/pkg-name'", 'node x.js'));
    expect(a.primary?.commands).toContain('npm install @scope/pkg-name');
  });
  it('pip requirement with separators', () => {
    const log = wrap('ERROR: Could not find a version that satisfies the requirement foo;printf${IFS}REDLIGHT_PROBE (from versions: none)', 'pip install -r r.txt');
    expect(allCommands(log).join('\n')).not.toMatch(/REDLIGHT_PROBE|printf/);
    const ok = analyzeLines(wrap('ERROR: Could not find a version that satisfies the requirement requests==9.9 (from versions: none)', 'pip install'));
    expect(ok.primary?.commands).toContain('pip index versions requests');
  });
  it('pre-commit hook id, go test name, bazel target, pytest names, newline injection', () => {
    expect(allCommands(wrap('bad;hook.....................................................................Failed\n- hook id: bad;rm -rf ~\n- exit code: 1\nboom'))).toEqual([]);
    const go = analyzeLines('=== RUN   Test$(id)\n    x_test.go:3: got 1, want 2\n--- FAIL: Test$(id) (0.00s)\nFAIL');
    expect((go.primary?.commands ?? []).join('')).not.toContain('$(');
    expect(allCommands('FAIL: //pkg:t;id (Exit 1)').join('')).not.toContain(';');
    const py = analyzeLines('_______ test_a;id _______\n');
    expect(py.primary).toBeUndefined();
    expect(isSafeArg('a\nb')).toBe(false);
    expect(isSafeArg('pkg')).toBe(true);
    expect(isSafeArg('-x')).toBe(false);
  });
  it('whole seed corpus yields no command with shell metacharacters from log text', () => {
    for (const f of ['pytest-windows.log', 'terraform-staticcheck.log', 'rust-analyzer-cargo.log', 'berry-jest.log']) {
      const a = analyzeLines(readFileSync('public/samples/' + f, 'utf8'));
      for (const x of a.ranked) for (const c of x.commands ?? []) expect(c).not.toMatch(/[`;|]|\$\(/);
    }
  });
});

describe('MUST FIX 2: re-analysing keeps the full log', () => {
  it('only error after the preview limit survives', () => {
    const noise = Array.from({ length: 5000 }, (_, i) => `2026-11-30T17:00:00.0000000Z compiling module number ${i}`).join('\n');
    const full = noise + "\nsrc/a.ts(1,1): error TS2322: Type 'a' is not assignable to type 'b'.\n";
    expect(full.length).toBeGreaterThan(PREVIEW_CHARS);
    const st = createInputState();
    const shown = st.set(full);
    expect(shown.length).toBeLessThan(full.length);
    const first = analyzeLines(full);
    const again = analyzeLines(st.resolve(shown)); // what the main button does on an unchanged box
    expect(again.lineCount).toBe(first.lineCount);
    expect(again.primary?.code).toBe('TS2322');
    // the OLD behaviour (analysing the textarea preview) loses it:
    expect(analyzeLines(shown).primary?.code).toBeUndefined();
  });
  it('user edits win; reset forgets', () => {
    const st = createInputState();
    const shown = st.set('x'.repeat(PREVIEW_CHARS + 10));
    expect(st.resolve(shown + 'edit')).toBe(shown + 'edit');
    st.reset();
    expect(st.resolve(shown)).toBe(shown);
  });
  it('terraform sample: same result after re-analysis', () => {
    const text = readFileSync('public/samples/terraform-staticcheck.log', 'utf8');
    const st = createInputState();
    const shown = st.set(text);
    const a = analyzeLines(st.resolve(shown));
    expect(a.lineCount).toBe(1913);
    expect(a.primary?.parser).toBe('go-lint');
  });
});

describe('MUST FIX 3: wrappers and scoping', () => {
  it('pre-commit: nested ruff diagnostic wins and keeps its location', () => {
    const a = analyzeLines(`ruff.....................................................................Failed
- hook id: ruff
- exit code: 1

src/app.py:1:1: F401 \`os\` imported but unused
Found 1 error.`);
    expect(a.primary).toMatchObject({ parser: 'ruff-flake8', code: 'F401', file: 'src/app.py', line: 1, col: 1 });
    expect(a.primary?.message).toMatch(/imported but unused/);
  });
  it('pre-commit hook that modified files keeps its explanation', () => {
    const a = analyzeLines('ruff format..............................................................Failed\n- hook id: ruff-format\n- files were modified by this hook\n\n2 files reformatted, 45 files left unchanged');
    expect(a.primary?.parser).toBe('pre-commit');
    expect(a.primary?.title).toMatch(/changed files/);
  });
  it('same error code in an earlier PASSING step does not win (review example)', () => {
    const log = `##[group]Run ./test-parser.sh
./test-parser.sh
##[endgroup]
ERR_PNPM_OUTDATED_LOCKFILE Expected error fixture
##[group]Run pnpm install
pnpm install
##[endgroup]
ERR_PNPM_OUTDATED_LOCKFILE Cannot install with frozen-lockfile
##[error]Process completed with exit code 1.`;
    const a = analyzeLines(log);
    expect(a.primary?.parser).toBe('pnpm');
    expect(a.primary?.message).toContain('Cannot install with frozen-lockfile');
    expect(a.lines[a.primary!.root].n).toBe(8);
    const r = a.regions[0];
    expect(a.primary!.root).toBeGreaterThanOrEqual(r.start);
    expect(a.primary!.root).toBeLessThanOrEqual(r.end);
  });
  it('blocks never cross step boundaries', () => {
    const a = analyzeLines(`##[group]Run a
a
##[endgroup]
ERR_PNPM_NO_LOCKFILE boom
detail line
##[error]Process completed with exit code 1.
##[group]Run b
b
##[endgroup]
tail line`);
    expect(a.primary?.parser).toBe('pnpm');
    expect(a.primary!.end).toBeLessThanOrEqual(5);
  });
  it('alternates: ranked list lets UI show everything except the selected one', () => {
    const a = analyzeLines("a.ts(1,1): error TS2322: x\nERROR: /h/a.py Imports are incorrectly sorted and/or formatted.");
    expect(a.ranked.length).toBeGreaterThanOrEqual(2);
    expect(a.ranked[0]).toBe(a.primary);
  });
});

describe('SHOULD FIX parsers', () => {
  it('Go verbose: assertion printed before --- FAIL', () => {
    const a = analyzeLines('=== RUN   TestAdd\n    add_test.go:12: got 3, want 4\n--- FAIL: TestAdd (0.00s)\nFAIL\nFAIL\texample.com/app\t0.004s');
    expect(a.primary).toMatchObject({ parser: 'go-test', file: 'add_test.go', line: 12 });
    expect(a.primary?.message).toContain('got 3, want 4');
  });
  it('locationless TypeScript error', () => {
    const a = analyzeLines(wrap("error TS5083: Cannot read file './missing/tsconfig.json'.", 'npx tsc -p missing'));
    expect(a.primary).toMatchObject({ parser: 'tsc', code: 'TS5083' });
  });
});

describe('GitHub client: attempts, pagination, annotation errors', () => {
  afterEach(() => vi.unstubAllGlobals());
  const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  it('parses attempt', () => expect(parseGithubUrl('https://github.com/a/b/actions/runs/5/attempts/2/job/9')).toMatchObject({ runId: 5, attempt: 2, jobId: 9 }));
  it('requests the attempt endpoints and follows pages', async () => {
    const urls: string[] = [];
    const page = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'j' + i, conclusion: 'failure', html_url: 'https://github.com/x', steps: [] }));
    vi.stubGlobal('fetch', (u: string) => { urls.push(u); if (/runs\/5\/attempts\/2$/.test(u)) return json({ name: 'ci' }); if (/&page=1$/.test(u)) return json({ jobs: page(100) }); return json({ jobs: page(3) }); });
    const r = await fetchRun({ owner: 'a', repo: 'b', runId: 5, attempt: 2 });
    expect(r.jobs).toHaveLength(103);
    expect(r.truncated).toBe(false);
    expect(urls.some((u) => u.includes('/runs/5/attempts/2/jobs'))).toBe(true);
    expect(urls.some((u) => u.includes('filter=latest'))).toBe(false);
  });
  it('annotation failure is reported, not swallowed', async () => {
    vi.stubGlobal('fetch', () => json({ message: 'x' }, 500));
    const r = await fetchAnnotations({ owner: 'a', repo: 'b' }, 1);
    expect(r.items).toEqual([]);
    expect(r.error).toMatch(/GitHub API error 500/);
  });
});

describe('mock-judge gaps (Dec 1)', () => {
  it('log copied from the GitHub web viewer ("Run x" / "Error: Process completed")', () => {
    const a = analyzeLines("Run ./scripts/deploy.sh\nDeploying to staging...\nFATAL: widget-cli could not reach the frobnicator (code 7)\nError: Process completed with exit code 7.");
    expect(a.regions).toHaveLength(1);
    expect(a.exitCode).toBe(7);
    expect(a.primary).toMatchObject({ parser: 'lead', tier: 1 });
    expect(a.primary?.message).toContain('frobnicator');
  });
  it('lead is skipped when the step printed an explicit ##[error]', () => {
    const a = analyzeLines('##[group]Run x\nx\n##[endgroup]\nsomething failed here\n##[error]Widget check rejected the build');
    expect(a.primary?.parser).toBe('annotation');
  });
  it('lead never picks "0 errors" style summary lines', () => {
    const a = analyzeLines('Run thing\nFound 0 errors in 3 files\nError: Process completed with exit code 1.');
    expect(a.primary?.parser).toBe('exit-code');
  });
  it('pytest conftest import error without a traceback', () => {
    const a = analyzeLines("Run python -m pytest\nImportError while loading conftest '/home/runner/work/app/app/tests/conftest.py'.\ntests/conftest.py:3: in <module>\n    import requests\nE   ModuleNotFoundError: No module named 'requests'\nError: Process completed with exit code 4.");
    expect(a.primary).toMatchObject({ parser: 'python', file: 'tests/conftest.py', line: 3, commands: ['pip install requests'] });
  });
  it('import name maps to the PyPI name; unsafe names give no command', () => {
    expect(analyzeLines("ModuleNotFoundError: No module named 'cv2'").primary?.commands).toEqual(['pip install opencv-python']);
    expect(analyzeLines("ModuleNotFoundError: No module named '$(id)'").primary?.commands).toBeUndefined();
  });
  it('an unterminated ##[group] echo block does not hide the real error', () => {
    const a = analyzeLines('##[group]Run docker build -t app .\n#6 [3/5] COPY requirements.txt .\nERROR: failed to solve: failed to compute cache key: failed to calculate checksum of ref x: "/requirements.txt": not found\n##[error]Process completed with exit code 1.');
    expect(a.primary).toMatchObject({ parser: 'docker', code: 'COPY_NOT_FOUND' });
  });
  it('old Node.js from an EBADENGINE warning is surfaced on a syntax error', () => {
    const a = analyzeLines("Run npm ci\nnpm WARN EBADENGINE Unsupported engine {\nnpm WARN EBADENGINE   package: 'vite@6.0.0',\nnpm WARN EBADENGINE   required: { node: '^18.0.0' },\nnpm WARN EBADENGINE   current: { node: 'v16.20.2', npm: '8.19.4' }\nRun npm run build\nSyntaxError: Unexpected token '??='\n    at ESMLoader.moduleStrategy (node:internal/modules/esm/translators:119:18)\nError: Process completed with exit code 1.");
    expect(a.primary?.fix[0]).toContain('v16.20.2');
    expect(a.primary?.fix[0]).toContain('vite@6.0.0');
  });
});
describe('cloud auth', () => {
  it('AWS credentials missing is a config root cause', () => {
    const a = analyzeLines('##[group]Run aws-actions/configure-aws-credentials@v4\nwith:\n  aws-region: us-east-1\n##[endgroup]\n##[error]Credentials could not be loaded, please check your action inputs: Could not load credentials from any providers');
    expect(a.primary).toMatchObject({ parser: 'actions', code: 'CLOUD_AUTH', tier: 3 });
  });
});

describe('ROUND 2 MUST FIX 2: no parser erases a real diagnostic (review examples)', () => {
  it('Jest: same heading in a passing step does not suppress the failing step', () => {
    const a = analyzeLines(`##[group]Run ./parser-fixtures.sh
./parser-fixtures.sh
##[endgroup]
FAIL fixtures/example.test.js
  ● Test suite failed to run

    SyntaxError: simulated fixture

##[group]Run npm test
npm test
##[endgroup]
FAIL src/actual.test.js
  ● Test suite failed to run

    Cannot find module 'real-missing-package' from 'src/actual.test.js'

##[error]Process completed with exit code 1.`);
    expect(a.primary?.parser).toBe('jest');
    expect(a.primary?.message).toContain("Cannot find module 'real-missing-package'");
    expect(a.primary?.file).toBe('src/actual.test.js');
    const r = a.regions[0];
    expect(a.primary!.root).toBeGreaterThanOrEqual(r.start);
    expect(a.primary!.root).toBeLessThanOrEqual(r.end);
  });
  it('Vitest: repeated FAIL headings across steps', () => {
    const blk = (file: string) => ` FAIL  ${file} > x\nAssertionError: expected 1 to be 2\n ❯ ${file}:3:9\n`;
    const a = analyzeLines(`##[group]Run ./fixtures.sh\n./fixtures.sh\n##[endgroup]\n${blk('src/a.test.ts')}\n##[group]Run npx vitest run\nnpx vitest run\n##[endgroup]\n${blk('src/a.test.ts').replace('expected 1 to be 2', 'expected 3 to be 4')}\n##[error]Process completed with exit code 1.`);
    expect(a.primary?.parser).toBe('vitest');
    expect(a.primary?.message).toContain('expected 3 to be 4');
  });
  it('two different Jest suites with the same heading are both kept', () => {
    const a = analyzeLines(`FAIL src/one.test.js
  ● Test suite failed to run

    Cannot find module 'a' from 'src/one.test.js'

FAIL src/two.test.js
  ● Test suite failed to run

    Cannot find module 'b' from 'src/two.test.js'
`);
    const jest = a.findings.filter((x) => x.parser === 'jest');
    expect(jest.map((x) => x.file).sort()).toEqual(['src/one.test.js', 'src/two.test.js']);
    expect(a.ranked.filter((x) => x.parser === 'jest')).toHaveLength(2);
  });
  it('pip: generic subprocess wrapper never hides the concrete exception', () => {
    const a = analyzeLines(`error: subprocess-exited-with-error
Traceback (most recent call last):
  File "/work/setup.py", line 1, in <module>
    import build_dep
ModuleNotFoundError: No module named 'build_dep'
##[error]Process completed with exit code 1.`);
    expect(a.primary).toMatchObject({ parser: 'python', code: 'ModuleNotFoundError', file: '/work/setup.py', line: 1 });
    expect(a.primary?.explain).not.toMatch(/wheel|compil/i);
    const only = analyzeLines('error: subprocess-exited-with-error\n× Getting requirements to build wheel did not run successfully.');
    expect(only.primary?.tier).toBe(1);
    expect(only.primary?.explain).not.toMatch(/no pre-built wheel/i);
  });
  it('parser-independent: a duplicate heading in an earlier PASSING step loses for every family', () => {
    const cases: [string, string, string][] = [
      ['pnpm', 'ERR_PNPM_NO_LOCKFILE old fixture', 'ERR_PNPM_NO_LOCKFILE real failure'],
      ['tsc', "a.ts(1,1): error TS2322: fixture", "b.ts(2,2): error TS2322: real"],
      ['eslint', 'x.js\n  1:1  error  fixture  no-undef', 'y.js\n  2:2  error  real  no-undef'],
      ['mypy', 'a.py:1: error: fixture  [assignment]', 'b.py:2: error: real  [assignment]'],
      ['go-build', 'a.go:1:2: undefined: Fixture', 'b.go:3:4: undefined: Real'],
    ];
    for (const [parser, early, late] of cases) {
      const a = analyzeLines(`##[group]Run ./fixtures.sh\n./fixtures.sh\n##[endgroup]\n${early}\n##[group]Run build\nbuild\n##[endgroup]\n${late}\n##[error]Process completed with exit code 1.`);
      expect(a.primary?.parser, parser).toBe(parser);
      expect(a.primary?.message, parser).toMatch(/real|Real/);
    }
  });
  it('npm install suggestions require a registry package name', () => {
    expect(analyzeLines("Error: Cannot find module 'https://evil.example/x.tgz'").primary?.commands).toBeUndefined();
    expect(analyzeLines("Error: Cannot find module 'github:evil/pkg'").primary?.commands).toBeUndefined();
    expect(analyzeLines("Error: Cannot find module 'left-pad'").primary?.commands).toContain('npm install left-pad');
    for (const name of ['evil.tgz', 'evil.tar.gz', 'evil.tar']) {
      const a = analyzeLines(`Error: Cannot find module '${name}'`);
      expect(a.primary?.commands, name).toBeUndefined();
      expect(a.primary?.fix.join('\n'), name).not.toContain(`npm install ${name}`);
    }
  });
  it('Python import suggestions reject URLs, paths and version specs as import names', () => {
    for (const name of ['https://evil.example/x.whl', 'github:evil/pkg', 'local/package', 'requests==2', './local', 'bad module']) {
      const a = analyzeLines(`ModuleNotFoundError: No module named '${name}'`);
      expect(a.primary?.commands, name).toBeUndefined();
      expect(a.primary?.fix.join('\n'), name).not.toContain(name);
    }
    expect(analyzeLines("ModuleNotFoundError: No module named 'yaml.loader'").primary?.commands).toEqual(['pip install PyYAML']);
  });
});

describe('pytest summaries survive failed-step scoping', () => {
  it('a detailed fixture failure cannot suppress a different summary in the failed step', () => {
    const a = analyzeLines(`##[group]Run ./parser-fixtures.sh
./parser-fixtures.sh
##[endgroup]
================ FAILURES ================
________________ test_fixture ________________
> assert False
E AssertionError: simulated fixture
tests/test_fixture.py:4: AssertionError
##[group]Run pytest -q
pytest -q
##[endgroup]
FAILED tests/test_real.py::test_real - AssertionError: actual failure
##[error]Process completed with exit code 1.`);
    expect(a.primary).toMatchObject({ parser: 'pytest', file: 'tests/test_real.py', message: 'AssertionError: actual failure' });
    const r = a.regions[0];
    expect(a.primary!.root).toBeGreaterThanOrEqual(r.start);
    expect(a.primary!.root).toBeLessThanOrEqual(r.end);
  });
});

it('rustfmt preserves later diffs until after failed-step scoping', () => {
  const a = analyzeLines(`##[group]Run fixtures
fixtures
##[endgroup]
Diff in fixture.rs:1
-old
+new
##[group]Run cargo fmt --check
cargo fmt --check
##[endgroup]
Diff in src/main.rs:17
-old actual
+new actual
##[error]Process completed with exit code 1.`);
  expect(a.primary).toMatchObject({ parser: 'rustfmt', file: 'src/main.rs', line: 17 });
  expect(a.primary!.root).toBeGreaterThanOrEqual(a.regions[0].start);
  expect(a.primary!.root).toBeLessThanOrEqual(a.regions[0].end);
});

it('Maven associates each summary with its own step detail', () => {
  const a = analyzeLines(`##[group]Run fixtures
fixtures
##[endgroup]
[ERROR] com.example.FixtureTest.testThing:4 expected fixture
[ERROR] Tests run: 1, Failures: 1, Errors: 0
##[group]Run mvn test
mvn test
##[endgroup]
[ERROR] com.example.RealTest.testThing:9 expected actual
[ERROR] Tests run: 1, Failures: 1, Errors: 0
##[error]Process completed with exit code 1.`);
  expect(a.primary).toMatchObject({ parser: 'maven', code: 'SUREFIRE' });
  expect(a.primary!.message).toContain('expected actual');
  expect(a.primary!.message).not.toContain('fixture');
  expect(a.primary!.root).toBeGreaterThanOrEqual(a.regions[0].start);
  expect(a.primary!.root).toBeLessThanOrEqual(a.regions[0].end);
});

it('Maven never borrows detail across a GitHub web-view step boundary', () => {
  const a = analyzeLines(`Run fixtures
[ERROR] com.example.FixtureTest.testThing:4 expected fixture
Run mvn test
[ERROR] Tests run: 1, Failures: 1, Errors: 0
Error: Process completed with exit code 1.`);
  expect(a.primary).toMatchObject({ parser: 'maven', code: 'SUREFIRE', root: 3 });
  expect(a.primary!.message).not.toContain('fixture');
});

describe('GitHub pagination truncation is reported', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('flags truncation after the page budget', async () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'j', conclusion: 'success', html_url: 'https://github.com/x', steps: [] }));
    vi.stubGlobal('fetch', (u: string) => Promise.resolve(new Response(JSON.stringify(/runs\/5$/.test(u) ? { name: 'ci' } : { jobs: mk(100) }), { status: 200 })));
    const r = await fetchRun({ owner: 'a', repo: 'b', runId: 5 });
    expect(r.jobs.length).toBe(500);
    expect(r.truncated).toBe(true);
  });
});

describe('held-out findings (real logs from repos not used while developing)', () => {
  it('Rust: newer rustc prints a thread id in the panic line; passing "should panic ... ok" is not a lead', () => {
    const a = analyzeLines(`##[group]Run cargo test
cargo test
##[endgroup]
test lines::tests::line_step_advance_to_past_end - should panic ... ok
test regression::r2095 ... FAILED

failures:

---- regression::r2095 stdout ----
thread 'regression::r2095' (8152) panicked at tests/regression.rs:1398:5:
assertion \`left == right\` failed
  left: 1
 right: 2

failures:
    regression::r2095

test result: FAILED. 385 passed; 1 failed; 0 ignored
##[error]Process completed with exit code 101.`);
    expect(a.primary).toMatchObject({ parser: 'cargo-test', file: 'tests/regression.rs', line: 1398 });
    const lead = analyzeLines(wrap('test a::b - should panic ... ok\nsomething happened', './x.sh'));
    expect(lead.primary?.message ?? '').not.toContain('should panic');
  });
});

describe('ROUND 3 MUST FIX 1: engine hints only quote evidence the log states', () => {
  const warn = (req: string, cur: string, job = '') => [`npm WARN EBADENGINE Unsupported engine {`, `npm WARN EBADENGINE   package: 'old-tool@1.0.0',`, `npm WARN EBADENGINE   required: { node: '${req}' },`, `npm WARN EBADENGINE   current: { node: '${cur}', npm: '10.0.0' }`, `npm WARN EBADENGINE }`].map((l) => (job ? `${job}\tUNKNOWN STEP\t${l}` : l)).join('\n');
  const err = (job = '') => ["SyntaxError: Unexpected token '}'", '    at wrapSafe (node:internal/modules/cjs/loader:1281:20)', '    at /w/src/x.js:3:1'].map((l) => (job ? `${job}\tUNKNOWN STEP\t${l}` : l)).join('\n');
  const text = (a: ReturnType<typeof analyzeLines>) => [a.primary?.explain, ...(a.primary?.fix ?? [])].join('\n');

  it('valid case: runtime below the printed requirement still gets the (conditional) hint', () => {
    const a = analyzeLines(warn('>=18', 'v16.20.0') + '\n' + err());
    expect(a.primary?.parser).toBe('node');
    expect(a.primary?.title).toMatch(/SyntaxError/);
    expect(text(a)).toContain('>=18');
    expect(text(a)).toContain('v16.20.0');
    expect(text(a)).not.toMatch(/\b(20 or 22|newer version|old Node)/i);
  });
  it('printed requirement ^16 || ^18 with Node 22: never tells the user to upgrade or names unprinted versions', () => {
    const a = analyzeLines(warn('^16 || ^18', 'v22.0.0') + '\n' + err());
    expect(a.primary?.title).toMatch(/SyntaxError/);
    const t = text(a);
    expect(t).toContain('^16 || ^18');
    expect(t).toMatch(/may or may not be related|lead/);
    expect(t).not.toMatch(/upgrade|newer|old node/i);
    expect(t).not.toMatch(/Upgrade Node|20 or 22/);
  });
  it('satisfied requirement: no hint at all', () => {
    const a = analyzeLines(warn('>=18', 'v22.0.0') + '\n' + err());
    expect(text(a)).not.toContain('EBADENGINE');
    expect(text(a)).not.toContain('npm warned');
  });
  it("another job's warning is not attributed to this job", () => {
    const log = [warn('^16', 'v16.0.0', 'legacy'), err('modern')].join('\n');
    const a = analyzeLines(log);
    expect(a.primary?.title).toMatch(/SyntaxError/);
    expect(text(a)).not.toContain('npm warned');
    expect(text(a)).not.toContain('^16');
  });
  it('a warning printed AFTER the failure is ignored', () => {
    const a = analyzeLines(err() + '\n' + warn('>=18', 'v16.20.0'));
    expect(a.primary?.title).toMatch(/SyntaxError/);
    expect(text(a)).not.toContain('npm warned');
  });
  it('no printed requirement: no hint', () => {
    const a = analyzeLines("npm WARN EBADENGINE   current: { node: 'v16.20.0', npm: '8.0.0' }\n" + err());
    expect(text(a)).not.toContain('npm warned');
  });
});

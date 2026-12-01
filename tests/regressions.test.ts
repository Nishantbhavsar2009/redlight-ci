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
    expect(ok.primary?.commands).toContain('pip index versions requests==9.9');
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

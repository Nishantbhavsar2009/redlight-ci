import type { Finding, Parser } from '../types';
import { blank, clip, extend, f, isPipSpec, ph, scan, sh, shortPath, textOf } from '../util';

/* ------------------------------------------------------------------ pip / uv / poetry */
const pip: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /^ERROR: Could not find a version that satisfies the requirement (\S+)/)) {
    const pkg = m[1];
    const end = extend(lines, i, 3, (l) => /^ERROR: No matching distribution/.test(l.text));
    out.push(f({ parser: 'pip', tier: 3, category: 'dependency', title: `pip cannot find a version of "${pkg}"`, code: 'NO_VERSION', root: i, start: i, end, message: clip(lines[i].text), explain: 'pip looked on the package index and found no release of that package that satisfies the pinned version and this Python version. The version may not exist, may not support your Python, or the name is a typo.', fix: ['Check the exact name and version on pypi.org.', 'Check the package supports the Python version used in CI (newer Python releases often lack wheels).', 'Loosen or change the pin in requirements.txt / pyproject.toml.'], commands: [isPipSpec(pkg) ? sh`pip index versions ${pkg.replace(/(?:==|>=|<=|~=|!=|<|>).*$/, '')}` : undefined] }));
  }
  for (const [i] of scan(ctx, /^ERROR: Cannot install .* because these package versions have conflicting dependencies/)) {
    const end = extend(lines, i, 25, (l) => !/^ERROR: ResolutionImpossible|^To fix this/.test(l.text) || true);
    out.push(f({ parser: 'pip', tier: 3, category: 'dependency', title: 'pip found conflicting dependency requirements', code: 'ResolutionImpossible', root: i, start: i, end, message: clip(textOf(lines, i + 1, end, 3)), explain: 'Two or more of your requirements need incompatible versions of the same package, so pip cannot build a consistent set.', fix: ['Read "The conflict is caused by" lines: they name the packages that disagree.', 'Relax one of the pins or upgrade the package that forces the old version.', 'Use `pip install pipdeptree` to see who depends on what.'], commands: ['pip install pipdeptree && pipdeptree -r -p <package>'] }));
  }
  for (const [i] of scan(ctx, /error: externally-managed-environment/)) {
    out.push(f({ parser: 'pip', tier: 3, category: 'config', title: 'pip refuses to install into the system Python (PEP 668)', code: 'EXTERNALLY_MANAGED', root: i, message: clip(lines[i].text), explain: 'Newer Linux images mark the system Python as "externally managed", so `pip install` outside a virtual environment is blocked.', fix: ['Create and use a virtualenv (`python -m venv .venv`).', 'Or use actions/setup-python, which provides an isolated interpreter.'], commands: ['python -m venv .venv && . .venv/bin/activate'] }));
  }
  for (const [i, m] of scan(ctx, /^ERROR: Failed building wheel for (\S+)/)) {
    out.push(f({ parser: 'pip', tier: 3, category: 'build', title: `pip could not build "${m[1]}" from source`, code: 'WHEEL_BUILD', root: i, message: clip(lines[i].text), explain: 'pip had no usable pre-built wheel for this platform/Python version, so it tried to build the package from source and that build failed (often a missing compiler, system library or headers). The compiler or build-backend error is printed just above.', fix: ['Look a few lines above for the first error (e.g. "fatal error: foo.h: No such file").', 'Install the system package (apt-get install ...) or use a Python version that has wheels.', 'Upgrade the package to a release with wheels for your Python.'] }));
  }
  // generic wrapper: says only that a build subprocess failed; the concrete error is next to it.
  for (const [i] of scan(ctx, /^\s*error: subprocess-exited-with-error/)) {
    out.push(f({ parser: 'pip', tier: 1, category: 'build', title: 'A Python package build subprocess failed', code: 'SUBPROCESS_ERROR', root: i, message: clip(textOf(lines, i, Math.min(lines.length - 1, i + 3), 2)), explain: 'pip ran a package\'s build or metadata step in a subprocess and it exited with an error. This line is only the wrapper: the real error (a Python exception or compiler message) is printed right next to it, usually just below.', fix: ['Read the lines directly around this message for the first exception or compiler error.', 'Try `pip install -v <package>` to see the full build output.'] }));
  }
  for (const [i, m] of scan(ctx, /^ERROR: Could not open requirements file: .*'([^']+)'/)) {
    out.push(f({ parser: 'pip', tier: 3, category: 'config', title: `requirements file "${m[1]}" not found`, code: 'NO_REQUIREMENTS', root: i, message: clip(lines[i].text), explain: 'The install step points at a requirements file that does not exist in the working directory.', fix: ['Check the file name and the step\'s `working-directory`.', 'Make sure the file is committed.'] }));
  }
  for (const [i] of scan(ctx, /^\s*×? ?No solution found when resolving dependencies|^error: No solution found when resolving/)) {
    const end = extend(lines, i, 12, (l) => !blank(l) || true);
    out.push(f({ parser: 'uv', tier: 3, category: 'dependency', title: 'uv could not resolve the dependencies', code: 'NO_SOLUTION', root: i, start: i, end, message: clip(textOf(lines, i + 1, end, 3)), explain: 'uv could not find any set of package versions that satisfies all constraints (often a package that does not support your Python version, or two pins that conflict).', fix: ['Read the "Because ..." chain: it names the conflicting requirements.', 'Relax one constraint or change `requires-python`.'] }));
  }
  for (const [i] of scan(ctx, /pyproject\.toml changed significantly since poetry\.lock was last generated|poetry\.lock is not consistent with pyproject\.toml/)) {
    out.push(f({ parser: 'poetry', tier: 3, category: 'dependency', title: 'poetry.lock is out of sync with pyproject.toml', code: 'LOCK_OUTDATED', root: i, message: clip(lines[i].text), explain: 'Dependencies in pyproject.toml changed but the lock file was not regenerated.', fix: ['Run `poetry lock` locally and commit poetry.lock.'], commands: ['poetry lock', 'git add poetry.lock'] }));
  }
  for (const [i] of scan(ctx, /Because .+ and .+, version solving failed\.|SolverProblemError/)) {
    out.push(f({ parser: 'poetry', tier: 3, category: 'dependency', title: 'Poetry could not solve the dependencies', code: 'SOLVER', root: i, message: clip(lines[i].text), explain: 'Poetry found requirements that cannot all be met at once.', fix: ['Relax one version constraint, or bump the dependency that forces the old range.'] }));
  }
  return out;
};

/* ------------------------------------------------------------------ Python traceback */
const PY_EXC = /^((?:[A-Za-z_][\w.]*\.)?[A-Za-z_]\w*(?:Error|Exception|Exit|Interrupt|Warning)|KeyboardInterrupt|StopIteration|AssertionError)(?:: (.*))?$/;

const PY_KB: Record<string, { title?: (m: string) => string; explain: string; fix: (m: string) => string[] }> = {
  ModuleNotFoundError: { title: (m) => `Python cannot import "${clip(/'([^']+)'/.exec(m)?.[1] ?? 'module', 80)}"`, explain: 'The module is not installed in the environment that runs this step (missing from requirements, or the install step used a different Python).', fix: (m) => { const p = pipName(m) ?? '<package>'; return [`Verify the distribution name, then add ${p} to requirements.txt / pyproject.toml.`, 'Make sure the install step runs before this step with the same Python interpreter.', 'If it is your own package, check it is installed (`pip install -e .`) and the folder has __init__.py.']; } },
  ImportError: { explain: 'An import failed: usually a name that no longer exists in that module (version change) or a circular import.', fix: () => ['Check the package version: the name may have been renamed or removed.', 'If your own modules import each other, break the cycle.'] },
  FileNotFoundError: { explain: 'The code opened a file or folder that does not exist on the runner (wrong working directory, file not committed, or generated by an earlier step).', fix: () => ['Check the path and the step\'s working directory.', 'Make sure the file is committed or generated before this step.'] },
  KeyError: { explain: 'A dictionary lookup used a key that is not present. In CI this is very often a missing environment variable (os.environ["X"]).', fix: () => ['If it is an env var, define it in the workflow `env:` or secrets.', 'Use `.get()` with a default when the key is optional.'] },
  AssertionError: { explain: 'An `assert` failed.', fix: () => ['Read the assertion message and the values compared.'] },
  PermissionError: { explain: 'The process is not allowed to access that path.', fix: () => ['Check file permissions / ownership and avoid writing to protected folders.'] },
  ConnectionError: { explain: 'A network connection failed (service not up yet, wrong host, or no network).', fix: () => ['If the test needs a service, start it (service container) and wait until it is healthy.'] },
  TypeError: { explain: 'An operation received a value of the wrong type (often None where an object was expected, or a changed function signature).', fix: () => ['Check the arguments at the line shown and any recent library upgrade.'] },
  AttributeError: { explain: 'An attribute or method does not exist on that object (None, a different type, or an API that changed between versions).', fix: () => ['Print the object type; check the library version and changelog.'] },
  SyntaxError: { explain: 'Python could not parse the file (invalid syntax for the Python version used).', fix: () => ['Check the line shown; confirm the Python version supports the syntax used (match statements, `|` types, f-string nesting, etc.).'] },
  IndentationError: { explain: 'Inconsistent indentation (tabs vs spaces or a wrong level).', fix: () => ['Fix the indentation at the line shown.'] },
};

const traceback: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i] of scan(ctx, /^Traceback \(most recent call last\):/)) {
    // walk frames: lines starting with 2+ spaces (File ..., code) until first non-indented line
    let k = i + 1;
    let lastFrame: RegExpExecArray | null = null;
    while (k < lines.length && (/^\s+/.test(lines[k].text) || /^\s*\.\.\./.test(lines[k].text) || blank(lines[k]) && false)) {
      const fm = /^\s+File "(.+?)", line (\d+)(?:, in (.+))?/.exec(lines[k].text);
      if (fm) lastFrame = fm;
      k++;
    }
    if (k >= lines.length) continue;
    const exc = PY_EXC.exec(lines[k].text.trim());
    if (!exc) continue;
    const name = exc[1].split('.').pop()!;
    const msg = exc[2] ?? '';
    const kb = PY_KB[name];
    // find the deepest frame that is user code (not site-packages)
    let user: RegExpExecArray | null = null;
    for (let x = i + 1; x < k; x++) {
      const fm = /^\s+File "(.+?)", line (\d+)/.exec(lines[x].text);
      if (fm && !/site-packages|dist-packages|<frozen|\/lib\/python/.test(fm[1])) user = fm;
    }
    const fr = user ?? lastFrame;
    out.push(f({
      parser: 'python', tier: 3, category: 'runtime', title: kb?.title?.(msg) ?? `Python raised ${name}`, code: name, file: fr ? shortPath(fr[1]) : undefined, line: fr ? Number(fr[2]) : undefined,
      root: k, start: i, end: k, message: clip(`${exc[1]}${msg ? ': ' + msg : ''}`, 300),
      explain: kb?.explain ?? 'The program crashed with an uncaught exception. The last line of a Python traceback is the actual error; the lines above show how it got there.',
      fix: kb ? kb.fix(msg) : ['Start from the last line (the error), then read upwards to the first frame in your own code.', 'Reproduce locally with the same Python version.'],
    }));
  }
  return out;
};

/* ------------------------------------------------------------------ parse-time errors (no traceback header)
   Python prints SyntaxError / IndentationError / TabError for a file it could not parse WITHOUT a
   "Traceback (most recent call last):" header:
     File "/w/judge_syntax.py", line 1
       print(
            ^
   SyntaxError: '(' was never closed
   When the same error is raised inside a traceback (e.g. while importing a module) the traceback parser owns it. */
const PARSE_ERR = /^(SyntaxError|IndentationError|TabError): (.+)$/;
const PARSE_FILE = /^\s*File "(.+?)", line (\d+)\s*$/;
const pySyntax: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, PARSE_ERR)) {
    const job = lines[i].job;
    // the File line sits at most a few lines above: source line, optional caret line
    let fi = -1;
    for (let k = i - 1; k >= Math.max(0, i - 4); k--) {
      if (lines[k].job !== job) break;
      if (PARSE_FILE.test(lines[k].text)) { fi = k; break; }
    }
    if (fi < 0) continue;
    // inside a traceback? walk up through indented frame lines to see whether a header precedes them
    let k = fi - 1;
    while (k >= 0 && lines[k].job === job && /^\s+\S/.test(lines[k].text) && !lines[k].echo) k--;
    if (k >= 0 && lines[k].job === job && /^Traceback \(most recent call last\):/.test(lines[k].text)) continue;
    const fm = PARSE_FILE.exec(lines[fi].text)!;
    const name = m[1];
    const msg = m[2];
    const kb = PY_KB[name] ?? PY_KB.IndentationError;
    const file = shortPath(fm[1]);
    const lineNo = Number(fm[2]);
    // the offending source line is the first non-caret line after the File line
    const src = lines.slice(fi + 1, i).map((l) => l.text).find((t) => t.trim() && !/^\s*[\^~]+\s*$/.test(t));
    out.push(f({
      parser: 'python', tier: 3, category: 'compile', title: `Python could not parse ${file} (${name})`, code: name, file, line: lineNo,
      root: i, start: fi, end: i, message: clip(`${name}: ${msg}`, 300),
      explain: `${kb.explain} Python stopped before running anything, so there is no traceback; the File line gives the location and the caret (^) marks where parsing failed.`,
      fix: [`Open ${file} at line ${lineNo}${src ? ` (\`${clip(src, 120)}\`)` : ''} and fix the code around the caret; the real mistake can be on that line or just before it.`, ...kb.fix(msg)],
      commands: [sh`python -m py_compile ${fm[1]}`],
    }));
  }
  return out;
};

/* ------------------------------------------------------------------ import errors without a full traceback
   (pytest prints "ImportError while loading conftest" / "while importing test module" with `E   ` prefixed lines;
   people also paste only the last lines of a crash) */
/** import name -> PyPI distribution name, for the common cases where they differ */
const PIP_NAME: Record<string, string> = { yaml: 'PyYAML', cv2: 'opencv-python', PIL: 'Pillow', sklearn: 'scikit-learn', bs4: 'beautifulsoup4', dotenv: 'python-dotenv', jwt: 'PyJWT', dateutil: 'python-dateutil', magic: 'python-magic', Crypto: 'pycryptodome', google: 'google-api-python-client' };
const pipName = (msg: string): string | undefined => {
  const mod = /'([^']+)'/.exec(msg)?.[1];
  // Validate the entire dotted import before taking its top-level name; otherwise
  // a URL/path can be truncated to a shell-safe but unintended install target.
  if (!mod || !/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(mod)) return undefined;
  const root = mod.split('.')[0];
  const pkg = Object.hasOwn(PIP_NAME, root) ? PIP_NAME[root] : root;
  return isPipSpec(pkg) ? pkg : undefined;
};

const pyImport: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /^(?:E\s+)?(ModuleNotFoundError|ImportError): (.+)$/)) {
    const name = m[1];
    const msg = m[2];
    const kb = PY_KB[name];
    // nearest "path.py:N: in <module>" or `File "x", line N` above it
    let file: string | undefined;
    let line: number | undefined;
    let start = i;
    for (let k = i - 1; k >= Math.max(0, i - 12); k--) {
      const t = lines[k].text;
      const a = /^(\S+\.py):(\d+): in /.exec(t) ?? /^\s+File "(.+?)", line (\d+)/.exec(t);
      if (a && !file) { file = shortPath(a[1]); line = Number(a[2]); }
      if (/^ImportError while (?:loading conftest|importing test module)/.test(t)) { start = k; break; }
    }
    out.push(f({
      parser: 'python', tier: 3, category: name === 'ModuleNotFoundError' ? 'dependency' : 'runtime', title: kb.title?.(msg) ?? `Python raised ${name}`, code: name, file, line,
      root: i, start, end: i, message: clip(`${name}: ${msg}`, 300), explain: kb.explain, fix: kb.fix(msg),
      commands: name === 'ModuleNotFoundError' ? [sh`pip install ${pipName(msg)}`] : undefined,
    }));
  }
  return out;
};

/* ------------------------------------------------------------------ pytest */
function pytestCmd(file: string | undefined, k: string | undefined): string | undefined {
  const fl = file?.replace(/\\/g, '/');
  if (fl && k) return sh`pytest ${fl} -x -vv -k ${k}`;
  return fl ? sh`pytest ${fl} -x -vv` : 'pytest -x -vv';
}

const pytest: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  // failure sections:  ____ test_name ____
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const h = /^_{3,} (.+?) _{3,}$/.exec(l.text);
    if (!h) continue;
    // ensure we're in the FAILURES / ERRORS part
    let inFail = false;
    for (let b = i - 1; b >= Math.max(0, i - 3000); b--) {
      if (/^={3,} (?:FAILURES|ERRORS) ={3,}$/.test(lines[b].text)) { inFail = true; break; }
      if (/^={3,} (?:test session starts|warnings summary|short test summary)/.test(lines[b].text)) break;
    }
    if (!inFail) continue;
    let end = extend(lines, i, 200, (x) => !/^_{3,} .+ _{3,}$/.test(x.text) && !/^={3,} .* ={3,}$/.test(x.text));
    // stop before captured-output sections
    for (let k = i + 1; k <= end; k++) if (/^-{3,} Captured (?:stdout|stderr|log)/.test(lines[k].text)) { end = k - 1; break; }
    const eLines: number[] = [];
    for (let k = i + 1; k <= end; k++) if (/^E\s/.test(lines[k].text) || /^E$/.test(lines[k].text)) eLines.push(k);
    if (!eLines.length) continue;
    const root = eLines[0];
    const eMsg = eLines.slice(0, 4).map((k) => lines[k].text.replace(/^E\s+/, '').trim()).filter(Boolean).join(' ');
    let file: string | undefined;
    let line: number | undefined;
    for (let k = end; k > i; k--) {
      const lm = /^(\S.*?\.py):(\d+): (\w+(?:Error|Exception)?|\w+)$/.exec(lines[k].text.trim());
      if (lm) { file = shortPath(lm[1]); line = Number(lm[2]); break; }
    }
    // trim end to the location line
    const lastE = eLines[eLines.length - 1];
    const e2 = Math.min(end, Math.max(lastE + 2, lastE));
    const name = h[1];
    let explain = 'A test assertion or the code it exercises raised an error. The `E` lines show what went wrong; the `>` line above them is the statement that failed.';
    let fix = ['Read the `E` lines, then the `>` line: it is the exact statement that failed.', 'Run only this test locally: pytest path::test_name -x -vv.', 'Decide whether the code or the test needs to change.'];
    if (/ModuleNotFoundError|ImportError/.test(eMsg)) { explain = 'The test could not import a module (not installed, wrong path, or version mismatch).'; fix = ['Install the missing package in the test environment.', 'Check the Python path / package layout (conftest.py, __init__.py).']; }
    else if (/fixture '.*' not found/.test(eMsg)) { explain = 'The test asks for a pytest fixture that is not defined or whose plugin is not installed.'; fix = ['Install the plugin that provides it (e.g. pytest-asyncio, pytest-mock).', 'Or define the fixture in conftest.py.']; }
    else if (/TimeoutError|timed out|Timeout/.test(eMsg)) { explain = 'The test waited longer than allowed. On CI this is often a slow runner, a service that is not up, or a deadlock.'; fix = ['Re-run once to check flakiness.', 'Make the test wait on a condition instead of a fixed time, or raise the timeout.']; }
    out.push(f({ parser: 'pytest', tier: 3, category: 'test', title: `pytest: ${name} failed`, code: 'FAILED', file, line, root, start: Math.max(i, root - 6), end: e2, message: clip(eMsg, 300), explain, fix, commands: [pytestCmd(file, name.split(/[.\s]/).pop())] }));
  }
  // collection errors
  for (const [i, m] of scan(ctx, /^ERROR collecting (\S+)/)) {
    const end = extend(lines, i, 25, (x) => !/^={3,} /.test(x.text) && !/^_{3,} /.test(x.text));
    const eIdx = lines.slice(i, end + 1).findIndex((x) => /^E\s/.test(x.text));
    const root = eIdx >= 0 ? i + eIdx : i;
    out.push(f({ parser: 'pytest', tier: 3, category: 'test', title: `pytest could not collect ${m[1]}`, code: 'COLLECTION', file: m[1], root, start: i, end, message: clip(textOf(lines, root, end, 2), 300), explain: 'pytest failed while importing the test file, before running any test. Usually a missing dependency, a syntax error or an import cycle.', fix: ['Read the `E` lines for the import that failed.', 'Run `pytest --collect-only` locally to reproduce.'], commands: ['pytest --collect-only -q'] }));
  }
  // Keep summaries even when another step printed a full report. Scoping and grouping
  // happen centrally; parser-local fallback gates would discard the failing step.
  for (const [i, m] of scan(ctx, /^(FAILED|ERROR) (\S+\.py(?:::\S+)*)(?: - (.*))?$/)) {
    out.push(f({ parser: 'pytest', tier: 3, category: 'test', title: `pytest: ${m[2].split('::').slice(1).join('::') || m[2]} ${m[1].toLowerCase()}`, code: m[1], file: m[2].split('::')[0], root: i, message: clip(m[3] ?? m[2]), explain: 'This test failed (or errored during setup). The short summary only shows the headline; the full failure details are above in the FAILURES section when pytest prints them.', fix: ['Run the test alone with `-x -vv` to see the full failure.'], commands: [sh`pytest ${m[2].replace(/\\/g, '/')} -x -vv`] }));
  }
  return out;
};

/* ------------------------------------------------------------------ python linters: ruff / flake8 / pycodestyle / pylint */
const DIAG = /^(\.{0,2}\/?[^\s:]+\.pyi?):(\d+):(\d+): ([A-Z]{1,4}\d{2,4}):? (.*)$/;
const LINT_KB: Record<string, string> = {
  E501: 'A line is longer than the configured limit.',
  F401: 'An import is never used.',
  F841: 'A local variable is assigned but never used.',
  F821: 'A name is used but never defined (typo or missing import).',
  E999: 'Python could not parse the file (syntax error).',
  W291: 'There is trailing whitespace.',
  E302: 'Expected two blank lines before a top-level definition.',
  I001: 'Imports are not sorted/grouped as the project requires.',
  E741: 'Ambiguous variable name (l, O or I).',
  B006: 'A mutable default argument is shared between calls.',
};

const pylint: Parser = (ctx) => {
  const out: Finding[] = [];
  for (const [i, m] of scan(ctx, DIAG)) {
    const code = m[4];
    out.push(f({
      parser: 'ruff-flake8', tier: 2, category: 'lint', title: `Lint ${code} in ${shortPath(m[1])}:${m[2]}`, code, file: shortPath(m[1]), line: Number(m[2]), col: Number(m[3]), root: i, message: clip(m[5]),
      explain: (LINT_KB[code] ?? 'The Python linter (ruff/flake8) found a style or quality problem.') + ' CI treats lint findings as failures.',
      fix: ['Fix the line shown, or run `ruff check --fix` / `ruff format` to auto-fix what it can.', `If the rule is intentionally ignored, add \`# noqa: ${code}\` or configure it.`], commands: ['ruff check --fix .', 'ruff format .'],
    }));
  }
  return out;
};

const pyformat: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /^ERROR: (\S+\.pyi?) Imports are incorrectly sorted and\/or formatted\./)) {
    out.push(f({ parser: 'isort', tier: 3, category: 'format', title: 'isort: imports are not sorted', code: 'ISORT', file: shortPath(m[1]), root: i, message: clip(lines[i].text), explain: 'isort checks that import statements are grouped and ordered in a fixed way. This file differs from what isort would write.', fix: ['Run isort and commit the result.'], commands: ['isort .'] }));
  }
  for (const [i] of scan(ctx, /^would reformat (\S+)|^Oh no! .* (\d+) files? would be reformatted/)) {
    out.push(f({ parser: 'black', tier: 3, category: 'format', title: 'black: code is not formatted', code: 'BLACK', root: i, message: clip(lines[i].text), explain: 'black --check found files that black would reformat. Nothing is broken; formatting differs.', fix: ['Run black and commit the changes.'], commands: ['black .'] }));
  }
  for (const [i] of scan(ctx, /^Would reformat: (\S+)|^\d+ files? would be reformatted/)) {
    out.push(f({ parser: 'ruff-format', tier: 3, category: 'format', title: 'ruff format: code is not formatted', code: 'RUFF_FORMAT', root: i, message: clip(lines[i].text), explain: '`ruff format --check` found files that would be changed by the formatter.', fix: ['Run `ruff format .` and commit.'], commands: ['ruff format .'] }));
  }
  // pre-commit hook failures
  for (const [i, m] of scan(ctx, /^(.{3,80}?)\.{3,}\s*(Failed)\s*$/)) {
    const end = extend(lines, i, 14, (l) => /^- (?:hook id|exit code|duration|files were modified)/.test(l.text));
    const scanEnd = extend(lines, i, 14, (l) => !/\.{3,}\s*(?:Passed|Failed|Skipped)\s*$/.test(l.text));
    const body = lines.slice(i + 1, scanEnd + 1).map((x) => x.text);
    const hook = /- hook id: (\S+)/.exec(body.join('\n'))?.[1] ?? m[1].trim();
    const modified = body.some((b) => /files were modified by this hook/.test(b));
    const summary = body.find((b) => /reformatted|fixed|Found \d+ error|would be|error/i.test(b) && !/hook id|exit code/.test(b));
    out.push(f({
      parser: 'pre-commit', tier: modified ? 3 : 1, category: modified ? 'format' : 'lint', title: modified ? `pre-commit hook "${hook}" changed files` : `pre-commit hook "${hook}" failed`, code: hook, root: i, start: i, end,
      message: clip(summary ?? body.find((b) => b.trim()) ?? 'hook failed', 240),
      explain: modified ? `The pre-commit hook "${hook}" auto-fixed files (formatting/whitespace). In CI that counts as failure because the committed files differ from what the hook produces. The diff is printed further down.` : `The pre-commit hook "${hook}" reported a problem. Hooks mirror checks you can run locally.`,
      fix: modified ? ['Run `pre-commit run --all-files` locally.', 'Commit the files it changed.', 'Install the hook (`pre-commit install`) so it runs before every commit.'] : [`Run \`pre-commit run ${ph(hook, 'hook-id')} --all-files\` locally to reproduce.`, 'Fix what it prints, then commit.'],
      commands: modified ? ['pre-commit run --all-files', 'git add -u && git commit -m "style: apply pre-commit fixes"'] : [sh`pre-commit run ${hook} --all-files`],
    }));
  }
  return out;
};

/* ------------------------------------------------------------------ mypy / pyright */
const mypy: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const m = /^(\S+\.pyi?):(\d+)(?::(\d+))?: error: (.*?)(?:\s+\[([\w-]+)\])?$/.exec(l.text);
    if (!m) continue;
    // continuation lines (wrapped message / [code] / source / caret)
    const end = extend(lines, i, 6, (x) => !/^\S+\.pyi?:\d+/.test(x.text) && !/^Found \d+ errors?/.test(x.text) && !/^Success/.test(x.text) && !blank(x));
    const cont = lines.slice(i + 1, end + 1).map((x) => x.text.trim());
    const codeM = m[5] ?? /^\[([\w-]+)\]$/.exec(cont.find((c) => /^\[[\w-]+\]$/.test(c)) ?? '')?.[1];
    const msg = [m[4], ...cont.filter((c) => !/^\[[\w-]+\]$/.test(c) && !/^\^+$/.test(c)).slice(0, 1)].join(' ');
    out.push(f({
      parser: 'mypy', tier: 3, category: 'type-error', title: `mypy${codeM ? ' [' + codeM + ']' : ''}: type check failed`, code: codeM, file: shortPath(m[1]), line: Number(m[2]), col: m[3] ? Number(m[3]) : undefined, root: i, start: i, end, message: clip(msg, 300),
      explain: 'mypy (the static type checker) found code whose types do not line up. Nothing ran yet: this is a type-level error. It often appears after a dependency upgrade changes its type hints.',
      fix: ['Open the file and line shown and compare the two types named in the message.', 'Change the annotation, the value, or add a narrowing check.', 'If a library upgrade caused it, check that library\'s changelog or pin the previous version.'], commands: ['mypy'],
    }));
  }
  for (const [i, m] of scan(ctx, /^\s*(\S+\.pyi?):(\d+):(\d+) - error: (.*?)(?: \((report\w+)\))?$/)) {
    out.push(f({ parser: 'pyright', tier: 3, category: 'type-error', title: `pyright${m[5] ? ' (' + m[5] + ')' : ''}: type check failed`, code: m[5], file: shortPath(m[1]), line: Number(m[2]), col: Number(m[3]), root: i, message: clip(m[4], 300), explain: 'Pyright found a type error before the code ran.', fix: ['Compare the types in the message and fix the annotation or the value.'], commands: ['pyright'] }));
  }
  return out;
};

export const pythonParsers: Record<string, Parser> = { pip, traceback, pySyntax, pyImport, pytest, pylint, pyformat, mypy };
export type { Finding };

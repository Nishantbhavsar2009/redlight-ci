import type { Ctx, Finding, Parser } from '../types';
import { blank, clip, extend, f, ph, scan, sh, shortPath, textOf } from '../util';

/* ------------------------------------------------------------------ npm */
const NPM_CODE = /^npm (?:ERR!|error) code (\w+)\s*$/;
const NPM_LINE = /^npm (?:ERR!|error) ?(.*)$/;

const NPM_KB: Record<string, { title: string; explain: string; fix: string[]; commands?: string[]; cat?: Finding['category'] }> = {
  ERESOLVE: {
    title: 'npm cannot resolve conflicting dependency versions (ERESOLVE)',
    explain: 'Two packages in your project ask for incompatible versions of the same dependency (usually a peer dependency). npm 7+ refuses to guess, so the install stops.',
    fix: [
      'Read the "Could not resolve dependency" lines: they name the package that wants one version and the package that installed another.',
      'Upgrade or downgrade one of them so the ranges overlap.',
      'If the conflict is harmless, install with --legacy-peer-deps (add it to the CI step too) or pin it with "overrides" in package.json.',
    ],
    commands: ['npm install --legacy-peer-deps'],
    cat: 'dependency',
  },
  E404: {
    title: 'npm could not find a package or version (404)',
    explain: 'The registry answered "not found" for a package or version your project asks for. Typical causes: a typo, an unpublished version, a private package without a token, or a scoped package pointed at the wrong registry.',
    fix: [
      'Check the package name and version in package.json against npmjs.com.',
      'For private packages make sure NODE_AUTH_TOKEN / .npmrc is set in the workflow and the registry URL is correct.',
      'If the version was unpublished, pick another one and regenerate package-lock.json.',
    ],
    cat: 'dependency',
  },
  EUSAGE: {
    title: 'npm ci refused to run: package.json and package-lock.json are out of sync',
    explain: '`npm ci` installs exactly what package-lock.json says and fails when the lockfile does not match package.json (or when there is no lockfile).',
    fix: ['Run `npm install` locally so the lockfile is regenerated.', 'Commit the updated package-lock.json.', 'Make sure the same npm major version is used locally and in CI.'],
    commands: ['npm install', 'git add package-lock.json && git commit -m "chore: sync lockfile"'],
    cat: 'dependency',
  },
  ENOENT: {
    title: 'npm could not find a file or directory (ENOENT)',
    explain: 'npm tried to read a file that is not there, most often package.json because the step runs in the wrong working directory.',
    fix: ['Check `working-directory:` of the failing step and that the path in the message exists after checkout.', 'Make sure the file is committed (not git-ignored).'],
    cat: 'config',
  },
  EACCES: {
    title: 'npm was denied permission (EACCES)',
    explain: 'npm tried to write somewhere the CI user is not allowed to (often a global install or a cache owned by root).',
    fix: ['Avoid global installs; use `npx` or a local devDependency.', 'Do not run npm with sudo; fix the directory owner or the cache path.'],
    cat: 'infra',
  },
  E401: {
    title: 'npm authentication failed (401)',
    explain: 'The registry rejected your credentials, so private packages cannot be downloaded.',
    fix: ['Re-create the access token and update the repository secret.', 'Check that `registry-url` and `NODE_AUTH_TOKEN` are set for actions/setup-node.'],
    cat: 'network',
  },
  E403: {
    title: 'npm request was forbidden (403)',
    explain: 'The registry understood the request but you do not have permission (private package, expired token, or IP restrictions).',
    fix: ['Check the token has read/publish scope for this package.', 'If you are publishing, make sure the version is new and the package name is yours.'],
    cat: 'network',
  },
  ETARGET: {
    title: 'npm found no matching version (ETARGET)',
    explain: 'package.json asks for a version that does not exist on the registry (or has been unpublished).',
    fix: ['Pick a version that exists: `npm view <package> versions`.', 'Update package.json and regenerate the lockfile.'],
    commands: ['npm view <package> versions'],
    cat: 'dependency',
  },
  ENOTFOUND: { title: 'npm could not reach the registry (DNS)', explain: 'The network lookup for the registry failed. Usually a temporary outage on the runner or a wrong registry host.', fix: ['Re-run the job.', 'If it repeats, check the registry URL in .npmrc.'], cat: 'network' },
  ETIMEDOUT: { title: 'npm timed out talking to the registry', explain: 'The registry did not answer in time. This is usually transient.', fix: ['Re-run the job.', 'Add `npm config set fetch-retries 5` or cache node_modules.'], cat: 'network' },
  ECONNRESET: { title: 'npm lost the connection to the registry', explain: 'The connection to the registry was reset mid-download. This is usually transient.', fix: ['Re-run the job.', 'Use the setup-node cache to reduce downloads.'], cat: 'network' },
  EBADENGINE: { title: 'A dependency requires a different Node.js version', explain: 'A package declares an "engines" range that your Node.js version does not satisfy.', fix: ['Use a Node.js version inside the required range (actions/setup-node `node-version`).', 'Or upgrade/downgrade the package.'], cat: 'config' },
};

const npm: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, NPM_CODE)) {
    const code = m[1];
    const end = extend(lines, i, 40, (l) => NPM_LINE.test(l.text) && !/complete log of this run|Log files? (?:was|were) not written/i.test(l.text));
    const body: string[] = [];
    for (let k = i + 1; k <= end; k++) {
      const t = NPM_LINE.exec(lines[k].text)?.[1].trim();
      if (t) body.push(t);
    }
    const kb = NPM_KB[code];
    if (code === 'ELIFECYCLE') {
      out.push(f({ parser: 'npm', tier: 1, category: 'build', title: 'An npm script exited with an error', code, root: i, start: i, end, message: clip(body.join(' ')), explain: 'npm ran one of your scripts and it failed. This line is only the messenger: the real error is printed above it.', fix: ['Scroll up from this line to the first error printed by the script.'] }));
      continue;
    }
    const msg = clip(body.filter((b) => !/^(?:A complete log|Log files)/.test(b)).slice(0, 3).join(' '));
    out.push(f({
      parser: 'npm', tier: 3, category: kb?.cat ?? 'dependency', title: kb?.title ?? `npm failed with ${code}`, code, root: i, start: i, end, message: msg || `npm error code ${code}`,
      explain: kb?.explain ?? `npm stopped with error code ${code}. The lines below the code line say which package or file is involved.`,
      fix: kb?.fix ?? ['Read the npm error lines around this code for the package or path involved.', 'Search "npm ' + code + '" for the documented cause.'],
      commands: kb?.commands, docs: 'https://docs.npmjs.com/common-errors',
    }));
  }
  for (const [i, m] of scan(ctx, /^npm (?:ERR!|error) Missing script: "?([^"\s]+)"?/)) {
    out.push(f({ parser: 'npm', tier: 3, category: 'config', title: `npm script "${ph(m[1], 'name')}" does not exist`, code: 'MISSING_SCRIPT', root: i, message: `Missing script: ${m[1]}`, explain: `The workflow runs \`npm run ${ph(m[1], 'script')}\` but package.json has no script with that name (or the step runs in the wrong folder).`, fix: [`Add a "${ph(m[1], 'script')}" script to the "scripts" section of package.json, or change the workflow to run an existing script.`, 'If this is a monorepo, set `working-directory:` to the package that owns the script.'], commands: ['npm run'] }));
  }
  return out;
};

/* ------------------------------------------------------------------ pnpm */
const PNPM = /\b(ERR_PNPM_[A-Z_]+)\b/;
const PNPM_KB: Record<string, { title: string; explain: string; fix: string[]; commands?: string[]; cat?: Finding['category'] }> = {
  ERR_PNPM_OUTDATED_LOCKFILE: { title: 'pnpm-lock.yaml is out of date with package.json', explain: 'In CI pnpm installs with --frozen-lockfile, which refuses to change the lockfile. package.json now lists dependencies the lockfile does not know about.', fix: ['Run `pnpm install` locally.', 'Commit the updated pnpm-lock.yaml.'], commands: ['pnpm install', 'git add pnpm-lock.yaml && git commit -m "chore: update lockfile"'], cat: 'dependency' },
  ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION: { title: 'pnpm blocked packages that were published too recently', explain: 'The project sets `minimumReleaseAge` in pnpm-workspace.yaml / .npmrc, a supply-chain safety delay. The lockfile contains versions released inside that window, so pnpm refuses to install them yet.', fix: ['Wait until the listed versions are older than the cutoff, then re-run the job.', 'Or pin those packages to an older version in the lockfile.', 'Only if you trust the packages: add them to `minimumReleaseAgeExclude`.'], cat: 'dependency' },
  ERR_PNPM_NO_MATCHING_VERSION: { title: 'pnpm found no version matching the requested range', explain: 'A dependency asks for a version that is not on the registry (typo, unpublished, or too new for your mirror).', fix: ['Check the version range in package.json.', 'Run `pnpm view <pkg> versions` to see what exists.'], cat: 'dependency' },
  ERR_PNPM_FETCH_404: { title: 'pnpm could not download a package (404)', explain: 'The registry has no such package/tarball. Often a typo, a private package without credentials, or a registry mirror that is behind.', fix: ['Check the package name and scope registry in .npmrc.', 'Make sure the auth token secret is available to this job.'], cat: 'dependency' },
  ERR_PNPM_UNSUPPORTED_ENGINE: { title: 'Node.js or pnpm version is not supported by the project', explain: 'package.json "engines" requires a different Node.js or pnpm version than the runner has.', fix: ['Set the right `node-version` in actions/setup-node.', 'Pin the pnpm version via the `packageManager` field.'], cat: 'config' },
  ERR_PNPM_NO_LOCKFILE: { title: 'No pnpm-lock.yaml found in CI', explain: 'CI installs with --frozen-lockfile but the repository has no pnpm-lock.yaml.', fix: ['Run `pnpm install` locally and commit pnpm-lock.yaml.', 'Check it is not git-ignored.'], cat: 'dependency' },
  ERR_PNPM_PEER_DEP_ISSUES: { title: 'pnpm found unmet peer dependencies', explain: 'strict-peer-dependencies is on and a package needs a peer version that is not installed.', fix: ['Install the missing peer dependency at a compatible version.', 'Or set `strict-peer-dependencies=false` if you accept the mismatch.'], cat: 'dependency' },
  ERR_PNPM_BAD_PM_VERSION: { title: 'Wrong pnpm version for this project', explain: 'The `packageManager` field pins a pnpm version different from the one installed in CI.', fix: ['Let pnpm/action-setup read the version from package.json (remove the explicit `version`), or make both match.'], cat: 'config' },
  ERR_PNPM_TARBALL_INTEGRITY: { title: 'Downloaded package failed its integrity check', explain: 'The checksum in the lockfile does not match the package bytes the registry served (corrupted cache or republished package).', fix: ['Clear the CI cache and re-run.', 'If it persists, regenerate the lockfile entry for that package.'], cat: 'dependency' },
};

const pnpm: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  const seen = new Set<string>();
  for (const [i, m] of scan(ctx, PNPM)) {
    const code = m[1];
    if (/^\s*(?:run|echo)\b/.test(lines[i].text)) continue;
    if (code === 'ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL' || code === 'ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL') {
      out.push(f({ parser: 'pnpm', tier: 1, category: 'build', title: 'A pnpm workspace script failed', code, root: i, message: clip(lines[i].text), explain: 'pnpm ran a script in your workspace and it exited with an error. This line is just the messenger; the real error is above it.', fix: ['Scroll up from here to the first error printed by the failing package script.'] }));
      continue;
    }
    const key = `${code}@${lines[i].step ?? -1}@${lines[i].job ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const end = extend(lines, i, 10, (l) => !blank(l) || l === lines[i + 1]);
    const sameLine = lines[i].text.replace(/^.*?ERR_PNPM_[A-Z_]+\s*/, '').trim();
    const msg = clip((sameLine || textOf(lines, i + 1, end, 4)).replace(/[×╰─▶╭│]+/g, ' ').replace(/\binstalling dependencies\b/, '').replace(/\s+/g, ' ').trim());
    const kb = PNPM_KB[code];
    out.push(f({ parser: 'pnpm', tier: 3, category: kb?.cat ?? 'dependency', title: kb?.title ?? `pnpm failed: ${code.replace('ERR_PNPM_', '').toLowerCase().replace(/_/g, ' ')}`, code, root: i, start: i, end, message: msg, explain: kb?.explain ?? 'pnpm stopped with an error while installing or running. The lines after the code describe the package or setting involved.', fix: kb?.fix ?? ['Read the message under the code for the package or setting involved.'], commands: kb?.commands, docs: 'https://pnpm.io/errors' }));
  }
  return out;
};

/* ------------------------------------------------------------------ yarn */
const yarn: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /YN(0001|0028|0035|0016|0009|0027):\s*(.*)$/)) {
    const code = 'YN' + m[1];
    const txt = clip(m[2].replace(/^[│┌└\s]+/, ''));
    if (code === 'YN0028') {
      out.push(f({ parser: 'yarn', tier: 3, category: 'dependency', title: 'yarn.lock would be modified, but CI forbids it', code, root: i, message: txt, explain: 'In CI Yarn runs with --immutable, so it fails when package.json and yarn.lock disagree.', fix: ['Run `yarn install` locally and commit the updated yarn.lock.'], commands: ['yarn install', 'git add yarn.lock'] }));
    } else if (code === 'YN0009') {
      out.push(f({ parser: 'yarn', tier: 3, category: 'build', title: 'A package build script failed during yarn install', code, root: i, message: txt, explain: 'One of your dependencies runs a build (postinstall) step and it failed, usually due to a missing system tool or an incompatible Node.js version.', fix: ['Open the build log path printed in the message.', 'Check Node.js version and that required system packages are installed.'] }));
    } else if (code === 'YN0035' || code === 'YN0016') {
      out.push(f({ parser: 'yarn', tier: 3, category: 'dependency', title: 'Yarn could not fetch a package', code, root: i, message: txt, explain: 'The registry (or a git/tarball source) could not provide a package: it may not exist, be private, or the network failed.', fix: ['Check the package name/version and registry credentials.'] }));
    } else {
      out.push(f({ parser: 'yarn', tier: 2, category: 'dependency', title: 'Yarn reported an exception', code, root: i, message: txt, explain: 'Yarn hit an unexpected error while installing.', fix: ['Read the message for the failing package.'] }));
    }
  }
  for (const [i, m] of scan(ctx, /^error (Your lockfile needs to be updated.*)$/)) out.push(f({ parser: 'yarn', tier: 3, category: 'dependency', title: 'yarn.lock needs to be updated', code: 'LOCKFILE', root: i, message: clip(m[1]), explain: 'Yarn runs with --frozen-lockfile in CI and package.json no longer matches yarn.lock.', fix: ['Run `yarn install` locally and commit yarn.lock.'], commands: ['yarn install'] }));
  for (const [i, m] of scan(ctx, /^error An unexpected error occurred: (.*)$/)) out.push(f({ parser: 'yarn', tier: 3, category: 'dependency', title: 'Yarn hit an unexpected error', root: i, message: clip(m[1]), explain: 'Yarn classic stopped with an error, most often a failed package download.', fix: ['Read the quoted URL/package in the message and check it exists.', 'Re-run the job if it looks like a network error.'] }));
  for (const [i, m] of scan(ctx, /^error Command failed with exit code (\d+)\./)) out.push(f({ parser: 'yarn', tier: 1, category: 'build', title: 'A yarn script exited with an error', code: 'exit ' + m[1], root: i, message: clip(lines[i].text), explain: 'Yarn ran a script and it failed. The real error is printed above this line.', fix: ['Scroll up to the first error the script printed.'] }));
  return out;
};

/* ------------------------------------------------------------------ node runtime errors */
const NODE_ERR = /^(?:Uncaught )?((?:[A-Z]\w*)?Error)(?: \[([A-Z_]+)\])?: (.+)$/;
const STACK = /^\s+at\s/;

const nodeRuntime: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const t = l.text;
    let m: RegExpExecArray | null;
    if ((m = /^Error: Cannot find module '([^']+)'/.exec(t)) || (m = /Error \[ERR_MODULE_NOT_FOUND\]: Cannot find (?:package|module) '([^']+)'/.exec(t))) {
      const mod = m[1];
      const rel = mod.startsWith('.') || mod.startsWith('/');
      const end = extend(lines, i, 8, (x) => /^(Require stack:|\s*-\s|\s+at\s|\s*code:|\s*\{|\s*\})/.test(x.text));
      out.push(f({ parser: 'node', tier: 3, category: 'runtime', title: `Node.js cannot find module "${mod}"`, code: 'MODULE_NOT_FOUND', root: i, start: i, end, message: clip(t), explain: rel ? 'A file is importing a relative path that does not exist (wrong path, wrong case on a case-sensitive Linux runner, or a build output that was not generated).' : `Node cannot load the package "${ph(mod, 'package')}". It is either not listed in package.json, not installed (install step skipped/cached wrongly), or is a devDependency used at runtime.`, fix: rel ? ['Check the import path and its letter case (macOS/Windows ignore case, Linux does not).', 'If it points at build output, run the build step before this one.'] : [`Add it: \`npm install ${ph(mod, 'package')}\` (or --save-dev if only used for build/test).`, 'Make sure the install step ran before this step and that node_modules is not restored from a stale cache.'], commands: rel ? undefined : [sh`npm install ${mod}`] }));
      continue;
    }
    if ((m = /FATAL ERROR: .*(?:heap out of memory|Reached heap limit)/.exec(t))) {
      out.push(f({ parser: 'node', tier: 3, category: 'infra', title: 'Node.js ran out of memory', code: 'HEAP_OOM', root: i, message: clip(t), explain: 'The process hit the V8 heap limit (default is a few GB) while building or testing. Bundlers and TypeScript on big projects commonly do.', fix: ['Raise the limit: `NODE_OPTIONS=--max-old-space-size=4096`.', 'Reduce parallelism (e.g. fewer test workers) or split the job.'], commands: ['NODE_OPTIONS=--max-old-space-size=4096 npm run build'] }));
      continue;
    }
    if ((m = /Error: listen (EADDRINUSE).*?:(\d+)/.exec(t))) {
      out.push(f({ parser: 'node', tier: 3, category: 'runtime', title: `Port ${m[2]} is already in use`, code: m[1], root: i, message: clip(t), explain: 'Something else is already listening on that port (a previous server step, or parallel test workers starting the same server).', fix: ['Use a free/random port (port 0) in tests.', 'Make sure earlier steps stop their servers.'] }));
      continue;
    }
    m = NODE_ERR.exec(t);
    if (m && !/^Error: Process completed/.test(t)) {
      // must be followed by a stack frame within a few lines to count as a thrown error
      let hasStack = false;
      let end = i;
      for (let k = i + 1; k < Math.min(lines.length, i + 12); k++) {
        if (STACK.test(lines[k].text)) { hasStack = true; end = k; } else if (hasStack) break;
      }
      if (!hasStack) continue;
      while (end + 1 < lines.length && STACK.test(lines[end + 1].text) && end - i < 14) end++;
      const user = lines.slice(i + 1, end + 1).map((x) => /\((.+?):(\d+):(\d+)\)|at (.+?):(\d+):(\d+)$/.exec(x.text)).find((x) => x && !/node_modules|node:internal|\(node:/.test(x[0]));
      const kind = m[1];
      const explain: Record<string, string> = {
        TypeError: 'Code used a value in a way its type does not allow, usually calling something that is undefined/not a function or reading a property of undefined/null.',
        ReferenceError: 'Code used a variable that does not exist in that scope (typo, missing import, or wrong environment such as `window` on the server).',
        SyntaxError: 'Node could not parse the file: invalid JavaScript/JSON, or ESM/CommonJS syntax used in the wrong kind of file.',
        RangeError: 'A value was outside its allowed range (for example infinite recursion causing "Maximum call stack size exceeded").',
      };
      out.push(f({
        parser: 'node', tier: 3, category: 'runtime', title: `${kind} thrown at runtime`, code: m[2] ?? kind, root: i, start: i, end,
        file: user ? shortPath(user[1] ?? user[4]) : undefined, line: user ? Number(user[2] ?? user[5]) : undefined, col: user ? Number(user[3] ?? user[6]) : undefined,
        message: clip(`${kind}: ${m[3]}`),
        explain: explain[kind] ?? 'The program threw an uncaught exception. The first stack frame in your own code (not node_modules) is where to look.',
        fix: ['Open the file and line shown above and check the value named in the message.', 'Reproduce locally with the same Node.js version as CI.'],
      }));
    }
  }
  return out;
};

/* ------------------------------------------------------------------ TypeScript */
const TSC_A = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/;
const TSC_GLOBAL = /^(?:error )?(TS\d{4}): (.+)$/;
const TSC_B = /^(.+?):(\d+):(\d+) - error (TS\d+): (.*)$/;

const TS_KB: Record<string, { title: string; explain: string; fix: string[] }> = {
  TS2307: { title: 'TypeScript cannot find a module', explain: 'An import points at a package or file TypeScript cannot resolve: not installed, no type declarations, wrong path, or a path alias missing from tsconfig.', fix: ['If it is a package, install it (and its @types/* package if needed).', 'If it is a relative path, check spelling and letter case.', 'For path aliases check `paths` and `baseUrl` in tsconfig.json.'] },
  TS2322: { title: 'Type mismatch: value is not assignable to the declared type', explain: 'You assign (or return) a value whose type does not fit the variable, property or return type. Often caused by a dependency upgrade that changed its types.', fix: ['Compare the two types in the message: the second is what is expected.', 'Fix the value, widen the declared type, or add a narrowing check.', 'If it started after a dependency bump, check that package\'s changelog or pin the previous version.'] },
  TS2339: { title: 'Property does not exist on this type', explain: 'The code reads a property TypeScript does not know exists on that object type (typo, wrong type, or missing narrowing).', fix: ['Check the property name for typos.', 'Narrow the type first (`if ("prop" in x)`), or extend the interface.'] },
  TS2345: { title: 'Argument type does not match the parameter type', explain: 'A function is called with an argument of a type it does not accept.', fix: ['Compare the argument type with the parameter type in the message.', 'Convert or narrow the value before the call.'] },
  TS2304: { title: 'TypeScript cannot find a name', explain: 'The code uses an identifier that is not declared or imported (missing import, missing global types such as @types/node, or a typo).', fix: ['Import the symbol or install the missing @types/* package.', 'Check `types` / `lib` in tsconfig.json.'] },
  TS7006: { title: 'Parameter implicitly has an "any" type', explain: 'strict mode forbids function parameters with no type.', fix: ['Add a type annotation to the parameter.'] },
  TS2551: { title: 'Property does not exist (did you mean another?)', explain: 'A typo in a property name; TypeScript suggests the closest real one.', fix: ['Use the suggested property name from the message.'] },
  TS2554: { title: 'Wrong number of arguments', explain: 'A function was called with more or fewer arguments than it declares.', fix: ['Match the call to the function signature (look for a recent signature change).'] },
  TS2741: { title: 'Required property is missing', explain: 'An object is missing a property its type requires.', fix: ['Add the missing property or make it optional in the type.'] },
  TS2769: { title: 'No overload matches this call', explain: 'None of a function\'s signatures accept these arguments. The detail lines say why for each overload.', fix: ['Read the last "Overload" detail for the closest signature and fix that argument.'] },
  TS18046: { title: 'Value is of type "unknown"', explain: 'A value typed `unknown` is used without checking its type first.', fix: ['Narrow it (typeof / instanceof / a type guard) before use.'] },
  TS2531: { title: 'Object is possibly null', explain: 'strictNullChecks: the value may be null, so you cannot use it directly.', fix: ['Check for null first, or use optional chaining (?.).'] },
  TS18047: { title: 'Value is possibly null', explain: 'strictNullChecks: the value may be null, so you cannot use it directly.', fix: ['Check for null first, or use optional chaining (?.).'] },
  TS6133: { title: 'Unused variable or import', explain: '`noUnusedLocals` / `noUnusedParameters` is enabled, so unused declarations fail the build.', fix: ['Remove the unused name, or prefix it with _ if intentional.'] },
  TS1005: { title: 'Syntax error', explain: 'TypeScript cannot parse the file: a missing bracket, comma or keyword.', fix: ['Look at the exact line and column; the problem is at or just before it.'] },
  TS5083: { title: 'tsconfig.json file cannot be read', explain: 'tsc could not find or parse the configuration file.', fix: ['Check the path passed to `--project` and the JSON syntax.'] },
};

const tsc: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const m = TSC_A.exec(l.text) ?? TSC_B.exec(l.text);
    if (!m) {
      const g = TSC_GLOBAL.exec(l.text);
      if (g) {
        const kb0 = TS_KB[g[1]];
        out.push(f({ parser: 'tsc', tier: 3, category: 'type-error', title: kb0?.title ?? `TypeScript error ${g[1]}`, code: g[1], root: i, message: clip(g[2], 320), explain: kb0?.explain ?? 'The TypeScript compiler reported a project-level error (no source line): usually tsconfig.json or a missing file/option.', fix: kb0?.fix ?? ['Read the message: it names the option or file involved.', 'Run `npx tsc --noEmit` locally.'], commands: ['npx tsc --noEmit'] }));
      }
      continue;
    }
    const [, file, ln, col, code, msg] = m;
    const end = extend(lines, i, 14, (x) => /^\s{2,}\S/.test(x.text) || /^\s*\d+\s*[|│]/.test(x.text) || /^\s+~+/.test(x.text));
    const details = lines.slice(i + 1, end + 1).map((x) => x.text.trim()).filter((x) => x && !/^\d+\s/.test(x) && !/^~+$/.test(x));
    const last = details.filter((d) => /^Type |^Argument|^Property|^Types |^'/.test(d)).pop();
    const kb = TS_KB[code];
    out.push(f({
      parser: 'tsc', tier: 3, category: 'type-error', title: kb?.title ?? `TypeScript error ${code}`, code, file: shortPath(file), line: Number(ln), col: Number(col), root: i, start: i, end,
      message: clip(msg + (last && last !== msg ? ' — ' + last : ''), 320),
      explain: kb?.explain ?? 'The TypeScript compiler found a type error. It points at the exact file, line and column; the text says what it expected versus what it found.',
      fix: kb?.fix ?? ['Open the file at the line shown and read the message from right to left: what was expected, and what was found.', 'Run `npx tsc --noEmit` locally to reproduce.'],
      commands: ['npx tsc --noEmit'],
    }));
  }
  return out;
};

/* ------------------------------------------------------------------ ESLint (stylish) */
const ESLINT_FILE = /^(?:\/|[A-Za-z]:\\|\.{1,2}\/)?[^\s:()]+\.(?:[cm]?[jt]sx?|vue|svelte|astro|mdx?|json|html|css)$/;
const ESLINT_PROBLEM = /^\s+(\d+):(\d+)\s+(error|warning)\s+(.*?)(?:\s{2,}([@\w/.\-]+))?\s*$/;

const ESLINT_KB: Record<string, { explain: string; fix: string[] }> = {
  'no-unused-vars': { explain: 'A variable, import or parameter is declared but never used.', fix: ['Delete it, or prefix with _ if it must stay.'] },
  '@typescript-eslint/no-unused-vars': { explain: 'A variable, import or parameter is declared but never used.', fix: ['Delete it, or prefix with _ if it must stay.'] },
  'no-undef': { explain: 'A name is used but never declared or imported.', fix: ['Import it, or add the right `env`/`globals` to the ESLint config.'] },
  'prefer-const': { explain: 'A `let` variable is never reassigned.', fix: ['Change `let` to `const` (`eslint --fix` does this).'] },
  semi: { explain: 'Semicolon style does not match the configured rule.', fix: ['Run `eslint --fix`.'] },
  'react-hooks/exhaustive-deps': { explain: 'A React hook uses a value that is missing from its dependency array, which can cause stale data.', fix: ['Add the value to the array or restructure the effect.'] },
  'react-hooks/rules-of-hooks': { explain: 'A hook is called conditionally or outside a component/hook.', fix: ['Move the hook call to the top level of the component.'] },
  '@typescript-eslint/no-explicit-any': { explain: 'The code uses the `any` type, which turns off type checking.', fix: ['Use a precise type or `unknown` plus narrowing.'] },
  'import/no-unresolved': { explain: 'An import path cannot be resolved by ESLint.', fix: ['Fix the path, install the package, or configure the resolver.'] },
};

const eslint: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  let file: string | undefined;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo) continue;
    const t = l.text;
    if (ESLINT_FILE.test(t.trim()) && !/^\s/.test(t) && !/^(?:https?:|at )/.test(t)) {
      file = t.trim();
      continue;
    }
    const m = ESLINT_PROBLEM.exec(t);
    if (!m || !file) continue;
    if (m[3] !== 'error') continue;
    const rule = m[5];
    if (!rule && !/^Parsing error/.test(m[4])) continue;
    const kb = rule ? ESLINT_KB[rule] : undefined;
    out.push(f({
      parser: 'eslint', tier: 2, category: 'lint', title: rule ? `ESLint rule "${rule}" failed` : 'ESLint could not parse the file', code: rule, file: shortPath(file), line: Number(m[1]), col: Number(m[2]), root: i, start: Math.max(0, i - 1), end: i,
      message: clip(m[4]),
      explain: (kb?.explain ?? 'A lint rule your project enforces was broken. It is a style/quality check, not a crash.') + ' CI fails because lint errors (not warnings) return a non-zero exit code.',
      fix: kb?.fix ?? ['Fix the line shown, or run `eslint --fix` for auto-fixable rules.', rule ? `Look up the rule "${rule}" to see why it is enforced.` : 'Check for a syntax error near the line.'],
      commands: ['npx eslint . --fix'], docs: rule && !rule.includes('/') ? `https://eslint.org/docs/latest/rules/${rule}` : undefined,
    }));
  }
  return out;
};

/* ------------------------------------------------------------------ Prettier / formatters */
const isSafeFmt = (c: string) => /^[a-z][a-z0-9-]*(?: (?:fmt|format|check|--write|-w))+$/.test(c);
const prettier: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /^\[warn\] Code style issues found in (?:(\d+) files?|the above files?)\./)) {
    const files: string[] = [];
    for (let k = i - 1; k >= 0 && files.length < 50; k--) {
      const w = /^\[warn\] (\S.*)$/.exec(lines[k].text);
      if (!w) break;
      files.unshift(w[1]);
    }
    out.push(f({ parser: 'prettier', tier: 3, category: 'format', title: 'Prettier: files are not formatted', code: 'PRETTIER', file: files[0], root: i, start: i - files.length, end: i, message: clip(`${m[1] ?? files.length} file(s) need formatting: ${files.slice(0, 3).join(', ')}${files.length > 3 ? '…' : ''}`), explain: 'The CI check `prettier --check` found files that are not formatted exactly the way Prettier would write them. Nothing is broken; the formatting just differs.', fix: ['Run Prettier locally and commit the result.', 'Add a pre-commit hook or editor "format on save" so this does not recur.'], commands: ['npx prettier --write .'] }));
  }
  for (const [i, m] of scan(ctx, /File is not formatted\. Run `([^`]+)`/)) {
    out.push(f({ parser: 'prettier', tier: 3, category: 'format', title: 'Formatter check failed: file is not formatted', code: 'FORMAT', root: i, message: clip(lines[i].text), explain: 'A formatting check (dprint) found a file that is not formatted. It is a style failure, not a code bug.', fix: [`Run \`${isSafeFmt(m[1]) ? m[1] : 'your formatter'}\` and commit the changes.`], commands: [isSafeFmt(m[1]) ? m[1] : undefined] }));
  }
  return out;
};

export const nodeParsers: Record<string, Parser> = { npm, pnpm, yarn, nodeRuntime, tsc, eslint, prettier };

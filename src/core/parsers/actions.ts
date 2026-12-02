import type { Finding, Parser } from '../types';
import { blank, clip, extend, f, ph, scan, sh, shortPath, textOf } from '../util';

const EXIT_ONLY = /^(?:Process completed with exit code \d+|The process '.+' failed with exit code \d+)\.?$/;
const POLICY = /\b(PR|pull request|label|milestone|changelog|release[- ]notes?|assigned|banned|size limit|title|semantic|CLA|signed[- ]off|DCO|trailer|run-ci)\b/i;

/* ------------------------------------------------------------------ shell */
const shell: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /^(?:\S+: )?(?:line \d+: )?([\w./@+-]+): (?:command )?not found$/)) {
    if (/^(?:Error|Warning)/.test(m[1])) continue;
    out.push(f({ parser: 'shell', tier: 3, category: 'config', title: `Command not found: ${m[1]}`, code: '127', root: i, message: clip(lines[i].text), explain: `The step runs "${m[1]}" but no such program is installed on the runner (or it is not on PATH). Exit code 127 always means "command not found".`, fix: [`Install it in an earlier step (setup action, apt-get install, npm i -g, or a local devDependency run via npx).`, 'Check for a typo and for the right working directory.', 'On Windows/macOS runners the tool set differs from Ubuntu.'] }));
  }
  for (const [i, m] of scan(ctx, /^(?:\S+: )?(?:line \d+: )?(\.?\/?[\w./-]+): Permission denied$/)) {
    out.push(f({ parser: 'shell', tier: 3, category: 'config', title: `Permission denied running ${m[1]}`, code: '126', root: i, message: clip(lines[i].text), explain: 'The script file is not marked executable (git did not record the executable bit) or you are running a directory.', fix: ['Make it executable and commit: `git update-index --chmod=+x <file>`.', 'Or run it explicitly with `bash <file>`.'], commands: [sh`chmod +x ${m[1]}`, sh`git update-index --chmod=+x ${m[1]}`] }));
  }
  for (const [i, m] of scan(ctx, /^(?:\S+: )?(?:line \d+: )?(?:cd: )?([\w./@~-]+): No such file or directory$/)) {
    out.push(f({ parser: 'shell', tier: 3, category: 'config', title: `No such file or directory: ${m[1]}`, code: 'ENOENT', root: i, message: clip(lines[i].text), explain: 'The step refers to a path that does not exist on the runner: a wrong working directory, a file that is not committed, or output from an earlier step that did not run.', fix: ['Check the path (case matters on Linux) and the step\'s `working-directory`.', 'Make sure the file is committed and not git-ignored.'] }));
  }
  return out;
};

/* ------------------------------------------------------------------ GitHub Actions / runner / infra */
const infra: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  const push = (i: number, o: Omit<Parameters<typeof f>[0], 'parser' | 'root' | 'message'> & { message?: string }) => out.push(f({ parser: 'actions', root: i, message: o.message ?? clip(lines[i].text, 300), ...o }));
  for (const [i] of scan(ctx, /No space left on device|ENOSPC/)) push(i, { tier: 3, category: 'infra', title: 'The runner ran out of disk space', code: 'ENOSPC', explain: 'The hosted runner\'s disk is full (large builds, Docker layers, caches or artifacts).', fix: ['Free space first: remove unused toolchains (e.g. /usr/share/dotnet, /opt/ghc) or run `docker system prune -af`.', 'Reduce build output or use a larger runner.'] });
  for (const [i] of scan(ctx, /Resource not accessible by integration/)) push(i, { tier: 3, category: 'config', title: 'GITHUB_TOKEN lacks the required permission', code: 'PERMISSIONS', explain: 'The workflow tried an API call (comment, push, release, deploy) that the automatic token is not allowed to do. This is common on pull requests from forks and when `permissions:` is restrictive.', fix: ['Add the needed scope to the workflow/job `permissions:` block (e.g. `contents: write`, `pull-requests: write`).', 'For fork PRs use a `pull_request_target` workflow carefully, or skip the step.', 'Check Settings > Actions > Workflow permissions.'] });
  for (const [i, m] of scan(ctx, /Input required and not supplied: (\S+)/)) push(i, { tier: 3, category: 'config', title: `Action input "${m[1]}" is empty`, code: 'INPUT_MISSING', explain: `An action needs the input "${m[1]}" but received nothing. Most often the value comes from a secret that is not defined, or is unavailable on fork pull requests.`, fix: ['Define the secret under Settings > Secrets and variables > Actions.', 'Secrets are not passed to workflows triggered by forks.', 'Check the `with:` block for a typo in the input name.'] });
  for (const [i, m] of scan(ctx, /Unable to resolve action `?([^`\s,]+)`?, (?:unable to find version|repository not found)/)) push(i, { tier: 3, category: 'config', title: `Cannot resolve action ${m[1]}`, code: 'ACTION_NOT_FOUND', explain: 'The workflow references an action or version tag that does not exist (typo, deleted tag, private repository).', fix: ['Check owner/repo and the @version in the `uses:` line.', 'For private actions make sure the repo allows access from this repository.'] });
  for (const [i] of scan(ctx, /could not read Username for 'https:\/\/github\.com'|Permission denied \(publickey\)|remote: Repository not found|fatal: repository '.+' not found|Host key verification failed/)) push(i, { tier: 3, category: 'config', title: 'git could not authenticate to a repository', code: 'GIT_AUTH', explain: 'A checkout/clone/push step could not access a repository: missing token, a private submodule/dependency, or a wrong URL.', fix: ['For private repos/submodules give checkout a token with access (`token:` input or a deploy key).', 'Check the repository URL.'] });
  for (const [i] of scan(ctx, /Credentials could not be loaded|Could not load credentials from any providers|Az CLI Login failed|Login failed with Error:.*(?:client-id|tenant-id|credentials)|google-github-actions\/auth failed with|the GitHub Action workflow must specify exactly one of "workload_identity_provider" or "credentials_json"/i)) push(i, { tier: 3, category: 'config', title: 'Cloud login failed: credentials are missing or not available', code: 'CLOUD_AUTH', explain: 'A cloud login action (AWS, Azure or Google Cloud) received no usable credentials. Usually the secret it reads is not defined in this repository, is misspelled, or is not passed to workflows triggered from forks. With OIDC, the job may be missing `permissions: id-token: write`.', fix: ['Check the secret names in the action\'s `with:` block against Settings > Secrets and variables > Actions.', 'Secrets are not available to pull requests from forks: skip the step there with an `if:` condition.', 'Using OIDC? Add `permissions: id-token: write` (and `contents: read`) to the job.'] });
  for (const [i] of scan(ctx, /API rate limit exceeded|secondary rate limit/i)) push(i, { tier: 3, category: 'network', title: 'GitHub API rate limit exceeded', code: 'RATE_LIMIT', explain: 'Too many unauthenticated or parallel API calls from this token/IP.', fix: ['Pass `GITHUB_TOKEN` to the tool so it is authenticated.', 'Reduce parallel jobs or retry later.'] });
  for (const [i] of scan(ctx, /exceeded the maximum execution time of (\d+) minutes|The job was canceled because|timed out after (\d+) minutes/i)) push(i, { tier: 3, category: 'infra', title: 'The job hit its time limit', code: 'TIMEOUT', explain: 'The job ran longer than `timeout-minutes` (or GitHub\'s own cap) and was stopped. Often something is hanging (a server that never exits, waiting for input).', fix: ['Find the last output before the stall: that is what hung.', 'Add timeouts to network/test steps; do not leave dev servers running in the foreground.', 'Raise `timeout-minutes` only if the work is legitimately slow.'] });
  for (const [i] of scan(ctx, /The runner has received a shutdown signal|The hosted runner lost communication|runner .* lost/i)) push(i, { tier: 3, category: 'infra', title: 'The runner was shut down or lost', code: 'RUNNER_LOST', explain: 'The machine running the job disappeared (preemption, out-of-memory, or a GitHub incident). It is usually not your code.', fix: ['Re-run the failed job.', 'If it repeats, check memory usage (OOM) and https://www.githubstatus.com.'] });
  for (const [i, m] of scan(ctx, /(?:^|\s)(?:Killed|.*exit code 137)\s*$/)) {
    if (!/Killed$|137/.test(lines[i].text)) continue;
    if (lines[i].level === 'error' && !/137/.test(lines[i].text)) continue;
    push(i, { tier: 3, category: 'infra', title: 'The process was killed (likely out of memory)', code: '137', explain: 'Exit code 137 / "Killed" means the Linux OOM killer stopped the process because it used more memory than the runner has (7 GB on standard runners).', fix: ['Lower parallelism (fewer test workers/build threads).', 'Cap memory usage or split the job; use a larger runner if needed.'] });
  }
  for (const [i, m] of scan(ctx, /\b(ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN)\b.*?(\S+:\d+|\S+\.\S+)?/)) {
    if (/npm (?:ERR!|error)/.test(lines[i].text)) continue;
    const refused = m[1] === 'ECONNREFUSED';
    push(i, { tier: 2, category: 'network', title: refused ? 'Connection refused: a service the job needs is not reachable' : `Network error (${m[1]})`, code: m[1], explain: refused ? 'The job tried to connect to a host/port where nothing is listening: a database or API service that has not started yet, the wrong port, or a server step that exited.' : 'A network call failed (DNS, timeout or reset). Often transient on shared runners.', fix: refused ? ['Start the service (service container) and wait for it to be healthy before the step that uses it.', 'Check the host/port in your config (use the service name, not localhost, inside containers).'] : ['Re-run the job.', 'Add retries/backoff to downloads.'] });
  }
  for (const [i] of scan(ctx, /HTTP Error 5\d\d|\b50[234] (?:Bad Gateway|Service Unavailable|Gateway Time-?out)/i)) push(i, { tier: 2, category: 'network', title: 'A remote server returned a 5xx error', code: '5xx', explain: 'An upstream service (package index, artifact store, API) failed. This is not your code; it is usually transient.', fix: ['Re-run the job after a few minutes.', 'Add retries, or cache the downloaded artifact.'] });
  return out;
};

/* ------------------------------------------------------------------ build tools & misc */
const misc: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (const [i, m] of scan(ctx, /^FAIL: (\/\/\S+) \(Exit (\d+)\)|^ERROR: (\S+BUILD(?:\.bazel)?:\d+:\d+): (.*)$/)) {
    out.push(f({ parser: 'bazel', tier: 2, category: m[1] ? 'test' : 'build', title: m[1] ? `Bazel test failed: ${m[1]}` : 'Bazel build error', code: m[2] ? `exit ${m[2]}` : undefined, root: i, message: clip(lines[i].text, 300), explain: m[1] ? 'A Bazel test target failed. Bazel prints the path to its test.log; the useful output is in that log, not this summary.' : 'Bazel could not build a target.', fix: ['Open the test.log path printed on the line after FAIL (or re-run with `--test_output=errors`).', 'Run: bazel test <target> --test_output=errors'], commands: m[1] ? [sh`bazel test ${m[1]} --test_output=errors`] : undefined }));
  }
  // terraform
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].echo) continue;
    const m = /^[│|] ?Error: (.+)$/.exec(lines[i].text);
    if (!m) continue;
    const end = extend(lines, i, 14, (x) => /^[│|╵╷]/.test(x.text));
    const onLine = lines.slice(i, end + 1).map((x) => /on (\S+\.tf(?:vars)?) line (\d+)/.exec(x.text)).find(Boolean);
    out.push(f({ parser: 'terraform', tier: 3, category: 'config', title: `Terraform error: ${clip(m[1], 90)}`, code: 'TF', file: onLine?.[1], line: onLine ? Number(onLine[2]) : undefined, root: i, start: i, end, message: clip(textOf(lines, i, end, 3).replace(/[│|]/g, ''), 300), explain: 'Terraform stopped while validating, planning or applying. The block names the resource and the file/line.', fix: ['Read the resource and attribute named in the block.', 'Run `terraform validate` and `terraform plan` locally.'], commands: ['terraform validate'] }));
  }
  // generic file:line: message lint (docs lint, yamllint, etc.)
  for (const [i, m] of scan(ctx, /^(\S+\.(?:txt|rst|md|ya?ml|toml|json|html|css|scss|sh)):(\d+)(?::(\d+))?: (?:\[?(?:error|ERROR|warning)\]? ?:? ?)?(.+)$/)) {
    if (/^https?:/.test(m[1]) || /^\d{2}:\d{2}/.test(m[4])) continue;
    out.push(f({ parser: 'lint-generic', tier: 2, category: 'lint', title: `Lint problem in ${shortPath(m[1])}:${m[2]}`, file: shortPath(m[1]), line: Number(m[2]), col: m[3] ? Number(m[3]) : undefined, root: i, message: clip(m[4], 300), explain: 'A linter/checker reported a problem at this file and line. The text in parentheses at the end (when present) is the rule name.', fix: ['Open the file at the line shown and fix what the message says.', 'Run the same lint command locally (see the failing step\'s command) to confirm.'] }));
  }
  return out;
};

/* ------------------------------------------------------------------ GitHub annotations & exit codes (generic) */
const EXIT_HINT: Record<number, string> = {
  1: 'A general failure: the command reported an error. The real message is in the lines above.',
  2: 'The command was misused or a build tool (make, pytest, bash) reported errors. Look above for the first error.',
  126: 'The command was found but could not be executed (permissions or wrong format).',
  127: 'Command not found: the program is not installed or not on PATH.',
  128: 'A git command failed (authentication, missing ref or repo).',
  130: 'The process was interrupted (Ctrl-C / cancel).',
  137: 'The process was killed, usually because it ran out of memory.',
  139: 'The program crashed with a segmentation fault.',
  143: 'The process was terminated (SIGTERM), for example by a cancelled run or a timeout.',
};

const generic: Parser = (ctx) => {
  const out: Finding[] = [];
  const { lines } = ctx;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.echo || l.level !== 'error') continue;
    const t = l.text.trim();
    if (!t) continue;
    const exit = /(?:exit code|Error 1|Error 2)/.test(t) && EXIT_ONLY.test(t);
    if (exit) {
      const code = Number(/exit code (\d+)/.exec(t)?.[1] ?? 1);
      out.push(f({ parser: 'exit-code', tier: 1, category: 'unknown', title: `The step exited with code ${code}`, code: String(code), root: i, message: t, explain: (EXIT_HINT[code] ?? 'The command ended with a non-zero exit code.') + ' This line only says that something failed; it is not the cause.', fix: ['Scroll up from this line to the first error message printed by the command.'] }));
      continue;
    }
    if (/^(?:\S+\.\w+:\d+:\d+:|\d+:\d+\s+error|Error: Process completed)/.test(t)) continue; // handled elsewhere (linter lines)
    const policy = POLICY.test(t) && !/\.(?:js|ts|py|go|rs|java|c|cpp):\d+/.test(t);
    out.push(f({
      parser: 'annotation', tier: policy ? 2 : 1, category: policy ? 'policy' : 'unknown', title: policy ? 'A repository policy check failed (not a code error)' : 'The workflow reported an error', code: policy ? 'POLICY' : undefined, root: i, message: clip(t, 360),
      explain: policy ? 'This is a custom check written by the repository maintainers (PR title, labels, milestone, changelog, size limit, assignment …). Your code did not break; a rule about the pull request did. The message tells you exactly what the rule wants.' : 'The job printed an explicit error annotation (##[error]). No specialised parser recognised the tool, so here is the message as the workflow reported it.',
      fix: policy ? ['Do what the message says (add the label/milestone/changelog entry, fix the title format, shrink or split the PR, get assigned to the issue).', 'Then push a small change or re-run the check.'] : ['Read the message and the lines just above it.', 'If it is tool output, run the same command locally.'],
    }));
  }
  for (const [i, m] of scan(ctx, /^make: \*\*\* \[(.+?)\] Error (\d+)/)) {
    out.push(f({ parser: 'make', tier: 1, category: 'build', title: 'A make target failed', code: 'make', root: i, message: clip(lines[i].text), explain: 'make reports that the recipe for this target failed. It is only the messenger: the real error is printed above it.', fix: ['Scroll up to the first error above this line.'] }));
  }
  for (const [i, m] of scan(ctx, /^\s*(\w[\w-]*): FAIL code (\d+)/)) {
    out.push(f({ parser: 'tox', tier: 1, category: 'test', title: `tox environment "${m[1]}" failed`, code: 'tox', root: i, message: clip(lines[i].text), explain: 'tox ran this environment and its command returned a failure. The real error is printed above.', fix: [`Run \`tox -e ${ph(m[1], 'env')}\` locally.`, 'Read the output above this line.'] }));
  }
  for (const [i, m] of scan(ctx, /^(?:\[ELIFECYCLE\]|ELIFECYCLE)\s+Command failed/)) {
    out.push(f({ parser: 'elifecycle', tier: 1, category: 'build', title: 'A package script failed', code: 'ELIFECYCLE', root: i, message: clip(lines[i].text), explain: 'The package manager reports that its script exited with an error. The real error is printed above this line.', fix: ['Scroll up from here to the first error.'] }));
  }
  return out;
};

/* ------------------------------------------------------------------ last resort: an error-looking line in the failing step
   Only used for tools no parser knows. It is a lead (tier 1), labelled as such, and it ranks above the bare
   "exit code N" wrapper because it sits above it. Skipped when the step already printed an explicit ##[error]. */
const LEAD = /\b(?:fatal|error|errors|failed|failure|exception|panic|cannot|could not|unable to|denied|not found|refused|invalid)\b/i;
const NOT_LEAD = /^(?:npm WARN|warning|WARN|DEBUG|INFO|\s*at )|\.\.\. (?:ok|ignored)\s*$|should panic|\b0 (?:errors?|failed|failures)\b|\berrors?: 0\b|--?(?:fail|error)\S*|continue-on-error|ignore[_-]?errors?|if: failure\(\)/i;
const lead: Parser = (ctx) => {
  const { lines, regions } = ctx;
  let exitIdx = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].level === 'error' && EXIT_ONLY.test(lines[i].text.trim())) { exitIdx = i; break; }
  const r = regions.find((x) => exitIdx >= x.start && exitIdx <= x.end);
  const from = r ? r.start + 1 : Math.max(0, (exitIdx < 0 ? lines.length : exitIdx) - 80);
  const to = exitIdx < 0 ? lines.length - 1 : exitIdx - 1;
  for (let i = from; i <= to; i++) if (lines[i].level === 'error' && !lines[i].echo) return [];
  for (let i = from; i <= to; i++) {
    const l = lines[i];
    const t = l.text.trim();
    if (l.echo || l.level || !t || t.length < 8 || t.startsWith('##[') || /^Run \S/.test(t)) continue;
    if (!LEAD.test(t) || NOT_LEAD.test(t)) continue;
    return [f({ parser: 'lead', tier: 1, category: 'unknown', title: 'Possible error line (no parser recognised this tool)', root: i, message: clip(t, 300), explain: 'RedLight has no rule for this tool, so this is simply the first line in the failing step that looks like an error. It is a lead to check, not a diagnosis.', fix: ['Read this line and the few lines around it in the full log below.', 'Run the same command locally to see the full error.', 'If this is the wrong line, look for the last output before the step stopped.'] })];
  }
  return [];
};

export const actionsParsers: Record<string, Parser> = { shell, infra, misc, generic, lead };
export type { Finding };

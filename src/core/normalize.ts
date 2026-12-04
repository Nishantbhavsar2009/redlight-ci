import type { CiSystem, LogLine, Level, Region } from './types';
import { redactSecrets } from './secrets';

const ANSI = /(?:\x1b|\^\[)\[[0-9;?]*[ -/]*[@-~]/g;
// ISO timestamps: GitHub/Azure `2026-…Z `, Jenkins timestamper `[2026-…Z] `, GitLab FF_TIMESTAMPS `2026-…Z 00O `
const TS = /^\[?\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z\]?(?: [0-9a-f]{2}[OE]\+?(?= |$))? ?/;
/** GitLab collapsible-section markers that survive when a trace is copied without its carriage returns. */
const GL_SECTION = /^section_(?:start|end):\d+:[\w.-]+(?:\[[^\]]*\])?/;
/** Final exit markers printed by other CI systems (GitLab runner, Jenkins Pipeline, CircleCI). */
const FOREIGN_EXIT = /^(?:ERROR: Job failed: (?:command terminated with )?exit code \d+|ERROR: script returned exit code \d+|Exited with code (?:exit status )?\d+)$/;

export const CI_NAMES: Record<CiSystem, string> = { github: 'GitHub Actions', gitlab: 'GitLab CI', jenkins: 'Jenkins', circleci: 'CircleCI', azure: 'Azure Pipelines' };
const GH_PREFIX = /^([^\t\n]{1,200})\t([^\t\n]{0,200})\t(.*)$/;
const CMD = /^##\[(error|warning|notice|debug)\]/;
/** GitHub's web log viewer renders `##[error]Process completed…` as `Error: Process completed…` when copied. */
const UI_EXIT = /^Error: ((?:Process completed with exit code \d+|The process '.+' failed with exit code \d+)\.?)$/;
const BUILDKIT = /^#\d+ (?:\d+\.\d+ )?/;

/** Parsers see at most this many characters of one line: head and tail, with an explicit omission marker. */
export const MAX_LINE = 4000;
const HALF = MAX_LINE / 2;

/**
 * Defensive cap so no parser regex can stall the tab on a huge single line. Supported secrets are masked first,
 * so a cut can never leave a fragment of one that the masker would no longer recognise. `raw`/`disp` keep the
 * original for the local log viewer.
 */
export function capLine(text: string): string {
  if (text.length <= MAX_LINE) return text;
  const t = redactSecrets(text).text;
  if (t.length <= MAX_LINE) return t;
  return `${t.slice(0, HALF)} … [${t.length - 2 * HALF} characters not analysed] … ${t.slice(-HALF)}`;
}

export function stripAnsi(s: string): string {
  return s.replace(ANSI, '');
}

/** Turn arbitrary pasted CI output into cleaned lines. Never throws. */
export function normalize(input: string): LogLine[] {
  const rawLines = input.replace(/^﻿/, '').split(/\r?\n/);
  // detect `gh run view --log-failed` format: job<TAB>step<TAB>text
  let ghHits = 0;
  let seen = 0;
  for (const l of rawLines) {
    if (!l.trim()) continue;
    if (++seen > 60) break;
    if (GH_PREFIX.test(l)) ghHits++;
  }
  const gh = seen > 0 && ghHits / seen > 0.6;

  const out: LogLine[] = [];
  let inEcho = false;
  let echoFrom = -1;
  // an echo block that never reaches ##[endgroup] was not an echo block (truncated/hand-edited log): undo it
  const unEcho = () => { if (inEcho) for (let k = echoFrom; k < out.length; k++) out[k].echo = undefined; };
  for (let i = 0; i < rawLines.length; i++) {
    let raw = rawLines[i];
    let job: string | undefined;
    if (gh) {
      const m = GH_PREFIX.exec(raw);
      if (m) {
        job = m[1];
        raw = m[3];
      }
    }
    raw = raw.replace(/^﻿/, '');
    // carriage-return progress bars: keep the last segment
    const cr = raw.lastIndexOf('\r');
    const visible = cr >= 0 ? raw.slice(cr + 1) || raw.slice(0, cr) : raw;
    const disp = visible.replace(TS, '').replace(GL_SECTION, '');
    let text = stripAnsi(visible).replace(TS, '').replace(GL_SECTION, '');
    let level: Level | undefined;
    const c = CMD.exec(text);
    if (c) {
      level = c[1] as Level;
      text = text.slice(c[0].length);
    } else {
      const u = UI_EXIT.exec(text);
      if (u) { level = 'error'; text = u[1]; }
      else if (FOREIGN_EXIT.test(text)) level = 'error';
    }
    text = capLine(text);
    const line: LogLine = { n: i + 1, raw: rawLines[i], disp, text, level, job };
    if (text.startsWith('##[group]')) {
      unEcho();
      inEcho = /^##\[group\]Run /.test(text);
      echoFrom = out.length + 1;
    } else if (text.startsWith('##[endgroup]')) {
      inEcho = false;
    } else if (inEcho) {
      line.echo = true;
    }
    // BuildKit step output: "#12 3.45 npm ERR! ..." -> inner tool text
    if (!inEcho) {
      const b = BUILDKIT.exec(text);
      if (b && text.length > b[0].length) line.text = text.slice(b[0].length);
    }
    out.push(line);
  }
  unEcho();
  // trailing empty line from final newline
  while (out.length && out[out.length - 1].raw === '') out.pop();
  markStepHeaders(out, detectCi(out));
  return out;
}

/**
 * Which CI system printed this log. Markers are scored rather than first-match-wins: one echoed line from another
 * system must not relabel a log. Strong GitHub signals (job prefixes from `gh run view`, `##[group]Run`, the
 * "Process completed with exit code" footer) always win; otherwise the system with the most marker points wins
 * (exit lines and section headers 3, other markers 1). Plain tool output: undefined.
 */
export function detectCi(lines: LogLine[]): CiSystem | undefined {
  const score: Record<Exclude<CiSystem, 'github'>, number> = { gitlab: 0, jenkins: 0, circleci: 0, azure: 0 };
  let githubWeak = 0;
  for (const l of lines) {
    const t = l.text;
    if (l.job !== undefined || t.startsWith('##[group]Run ') || (l.level === 'error' && /^(?:Process completed|The process '.+' failed) with exit code \d+/.test(t))) return 'github';
    if (/^##\[section\](?:Starting|Finishing): /.test(t)) score.azure += 3;
    else if (/^ERROR: Job failed: /.test(t) || /^section_start:\d+:/.test(stripAnsi(l.raw).replace(TS, ''))) score.gitlab += 3;
    else if (/^Running with gitlab-runner |^Executing "step_script" stage/.test(t)) score.gitlab += 1;
    else if (/^ERROR: script returned exit code \d+$|^Finished: (?:FAILURE|SUCCESS|UNSTABLE|ABORTED|NOT_BUILT)$/.test(t)) score.jenkins += 3;
    else if (/^\[Pipeline\] /.test(t)) score.jenkins += 1;
    else if (/^Exited with code (?:exit status )?\d+$/.test(t)) score.circleci += 3;
    else if (/^#!\/bin\/(?:ba)?sh -eo pipefail$/.test(t)) score.circleci += 1;
    else if (t.startsWith('##[group]')) githubWeak++;
  }
  let best: CiSystem | undefined;
  let top = 0;
  for (const [k, v] of Object.entries(score) as [CiSystem, number][]) if (v > top) { best = k; top = v; }
  return best ?? (githubWeak ? 'github' : undefined);
}

/** Non-GitHub step headers. Only applied once that system is detected, so `$ ` / `+ ` program output elsewhere is untouched. */
function markStepHeaders(lines: LogLine[], ci: CiSystem | undefined) {
  const header = ci === 'gitlab' ? /^\$ (\S.*)$/ : ci === 'jenkins' ? /^\+ (\S.*)$/ : ci === 'azure' ? /^##\[section\]Starting: (.+)$/ : undefined;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (header) {
      const m = header.exec(l.text);
      if (m) l.stepTitle = m[1].trim();
    } else if (ci === 'circleci' && /^#!\/bin\/(?:ba)?sh -eo pipefail$/.test(l.text)) {
      // CircleCI prints the step's shell shebang, then the command itself
      const next = lines.slice(i + 1).find((x) => x.text.trim());
      l.stepTitle = next ? next.text.trim() : 'unknown command';
    }
  }
}

/** A final "the step failed" line from any supported CI system (only meaningful on error-level lines). */
export const EXIT_MARK = /^(?:Process completed with exit code \d+|The process '.+' failed with exit code \d+|ERROR: Job failed: (?:command terminated with )?exit code \d+|ERROR: script returned exit code \d+|Exited with code (?:exit status )?\d+|[\w.-]+ exited with code '\d+')\.?$/;

export function exitCodeOf(text: string): number | undefined {
  const m = /(?:exit code|exit status|exited with code) '?(\d+)/i.exec(text);
  return m ? Number(m[1]) : undefined;
}

/**
 * Find the step(s) that actually failed: from the last `##[group]Run ...` header before an
 * exit-code error marker, to the next step boundary. Logs without GitHub markers yield no regions
 * (analysis then covers the whole log).
 */
export function findRegions(lines: LogLine[]): { regions: Region[]; exitCode?: number } {
  const regions: Region[] = [];
  let exitCode: number | undefined;
  // logs copied from GitHub's web viewer have no ##[group] markers; their step headers read "Run <command>"
  const uiCopy = !lines.some((l) => l.text.startsWith('##[group]'));
  const isStart = (l: LogLine) => l.stepTitle !== undefined || l.text.startsWith('##[group]Run ') || l.text.startsWith('##[group]Post ') || l.text === 'Post job cleanup.' || (uiCopy && /^Run \S/.test(l.text));
  const seenStart = new Set<number>();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.level !== 'error' || !EXIT_MARK.test(l.text)) continue;
    exitCode ??= exitCodeOf(l.text);
    // walk back to the step header, never past the start of this job's contiguous block: without a header the
    // region starts where the job starts (not at global line 0, which would belong to another job)
    let s = i;
    while (s > 0 && !isStart(lines[s]) && lines[s - 1].job === l.job) s--;
    const headed = isStart(lines[s]);
    const start = s;
    if (seenStart.has(start)) continue;
    seenStart.add(start);
    // walk forward to next step boundary
    let e = i;
    while (e + 1 < lines.length && !isStart(lines[e + 1]) && lines[e + 1].job === l.job) e++;
    // no header: leave the step unknown rather than presenting the first log line as a step name
    const title = headed ? lines[start].stepTitle ?? lines[start].text.replace(/^##\[group\]/, '').replace(/^Run /, '') : 'unknown (no step header in the pasted log)';
    regions.push({ start, end: e, title: title.slice(0, 160), job: l.job });
  }
  regions.forEach((r, idx) => {
    for (let k = r.start; k <= r.end; k++) lines[k].step = idx;
  });
  return { regions, exitCode };
}

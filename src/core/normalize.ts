import type { LogLine, Level, Region } from './types';

const ANSI = /(?:\x1b|\^\[)\[[0-9;?]*[ -/]*[@-~]/g;
const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ?/;
const GH_PREFIX = /^([^\t\n]{1,200})\t([^\t\n]{0,200})\t(.*)$/;
const CMD = /^##\[(error|warning|notice|debug)\]/;
/** GitHub's web log viewer renders `##[error]Process completed…` as `Error: Process completed…` when copied. */
const UI_EXIT = /^Error: ((?:Process completed with exit code \d+|The process '.+' failed with exit code \d+)\.?)$/;
const BUILDKIT = /^#\d+ (?:\d+\.\d+ )?/;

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
    const disp = visible.replace(TS, '');
    let text = stripAnsi(visible).replace(TS, '');
    let level: Level | undefined;
    const c = CMD.exec(text);
    if (c) {
      level = c[1] as Level;
      text = text.slice(c[0].length);
    } else {
      const u = UI_EXIT.exec(text);
      if (u) { level = 'error'; text = u[1]; }
    }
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
  return out;
}

const EXIT_MARK = /^(?:Process completed with exit code \d+|The process '.+' failed with exit code \d+)\.?$/;

export function exitCodeOf(text: string): number | undefined {
  const m = /exit code (\d+)/.exec(text);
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
  const isStart = (l: LogLine) => l.text.startsWith('##[group]Run ') || l.text.startsWith('##[group]Post ') || l.text === 'Post job cleanup.' || (uiCopy && /^Run \S/.test(l.text));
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
    const title = headed ? lines[start].text.replace(/^##\[group\]/, '').replace(/^Run /, '') : 'unknown (no step header in the pasted log)';
    regions.push({ start, end: e, title: title.slice(0, 160), job: l.job });
  }
  regions.forEach((r, idx) => {
    for (let k = r.start; k <= r.end; k++) lines[k].step = idx;
  });
  return { regions, exitCode };
}

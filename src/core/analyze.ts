import { normalize, findRegions, detectCi } from './normalize';
import type { Analysis, Ctx, Finding, LogLine, Parser } from './types';
import { nodeParsers } from './parsers/node';
import { jsTestParsers } from './parsers/jstest';
import { pythonParsers } from './parsers/python';
import { systemParsers } from './parsers/systems';
import { actionsParsers } from './parsers/actions';

export const PARSERS: Record<string, Parser> = {
  ...nodeParsers,
  ...jsTestParsers,
  ...pythonParsers,
  ...systemParsers,
  ...actionsParsers,
};

export function groupKey(f: Finding, lines?: LogLine[]): string {
  // different suites/files that fail in the same way are different findings, not duplicates
  const fileKey = f.code === 'SUITE_FAILED' || f.code === 'COLLECTION' ? f.file ?? '' : '';
  // grouping never crosses a job or a failed step: every failed job/step keeps its own selectable finding
  const at = lines?.[f.root];
  const scope = at ? `${at.job ?? ''}|${at.step ?? ''}|` : '';
  return `${scope}${f.parser}|${f.code ?? ''}|${f.parser === 'tsc' || f.parser === 'go-build' ? '' : f.title}|${fileKey}`;
}

/** Findings that merely re-print a runtime exception inside a test report. */
const TEST_REPORTERS = new Set(['jest', 'vitest', 'playwright', 'pytest']);
const RUNTIME_ECHO = new Set(['node', 'python']);

function inRegion(ctx: Ctx, idx: number): boolean {
  return ctx.regions.some((r) => idx >= r.start && idx <= r.end);
}

/** Drop findings whose root line sits inside a better-or-equal finding's block. */
function dedupe(all: Finding[]): Finding[] {
  const sorted = [...all].sort((a, b) => b.tier - a.tier || a.root - b.root);
  const kept: Finding[] = [];
  for (const x of sorted) {
    // a block may hide another finding only if it is strictly more specific, or if it is a test report
    // that merely echoes a runtime exception. Equal-tier look-alikes from other parsers never erase each other.
    const covered = kept.some((k) => k !== x && x.root >= k.start && x.root <= k.end && !(k.root === x.root && k.parser === x.parser) &&
      (k.tier > x.tier || (k.tier === x.tier && TEST_REPORTERS.has(k.parser) && RUNTIME_ECHO.has(x.parser))));
    const dup = kept.some((k) => k.root === x.root && k.parser === x.parser && k.title === x.title);
    if (!covered && !dup) kept.push(x);
  }
  return kept;
}

/**
 * Evidence earlier in the SAME job that may relate to the primary finding. Today: npm EBADENGINE warnings next to a
 * syntax/module error. We only quote what the log states (package, required range, current version) and only
 * prescribe a runtime change when the printed current version is demonstrably below the printed requirement.
 */
const ENGINE = /current: \{ node: '(v?[\d.]+)'/;
const ENGINE_PKG = /package: '([^']+)'/;
const ENGINE_REQ = /required: \{ node: '([^']+)'/;
const MODERN_SYNTAX = /SyntaxError|Unexpected token|ERR_REQUIRE_ESM|ERR_UNKNOWN_FILE_EXTENSION|is not a function|structuredClone is not defined|fetch is not defined/;

type V = [number, number, number];
const parseV = (s: string): V | undefined => {
  const m = /^v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?$/.exec(s.trim());
  if (!m) return undefined;
  return [Number(m[1]), m[2] && /^\d+$/.test(m[2]) ? Number(m[2]) : 0, m[3] && /^\d+$/.test(m[3]) ? Number(m[3]) : 0];
};
const cmp = (a: V, b: V) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** 'ok' | 'below' (current < every allowed range) | 'other' (above, disjoint or unparseable). */
export function engineVerdict(current: string, range: string): 'ok' | 'below' | 'other' {
  const cur = parseV(current);
  if (!cur) return 'other';
  let allBelow = true;
  for (const alt of range.split('||')) {
    const sets = alt.trim().split(/\s+/).filter(Boolean);
    if (!sets.length) return 'other';
    let ok = true;
    let belowLower = false;
    for (const c of sets) {
      const m = /^(\^|~|>=|<=|>|<|=)?(v?[\d.x*]+)$/.exec(c);
      const v = m && parseV(m[2]);
      if (!m || !v) return 'other';
      const op = m[1] ?? '=';
      const partsGiven = m[2].replace(/^v/, '').split('.').filter((x) => /^\d+$/.test(x)).length;
      if (op === '^') { if (cmp(cur, v) < 0) { ok = false; belowLower = true; } else if (cur[0] !== v[0] && v[0] > 0) ok = false; }
      else if (op === '~') { if (cmp(cur, v) < 0) { ok = false; belowLower = true; } else if (cur[0] !== v[0] || cur[1] !== v[1]) ok = false; }
      else if (op === '>=') { if (cmp(cur, v) < 0) { ok = false; belowLower = true; } }
      else if (op === '>') { if (cmp(cur, v) <= 0) { ok = false; belowLower = true; } }
      else if (op === '<=') { if (cmp(cur, v) > 0) ok = false; }
      else if (op === '<') { if (cmp(cur, v) >= 0) ok = false; }
      else { const eq = partsGiven >= 3 ? cmp(cur, v) === 0 : partsGiven === 2 ? cur[0] === v[0] && cur[1] === v[1] : cur[0] === v[0]; if (!eq) { ok = false; if (cmp(cur, v) < 0) belowLower = true; } }
    }
    if (ok) return 'ok';
    if (!belowLower) allBelow = false;
  }
  return allBelow ? 'below' : 'other';
}

function crossHints(lines: Analysis['lines'], p: Finding | undefined): Finding | undefined {
  if (!p || !MODERN_SYNTAX.test(p.message + ' ' + p.title)) return p;
  const job = lines[p.root]?.job;
  // nearest engine warning BEFORE the error, in the same job
  let i = -1;
  for (let k = p.root - 1; k >= 0; k--) if (lines[k].job === job && ENGINE.test(lines[k].text)) { i = k; break; }
  if (i < 0) return p;
  const node = ENGINE.exec(lines[i].text)![1];
  const near = lines.slice(Math.max(0, i - 5), i + 1).filter((l) => l.job === job);
  const pkg = near.map((l) => ENGINE_PKG.exec(l.text)?.[1]).filter(Boolean).pop();
  const req = near.map((l) => ENGINE_REQ.exec(l.text)?.[1]).filter(Boolean).pop();
  if (!req) return p; // without the printed requirement we cannot say anything useful
  const verdict = engineVerdict(node, req);
  if (verdict === 'ok') return p;
  const who = pkg ?? 'a dependency';
  const at = `(log line ${lines[i].n})`;
  const evidence = [...(p.evidence ?? []), ...near.map((l) => ({ start: l.n - 1, end: l.n - 1, label: 'engine-warning evidence' }))];
  if (verdict === 'below') {
    const hint = `Earlier in this job npm warned ${at} that ${who} requires Node.js ${req}, but the job runs ${node}. That mismatch may be the cause; check it first.`;
    return { ...p, evidence, explain: p.explain + ' ' + hint, fix: [`Use a Node.js version that satisfies ${req} (${who} requires it; the log shows ${node}) via \`node-version\` in actions/setup-node.`, ...p.fix] };
  }
  const hint = `Earlier in this job npm warned ${at} that ${who} declares Node.js ${req}, while the job runs ${node}. This may or may not be related to the error; it is a lead, not a conclusion.`;
  return { ...p, evidence, explain: p.explain + ' ' + hint, fix: [`Check the engine mismatch: ${who} declares ${req} and the job runs ${node}. Do not change versions unless that is the cause.`, ...p.fix] };
}

export function analyzeLines(text: string): Analysis {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return analyzeNormalized(normalize(text), t0);
}

/** Reuse already normalized lines when deriving export notes from fully masked source. */
export function analyzeNormalized(lines: LogLine[], t0 = performance.now()): Analysis {
  const { regions, exitCode } = findRegions(lines);
  const ctx: Ctx = { lines, regions };
  let all: Finding[] = [];
  for (const [name, p] of Object.entries(PARSERS)) {
    try {
      all.push(...p(ctx));
    } catch (e) {
      // a parser must never take the whole analysis down
      console.warn('parser failed', name, e);
    }
  }
  // 1) scope to the failing step(s) BEFORE any suppression or grouping, so a look-alike error in a
  //    passing step can never replace the real one. Wrappers in the failing step beat leads elsewhere.
  const scoped = regions.length ? all.filter((x) => inRegion(ctx, x.root)) : all;
  const pool = dedupe(scoped.length ? scoped : all);

  // 2) group repeated findings of the same kind
  const groups = new Map<string, Finding[]>();
  for (const x of [...pool].sort((a, b) => a.root - b.root)) {
    const k = groupKey(x, lines);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(x);
  }
  const distinct = (g: Finding[]) => new Set(g.map((x) => `${x.file ?? ''}|${x.line ?? ''}|${x.message}`)).size;
  const grouped: Finding[] = [...groups.values()].map((g) => ({ ...g[0], more: distinct(g) - 1 }));
  grouped.sort((a, b) => b.tier - a.tier || a.root - b.root);

  const primary = crossHints(lines, grouped[0]);
  if (primary && grouped[0] !== primary) grouped[0] = primary;
  // wrappers (tier 1) are only listed when nothing better exists
  const others = grouped.slice(1).filter((x) => x.tier >= 2 || !primary || primary.tier < 2).slice(0, 12);
  const ranked = grouped.filter((x) => x.tier >= 2 || !primary || primary.tier < 2).slice(0, 13);
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return { lines, findings: pool, primary, others, ranked, regions, exitCode, ms, lineCount: lines.length, ci: detectCi(lines) };
}

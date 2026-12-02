import { normalize, findRegions } from './normalize';
import type { Analysis, Ctx, Finding, Parser } from './types';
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

export function groupKey(f: Finding): string {
  // different suites/files that fail in the same way are different findings, not duplicates
  const fileKey = f.code === 'SUITE_FAILED' || f.code === 'COLLECTION' ? f.file ?? '' : '';
  return `${f.parser}|${f.code ?? ''}|${f.parser === 'tsc' || f.parser === 'go-build' ? '' : f.title}|${fileKey}`;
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
 * Evidence elsewhere in the log that changes the advice for the primary finding. Today: a runtime that is too
 * old for a dependency (npm EBADENGINE / "Unsupported engine") explains syntax errors in modern JavaScript.
 */
const ENGINE = /current: \{ node: '(v?[\d.]+)'/;
const ENGINE_PKG = /package: '([^']+)'/;
const MODERN_SYNTAX = /SyntaxError|Unexpected token|ERR_REQUIRE_ESM|ERR_UNKNOWN_FILE_EXTENSION|is not a function|structuredClone is not defined|fetch is not defined/;
function crossHints(lines: Analysis['lines'], p: Finding | undefined): Finding | undefined {
  if (!p || !MODERN_SYNTAX.test(p.message + ' ' + p.title)) return p;
  const i = lines.findIndex((l) => ENGINE.test(l.text));
  if (i < 0) return p;
  const node = ENGINE.exec(lines[i].text)![1];
  const pkg = lines.slice(Math.max(0, i - 4), i).map((l) => ENGINE_PKG.exec(l.text)?.[1]).filter(Boolean).pop();
  const hint = `This job runs Node.js ${node}, and npm warned earlier (log line ${lines[i].n}) that ${pkg ?? 'a dependency'} needs a newer version. Modern syntax failing on an old Node is the likely real cause: set \`node-version\` in actions/setup-node to the version the package requires (for example 20 or 22).`;
  return { ...p, explain: p.explain + ' ' + hint, fix: [`Upgrade Node.js in CI: the runner uses ${node} but ${pkg ?? 'a dependency'} requires newer (see the EBADENGINE warning).`, ...p.fix] };
}

export function analyzeLines(text: string): Analysis {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const lines = normalize(text);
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
    const k = groupKey(x);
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
  return { lines, findings: pool, primary, others, ranked, regions, exitCode, ms, lineCount: lines.length };
}

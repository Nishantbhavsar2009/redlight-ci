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
  return `${f.parser}|${f.code ?? ''}|${f.parser === 'tsc' || f.parser === 'go-build' ? '' : f.title}`;
}

function inRegion(ctx: Ctx, idx: number): boolean {
  return ctx.regions.some((r) => idx >= r.start && idx <= r.end);
}

/** Drop findings whose root line sits inside a better-or-equal finding's block. */
function dedupe(all: Finding[]): Finding[] {
  const sorted = [...all].sort((a, b) => b.tier - a.tier || a.root - b.root);
  const kept: Finding[] = [];
  for (const x of sorted) {
    const covered = kept.some((k) => k !== x && k.tier >= x.tier && x.root >= k.start && x.root <= k.end && !(k.root === x.root && k.parser === x.parser));
    const dup = kept.some((k) => k.root === x.root && k.parser === x.parser && k.title === x.title);
    if (!covered && !dup) kept.push(x);
  }
  return kept;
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
  const grouped: Finding[] = [...groups.values()].map((g) => ({ ...g[0], more: g.length - 1 }));
  grouped.sort((a, b) => b.tier - a.tier || a.root - b.root);

  const primary = grouped[0];
  // wrappers (tier 1) are only listed when nothing better exists
  const others = grouped.slice(1).filter((x) => x.tier >= 2 || !primary || primary.tier < 2).slice(0, 12);
  const ranked = grouped.filter((x) => x.tier >= 2 || !primary || primary.tier < 2).slice(0, 13);
  const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return { lines, findings: pool, primary, others, ranked, regions, exitCode, ms, lineCount: lines.length };
}

import { analyzeNormalized } from './analyze';
import { EXIT_MARK, exitCodeOf } from './normalize';
import { redactSecrets } from './secrets';
import { shortPath } from './util';
import type { Analysis, Finding, Region } from './types';

/** Metadata and excerpts belong to the selected finding, never to the first failed job. */
export function findingContext(a: Analysis, f: Finding): { region?: Region; job?: string; start: number; end: number; exitCode?: number } {
  const job = a.lines[f.root].job;
  const region = a.regions.find((r) => r.job === job && r.start <= f.root && r.end >= f.root);
  let start = f.root, end = f.root;
  const boundary = (i: number) => a.lines[i].stepTitle !== undefined || /^##\[group\]|^Run \S/.test(a.lines[i].text);
  while (start > 0 && a.lines[start - 1].job === job && !boundary(start)) start--;
  while (end + 1 < a.lines.length && a.lines[end + 1].job === job && !boundary(end + 1)) end++;
  start = Math.max(start, region?.start ?? start);
  end = Math.min(end, region?.end ?? end);
  const exit = a.lines.slice(start, end + 1).find((l) => l.level === 'error' && EXIT_MARK.test(l.text));
  return { region, job, start, end, exitCode: exit ? exitCodeOf(exit.text) : undefined };
}

/** Match the reported line exactly: line 1 must not select line 10. */
export function isLocationEvidence(text: string, f: Finding): boolean {
  if (!f.file) return false;
  const py = /File "(.+?)", line (\d+)/.exec(text);
  if (py) return shortPath(py[1]) === f.file && (f.line === undefined || Number(py[2]) === f.line);
  const path = f.file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const suffix = f.line === undefined ? '(?=$|[\\s:"\'(),])' : `(?::[ \\t]*\\(?|\\()\\[?${f.line}(?![0-9])`;
  return new RegExp(`(?:^|[\\s"'(/>])${path}${suffix}`).test(text);
}

export interface EvidenceSection { label: string; indices: number[] }
export function selectEvidence(a: Analysis, f: Finding, limit = 31): EvidenceSection[] {
  const ctx = findingContext(a, f);
  // Keep a small finding's whole block; for a large block anchor on the key diagnostic instead.
  const wantedStart = Math.max(ctx.start, Math.min(f.start, f.root) - 4);
  const wantedEnd = Math.min(ctx.end, Math.max(f.end, f.root) + 3);
  const start = wantedEnd - wantedStart < limit ? wantedStart : Math.max(ctx.start, f.root - Math.floor(limit / 2));
  const end = Math.min(ctx.end, Math.max(f.root, Math.min(wantedEnd, start + limit - 1)));
  const main = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  const sections: EvidenceSection[] = [{ label: 'Selected evidence', indices: main }];
  const used = new Set(main);
  // A Python user frame can be far above the exception, beyond many library frames.
  if (f.file) {
    const location = a.lines.findIndex((l, i) => i >= Math.max(ctx.start, f.start) && i <= Math.min(ctx.end, f.end) &&
      isLocationEvidence(l.text, f));
    if (location >= 0 && !used.has(location)) {
      sections.push({ label: 'Supplemental location evidence', indices: [location] }); used.add(location);
    }
  }
  for (const e of f.evidence ?? []) {
    const indices = Array.from({ length: e.end - e.start + 1 }, (_, i) => e.start + i)
      .filter((i) => a.lines[i]?.job === ctx.job && !used.has(i));
    if (indices.length) { sections.push({ label: `Supplemental ${e.label}`, indices }); indices.forEach((i) => used.add(i)); }
  }
  return sections;
}

export const clipEvidence = (text: string, limit: number) => text.length > limit ? text.slice(0, limit) + ' … [truncated]' : text;

/** Mask the entire normalized source first: clipping must never defeat a supported detector. */
export function exportedEvidence(a: Analysis, f: Finding) {
  const sections = selectEvidence(a, f);
  const masked = redactSecrets(a.lines.map((l) => l.text).join('\n'));
  const lines = masked.text.split('\n');
  const included = new Set(sections.flatMap((s) => s.indices));
  const matches = masked.matches.filter((m) => [...included].some((i) => i >= m.start && i <= m.end));
  const protectedLines = new Set([f.root, ...sections.slice(1).flatMap((s) => s.indices), ...[...included].filter((i) => isLocationEvidence(a.lines[i].text, f))]);
  const text = sections.flatMap((s) => [
    `${s.label} (log lines ${s.indices.map((i) => a.lines[i].n).join(', ')}):`, '```text',
    ...s.indices.map((i) => `${String(a.lines[i].n).padStart(5)}${i === f.root ? ' >' : '  '} ${protectedLines.has(i) ? lines[i] : clipEvidence(lines[i], 300)}`),
    '```',
  ]).join('\n');
  // Parsers can shorten titles/messages before the final export pass. Re-derive them from masked
  // source so even fragments of a supported token cannot survive that earlier shortening.
  const safe = masked.count ? analyzeNormalized(a.lines.map((l, i) => ({ ...l, text: lines[i], disp: lines[i], raw: lines[i] }))) : a;
  const finding = masked.count ? [...safe.ranked, ...safe.findings].find((x) => x.root === f.root && x.parser === f.parser) ?? {
    parser: f.parser, tier: f.tier, category: f.category, root: f.root, start: f.start, end: f.end,
    title: 'Selected diagnostic (details changed by masking)', message: '', explain: 'Review the masked evidence; derived notes are unavailable.', fix: [],
  } : f;
  return { text, finding, context: findingContext(safe, finding), ranked: safe.ranked, redactions: matches.length, kinds: [...new Set(matches.map((m) => m.kind))] };
}

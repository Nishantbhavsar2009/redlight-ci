// Dev-only helper used to build public/samples from `gh run view --log-failed` output.
// usage: node scripts/extract-seed.mjs <gh-log-file> "<job name>" <out-file>
// Strips gh's "job<TAB>step<TAB>" prefix and the BOM so the result matches the raw log format
// the GitHub UI "Download log archive" / REST logs endpoint produce for a single job.
import { readFileSync, writeFileSync } from 'node:fs';
const [, , src, job, out] = process.argv;
const lines = readFileSync(src, 'utf8').split('\n');
const kept = [];
for (const l of lines) {
  const m = l.match(/^([^\t]*)\t([^\t]*)\t(.*)$/);
  if (!m) continue;
  if (job && m[1] !== job) continue;
  kept.push(m[3].replace(/^﻿/, ''));
}
writeFileSync(out, kept.join('\n') + '\n');
console.log(out, kept.length, 'lines');

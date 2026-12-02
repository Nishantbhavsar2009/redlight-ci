// Held-out check: analyse real failed jobs that were NOT used while developing the parsers.
// usage: npx vite-node scripts/heldout.ts <dir of gh --log-failed outputs>
import { readdirSync, readFileSync } from 'node:fs';
import { analyzeLines } from '../src/core/analyze';
const dir = process.argv[2];
for (const f of readdirSync(dir)) {
  const jobs = new Map<string, string[]>();
  for (const l of readFileSync(dir + '/' + f, 'utf8').split('\n')) {
    const m = /^([^\t]*)\t([^\t]*)\t(.*)$/.exec(l);
    if (!m) continue;
    (jobs.get(m[1]) ?? jobs.set(m[1], []).get(m[1])!).push(m[3].replace(/^﻿/, ''));
  }
  for (const [job, ls] of jobs) {
    if (ls.length < 8) continue;
    const a = analyzeLines(ls.join('\n'));
    const p = a.primary;
    console.log(`${f.replace(/\s+/g, '_').slice(0, 40)} | ${job.slice(0, 40)} | ${a.lineCount} lines | ${p ? `[${p.parser}/t${p.tier}] ${p.title.slice(0, 70)} :: ${p.message.slice(0, 110)}` : 'NO MATCH'}`);
  }
}

// Measures the AI-ready brief on the 14 saved real logs: size vs the full log, and supported-pattern matches (not credential validity).
// Run: npx vite-node scripts/brief-eval.ts
import { readFileSync } from 'node:fs';
import { analyzeLines } from '../src/core/analyze';
import { SEEDS } from '../src/samples';
import { toAgentBrief, redactSecrets } from '../src/core/aibrief';
let tl = 0, tb = 0;
console.log('| Seed | Log lines | Log chars | Brief lines | Brief chars | Reduction | Masked selected-source matches | Whole-log pattern matches (separate scan) |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
for (const s of SEEDS) {
  const raw = readFileSync('public/samples/' + s.file, 'utf8');
  const a = analyzeLines(raw);
  const b = toAgentBrief(a, a.primary!);
  tl += b.logChars; tb += b.briefChars;
  const red = (1 - b.briefChars / b.logChars) * 100;
  console.log(`| ${s.id} | ${a.lineCount} | ${b.logChars} | ${b.briefLines} | ${b.briefChars} | ${red.toFixed(1)}% | ${b.redactions} | ${redactSecrets(raw).count} |`);
}
console.log(`\nTotal: ${tl} log chars -> ${tb} brief chars (${((1 - tb / tl) * 100).toFixed(1)}% fewer).`);

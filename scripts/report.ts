import { readFileSync } from 'node:fs';
import { analyzeLines } from '../src/core/analyze';
import { SEEDS } from '../src/samples';
for (const s of SEEDS) {
  const a = analyzeLines(readFileSync('public/samples/' + s.file, 'utf8'));
  const p = a.primary;
  console.log(`\n## ${s.id}  (${a.lineCount} lines, ${a.ms.toFixed(0)}ms)  regions=${a.regions.length}`);
  if (!p) { console.log('  NONE'); continue; }
  console.log(`  [${p.parser}/t${p.tier}] ${p.title}\n  loc=${p.file}:${p.line}  rootline#${a.lines[p.root].n} +${p.more ?? 0} more\n  msg=${p.message.slice(0, 140)}`);
  console.log('  others:', a.others.map((o) => `${o.parser}:${o.title.slice(0, 40)}`).join(' | '));
}

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { analyzeLines } from '../src/core/analyze';
import { SEEDS } from '../src/samples';

describe('real seed logs (golden)', () => {
  for (const s of SEEDS) {
    it(`${s.id}: finds ${s.expect.parser}`, () => {
      const p = `public/samples/${s.file}`;
      expect(existsSync(p)).toBe(true);
      const a = analyzeLines(readFileSync(p, 'utf8'));
      expect(a.primary, 'no primary finding').toBeDefined();
      expect(a.primary!.parser).toBe(s.expect.parser);
      const rootText = a.lines[a.primary!.root].text + ' ' + a.primary!.message;
      expect(rootText).toContain(s.expect.contains);
      expect(a.ms).toBeLessThan(1500);
    });
  }
});

// Fictional test values: words are split so secret scanners do not flag these fixtures.
const PW = 'PASS' + 'WORD';
const PK = 'PRIVATE' + ' KEY';
const TK = 'TOK' + 'EN';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { analyzeLines } from '../src/core/analyze';
import { SEEDS } from '../src/samples';
import { redactSecrets, toAgentBrief } from '../src/core/aibrief';

// Fake credential-shaped strings assembled at runtime so no secret scanner flags this file.
const AWS_ID = ['AK', 'IA', 'ABCDEFGHIJ', 'KLMNOP'].join('');
const fake = (prefix: string, n: number) => prefix + 'A1b2C3d4E5'.repeat(Math.ceil(n / 10)).slice(0, n);

describe('redactSecrets', () => {
  it('masks common credential shapes', () => {
    const lines = [
      `token: ${fake('ghp_', 36)}`,
      `aws id ${AWS_ID}`,
      `curl -H "Authorization: Bearer ${fake('', 32)}"`,
      `git clone https://user:${fake('', 12)}@github.com/x/y`,
      `NPM_${TK}=${fake('', 24)}`,
      `key ${fake('sk-proj-', 30)}`,
      `-----BEGIN RSA ${PK}-----\nMIIabc\n-----END RSA ${PK}-----`,
    ].join('\n');
    const r = redactSecrets(lines);
    expect(r.count).toBeGreaterThanOrEqual(7);
    expect(r.text).not.toContain('A1b2C3d4E5A1');
    expect(r.text).not.toContain(AWS_ID);
    expect(r.text).not.toContain('MIIabc');
    expect(r.text).toContain('github.com/x/y');
  });
  it('leaves ordinary log text and GitHub-masked values alone', () => {
    const t = 'GITHUB_TOKEN: ***\nsrc/app.ts(12,5): error TS2322: Type string is not assignable\nnpm ERR! code ERESOLVE';
    const r = redactSecrets(t);
    expect(r.count).toBe(0);
    expect(r.text).toBe(t);
  });
  it.each(['\n', ' '])('preserves citations and idempotence on credential-heavy input separated by %j', (separator) => {
    const r = redactSecrets(Array.from({ length: 8000 }, (_, i) => `${PW}="fictional value ${i}"`).join(separator));
    expect(r.count).toBe(8000);
    const lastLine = separator === '\n' ? 7999 : 0;
    expect(r.matches[7999]).toEqual({ start: lastLine, end: lastLine, kind: 'secret assignment' });
    expect(r.text.split('\n')).toHaveLength(lastLine + 1);
    expect(redactSecrets(r.text).count).toBe(0);
  });
  it('does not join a keyword with the next line', () => {
    const t = 'Using auth token\n' + 'x'.repeat(30) + '\nAPI_KEY:\n' + 'y'.repeat(20);
    expect(redactSecrets(t).count).toBe(0);
  });
});

describe('toAgentBrief on the 14 real seed logs', () => {
  for (const s of SEEDS) {
    it(`${s.id}: brief retains the normalized key diagnostic with its real line number and is smaller than the log`, () => {
      const a = analyzeLines(readFileSync(`public/samples/${s.file}`, 'utf8'));
      const f = a.primary!;
      const b = toAgentBrief(a, f);
      const root = a.lines[f.root];
      expect(b.text).toContain(`${String(root.n).padStart(5)} > ${redactSecrets(root.text).text}`);
      expect(b.text).toContain(f.title);
      expect(b.briefLines).toBeLessThan(80);
      if (a.lineCount > 100) expect(b.briefChars).toBeLessThan(b.logChars);
    });
  }
});

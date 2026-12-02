// Fictional test values: words are split so secret scanners do not flag these fixtures.
const PW = 'PASS' + 'WORD';
/** Fictional values and hand-written output, separate from real samples and evaluation fixtures. */
export const SHARING_EXAMPLE = [
  'SYNTHETIC SHARING EXAMPLE — fictional password, not a real credential',
  'Run npm run typecheck',
  `${PW}="fictional demo password with spaces"`,
  'src/demo.ts(8,3): error TS2322: Type string is not assignable to type number.',
  '##[error]Process completed with exit code 2.',
].join('\n');

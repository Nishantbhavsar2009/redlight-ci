/** Safe ANSI SGR -> segments. Output is rendered with textContent only. */
export interface Seg { text: string; cls: string }

const FG: Record<number, string> = { 30: 'k', 31: 'r', 32: 'g', 33: 'y', 34: 'b', 35: 'm', 36: 'c', 37: 'w', 90: 'gr', 91: 'r', 92: 'g', 93: 'y', 94: 'b', 95: 'm', 96: 'c', 97: 'w' };
const BG: Record<number, string> = { 41: 'r', 42: 'g', 43: 'y', 44: 'b', 45: 'm', 46: 'c' };
const RE = /(?:\x1b|\^\[)\[([0-9;?]*)([A-Za-z])/g;

export function ansiSegments(s: string): Seg[] {
  const out: Seg[] = [];
  let fg = '', bg = '', bold = false, dim = false;
  let last = 0;
  const cls = () => [fg && 'fg-' + fg, bg && 'bg-' + bg, bold && 'b', dim && 'dim'].filter(Boolean).join(' ');
  const push = (t: string) => { if (t) out.push({ text: t, cls: cls() }); };
  let m: RegExpExecArray | null;
  RE.lastIndex = 0;
  while ((m = RE.exec(s))) {
    push(s.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[2] !== 'm') continue;
    const codes = m[1] === '' ? [0] : m[1].split(';').map((x) => Number(x) || 0);
    for (const c of codes) {
      if (c === 0) { fg = bg = ''; bold = dim = false; }
      else if (c === 1) bold = true;
      else if (c === 2) dim = true;
      else if (c === 22) bold = dim = false;
      else if (c === 39) fg = '';
      else if (c === 49) bg = '';
      else if (FG[c]) fg = FG[c];
      else if (BG[c]) bg = BG[c];
    }
  }
  push(s.slice(last));
  return out;
}

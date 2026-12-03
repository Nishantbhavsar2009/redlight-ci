import type { Analysis, Finding, LogLine } from '../core/types';
import { scrollBehavior } from './motion';
import { ansiSegments } from './ansi';
import { clear, fmt, h } from './dom';

const ROW = 20;
const MAX_ROWS_RENDERED = 140;

export interface LogView { jumpTo(lineIdx: number): void; setBlock(f: Finding | undefined): void }

export function mountLogView(host: HTMLElement, a: Analysis, initial: Finding | undefined): LogView {
  clear(host);
  host.hidden = false;
  let block = initial;
  let onlyErr = false;
  let query = '';
  let visible: number[] = a.lines.map((_, i) => i);
  const flashed = { idx: -1 };

  const isErr = (l: LogLine) => l.level === 'error' || l.level === 'warning' || /\b(error|failed|failure|fatal|panic|exception|traceback)\b|✖|×|FAIL/i.test(l.text);
  const recompute = () => {
    const q = query.toLowerCase();
    visible = [];
    for (let i = 0; i < a.lines.length; i++) {
      const l = a.lines[i];
      if (onlyErr && !isErr(l) && !(block && i >= block.start && i <= block.end)) continue;
      if (q && !l.text.toLowerCase().includes(q)) continue;
      visible.push(i);
    }
    inner.style.height = visible.length * ROW + 'px';
    count.textContent = `${fmt(visible.length)} of ${fmt(a.lineCount)} lines`;
    paint();
  };

  const search = h('input', { type: 'search', placeholder: 'Search the log…', 'aria-label': 'Search the log', onkeydown: (e) => { if ((e as KeyboardEvent).key === 'Enter') { query = search.value; recompute(); } }, oninput: () => { query = search.value; recompute(); } });
  const onlyBox = h('input', { type: 'checkbox', onchange: () => { onlyErr = onlyBox.checked; recompute(); } });
  const count = h('span', { class: 'muted small' });
  const jumpBtn = h('button', { class: 'btn tiny', type: 'button', onclick: () => block && api.jumpTo(block.root) }, 'Jump to root cause');
  host.append(h('div', { class: 'lv-bar' }, h('h3', {}, 'Full log'), search, h('label', {}, onlyBox, 'Errors & context only'), jumpBtn, count));
  const scroller = h('div', { class: 'lv', tabindex: '0', role: 'region', 'aria-label': 'Full log, scrollable' });
  const inner = h('div', { class: 'lv-in' });
  scroller.append(inner);
  host.append(scroller);

  const paint = () => {
    const top = scroller.scrollTop;
    const first = Math.max(0, Math.floor(top / ROW) - 20);
    const last = Math.min(visible.length, first + Math.min(MAX_ROWS_RENDERED, Math.ceil(scroller.clientHeight / ROW) + 40));
    clear(inner);
    const q = query.toLowerCase();
    const frag = document.createDocumentFragment();
    for (let v = first; v < last; v++) {
      const i = visible[v];
      const l = a.lines[i];
      const inBlock = block && i >= block.start && i <= block.end;
      const cls = ['row'];
      if (block && i === block.root) cls.push('root'); else if (inBlock) cls.push('blk');
      if (l.level === 'error') cls.push('err'); else if (l.level === 'warning') cls.push('warn'); else if (l.text.startsWith('##[group]')) cls.push('grp');
      if (flashed.idx === i) cls.push('flash');
      const row = h('div', { class: cls.join(' '), 'data-i': String(i) });
      row.style.top = v * ROW + 'px';
      row.append(h('span', { class: 'no' }, String(l.n)));
      const tx = h('span', { class: 'tx' });
      for (const s of ansiSegments(l.disp.length > 2000 ? l.disp.slice(0, 2000) + ' …[line truncated in view]' : l.disp)) {
        const seg = h('span', s.cls ? { class: s.cls } : {});
        if (q) {
          const lower = s.text.toLowerCase();
          let p = 0, at: number;
          while ((at = lower.indexOf(q, p)) >= 0) { seg.append(s.text.slice(p, at), h('mark', {}, s.text.slice(at, at + q.length))); p = at + q.length; }
          seg.append(s.text.slice(p));
        } else seg.textContent = s.text;
        tx.append(seg);
      }
      row.append(tx);
      frag.append(row);
    }
    inner.append(frag);
  };

  let raf = 0;
  scroller.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });

  const api: LogView = {
    jumpTo(lineIdx) {
      let v = visible.indexOf(lineIdx);
      if (v < 0) { onlyBox.checked = false; onlyErr = false; search.value = ''; query = ''; recompute(); v = visible.indexOf(lineIdx); }
      flashed.idx = lineIdx;
      host.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      scroller.scrollTop = Math.max(0, v * ROW - scroller.clientHeight / 2);
      paint();
      setTimeout(() => { flashed.idx = -1; }, 1800);
    },
    setBlock(f) { block = f; recompute(); },
  };
  recompute();
  return api;
}

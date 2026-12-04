import type { Analysis, Finding } from '../core/types';
import { toMarkdown } from '../report';
import { toAgentBrief } from '../core/aibrief';
import { clipEvidence, findingContext, isLocationEvidence, selectEvidence } from '../core/evidence';
import { clear, copy, fmt, h } from './dom';
import { CI_NAMES } from '../core/normalize';

export interface ResultHooks { jump(lineIdx: number): void; select(f: Finding): void }

const CAT_LABEL: Record<string, string> = {
  dependency: 'Dependency install', 'type-error': 'Type error', compile: 'Compile error', test: 'Test failure', lint: 'Lint', format: 'Formatting',
  build: 'Build step', runtime: 'Runtime error', infra: 'Runner / infra', config: 'Configuration', policy: 'Repo policy check', network: 'Network', unknown: 'Unclassified',
};

function snippet(a: Analysis, f: Finding, hooks: ResultHooks): HTMLElement {
  const sections = selectEvidence(a, f, 23);
  const box = h('div', { class: 'code', role: 'region', tabindex: '0', 'aria-label': 'Selected normalized log evidence' });
  for (const section of sections) {
    if (section !== sections[0]) box.append(h('div', { class: 'dimmed' }, `${section.label} (gap in excerpt)`));
    for (const i of section.indices) {
      const l = a.lines[i];
      const cls = i === f.root ? 'ln root' : i >= f.start && i <= f.end ? 'ln blk' : 'ln dimmed';
      const text = i === f.root || section !== sections[0] || isLocationEvidence(l.text, f) ? l.text : clipEvidence(l.text, 400);
      box.append(h('div', { class: cls }, h('span', { class: 'no' }, String(l.n)), h('span', { class: 'tx' }, text || ' ')));
    }
  }
  const wrap = h('div', { class: 'snippet' }, h('h3', { class: 'sec' }, `The line that matters: log line ${fmt(a.lines[f.root].n)}`), box);
  wrap.append(h('p', { class: 'fine' }, 'Selected normalized lines; prefixes/ANSI removed. Shortened context is marked [truncated]. Full original text remains in the log viewer.'));
  wrap.append(h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: () => hooks.jump(f.root) }, `Jump to line ${fmt(a.lines[f.root].n)} in the full log ↓`)));
  return wrap;
}

/** Hand the deterministic finding to the user's own AI assistant: compact, secret-masked, evidence-first. */
function aiHandoff(a: Analysis, f: Finding, source?: string): HTMLElement {
  const b = toAgentBrief(a, f, source);
  const pct = b.logChars > 0 ? Math.round((1 - b.briefChars / b.logChars) * 100) : 0;
  const btn = h('button', { class: 'btn ai-btn', type: 'button', 'aria-describedby': 'ai-stats' }, 'Copy AI-ready brief');
  btn.addEventListener('click', () => copy(b.text, btn));
  const pre = h('pre', { class: 'brief', tabindex: '0', 'aria-label': 'AI-ready brief text' }, b.text);
  const masked = b.redactions ? `${b.redactions} supported-pattern match${b.redactions > 1 ? 'es' : ''} masked (${b.redactionKinds.join(', ')})` : 'No supported patterns matched; review before sharing';
  return h('div', { class: 'ai' },
    h('h3', {}, 'Ask your AI assistant, with the evidence'),
    h('p', { class: 'small' }, 'Copy selected log evidence, cited line numbers and RedLight\'s rule-based finding into your own assistant. The preview shows what will be copied. Assistant-answer quality has not been measured.'),
    h('div', { class: 'ai-row' }, btn, h('span', { id: 'ai-stats', class: 'small muted' },
      `${fmt(a.lineCount)} log lines → ${fmt(b.briefLines)}-line brief · ${Math.abs(pct)}% ${pct >= 0 ? 'fewer' : 'more'} characters · ${masked}`)),
    h('details', {}, h('summary', {}, 'Preview the brief'), pre),
    h('p', { class: 'fine' }, 'No AI runs on this page. Copying an export makes no network request. You choose whether to paste the brief into an assistant. Both exports (brief and Markdown) mask supported patterns before clipping and derive notes from masked source. Counts cover selected source lines before context truncation, plus final derived-text matches; they are not distinct secrets. Masking can miss secrets: review before sharing. The original card and full log stay unmasked in this tab.'),
  );
}

export function renderResult(host: HTMLElement, a: Analysis, f: Finding | undefined, hooks: ResultHooks, source?: string, note?: Node): void {
  clear(host);
  host.hidden = false;
  host.dataset.sel = f ? String(f.root) : '';
  if (note) host.append(note);
  const ctx = f ? findingContext(a, f) : undefined;
  const fixed = ctx?.region;

  if (!f) {
    host.append(h('div', { class: 'verdict' },
      h('div', { class: 'v-head' }, h('span', { class: 'tag' }, 'No root cause found')),
      h('h2', {}, 'RedLight could not find an error in this text'),
      h('p', {}, a.lineCount === 0 ? 'The input is empty.' : `It scanned ${fmt(a.lineCount)} lines and none matched a known failure pattern, and there was no ##[error] annotation either.`),
      h('p', { class: 'muted' }, 'Make sure you pasted the log of the failed job (not a successful one), and the full output rather than only the last few lines. GitHub: open the failed job, then the gear menu, then "View raw logs".'),
    ));
    return;
  }

  const wrapper = f.tier === 1;
  const label = f.tier === 3 ? 'Specific diagnostic' : f.tier === 2 ? 'Tool-level error' : 'Best lead';
  const choices = a.ranked.filter((x) => x !== f);
  const stats = h('div', { class: 'stats' },
    h('div', { class: 'stat' }, h('b', {}, fmt(a.lineCount)), h('span', {}, 'lines scanned')),
    h('div', { class: 'stat hot' }, h('b', {}, '1'), h('span', {}, label.toLowerCase())),
    h('div', { class: 'stat' }, h('b', {}, a.ms < 1 ? '<1' : String(Math.round(a.ms))), h('span', {}, 'ms, in your browser')),
  );
  host.append(stats);
  if (a.ci && a.ci !== 'github') host.append(h('p', { class: 'small muted ci-note' }, `${CI_NAMES[a.ci]} log recognised: its step headers and exit markers were used to find the failing step.`));

  // minimap
  const map = h('div', { class: 'map', role: 'group', 'aria-label': 'Where findings sit in the log' });
  const total = Math.max(1, a.lineCount - 1);
  for (const x of [f, ...choices]) {
    const isRoot = x === f;
    const t = h('button', { class: 'tick' + (isRoot ? ' root' : ''), type: 'button', title: `${x.title} (line ${a.lines[x.root].n})`, 'aria-label': `${isRoot ? 'Root cause' : 'Other finding'}: ${x.title}`, onclick: () => hooks.jump(x.root) });
    t.style.left = (x.root / total) * 100 + '%';
    map.append(t);
  }
  host.append(map, h('div', { class: 'map-legend' }, h('span', {}, 'start of log'), h('span', {}, fixed ? `${ctx?.job ? `job: ${ctx.job} · ` : ''}failing step: ${fixed.title.split('\n')[0].slice(0, 70)}` : ''), h('span', {}, 'end')));

  const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}${f.col ? ':' + f.col : ''}` : '';
  const v = h('article', { class: 'verdict', 'aria-labelledby': 'v-title' });
  v.append(h('div', { class: 'v-head' },
    h('span', { class: 'tag root' }, label),
    h('span', { class: 'tag cat' }, CAT_LABEL[f.category] ?? f.category),
    h('span', { class: 'tag' }, `parser: ${f.parser}`),
    f.code ? h('span', { class: 'tag' }, f.code) : null,
    f.more ? h('span', { class: 'tag' }, `+${f.more} more like this`) : null,
  ));
  const title = h('h2', { id: 'v-title' }, f.title);
  v.append(title);
  if (loc) {
    const lb = h('button', { class: 'btn tiny', type: 'button' }, 'Copy');
    lb.addEventListener('click', () => copy(loc, lb));
    v.append(h('div', { class: 'loc' }, loc, lb));
  }
  v.append(h('div', { class: 'msg' }, f.message));
  if (wrapper) v.append(h('div', { class: 'note' }, 'No specialised parser matched, so this is only the wrapper message. The real error is probably printed just above it in the full log below.'));

  const fixList = h('ol', {}, ...f.fix.map((s) => h('li', {}, s)));
  const cmds = f.commands?.length ? h('div', { class: 'cmds' }, ...f.commands.map((c) => { const b = h('button', { class: 'btn tiny', type: 'button' }, 'Copy'); b.addEventListener('click', () => copy(c, b)); return h('div', { class: 'cmd' }, h('code', {}, c), b); })) : null;
  v.append(h('div', { class: 'cols' },
    h('div', {}, h('h3', {}, 'What happened'), h('p', {}, f.explain)),
    h('div', {}, h('h3', {}, 'How to fix it'), fixList, cmds),
  ));
  v.append(snippet(a, f, hooks));
  const md = h('button', { class: 'btn', type: 'button' }, 'Copy as Markdown');
  md.addEventListener('click', () => copy(toMarkdown(a, f, source), md));
  const acts = h('div', { class: 'actions' }, md);
  if (f.docs) acts.append(h('a', { class: 'btn ghost', href: f.docs, target: '_blank', rel: 'noopener noreferrer' }, 'Docs ↗'));
  v.append(acts);
  v.append(aiHandoff(a, f, source));
  v.append(h('p', { class: 'fine' }, 'Explanations are written per rule, not generated for your log. Verify before you merge.'));
  host.append(v);

  if (choices.length) {
    const list = h('div', { class: 'more-list' });
    for (const o of choices) {
      list.append(h('button', { class: 'more-item', type: 'button', onclick: () => { hooks.select(o); } },
        h('span', { class: 'tag cat' }, CAT_LABEL[o.category] ?? o.category), h('span', {}, o.title), h('span', { class: 'ln' }, `line ${fmt(a.lines[o.root].n)}${o.more ? ` · +${o.more}` : ''}`)));
    }
    host.append(h('div', { class: 'more' }, h('h3', {}, 'Other findings in this log (click to switch)'), list));
  }
}

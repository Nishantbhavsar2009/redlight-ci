import './style.css';
import { analyzeLines } from './core/analyze';
import type { Analysis, Finding } from './core/types';
import { SEEDS, runUrl, type Seed } from './samples';
import { GhError, fetchAnnotations, fetchJobLog, fetchRun, parseGithubUrl, type Job } from './github';
import { clear, fmt, h } from './ui/dom';
import { createInputState } from './inputState';
import { SHARING_EXAMPLE } from './sharingExample';
import { renderResult } from './ui/result';
import { mountLogView, type LogView } from './ui/logview';
import { scrollBehavior } from './ui/motion';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = $<HTMLTextAreaElement>('input');
const statusEl = $('status');
const resultEl = $('result');
const logEl = $('logview');
const analyzeBtn = $<HTMLButtonElement>('analyze');
const tokenEl = $<HTMLInputElement>('token');
const MAX_BYTES = 40 * 1024 * 1024;

const inState = createInputState();
const setInput = (t: string) => { input.value = inState.set(t); };
let gen = 0; // request generation: newer input / Clear invalidates older async work
/** Start a new operation: invalidates pending async work and always re-enables the button (only a URL request disables it, after bumping). */
const bump = (): number => { analyzeBtn.disabled = false; return ++gen; };
let view: LogView | undefined;
let current: Analysis | undefined;
let currentSource: string | undefined;
let currentNote: Node | undefined;

function setStatus(kind: 'busy' | 'err' | 'info' | 'off', ...kids: (Node | string)[]) {
  clear(statusEl);
  statusEl.hidden = kind === 'off';
  statusEl.className = 'status' + (kind === 'err' ? ' err' : '');
  if (kind === 'busy') statusEl.append(h('span', { class: 'spin' }));
  statusEl.append(...kids);
}

function resetOutput() {
  resultEl.hidden = true; logEl.hidden = true; view = undefined; current = undefined;
}

function show(a: Analysis, source?: string, note?: Node, pick?: Finding) {
  current = a; currentSource = source; currentNote = note;
  // Navigating findings in an old analysis must not make it look current after an edit.
  if (!pick) { resultEl.classList.remove('stale'); delete resultEl.dataset.stale; }
  const f = pick ?? a.primary;
  const hooks = { jump: (i: number) => view?.jumpTo(i), select: (x: Finding) => { show(a, source, note, x); resultEl.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }); } };
  renderResult(resultEl, a, f, hooks, source, note);
  view = mountLogView(logEl, a, f);
  setStatus('off');
  if (!pick) resultEl.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
}

function analyzeText(text: string, source?: string, note?: Node) {
  if (!text.trim()) { bump(); resetOutput(); setStatus('err', 'Paste a log or a GitHub Actions URL first.'); return; }
  setStatus('busy', 'Analyzing…');
  const my = bump();
  // yield once so the spinner paints
  setTimeout(() => {
    if (my !== gen) return;
    try { show(analyzeLines(text), source, note); }
    catch (e) { setStatus('err', 'Analysis failed: ' + (e instanceof Error ? e.message : String(e))); }
  }, 20);
}

async function loadSeed(s: Seed) {
  const my = bump();
  resetOutput();
  history.replaceState(null, '', '#sample=' + s.id);
  setStatus('busy', `Loading saved log from ${s.repo}…`);
  document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.id === s.id)));
  try {
    const res = await fetch('/samples/' + s.file);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (my !== gen) return;
    setInput(text);
    const note = h('div', { class: 'note' }, `Real failed job "${s.job}" from `, h('a', { href: runUrl(s), target: '_blank', rel: 'noopener noreferrer' }, `${s.repo} run ${s.runId}`), `. Saved public CI log; CLI prefixes removed${s.id === 'berry-jest' ? ' and throwaway test TLS keys/certificates redacted' : ''}.`);
    show(analyzeLines(text), `${runUrl(s)} (job: ${s.job})`, note);
  } catch (e) {
    if (my !== gen) return;
    setStatus('err', 'Could not load the sample: ' + (e instanceof Error ? e.message : String(e)));
  }
}

const safeUrl = (u: string) => (/^https:\/\/github\.com\//.test(u) ? u : '#');

function ghErrorMsg(e: unknown): string { return e instanceof GhError ? e.message : e instanceof Error ? e.message : String(e); }

async function analyzeUrl(raw: string) {
  const ref = parseGithubUrl(raw)!;
  const token = tokenEl.value.trim() || undefined;
  const my = bump();
  resetOutput();
  setStatus('busy', `Asking api.github.com about ${ref.owner}/${ref.repo}${ref.runId ? ' run ' + ref.runId : ' job ' + ref.jobId}…`);
  analyzeBtn.disabled = true;
  try {
    const { run, jobs, truncated } = await fetchRun(ref, token);
    if (my !== gen) return;
    const failed = jobs.filter((j) => j.conclusion === 'failure' || j.conclusion === 'timed_out');
    let target: Job | undefined = ref.jobId ? jobs.find((j) => j.id === ref.jobId) : undefined;
    if (ref.jobId && !target) target = (await fetchRun({ owner: ref.owner, repo: ref.repo, jobId: ref.jobId }, token)).jobs[0]; // explicit job wins
    target ??= failed[0];
    if (my !== gen) return;
    if (!target) { setStatus('info', run ? `Run "${run.display_title}" has no failed job (conclusion: ${run.conclusion ?? 'unknown'}).` : 'No failed job found.'); return; }
    const step = target.steps?.find((s) => s.conclusion === 'failure');
    const ctxNote = h('div', { class: 'note' }, truncated ? h('p', {}, h('b', {}, 'Job list may be incomplete: '), 'RedLight reached its 500-job request budget; additional jobs may exist.') : null, h('b', {}, 'GitHub says: '), `job "${target.name}" ${target.conclusion}${step ? `, failed at step ${step.number}: "${step.name}"` : ''}`, run ? ` (${run.name}, branch ${run.head_branch})` : '', '. ', h('a', { href: safeUrl(target.html_url), target: '_blank', rel: 'noopener noreferrer' }, 'Open on GitHub ↗'));
    if (token) {
      setStatus('busy', `Downloading the log for job "${target.name}" with your token…`);
      const text = await fetchJobLog(ref, target.id, token);
      if (my !== gen) return;
      if (text.length > MAX_BYTES) throw new Error('Log is larger than 40 MB.');
      show(analyzeLines(text), target.html_url, ctxNote);
      return;
    }
    // keyless path: annotations
    setStatus('busy', 'No token: reading the public check-run annotations instead…');
    const annRes = await fetchAnnotations(ref, target.id);
    if (my !== gen) return;
    const ann = annRes.items.filter((a) => a.annotation_level === 'failure');
    const pseudo = ann.map((a) => `##[error]${a.message}${a.path && a.path !== '.github' ? `  (${a.path}:${a.start_line})` : ''}`).join('\n');
    const note = h('div', { class: 'note' }, ctxNote, annRes.truncated ? h('p', {}, h('b', {}, 'Annotations may be incomplete: '), 'only the first 500 were read.') : null, annRes.error ? h('p', {}, h('b', {}, 'Could not read annotations: '), annRes.error) : null, h('p', {}, h('b', {}, 'GitHub does not serve job logs to anonymous callers, even for public repos. '), 'What you see is built from public metadata only. To get the full analysis: open the job on GitHub, ⚙ menu → ', h('i', {}, 'View raw logs'), ', copy, and paste here, or run ', h('code', {}, `gh run view ${ref.runId ?? ''} --log-failed`), ' and paste that. Or paste a read-only token under "How it works".'));
    const a = analyzeLines(pseudo || (step ? `##[error]Step failed: ${step.name}` : ''));
    show(a, target.html_url, note);
  } catch (e) {
    if (my === gen) setStatus('err', ghErrorMsg(e));
  } finally { if (my === gen) analyzeBtn.disabled = false; }
}

function go() {
  const v = inState.resolve(input.value);
  const trimmed = v.trim();
  if (trimmed && !trimmed.includes('\n') && parseGithubUrl(trimmed)) { void analyzeUrl(trimmed); return; }
  if (/^(?:https?:\/\/)?(?:www\.)?github\.com\/\S*$/i.test(trimmed)) {
    bump(); resetOutput();
    setStatus('info', 'That is a GitHub link, but not a GitHub Actions run or job. Open the failing check (on a pull request: the Checks tab, then the red job) and paste that URL; it looks like ', h('code', {}, 'github.com/owner/repo/actions/runs/123/job/456'), '. Or paste the log text itself.');
    return;
  }
  currentSource = undefined;
  analyzeText(v);
}

async function readFile(file: File) {
  const my = bump();
  resetOutput();
  if (file.size > MAX_BYTES) { setStatus('err', 'That file is larger than 40 MB.'); return; }
  setStatus('busy', 'Reading log file…');
  try {
    const text = await file.text();
    if (my !== gen) return;
    setInput(text);
    analyzeText(text, file.name);
  } catch (e) {
    if (my === gen) setStatus('err', 'Could not read the file: ' + (e instanceof Error ? e.message : String(e)));
  }
}

// ---- wiring
analyzeBtn.addEventListener('click', go);
input.addEventListener('input', () => {
  // a real user edit: pending sample/URL/file work must not overwrite it, and the visible result no longer matches the box
  bump();
  if (!resultEl.hidden) { resultEl.classList.add('stale'); resultEl.dataset.stale = 'true'; }
  if (statusEl.querySelector('.spin')) setStatus('off');
});
input.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') go(); });
input.addEventListener('paste', (e) => {
  const t = e.clipboardData?.getData('text') ?? '';
  if (t.length > 2000 || t.includes('\n')) {
    // large paste: analyse the clipboard text directly (the box only shows a prefix)
    e.preventDefault();
    setInput(t);
    analyzeText(t);
  } else if (parseGithubUrl(t)) setTimeout(go, 0);
});
$('clear').addEventListener('click', () => { bump(); inState.reset(); input.value = ''; resultEl.hidden = true; logEl.hidden = true; setStatus('off'); history.replaceState(null, '', location.pathname); });
$<HTMLInputElement>('file').addEventListener('change', (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void readFile(f); });
const card = document.querySelector('.input-card') as HTMLElement;
['dragenter', 'dragover'].forEach((ev) => card.addEventListener(ev, (e) => { e.preventDefault(); card.classList.add('drag'); }));
['dragleave', 'drop'].forEach((ev) => card.addEventListener(ev, (e) => { e.preventDefault(); card.classList.remove('drag'); }));
card.addEventListener('drop', (e) => { const f = (e as DragEvent).dataTransfer?.files?.[0]; if (f) void readFile(f); });
window.addEventListener('beforeunload', () => { tokenEl.value = ''; });

$('try').addEventListener('click', () => { const s = SEEDS.find((x) => x.id === 'terraform-staticcheck'); if (s) void loadSeed(s); });

$('try-masking').addEventListener('click', () => {
  resetOutput(); setInput(SHARING_EXAMPLE);
  history.replaceState(null, '', location.pathname);
  document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
  analyzeText(SHARING_EXAMPLE, 'Synthetic sharing demo (fictional values)',
    h('div', { class: 'note' }, 'Synthetic example, not a real CI run. The fictional password stays visible in your local log; open the brief preview to inspect pattern masking before copying.'));
});

const chips = $('chips');
for (const s of SEEDS) {
  const c = h('button', { class: 'chip', type: 'button', 'data-id': s.id, 'aria-pressed': 'false', onclick: () => void loadSeed(s) }, h('span', {}, s.label), h('span', { class: 'tool' }, s.tool));
  chips.append(c);
}

// footer: attribution + AI disclosure
const foot = $('footer');
foot.append(
  h('p', {}, 'Built for GenHacks 2026 (track: AI, Agentic Systems, Cybersecurity & Dev Tools). Built with Claude Code and Codex; the team reviewed, directed and tested all code. No AI model runs inside the app: analysis is deterministic parsers.'),
  h('p', {}, 'Log analysis never leaves your browser. Sample logs are public CI output saved from the repositories below; they belong to those projects and are shown for demonstration. berry-jest.log has throwaway test TLS keys/certificates redacted.'),
);
const det = h('details', {}, h('summary', {}, 'Sample log attribution'));
det.append(h('ul', {}, ...SEEDS.map((s) => h('li', {}, h('a', { href: runUrl(s), target: '_blank', rel: 'noopener noreferrer' }, `${s.repo} #${s.runId}`), ` (job: ${s.job.slice(0, 60)})`))));
foot.append(det);

// deep links: #sample=id  or  ?url=<github url>
const hash = /^#sample=([\w-]+)$/.exec(location.hash);
const seed = hash && SEEDS.find((s) => s.id === hash[1]);
if (seed) void loadSeed(seed);
else {
  const u = new URLSearchParams(location.search).get('url');
  if (u && parseGithubUrl(u)) { input.value = u; go(); }
}
void fmt;

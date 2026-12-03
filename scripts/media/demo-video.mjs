// Draft demo video (silent) for the owner to narrate over. Drives the LIVE site with bundled samples only, no tokens.
// Usage (needs Playwright + Chromium, ffmpeg):  node scripts/media/demo-video.mjs [BASE_URL]
// Output (git-ignored): media/video/draft-demo.mp4, draft-demo.srt, draft-demo-captioned.mp4, plus media/hero.gif.
// Shot list and spoken lines come from SUBMISSION_PACKAGE.md ("Demo script"). Keep the two in sync.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] || 'https://genhacks-open.vercel.app').replace(/\/$/, '') + '/';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'media/video');
const FFMPEG = process.env.FFMPEG || '/opt/homebrew/bin/ffmpeg';
const W = 1600, H = 900;
fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(OUT, 'tmp-'));

// [start s, end s, spoken line] — exact narration from the package's shot list.
const SHOTS = [
  [0, 10, "A student's first pull request is red. The footer says exit code two. The actionable error is buried above it."],
  [10, 25, 'RedLight selects this staticcheck diagnostic from 1,913 lines. Here is its file and line, and one click jumps to the evidence.'],
  [25, 45, "The explanation is rule-based. If I want my coding assistant's help, this brief carries selected evidence and real line numbers. No AI runs here."],
  [45, 70, 'This labelled example contains a fictional password. The original stays in this tab. Both exports mask supported patterns before shortening context. I still review before sharing: masking cannot certify a log as safe.'],
  [70, 95, 'The brief keeps the selected exception and its location evidence. Selecting another job also switches its step, exit code and cited lines.'],
  [95, 115, 'A second ecosystem: TypeScript. For a format it cannot recognize, RedLight gives a lead or no match. A rule match is not proof of the cause.'],
  [115, 135, 'On fourteen development logs, briefs contain 97 percent fewer characters in total. We have not measured user time savings or assistant-answer quality. These tests verify specific cases.'],
  [135, 150, 'RedLight is a local developer tool with an optional assistant handoff. Built with Claude Code and Codex; the team reviewed, directed and tested all code. Demo and code links are below.'],
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: tmp, size: { width: W, height: H } } });
const p = await ctx.newPage();
const born = Date.now();
let t0 = 0; // set when the first real frame is on screen
const now = () => (Date.now() - t0) / 1000;
const until = async (s) => { const ms = (s - now()) * 1000; if (ms > 0) await p.waitForTimeout(ms); };
const marks = [];
const mark = (i) => marks.push([i, now()]);

// A visible fake cursor (headless video has none). CSSOM styling is allowed by the site's CSP.
const cursor = () => p.evaluate(() => {
  if (document.getElementById('__cur')) return;
  const c = document.createElement('div'); c.id = '__cur';
  Object.assign(c.style, { position: 'fixed', left: '800px', top: '450px', width: '22px', height: '22px', borderRadius: '50%', background: 'rgba(255,255,255,.85)', border: '2px solid #111', boxShadow: '0 0 0 4px rgba(255,255,255,.25)', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-50%,-50%)', transition: 'left .6s ease, top .6s ease, transform .15s' });
  document.body.append(c);
});
const moveTo = async (loc) => {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  await p.evaluate(([x, y]) => { const c = document.getElementById('__cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [b.x + b.width / 2, b.y + b.height / 2]);
  await p.waitForTimeout(700);
};
const click = async (loc) => {
  await moveTo(loc);
  await p.evaluate(() => { const c = document.getElementById('__cur'); c.style.transform = 'translate(-50%,-50%) scale(.7)'; });
  await loc.click();
  await p.waitForTimeout(150);
  await p.evaluate(() => { const c = document.getElementById('__cur'); if (c) c.style.transform = 'translate(-50%,-50%)'; });
};
const scrollToEl = async (sel, pad = 16) => {
  await p.evaluate(([s, pad]) => { const el = document.querySelector(s); window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - pad, behavior: 'smooth' }); }, [sel, pad]);
  await p.waitForTimeout(900);
};

// Shot 1: the raw saved log at its error footer, then the home page.
await p.goto(BASE + 'samples/terraform-staticcheck.log');
await p.evaluate(() => { document.body.style.cssText = 'background:#0b0e14;color:#c9d1d9;font:15px/1.5 Menlo,monospace;margin:0;padding:16px;'; window.scrollTo(0, document.body.scrollHeight); });
await p.waitForTimeout(300);
t0 = Date.now(); const lead = (t0 - born) / 1000; mark(0);
await p.evaluate(() => {
  const pre = document.querySelector('pre'); const lines = pre.textContent.split('\n'); const idx = lines.findIndex((l) => l.includes('Process completed with exit code 2'));
  window.scrollTo({ top: (idx / lines.length) * document.body.scrollHeight - 300, behavior: 'smooth' });
});
await until(6);
await p.goto(BASE); await cursor();
await until(10);

// Shot 2: one click, diagnosis, Jump to line.
mark(1);
await click(p.locator('#try'));
await p.waitForSelector('.verdict'); await cursor();
await until(13); await scrollToEl('#result');
await until(19);
await click(p.getByRole('button', { name: /Jump to line/ }));
await until(25);

// Shot 3: the AI-ready brief preview with its key-line marker.
mark(2);
await scrollToEl('.ai', 12);
await click(p.locator('.ai summary'));
await until(33);
await p.evaluate(() => { const br = document.querySelector('.ai .brief'); const t = br.textContent; br.scrollTo({ top: br.scrollHeight * (t.indexOf('```text') / t.length) - 20, behavior: 'smooth' }); });
await until(45);

// Shot 4: labelled synthetic sharing example; original vs masked export.
mark(3);
await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await p.waitForTimeout(800);
await click(p.locator('#try-masking'));
await p.waitForFunction(() => document.querySelector('#result')?.textContent.includes('Synthetic example')); await cursor();
await until(51); await scrollToEl('#logview', 8);
await until(57); await scrollToEl('.ai', 12);
await p.evaluate(() => { const d = document.querySelector('.ai details'); if (d) d.open = true; });
await p.waitForTimeout(300);
await p.evaluate(() => { const br = document.querySelector('.ai .brief'); const t = br.textContent; br.scrollTo({ top: br.scrollHeight * (t.indexOf('```text') / t.length) - 20, behavior: 'smooth' }); });
await until(70);

// Shot 5: a pasted (synthetic, two-job) log; selecting the second job's finding switches its metadata and evidence.
mark(4);
await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await p.waitForTimeout(800);
const jobs = [
  'build\ttypecheck\tRun npm run typecheck', 'build\ttypecheck\tsrc/a.ts(1,1): error TS2322: Type string is not assignable to type number.', 'build\ttypecheck\t##[error]Process completed with exit code 1.',
  'test\tpytest\tRun pytest', 'test\tpytest\tFAILED tests/test_pay.py::test_pay - AssertionError: expected 42', 'test\tpytest\t##[error]Process completed with exit code 2.',
].join('\n');
await click(p.locator('#input'));
await p.fill('#input', jobs);
await until(75);
await click(p.locator('#analyze'));
await p.waitForSelector('.verdict'); await cursor();
await until(79);
const alt = p.locator('.more-item').filter({ hasText: /test_pay/ });
await click(alt);
await p.waitForFunction(() => document.querySelector('.ai .brief')?.textContent.includes('Failing step: pytest')); await cursor();
await until(84);
await scrollToEl('.ai', 12);
await p.evaluate(() => { const d = document.querySelector('.ai details'); if (d) d.open = true; });
await until(95);

// Shot 6: a second ecosystem (TypeScript), then unfamiliar text -> best lead.
mark(5);
await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await p.waitForTimeout(800);
await click(p.locator('.chip[data-id="vue-tsc"]'));
await p.waitForSelector('.verdict'); await cursor();
await until(98); await scrollToEl('#result');
await until(104);
await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await p.waitForTimeout(800);
await click(p.locator('#input'));
await p.fill('#input', '');
await p.locator('#input').pressSequentially('frobnicate: widget pipeline stalled at stage 3\n##[error]Process completed with exit code 3.', { delay: 25 });
await click(p.locator('#analyze'));
await p.waitForSelector('.verdict'); await cursor();
await scrollToEl('#result');
await until(115);

// Shot 7: the measurement and its limits, as stated on the page.
mark(6);
await scrollToEl('#about', 12);
await until(135);

// Shot 8: links and disclosure.
mark(7);
await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await p.waitForTimeout(900);
await moveTo(p.locator('header .links a', { hasText: 'GitHub' }));
await until(150);

const video = p.video();
await ctx.close();
const webm = await video.path();
fs.writeFileSync(path.join(OUT, 'timing.json'), JSON.stringify({ lead, marks }, null, 1));

// ---------- encode ----------
const mp4 = path.join(OUT, 'draft-demo.mp4');
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', lead.toFixed(3), '-i', webm, '-t', '150', '-vf', 'scale=1920:1080:flags=lanczos,fps=30', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', mp4]);

// ---------- subtitles: split each shot's line into short cues, timed by character share ----------
const cues = [];
for (const [s, e, line] of SHOTS) {
  const parts = line.match(/[^.:;?!]+[.:;?!]+(\s|$)/g).map((x) => x.trim());
  const chunks = [];
  for (const part of parts) { // keep cues <= ~70 chars, splitting long sentences at commas/words
    if (part.length <= 70) { chunks.push(part); continue; }
    let cur = '';
    for (const w of part.split(' ')) { if ((cur + ' ' + w).trim().length > 62 && cur) { chunks.push(cur.trim()); cur = w; } else cur += ' ' + w; }
    if (cur.trim()) chunks.push(cur.trim());
  }
  const total = chunks.reduce((a, c) => a + c.length, 0);
  let t = s + 0.3; const span = e - s - 0.6;
  for (const c of chunks) { const d = span * (c.length / total); cues.push([t, t + d, c]); t += d; }
}
const ts = (x) => { const ms = Math.round(x * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
fs.writeFileSync(path.join(OUT, 'draft-demo.srt'), cues.map(([a, b, c], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${c}\n`).join('\n'));

// ---------- burned-in captions: render each cue to a transparent PNG and overlay it in its window ----------
const cp = await (await browser.newContext({ viewport: { width: 1920, height: 140 } })).newPage();
const pngs = [];
for (let i = 0; i < cues.length; i++) {
  await cp.setContent(`<html><body style="margin:0;background:transparent;display:flex;justify-content:center;align-items:center;height:140px"><div style="font:600 40px -apple-system,Helvetica,Arial,sans-serif;color:#fff;background:rgba(0,0,0,.72);padding:12px 28px;border-radius:12px;max-width:1700px;text-align:center">${cues[i][2].replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div></body></html>`);
  const f = path.join(tmp, `cue-${i}.png`); await cp.screenshot({ path: f, omitBackground: true }); pngs.push(f);
}
await browser.close();
const args = ['-y', '-loglevel', 'error', '-i', mp4];
for (const f of pngs) args.push('-i', f);
let chain = '[0:v]';
const filters = cues.map(([a, b], i) => { const out = i === cues.length - 1 ? '[v]' : `[c${i}]`; const f = `${chain}[${i + 1}:v]overlay=0:H-h-40:enable='between(t,${a.toFixed(2)},${b.toFixed(2)})'${out}`; chain = out; return f; });
args.push('-filter_complex', filters.join(';'), '-map', '[v]', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', path.join(OUT, 'draft-demo-captioned.mp4'));
execFileSync(FFMPEG, args);

// ---------- hero GIF: shot 2 (one click -> diagnosis -> jump), 8 s ----------
const s2 = marks.find(([i]) => i === 1)[1];
const pal = path.join(tmp, 'pal.png');
const gifStart = (s2 + 0.2).toFixed(2);
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', gifStart, '-t', '8', '-i', mp4, '-vf', 'fps=10,scale=800:-1:flags=lanczos,palettegen=max_colors=128:stats_mode=diff', pal]);
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', gifStart, '-t', '8', '-i', mp4, '-i', pal, '-lavfi', 'fps=10,scale=800:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle', path.join(ROOT, 'media/hero.gif')]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('lead', lead.toFixed(2), 'marks', marks.map(([i, t]) => `${i}:${t.toFixed(1)}`).join(' '));

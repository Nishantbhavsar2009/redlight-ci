// Devpost gallery capture from the live site (bundled samples, no tokens). Usage: node scripts/media/gallery.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = 'https://genhacks-open.vercel.app/';
const RAW = fs.mkdtempSync('/tmp/redlight-gallery-') + '/';
import { fileURLToPath } from "node:url";
const OUT = fileURLToPath(new URL("../../media/gallery/", import.meta.url));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const p = await ctx.newPage();
const top = async (pg, sel, pad = 16) => { await pg.evaluate(([s, pad]) => { const el = document.querySelector(s); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - pad); }, [sel, pad]); await pg.waitForTimeout(500); };
await p.goto(BASE); await p.waitForTimeout(1000);
await p.screenshot({ path: OUT + '06-home.png' });
await p.click('.chip[data-id="terraform-staticcheck"]'); await p.waitForSelector('.verdict'); await p.waitForTimeout(800);
await top(p, '#result'); await p.screenshot({ path: OUT + '01-sample-root-cause-fix.png' });
await p.screenshot({ path: RAW + 'verdict-thumb.png', clip: { x: 280, y: 180, width: 1040, height: 560 } });
await p.click('text=/Jump to line/'); await p.waitForTimeout(1200); await top(p, '#logview', 8);
await p.screenshot({ path: OUT + '02-log-jump-to-line.png' });
await p.click('#try-masking'); await p.waitForFunction(() => document.querySelector('#result')?.textContent.includes('Synthetic example')); await p.waitForTimeout(600);
await p.evaluate(() => { const d = document.querySelector('.ai details'); if (d) d.open = true; const br = document.querySelector('.ai .brief'); const t = br.textContent; br.scrollTop = br.scrollHeight * (t.indexOf('```text') / t.length) - 20; });
await top(p, '.ai', 12); await p.waitForTimeout(300);
await p.screenshot({ path: OUT + '03-masked-evidence-export.png' });
await p.click('#clear');
await p.fill('#input', 'https://github.com/hashicorp/terraform/actions/runs/45859254956');
await p.click('#analyze'); await p.waitForFunction(() => !document.querySelector('#analyze').disabled && !document.querySelector('#status .spin'), null, { timeout: 30000 }); await p.waitForTimeout(1500);
await top(p, '.input-card', 16); await p.screenshot({ path: OUT + '04-github-url-no-token.png' });
// mobile
const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
const mp = await m.newPage(); await mp.goto(BASE); await mp.waitForTimeout(1000);
await mp.screenshot({ path: RAW + 'm1.png' });
await mp.click('#try'); await mp.waitForSelector('.verdict'); await mp.waitForTimeout(800);
await top(mp, '.verdict', 8); await mp.screenshot({ path: RAW + 'm2.png' });
await mp.click('text=/Jump to line/'); await mp.waitForTimeout(1200); await top(mp, '#logview', 8);
await mp.screenshot({ path: RAW + 'm3.png' });
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(RAW + f).toString('base64');
const css = 'body{margin:0;background:radial-gradient(1200px 600px at 50% -10%,#3a1216,#0b0d12 60%);font-family:-apple-system,Inter,Segoe UI,sans-serif;color:#e8ecf4;}';
const c = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const caps = ['Home, 390 px wide', 'Diagnosis and fix', 'Full log, jumped to line'];
await c.setContent(`<style>${css}.w{display:flex;gap:44px;justify-content:center;align-items:center;height:900px}.ph{width:340px;height:736px;border-radius:38px;border:10px solid #23262f;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.6)}.ph img{width:100%;display:block}.cap{text-align:center;font-size:15px;color:#9aa3b5;margin-top:12px}</style>
<div class="w">${['m1.png', 'm2.png', 'm3.png'].map((f, i) => `<div><div class="ph"><img src="${img(f)}"></div><div class="cap">${caps[i]}</div></div>`).join('')}</div>`);
await c.waitForTimeout(500); await c.screenshot({ path: OUT + '05-mobile.png' });
const t = await b.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 });
await t.setContent(`<style>${css}.t{padding:70px 60px 0}.b{display:flex;align-items:center;gap:18px;font-size:44px;font-weight:800}.l{width:34px;height:34px;border-radius:50%;background:#ff4d4d;box-shadow:0 0 0 8px rgba(255,77,77,.25),0 0 40px 6px rgba(255,77,77,.7)}h1{font-size:76px;line-height:1.02;margin:34px 0 14px;letter-spacing:-2px}p{font-size:28px;color:#aab3c5;margin:0 0 40px}.s{margin:0 40px;border-radius:18px;overflow:hidden;border:1px solid #2a2f3b;box-shadow:0 20px 60px rgba(0,0,0,.6)}.s img{width:100%;display:block}</style>
<div class="t"><div class="b"><span class="l"></span>RedLight</div><h1>Why did my CI fail?</h1><p>1,913 log lines in. The diagnostic, its line and a fix out.</p></div><div class="s"><img src="${img('verdict-thumb.png')}"></div>`);
await t.waitForTimeout(500); await t.screenshot({ path: OUT + 'thumbnail.png' });
await b.close();

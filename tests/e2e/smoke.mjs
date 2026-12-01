// Browser regression suite. Usage: BASE_URL=https://genhacks-open.vercel.app node tests/e2e/smoke.mjs
// (defaults to http://localhost:4173 after `npm run build && npm run preview`). Needs `npx playwright install chromium`.
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL || 'http://localhost:4173').replace(/\/$/, '') + '/';
let failed = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) failed++; };
const browser = await chromium.launch();

for (const vp of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'narrow', width: 375, height: 812 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));

  await p.goto(BASE);
  // one-click demo button
  await p.click('#try');
  await p.waitForSelector('.verdict');
  ok(/strPtr is unused/.test(await p.textContent('.msg')), `${vp.name}: "Try a real failure" button shows a diagnosis`);
  // a GitHub link that is not a run/job explains what to paste
  await p.click('#clear');
  await p.fill('#input', 'https://github.com/o/r/pull/12');
  await p.click('#analyze');
  await p.waitForTimeout(200);
  ok(/not a GitHub Actions run or job/.test(await p.textContent('#status')), `${vp.name}: PR link gets a helpful message`);
  await p.click('#clear');
  // sample -> re-analyse keeps the full log (review MUST FIX 2)
  await p.click('.chip[data-id="terraform-staticcheck"]');
  await p.waitForSelector('.verdict');
  const first = await p.textContent('.stats');
  await p.click('#analyze');
  await p.waitForTimeout(600);
  const second = await p.textContent('.stats');
  ok(/1,913/.test(first) && /1,913/.test(second), `${vp.name}: re-analysing a sample keeps all 1,913 lines`);
  ok(/strPtr is unused/.test(await p.textContent('.msg')), `${vp.name}: root cause message is shown`);

  // jump + search
  await p.click('text=/Jump to line/');
  await p.waitForTimeout(500);
  ok((await p.locator('.lv .row.root').count()) >= 1, `${vp.name}: jump renders the root row`);
  await p.fill('.lv-bar input[type=search]', 'strPtr');
  await p.waitForTimeout(300);
  ok((await p.locator('.lv mark').count()) >= 1, `${vp.name}: search highlights matches`);

  // inert HTML + injection payload in suggested commands
  await p.fill('#input', "Error: Cannot find module '$(printf REDLIGHT_PROBE)<img src=x onerror=window.__x=1>'\n    at x (/a/b.js:1:1)");
  await p.click('#analyze');
  await p.waitForTimeout(400);
  ok((await p.evaluate(() => window.__x)) === undefined && (await p.locator('.verdict img, .lv img').count()) === 0, `${vp.name}: HTML in logs is inert`);
  ok(!/REDLIGHT_PROBE/.test(await p.locator('.cmd').allTextContents().then((a) => a.join(''))), `${vp.name}: no suggested command contains log-supplied shell syntax`);

  // Clear during a slow fetch must win (review SHOULD FIX 1)
  await p.route('**/samples/*.log', async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await p.click('.chip[data-id="vue-tsc"]');
  await p.click('#clear');
  await p.waitForTimeout(2500);
  ok(await p.locator('#result').evaluate((el) => el.hidden), `${vp.name}: Clear beats a late sample response`);
  await p.unroute('**/samples/*.log');

  // URL flow, no token: honest explanation, mocked API
  await p.route('https://api.github.com/**', (r) => {
    const u = r.request().url();
    const cors = { 'access-control-allow-origin': '*' };
    if (/actions\/runs\/7\/jobs/.test(u)) return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ jobs: [{ id: 9, name: 'lint', conclusion: 'success', html_url: 'https://github.com/o/r/actions/runs/7/job/9', steps: [] }] }) });
    if (/actions\/runs\/7$/.test(u)) return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ name: 'ci', display_title: 'ok', conclusion: 'success', head_branch: 'main', html_url: 'x' }) });
    return r.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: '{}' });
  });
  await p.fill('#input', 'https://github.com/o/r/actions/runs/7');
  await p.click('#analyze');
  await p.waitForTimeout(800);
  ok(await p.locator('#result').evaluate((el) => el.hidden) && /no failed job/.test(await p.textContent('#status')), `${vp.name}: successful run does not leave an old diagnosis visible`);
  ok(errs.length === 0, `${vp.name}: no console errors ${errs.join(' | ')}`);
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);

// Browser regression suite. Usage: BASE_URL=https://genhacks-open.vercel.app node tests/e2e/smoke.mjs
// (defaults to http://localhost:4179 after `npm run build && npm run preview`). Needs `npx playwright install chromium`.
import { chromium } from 'playwright';

import { spawn } from 'node:child_process';

// Without BASE_URL this builds nothing: run `npm run build` first; it then serves dist/ via `vite preview`.
let server;
let previewError = '';
if (!process.env.BASE_URL) {
  server = spawn('npx', ['vite', 'preview', '--port', '4179', '--strictPort'], { stdio: ['ignore', 'ignore', 'pipe'] });
  server.stderr.on('data', (chunk) => { previewError = (previewError + chunk.toString()).slice(-2000); });
  let up = false;
  for (let i = 0; i < 40 && !up; i++) { try { up = (await fetch('http://localhost:4179/')).ok; } catch { /* not up yet */ } if (!up) await new Promise((r) => setTimeout(r, 250)); }
  if (!up) { server.kill(); console.error('FAIL preview server on :4179 never became ready (did you run `npm run build`?)', previewError); process.exit(1); }
}
const cleanup = () => { try { server?.kill(); } catch { /* ignore */ } };
process.on('uncaughtException', (e) => { console.error('FAIL', e); cleanup(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error('FAIL', e); cleanup(); process.exit(1); });
const BASE = (process.env.BASE_URL || 'http://localhost:4179').replace(/\/$/, '') + '/';
let failed = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) failed++; };
const browser = await chromium.launch();

for (const vp of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'narrow', width: 375, height: 812 }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !m.location().url.startsWith('https://api.github.com/') && errs.push(m.text())); // mocked API 404s are expected

  await p.goto(BASE);
  // Keyboard users can reach the Upload control (the file input is visually hidden, not removed from the tab order).
  await p.focus('#try'); await p.keyboard.press('Tab');
  ok((await p.evaluate(() => document.activeElement?.id)) === 'file', `${vp.name}: Upload is reachable by keyboard`);
  // one-click demo button
  await p.click('#try');
  await p.waitForSelector('.verdict');
  ok(/strPtr is unused/.test(await p.textContent('.msg')), `${vp.name}: "Try a real failure" button shows a diagnosis`);
  // AI-ready brief: present, evidence-first, compact
  const brief = await p.textContent('.ai .brief');
  ok(/strPtr is unused/.test(brief) && /Do not invent/.test(brief) && brief.split('\n').length < 80, `${vp.name}: AI-ready brief quotes the evidence and is compact`);
  ok(/1,913 log lines/.test(await p.textContent('#ai-stats')), `${vp.name}: AI brief stats shown`);
  // ROUND 4: retain the selected deep exception and exact distant user frame.
  const deep = ['Traceback (most recent call last):', '  File "/w/app.py", line 10, in wrong',
    '  File "/w/app.py", line 1, in selected',
    ...Array.from({ length: 40 }, () => '  File "/venv/site-packages/tool.py", line 2, in call'),
    'ValueError: invalid customer payload'].join('\n');
  await p.fill('#input', deep); await p.click('#analyze');
  await p.waitForFunction(() => document.querySelector('.msg')?.textContent.includes('invalid customer payload'));
  const deepCard = await p.textContent('.snippet'); const deepBrief = await p.textContent('.ai .brief');
  ok(/ValueError: invalid customer payload/.test(await p.textContent('.snippet .root')) && /44 > ValueError/.test(deepBrief), `${vp.name}: deep traceback retains the selected error and key marker`);
  ok(deepCard.includes('File "/w/app.py", line 1, in selected') && deepBrief.includes('File "/w/app.py", line 1, in selected'), `${vp.name}: exact distant location evidence survives`);

  const jobs = [
    'first\tstep\tRun npm run typecheck', 'first\tstep\ta.ts(1,1): error TS2322: first job mismatch', 'first\tstep\t##[error]Process completed with exit code 1.',
    'second\tstep\tRun pytest', 'second\tstep\tFAILED tests/test_pay.py::test_pay - AssertionError: expected 42', 'second\tstep\t##[error]Process completed with exit code 2.',
  ].join('\n');
  await p.fill('#input', jobs); await p.click('#analyze');
  await p.waitForFunction(() => document.querySelector('.msg')?.textContent.includes('first job mismatch'));
  await p.locator('.more-item').filter({ hasText: /test_pay/ }).click();
  await p.waitForFunction(() => document.querySelector('.ai .brief')?.textContent.includes('Failing step: pytest'));
  const selected = await p.textContent('.ai .brief');
  const selectedEvidence = selected.split('```text')[1].split('```')[0];
  ok(/Job: second/.test(selected) && /Exit code: 2/.test(selected) && /second.*pytest/.test(await p.textContent('.map-legend')), `${vp.name}: alternate finding carries its own job, step and exit`);
  ok(/expected 42/.test(selectedEvidence) && !/typecheck|first job/.test(selectedEvidence), `${vp.name}: alternate evidence stays inside its job`);

  // Logs from other CI systems: a synthetic GitLab trace (documented runner format) scopes to the failing `$ command`.
  const gitlab = ['Running with gitlab-runner 17.2.0', '$ npm ci', 'added 312 packages in 9s', '$ npx tsc --noEmit',
    "src/app.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.", 'ERROR: Job failed: exit code 2'].join('\n');
  await p.fill('#input', gitlab); await p.click('#analyze');
  await p.waitForFunction(() => document.querySelector('.msg')?.textContent.includes('TS2322') || document.querySelector('.msg')?.textContent.includes("not assignable"));
  const glBrief = await p.textContent('.ai .brief');
  ok(/GitLab CI log recognised/.test(await p.textContent('#result')) && /Failing step: npx tsc --noEmit/.test(glBrief) && /Exit code: 2/.test(glBrief), `${vp.name}: GitLab CI trace is recognised with its failing command and exit code`);

  await p.click('#try-masking');
  await p.waitForFunction(() => document.querySelector('#result')?.textContent.includes('Synthetic example'));
  const masked = await p.textContent('.ai .brief');
  ok((await p.inputValue('#input')).includes('SYNTHETIC') && /fictional demo password with spaces/.test(await p.textContent('.snippet')), `${vp.name}: labelled synthetic original remains local and visible`);
  ok(!masked.includes('fictional demo password with spaces') && /PASSWORD=\[REDACTED\]/.test(masked) && /4 > src\/demo.ts/.test(masked), `${vp.name}: export masks the fictional password and retains diagnostic`);
  // Inspect browser copy-handler payloads deterministically; this is not a native-device clipboard test.
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.__copied = text; } } }));
  await p.getByRole('button', { name: 'Copy AI-ready brief', exact: true }).click();
  ok((await p.evaluate(() => window.__copied)) === masked, `${vp.name}: copy handler receives exactly the masked preview`);
  await p.getByRole('button', { name: 'Copy as Markdown', exact: true }).click();
  const markdown = await p.evaluate(() => window.__copied);
  ok(!markdown.includes('fictional demo password with spaces') && /PASSWORD=\[REDACTED\]/.test(markdown), `${vp.name}: Markdown copy also masks supported patterns`);

  const fakeToken = 'ghp_' + 'A'.repeat(36);
  await p.fill('#input', 'x'.repeat(280) + ' ' + fakeToken + '\na.ts(1,1): error TS2322: clipping probe');
  await p.click('#analyze');
  await p.waitForFunction(() => document.querySelector('.msg')?.textContent.includes('clipping probe'));
  const clipped = await p.textContent('.ai .brief');
  ok(!clipped.includes('ghp_') && /REDACTED/.test(clipped) && /clipping probe/.test(clipped), `${vp.name}: clipping cannot create a token fragment in the export`);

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
  const copyH = await p.locator('.loc .btn').first().evaluate((el) => el.getBoundingClientRect().height);
  ok(copyH < 30, `${vp.name}: location Copy button stays on one line (${Math.round(copyH)}px)`);

  // jump + search
  await p.click('text=/Jump to line/');
  await p.waitForTimeout(500);
  ok((await p.locator('.lv .row.root').count()) >= 1, `${vp.name}: jump renders the root row`);
  // Long lines must stay on their own 20px row (a global .row flex-wrap once pushed them onto neighbouring rows).
  const misplaced = await p.evaluate(() => [...document.querySelectorAll('.lv .row')].filter((r) => r.querySelector('.tx').textContent && Math.abs(r.querySelector('.tx').getBoundingClientRect().top - r.getBoundingClientRect().top) > 1).length);
  ok(misplaced === 0, `${vp.name}: long log lines stay on their own row (${misplaced} misplaced)`);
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
  await p.unroute('https://api.github.com/**');

  // ROUND 2 MUST FIX 1: URL request (slow) -> sample -> Analyze must be enabled; then edit -> Analyze works
  await p.route('https://api.github.com/**', async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{}' }); });
  await p.fill('#input', 'https://github.com/o/r/actions/runs/8');
  await p.click('#analyze');
  ok(await p.locator('#analyze').isDisabled(), `${vp.name}: Analyze disabled while a URL request is pending`);
  await p.click('.chip[data-id="vue-tsc"]');
  await p.waitForSelector('.verdict');
  ok(!(await p.locator('#analyze').isDisabled()), `${vp.name}: Analyze enabled after switching URL -> sample`);
  await p.waitForTimeout(1800); // the obsolete URL response arrives
  ok(!(await p.locator('#analyze').isDisabled()) && /TypeScript|Type mismatch/.test(await p.textContent('.verdict h2')), `${vp.name}: obsolete URL response changes nothing`);
  await p.unroute('https://api.github.com/**');
  await p.fill('#input', "a.ts(1,1): error TS2322: edited log");
  await p.click('#analyze');
  await p.waitForTimeout(400);
  ok(/edited log/.test(await p.textContent('.msg')), `${vp.name}: edit then Analyze analyses the edit`);

  // ROUND 2 MUST FIX 3: typing during a slow sample load is not overwritten; stale result is marked; empty input clears
  await p.route('**/samples/*.log', async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue(); });
  await p.click('.chip[data-id="pytest"]');
  await p.fill('#input', 'my newer input');
  await p.waitForTimeout(2300);
  ok((await p.inputValue('#input')) === 'my newer input', `${vp.name}: typing beats a late sample response`);
  await p.unroute('**/samples/*.log');
  await p.fill('#input', "a.ts(1,1): error TS2322: x"); await p.click('#analyze'); await p.waitForSelector('.verdict');
  await p.fill('#input', 'changed but not re-analysed');
  ok(await p.locator('#result').evaluate((el) => el.classList.contains('stale')), `${vp.name}: result is marked stale after editing`);
  await p.fill('#input', ''); await p.click('#analyze'); await p.waitForTimeout(300);
  ok(await p.locator('#result').evaluate((el) => el.hidden), `${vp.name}: empty input clears the previous verdict`);

  // file upload and paste transitions keep Analyze usable
  await p.setInputFiles('#file', { name: 'x.log', mimeType: 'text/plain', buffer: Buffer.from("b.ts(2,2): error TS2322: from file\n") });
  await p.waitForSelector('.verdict');
  ok(!(await p.locator('#analyze').isDisabled()) && /from file/.test(await p.textContent('.msg')), `${vp.name}: file upload analysed, Analyze enabled`);

  // URL -> file/paste transitions, including arrival of the obsolete response.
  await p.route('https://api.github.com/**', async (r) => { await new Promise((x) => setTimeout(x, 1000)); await r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); });
  for (const kind of ['file', 'paste']) {
    await p.fill('#input', 'https://github.com/o/r/actions/runs/8'); await p.click('#analyze');
    if (kind === 'file') await p.setInputFiles('#file', { name: 'new.log', mimeType: 'text/plain', buffer: Buffer.from('b.ts(2,2): error TS2322: newer file\n') });
    else await p.locator('#input').evaluate((el) => {
      const data = new DataTransfer(); data.setData('text/plain', 'b.ts(2,2): error TS2322: newer paste\n');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await p.waitForFunction((kind) => document.querySelector('.msg')?.textContent.includes('newer ' + kind), kind);
    await p.waitForTimeout(1300);
    ok(!(await p.locator('#analyze').isDisabled()) && (await p.textContent('.msg')).includes('newer ' + kind), `${vp.name}: URL -> ${kind} ignores the obsolete response`);
  }
  await p.unroute('https://api.github.com/**');

  for (const [code, headers, message] of [[404, {}, /Not found/], [403, { 'x-ratelimit-remaining': '0' }, /rate limit/]]) {
    await p.route('https://api.github.com/**', (r) => r.fulfill({ status: code, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-ratelimit-remaining', ...headers }, contentType: 'application/json', body: '{}' }));
    await p.fill('#input', 'https://github.com/o/r/actions/runs/8'); await p.click('#analyze');
    await p.waitForFunction(() => !document.querySelector('#analyze').disabled);
    ok(message.test(await p.textContent('#status')) && await p.locator('#result').evaluate((el) => el.hidden), `${vp.name}: URL ${code} reports the failure without an old verdict`);
    await p.unroute('https://api.github.com/**');
  }
  ok(errs.length === 0, `${vp.name}: no console errors ${errs.join(' | ')}`);
  await ctx.close();
}
await browser.close();
cleanup();
process.exit(failed ? 1 : 0);

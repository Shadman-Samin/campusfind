// Presentation-only recapture runner. Owns the disposable demo server lifecycle.
// Never writes to application source, public assets, tests or the development database.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execSync } = require('node:child_process');
const sharp = require('./demo_app/node_modules/sharp');
const { chromium } = require('./demo_app/node_modules/playwright');

const ROOT = 'E:/campusfind/presentation';
const APP = path.join(ROOT, 'work/demo_app');
const SHOTS = path.join(ROOT, 'shots');
const RAW = path.join(ROOT, 'work/private_evidence');
const BASE = 'http://localhost:3001';
const CHROME = 'C:/Users/PC/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe';
const TMP = 'E:/Temp_User/opencode/campusfind-recapture';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const manifest = [];
const marks = [];
let server;

async function serverUp() {
  try {
    const r = await fetch(BASE + '/', { signal: AbortSignal.timeout(1200) });
    return r.ok;
  } catch { return false; }
}

async function startServer() {
  if (await serverUp()) throw Error('Port 3001 already in use. Stop the existing showcase before recapturing.');
  const env = { ...process.env, CAMPUSFIND_DEMO_PORT: '3001', CAMPUSFIND_TEST_TMP: TMP };
  server = spawn('E:/npm.cmd', ['run', 'demo'], { cwd: APP, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'], shell: true });
  let log = '';
  server.stdout.on('data', (d) => { log += d.toString(); });
  server.stderr.on('data', (d) => { log += d.toString(); });
  for (let i = 0; i < 90; i++) {
    if (await serverUp()) return;
    if (server.exitCode !== null) throw Error('Demo server exited: ' + log);
    await wait(1000);
  }
  throw Error('Demo server did not become ready. ' + log);
}

async function ready(page) {
  await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#screen h1,#screen h2'));
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

async function route(page, hash) {
  await page.goto(BASE + '/#' + hash);
  await ready(page);
}

async function json(ctx, url) {
  const r = await ctx.request.get(BASE + url);
  if (!r.ok()) throw Error(url + ' ' + r.status());
  return r.json();
}

async function login(page, email) {
  await route(page, 'signin');
  await page.locator('#auth-form [name=email]').fill(email);
  await page.locator('#auth-form [name=password]').fill('demo1234');
  const res = page.waitForResponse((r) => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST');
  await page.locator('#auth-form button:not([type=button])').click();
  if ((await res).status() !== 200) throw Error('demo login failed: ' + email);
  await page.locator('#auth-form').waitFor({ state: 'detached' });
  await ready(page);
}

async function mask(page, selectors) {
  await page.evaluate((sels) => {
    document.querySelectorAll(sels.join(',')).forEach((el) => {
      if (!el.dataset.presOriginal) el.dataset.presOriginal = el.innerHTML;
      el.innerHTML = el.classList.contains('code') ? '\u2022\u2022 \u2022\u2022 \u2022\u2022 \u2022\u2022 \u2022\u2022 \u2022\u2022' : '\u2022\u2022\u2022\u2022\u2022\u2022 \u2014 hidden for presentation';
    });
  }, selectors);
}

async function unmask(page, selectors) {
  await page.evaluate((sels) => {
    document.querySelectorAll(sels.join(',')).forEach((el) => {
      if (el.dataset.presOriginal !== undefined) el.innerHTML = el.dataset.presOriginal;
    });
  }, selectors);
}

async function snap(page, name, label, note = '') {
  await page.locator('.toast').evaluateAll((ns) => ns.forEach((n) => { n.hidden = true; })).catch(() => {});
  await wait(250);
  const raw = path.join(RAW, name + '.png');
  await page.screenshot({ path: raw, animations: 'disabled', caret: 'hide', fullPage: false });
  const out = path.join(SHOTS, name + '.png');
  await sharp(raw).resize(1600, 900, { fit: 'cover', position: 'top' }).png({ compressionLevel: 9, palette: true, colours: 256 }).toFile(out);
  manifest.push({ file: name + '.png', label, note, source: 'Live disposable showcase, Chromium, 1600x900 viewport, 2x device scale, light theme', bytes: fs.statSync(out).size });
  console.log('captured ' + name + ' (' + Math.round(fs.statSync(out).size / 1024) + ' KB)');
}

function mark(stage, persona) { marks.push({ stage, persona, seconds: Math.round((Date.now() - t0) / 1000) }); }
const t0 = Date.now();

(async () => {
  await startServer();
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--enable-unsafe-swiftshader'] });
  const settings = { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 };
  const ownerCtx = await browser.newContext(settings);
  const finderCtx = await browser.newContext(settings);
  const deskCtx = await browser.newContext(settings);
  for (const c of [ownerCtx, finderCtx, deskCtx]) {
    await c.addInitScript(() => { localStorage.setItem('campusfind-network-theme', 'light'); });
  }
  const owner = await ownerCtx.newPage();
  const finder = await finderCtx.newPage();
  const desk = await deskCtx.newPage();
  const sensitive = ['.review-proof p', '.code', '.case-note[data-private] p'];
  try {
    await route(owner, 'home');
    await wait(900);
    mark('Home', 'student');
    await snap(owner, '01-home', 'Place-first home and recent found report');

    await login(owner, 'student@diu.edu.bd');
    await login(finder, 'finder@diu.edu.bd');

    await route(owner, 'reports');
    await owner.locator('#feed-q').fill('canvas backpack');
    await owner.locator('#feed-form').evaluate((f) => f.requestSubmit());
    await wait(700);
    await owner.locator('.card-body').first().scrollIntoViewIfNeeded();
    await snap(owner, '02-reports', 'Search results with real seeded reports');

    await route(owner, 'detail/CF-DEMO-FARMGATE-F');
    await wait(400);
    mark('Report', 'student');
    await snap(owner, '03-report', 'Found Farmgate backpack public detail');

    await route(owner, 'matches');
    const lead = owner.locator('.lead-card').filter({ has: owner.locator('a[href="#detail/CF-DEMO-FARMGATE-L"]') }).first();
    await lead.locator('details').evaluate((e) => { e.open = true; });
    await lead.scrollIntoViewIfNeeded();
    await wait(400);
    mark('Match', 'student');
    await snap(owner, '04-matches', 'Plain-language ranking explanation');

    await route(owner, 'detail/CF-DEMO-FARMGATE-F');
    await owner.locator('[data-action=claim]').click();
    await owner.locator('#claim-form [name=lostItemId]').selectOption('CF-DEMO-FARMGATE-L');
    await wait(300);
    mark('Claim', 'student');
    await snap(owner, '05-claim', 'Private ownership question before any answer is typed');

    const detail = (await json(finderCtx, '/api/items/CF-DEMO-FARMGATE-F')).item;
    await owner.locator('#claim-form [name=proofText]').fill(detail.privateVerificationDetail);
    const submitted = owner.waitForResponse((r) => new URL(r.url()).pathname === '/api/claims' && r.request().method() === 'POST');
    await owner.locator('#claim-form button:not([type=button])').click();
    if ((await submitted).status() !== 201) throw Error('Claim submission failed');
    const claim = (await json(ownerCtx, '/api/claims/my-activity')).outgoingClaims.find((c) => c.itemId === 'CF-DEMO-FARMGATE-F');
    if (!claim) throw Error('Claim missing');

    await route(finder, 'recovery');
    const fcase = finder.locator(`[data-claim-id="${claim.id}"]`);
    await fcase.scrollIntoViewIfNeeded();
    await mask(finder, sensitive);
    await wait(250);
    mark('Review', 'finder');
    await snap(finder, '06-review', 'Finder compares proof; private strings masked');
    await unmask(finder, sensitive);

    const reviewed = finder.waitForResponse((r) => r.url().endsWith('/review') && r.request().method() === 'PATCH');
    await finder.locator(`[data-action=approve][data-id="${claim.id}"]`).click();
    if ((await reviewed).status() !== 200) throw Error('Approval failed');
    await finder.locator(`.handover-form[data-id="${claim.id}"]`).waitFor();
    await finder.locator(`[data-claim-id="${claim.id}"]`).scrollIntoViewIfNeeded();
    await mask(finder, sensitive);
    await wait(250);
    mark('Approve', 'finder');
    await snap(finder, '07-approved', 'Approved claim and handover form; private strings masked');
    await unmask(finder, sensitive);

    await route(owner, 'recovery');
    await owner.reload(); // SPA hash navigation keeps stale state; force a fresh server read.
    await ready(owner);
    const approved = (await json(ownerCtx, '/api/claims/my-activity')).outgoingClaims.find((c) => c.id === claim.id);
    if (!/^\d{6}$/.test(approved.handoverCode)) throw Error('Pickup code not issued');
    await owner.locator(`[data-claim-id="${claim.id}"]`).scrollIntoViewIfNeeded();
    await mask(owner, sensitive);
    await wait(250);
    mark('Pickup code', 'student');
    await snap(owner, '08-code', 'Approved pickup panel; six digits masked');
    await unmask(owner, sensitive);

    await route(finder, 'recovery');
    const handover = finder.locator(`.handover-form[data-id="${claim.id}"]`);
    await handover.scrollIntoViewIfNeeded();
    await handover.locator('[name=handoverCode]').fill(approved.handoverCode);
    const handed = finder.waitForResponse((r) => r.url().endsWith('/complete-handover') && r.request().method() === 'POST');
    await handover.locator('button:not([type=button])').click();
    if ((await handed).status() !== 200) throw Error('Handover failed');

    await route(owner, 'recovery');
    await owner.locator('[data-action=recovery-tab][data-id=returned]').click();
    await wait(400);
    const resolved = owner.locator('.recovery-case.returned-state').first();
    await resolved.scrollIntoViewIfNeeded();
    mark('Returned', 'student');
    await snap(owner, '09-returned', 'Handover completed and case returned');

    await route(owner, 'matches');
    const bl = owner.locator('.lead-card').filter({ has: owner.locator('a[href="#detail/CF-DEMO-EARBUDS-L"]') }).first();
    await bl.locator('details').evaluate((e) => { e.open = true; });
    await bl.scrollIntoViewIfNeeded();
    await wait(400);
    await snap(owner, '10-multilingual', 'Bangla lost report matched to an English found report');

    await route(owner, 'explorer/diu');
    await owner.locator('.venue-canvas').waitFor({ timeout: 20000 });
    await wait(2500);
    await snap(owner, '11-explorer', 'Running DIU place explorer');

    await login(desk, 'desk@diu.edu.bd');
    await route(desk, 'desk');
    await wait(300);
    await snap(desk, '12-desk', 'Campus desk review queue and register');

    const final = (await json(ownerCtx, '/api/claims/my-activity')).outgoingClaims.find((c) => c.id === claim.id);
    if (final.status !== 'COMPLETED' || final.handoverCode !== null) throw Error('Final state incorrect');
    fs.writeFileSync(path.join(ROOT, 'work/recapture_result.json'), JSON.stringify({ status: 'complete', claimCompleted: true, codeConsumed: true, manifest, marks }, null, 2));
    console.log('RECAPTURE COMPLETE: ' + manifest.length + ' shots');
  } catch (e) {
    console.error(e);
    await owner.screenshot({ path: path.join(RAW, 'recapture-failure.png'), fullPage: true }).catch(() => {});
    fs.writeFileSync(path.join(ROOT, 'work/recapture_failure.json'), JSON.stringify({ error: e.message, manifest, marks }, null, 2));
    process.exitCode = 1;
  } finally {
    for (const c of [ownerCtx, finderCtx, deskCtx]) await c.close().catch(() => {});
    await browser.close().catch(() => {});
    try { execSync(`taskkill /PID ${server.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  }
})();

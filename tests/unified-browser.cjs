// Runs real CampusFind recovery flows against the runner-owned disposable server.
// Both browser engines exercise reporting, private claims, review and handover.
// Chromium also records every route at three widths in both themes with axe.
// Public screenshots mask private proof and pickup codes before saving.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { chromium, firefox } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const base = process.env.CAMPUSFIND_TEST_URL;
const root = path.resolve(__dirname, '..');
const shots = process.env.CAMPUSFIND_BROWSER_SCREENSHOTS || path.join(root, 'docs/screenshots/final');
const sceneShots = process.env.CAMPUSFIND_SCENE_SCREENSHOTS || path.join(root, 'docs/screenshots');
const metricsFile = process.env.CAMPUSFIND_BROWSER_METRICS || path.join(root, 'docs/browser-metrics.json');
fs.mkdirSync(shots, { recursive: true });
const metrics = { suite: process.env.CAMPUSFIND_BROWSER_SUITE || 'unified', focus: process.env.CAMPUSFIND_BROWSER_FOCUS || 'all', provider: process.env.CAMPUSFIND_BROWSER_AI || 'lexical', browsers: [], screens: [], accessibility: [], responsive: [], states: [], errors: [], expectedErrors: [], expectedHttpFailures: [], warnings: [], expectedWarnings: [], external: [], resourceFailures: [], flows: [] };
const flowOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='flow';
const authOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='auth';
const gatesOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='gates';
const performanceOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='performance';
const artifactOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='artifacts';
const metroOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='metro';
const campusOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='campus';
const dmcOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='dmc';
const bashundharaOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='bashundhara';
const trafficOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='traffic';
const areasOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='areas';
const navigationOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='navigation';
const reportsOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='reports';
const matchesOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='matches';
const homeOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='home';
const mapOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='map';
const polishOnly=process.env.CAMPUSFIND_BROWSER_FOCUS==='polish';
const sceneAreas = JSON.parse(fs.readFileSync(path.join(root, 'public/scene-areas.json'), 'utf8'));
let navigation=0;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function monitor(page) {
  page.on('pageerror', error => metrics.errors.push(error.message));
  page.on('requestfailed', request => metrics.resourceFailures.push({ url: request.url(), error: request.failure()?.errorText || 'unknown' }));
  page.on('console', message => {
    const entry = { text: message.text(), page: page.url(), location: message.location() };
    if (message.type() === 'error') metrics.errors.push(entry);
    if (message.type() === 'warning') {
      // SwiftShader screenshot capture reads the rendered pixels back to the CPU.
      const captureDiagnostic = /^\[\.WebGL-0x[0-9a-f]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels(?: \(this message will no longer repeat\))?$/.test(entry.text);
      if (captureDiagnostic) metrics.expectedWarnings.push({ ...entry, reason: 'Native software renderer diagnostic during screenshot capture' });
      else metrics.warnings.push(entry);
    }
  });
}
async function offlineAssets(context) {
  await context.route('**/*', intercepted => {
    const request = intercepted.request(), url = new URL(request.url());
    if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return intercepted.continue();
    // Explorers briefly mount the default 2D map before scene checks choose 3D.
    if (url.origin === 'https://tile.openstreetmap.org' && /^\/\d+\/\d+\/\d+\.png$/.test(url.pathname)
      && !url.search && request.method() === 'GET' && request.resourceType() === 'image')
      return intercepted.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64') });
    metrics.external.push(url.href); return intercepted.abort();
  });
}
function recordExpectedHttpFailure(page, pathname, status, reason) {
  metrics.expectedHttpFailures.push({ page: page.url(), url: base + pathname, status, reason });
}
function classifyExpectedConsoleErrors() {
  for (const expected of metrics.expectedHttpFailures) {
    const index = metrics.errors.findIndex(error => error.page === expected.page
      && error.location?.url === expected.url
      && error.text?.includes(`status of a ${expected.status} (`));
    if (index !== -1) {
      const [error] = metrics.errors.splice(index, 1);
      metrics.expectedErrors.push({ reason: expected.reason, ...error });
    }
  }
}
async function ready(page) {
  await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') !== 'true' && document.querySelector('#screen h1,#screen h2,body[data-styleguide] h1'));
  await page.evaluate(() => document.fonts.ready);
}
async function persistTheme(page, theme) {
  await page.evaluate(theme => localStorage.setItem('campusfind-network-theme', theme), theme);
}
async function route(page, hash, theme, venueView = '3d') {
  if (theme) await persistTheme(page, theme);
  await page.goto(`${base}/?verification=${++navigation}#${hash}`);
  await ready(page);
  if (hash.startsWith('explorer/') && venueView === '3d') {
    await page.waitForSelector('#venue-root .venue-view-switch');
    if (await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer?.getMetrics().mode) !== '3d')
      await page.locator('[data-venue-command="3d"]').click();
  }
  await page.waitForLoadState('networkidle');
}
async function json(context, url, data, method = data === undefined ? 'GET' : 'POST') {
  const response = await context.request.fetch(base + url, { method, maxRetries: method === 'GET' ? 2 : 0, ...(data !== undefined ? { data } : {}) });
  assert.ok(response.ok(), `${method} ${url}: ${response.status()} ${await response.text()}`);
  return response.json();
}
async function login(page, email) {
  await route(page, 'home');
  await page.locator('#account-toggle').click();
  await page.locator('#auth-btn').click();
  await page.locator('#auth-form [name=email]').fill(email);
  await page.locator('#auth-form [name=password]').fill('demo1234');
  const logged = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST');
  await page.locator('#auth-form button:not([type=button])').click();
  assert.equal((await logged).status(), 200);
  await page.locator('#auth-form').waitFor({state:'detached'});
  await ready(page);
}
async function authLanguage(browser, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  monitor(page);
  try {
    await route(page, 'signin');
    const form = page.locator('#auth-form');
    const email = `auth-language-${name.toLowerCase()}-${Date.now()}@example.test`;
    await form.locator('[data-action=auth-mode][data-id=register]').click();
    await form.locator('[name=name]').fill('Language Test');
    await form.locator('[name=email]').fill(email);
    await form.locator('[name=password]').fill('language-test-password');
    for (const language of ['bn', 'en']) {
      await page.locator('#language').click();
      await page.waitForFunction(language => document.documentElement.lang === language && document.querySelector('#screen')?.getAttribute('aria-busy') !== 'true', language);
      assert.equal(await form.getAttribute('data-mode'), 'register', 'Language changes preserve account creation mode');
      assert.equal(await form.locator('[data-id=register]').getAttribute('aria-pressed'), 'true');
      assert.equal(await form.locator('[data-id=login]').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#auth-name').isVisible(), true);
      assert.equal(await form.locator('[name=name]').inputValue(), 'Language Test');
      assert.equal(await form.locator('[name=email]').inputValue(), email);
      assert.equal(await form.locator('[name=password]').inputValue(), 'language-test-password');
      assert.equal(await form.locator('[name=name]').evaluate(input => input.required), true);
      assert.equal(await form.locator('[name=password]').evaluate(input => input.minLength), 12);
      assert.equal(await form.locator('[name=password]').getAttribute('autocomplete'), 'new-password');
      assert.equal(await page.locator('#password-help').isVisible(), true);
    }
    const submitted = page.waitForResponse(response => /\/api\/auth\/(?:register|login)$/.test(response.url()) && response.request().method() === 'POST');
    await form.locator('button:not([type=button])').click();
    const response = await submitted;
    assert.equal(new URL(response.url()).pathname, '/api/auth/register', 'The preserved form submits registration, not sign-in');
    assert.equal(response.status(), 201, await response.text());
    await form.waitFor({ state: 'detached' });
    await page.reload(); await ready(page);
    assert.equal((await json(context, '/api/auth/me')).user.email, email, 'Registration keeps its authenticated session after reload');
    metrics.states.push({ screen: 'auth', browser: name, languageModePreserved: true, registration: true });
    console.log(`PASS ${name}: account creation survives language changes and retains its session`);
    await context.clearCookies();
    for (const demo of [
      { email: 'student@diu.edu.bd', role: 'student', mode: 'login' },
      { email: 'finder@diu.edu.bd', role: 'student', mode: 'register' },
      { email: 'desk@diu.edu.bd', role: 'staff', mode: 'login' },
    ]) {
      await route(page, 'signin');
      const demoForm = page.locator('#auth-form');
      assert.equal(await demoForm.locator('#demo-showcase').count(), 1, 'Showcase builds expose the demo access panel');
      assert.equal(await demoForm.locator('#demo-showcase').isVisible(), true, 'Demo shortcuts are available immediately on sign in');
      await demoForm.locator('[data-action=auth-mode][data-id=register]').click();
      assert.equal(await demoForm.locator('#demo-showcase').isVisible(), true, 'Demo shortcuts appear on the signup view');
      assert.equal(await demoForm.locator('[data-action=demo-login]').count(), 3, 'Each seeded role has one quick access card');
      await demoForm.locator(`[data-action=auth-mode][data-id=${demo.mode}]`).click();
      assert.equal(await demoForm.locator('#demo-showcase').isVisible(), true, 'Switching account modes keeps demo shortcuts available');
      const logged = page.waitForResponse(response => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST');
      await demoForm.locator(`[data-action=demo-login][data-id="${demo.email}"]`).click();
      assert.equal((await logged).status(), 200, `${demo.email} one-click sign in succeeds`);
      await demoForm.waitFor({ state: 'detached' });
      const identity = await json(context, '/api/auth/me');
      assert.equal(identity.user.email, demo.email, 'Quick access opens the selected account');
      assert.equal(identity.user.role, demo.role, 'Quick access preserves the selected account role');
      await page.reload(); await ready(page);
      assert.equal((await json(context, '/api/auth/me')).user.email, demo.email, 'Quick access retains its authenticated session after reload');
      metrics.states.push({ screen: 'auth', browser: name, demoEmail: demo.email, mode: demo.mode, sessionRetained: true });
    }
  } finally { await context.close(); }
}
async function publish(page, type, title, options = {}) {
  await route(page, 'report');
  const form = page.locator('#report-form');
  await form.locator('[name=type]').selectOption(type);
  await form.locator('[name=category]').selectOption('Wallet');
  await form.locator('[name=title]').fill(title);
  await form.locator('[name=description]').fill('Grey leather wallet with a copper clasp and a stitched corner.');
  await page.locator('[data-action=wizard-next]').click();
  await form.locator('[name=zone]').selectOption(options.zone || 'Farmgate Metro Station');
  if (options.publicSubplace) await form.locator('[name=publicSubplace]').fill(options.publicSubplace);
  await form.locator('[name=occurredAt]').fill('2026-11-29T10:30');
  if(type==='LOST'){
    await page.reload();await ready(page);
    assert.equal(await form.locator('[name=title]').inputValue(),title,'Public draft survives an accidental refresh');
    assert.equal(await form.locator('[name=occurredAt]').inputValue(),'2026-11-29T10:30');
    await page.locator('[data-action=wizard-next]').click();
  }
  await page.locator('[data-action=wizard-next]').click();
  if (type === 'FOUND') {
    await form.locator('[name=photo]').setInputFiles({ name: 'oversized.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(4 * 1024 * 1024 + 1) });
    await page.locator('[data-action=wizard-next]').click();
    assert.equal(await form.locator('[data-step="2"]').isVisible(), true, 'Oversized photos are rejected before publishing');
    assert.match((await page.locator('#toast,.form-error').allTextContents()).join(' '), /4\s*M(?:i?B)/i, 'Photo validation explains the actual size limit');
    const photo = index => ({ name: `view-${index}.jpg`, mimeType: 'image/jpeg', buffer: fs.readFileSync(path.join(root, 'src/db/photos', index % 2 ? 'wallet-front.jpg' : 'wallet-back.jpg')) });
    if (options.multiPhoto) {
      await form.locator('[name=photo]').setInputFiles(Array.from({ length: 6 }, (_, i) => photo(i)));
      await page.locator('[data-action=wizard-next]').click();
      assert.equal(await form.locator('[data-step="2"]').isVisible(), true, 'The wizard rejects a batch above five photos');
      assert.match(await form.locator('.form-error').innerText(), /5/);
      assert.equal(await page.locator('#photo-preview img').count(), 0);
      await form.locator('[name=photo]').setInputFiles([0, 1].map(index => ({ name: `combined-${index}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.alloc(2 * 1024 * 1024 + 1) })));
      await page.locator('[data-action=wizard-next]').click();
      assert.equal(await form.locator('[data-step="2"]').isVisible(), true, 'Individually valid photos above the combined upload limit are rejected');
      assert.match(await form.locator('.form-error').innerText(), /combined.*4\s*M(?:i?B)/i);
      assert.equal(await page.locator('#photo-preview img').count(), 0, 'An oversized combined selection creates no previews');
      await form.locator('[name=photo]').setInputFiles([photo(0), photo(1), photo(2)]);
      assert.equal(await page.locator('#photo-preview img').count(), 3, 'Every selected photo has a preview');
      await form.locator('[name=photo]').setInputFiles([photo(3), { name: 'large-second.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(4 * 1024 * 1024 + 1) }]);
      assert.equal(await page.locator('#photo-preview img').count(), 3, 'A later oversized photo rejects its entire batch and preserves the existing selection');
      assert.match(await form.locator('.form-error').innerText(), /4\s*M(?:i?B)/i);
      await form.locator('[data-action=remove-photo][data-id="1"]').click();
      assert.equal(await page.locator('#photo-preview img').count(), 2, 'An individual photo can be removed before publishing');
      await form.locator('[name=photo]').setInputFiles([photo(3), photo(4), photo(5)]);
      assert.equal(await page.locator('#photo-preview img').count(), 5, 'Separate selections accumulate up to the limit');
      assert.match(await page.locator('#photo-count').innerText(), /5/);
      await page.locator('#photo-preview img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
      assert.equal(await page.evaluate(() => window.__campusfindPreviewUrls.size), 5, 'Removed and rejected photos do not leak preview URLs');
      await capture(page, 'item-photo-upload', page.viewportSize().width, 'light');
    } else {
      await form.locator('[name=photo]').setInputFiles(photo(0));
      await page.locator('#photo-preview img').evaluate(image => image.decode());
      assert.equal(await page.evaluate(() => window.__campusfindPreviewUrls?.size), 1, 'The selected public photo has one live preview URL');
    }
  }
  assert.equal(await form.locator('[name=sensitive]').isChecked(), true, 'Private information protection defaults on');
  await page.locator('[data-action=wizard-next]').click();
  if (options.anonymous) await form.locator('[name=anonymous]').check();
  await form.locator('[name=privateVerificationDetail]').fill('A folded copper star in the inner pocket');
  if (type === 'FOUND') await form.locator('[name=verifyPrompt]').fill('What is folded inside the inner pocket?');
  const storage = await page.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.startsWith('campusfind-draft')).map(([, value]) => value).join(''));
  assert.doesNotMatch(storage, /folded copper star|inner pocket/, 'Private proof is never persisted in browser storage');
  const saved = page.waitForResponse(r => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST');
  await form.locator('button[type=submit],#publish-report').click();
  const response = await saved;
  assert.equal(response.status(), 201, await response.text());
  const data = await response.json();
  await ready(page);
  assert.equal(data.item.occurredAt, Date.parse('2026-11-29T10:30:00+06:00'));
  assert.doesNotMatch(await page.locator('#toast').innerText(), /\d+\/100|score/i, 'Publication toast uses kind, qualitative copy');
  return data.item;
}
async function workflow(browser, name, width, prepared = false) {
  const contexts = await Promise.all([browser.newContext({ viewport: { width, height: 900 } }), browser.newContext({ viewport: { width, height: 900 } })]);
  for (const context of contexts) await context.addInitScript(() => {
    const live = new Set();
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    window.__campusfindPreviewUrls = live;
    URL.createObjectURL = blob => { const url = create(blob); live.add(url); return url; };
    URL.revokeObjectURL = url => { live.delete(url); revoke(url); };
  });
  const [ownerContext, finderContext] = contexts;
  const [owner, finder] = await Promise.all(contexts.map(context => context.newPage()));
  for (const page of [owner, finder]) monitor(page);
  try {
    await login(owner, 'student@diu.edu.bd');
    await login(finder, 'finder@diu.edu.bd');
    const title = prepared ? 'Light grey canvas backpack' : width === 360 ? 'Grey leather wallet with a stitched corner' : 'Grey leather wallet with a copper clasp';
    const seeded = prepared ? (await json(ownerContext, '/api/items')).items : [];
    const found = prepared ? seeded.find(item => item.id === 'CF-DEMO-FARMGATE-F') : await publish(finder, 'FOUND', title);
    if (!prepared) {
      await finder.locator('#report-form').waitFor({ state: 'detached' });
      assert.equal(await finder.evaluate(() => window.__campusfindPreviewUrls.size), 0, 'Leaving the report route revokes its photo preview URL');
    }
    const lost = prepared ? seeded.find(item => item.id === 'CF-DEMO-FARMGATE-L') : await publish(owner, 'LOST', title);
    assert.ok(found && lost, 'The prepared Farmgate story contains both public reports');
    const proof = prepared ? (await json(finderContext, '/api/items/' + found.id)).item.privateVerificationDetail : 'A folded copper star in the inner pocket';
    assert.ok(proof?.length >= 3, 'The finder has private identifying evidence to review');
    await route(finder, 'detail/' + lost.id);
    await finder.locator('[data-action=sighting]').click();
    const sightingForm = finder.locator('#sighting-form');
    assert.doesNotMatch(await sightingForm.innerText(), /Send privately/i, 'Sighting controls describe their public visibility honestly');
    const sighting = 'An item matching these public details was seen beside the information desk.';
    await sightingForm.locator('[name=text]').fill(sighting);
    const sighted = finder.waitForResponse(r => new URL(r.url()).pathname.endsWith('/sightings') && r.request().method() === 'POST');
    await sightingForm.locator('button:not([type=button])').click();
    assert.equal((await sighted).status(), 201);
    await route(owner, 'detail/' + lost.id);
    assert.match(await owner.locator('#report-sightings').innerText(), /information desk/, 'Public sightings are visible on the corresponding report');
    await route(owner, 'reports');
    assert.ok(await owner.locator(`a[href="#detail/${lost.id}"]`).count(), 'The newly published report is in the unified feed');
    await route(owner, 'place/metro-farmgate');
    assert.match(await owner.locator('#screen').innerText(), new RegExp(title), 'The same campus report appears at its place');
    const matches = (await json(ownerContext, '/api/items/matches')).matches;
    const pair = matches.find(m => m.lostReport.id === lost.id && m.foundCandidate.id === found.id);
    assert.ok(pair, 'New reports form a real stored possible match');
    assert.ok(matches.every(m => [m.lostReport.userId, m.foundCandidate.userId].includes(lost.userId)), 'Every lead involves the signed-in account');
    await route(owner, 'matches');
    assert.doesNotMatch(await owner.locator('#screen').innerText(), /\d+\/100|Raw \/ normalized|Weight \/ contribution|Deterministic lexical fallback/);
    await route(owner, `detail/${found.id}`);
    await owner.locator('[data-action=claim]').click();
    await owner.locator('#claim-form [name=lostItemId]').selectOption(lost.id);
    await owner.locator('#claim-form [name=proofText]').fill(proof);
    const submitted = owner.waitForResponse(r => new URL(r.url()).pathname === '/api/claims' && r.request().method() === 'POST');
    await owner.locator('#claim-form button:not([type=button])').click();
    assert.equal((await submitted).status(), 201);
    await route(owner, 'recovery');
    const outgoing = (await json(ownerContext, '/api/claims/my-activity')).outgoingClaims.find(c => c.itemId === found.id);
    assert.equal(outgoing.status, 'PENDING');
    assert.equal(outgoing.handoverCode, null, 'No code before a human approves ownership');
    await route(finder, 'recovery');
    const reviewed=finder.waitForResponse(r=>r.url().endsWith('/review')&&r.request().method()==='PATCH');
    await finder.locator(`[data-action=approve][data-id="${outgoing.id}"]`).click();
    assert.equal((await reviewed).status(),200);
    await finder.locator('.handover-form').first().waitFor();
    const approved = (await json(ownerContext, '/api/claims/my-activity')).outgoingClaims.find(c => c.id === outgoing.id);
    assert.equal(approved.status, 'APPROVED');
    assert.match(approved.handoverCode, /^\d{6}$/);
    const noLeak = (await json(finderContext, '/api/claims/my-activity')).incomingClaims.find(c => c.id === outgoing.id);
    assert.equal('handoverCode' in noLeak, false, 'Finder must receive the code from the owner');
    await route(owner, 'recovery');
    assert.equal((await owner.locator('#screen').innerText()).includes(approved.handoverCode),true,'Owner sees the approved private pickup code');
    await route(finder, 'recovery');
    const handover = finder.locator(`.handover-form[data-id="${outgoing.id}"]`);
    await handover.locator('[name=handoverCode]').fill(approved.handoverCode);
    const handed = finder.waitForResponse(r => new URL(r.url()).pathname.endsWith('/complete-handover') && r.request().method() === 'POST');
    await handover.locator('button:not([type=button])').click();
    assert.equal((await handed).status(), 200);
    const completed = (await json(ownerContext, '/api/claims/my-activity')).outgoingClaims.find(c => c.id === outgoing.id);
    assert.equal(completed.status, 'COMPLETED');
    assert.equal(completed.handoverCode, null, 'Consumed pickup code disappears');
    const returned = (await json(ownerContext, '/api/items')).items.filter(item => [lost.id, found.id].includes(item.id));
    assert.ok(returned.every(item => item.status === 'RETURNED' && item.step === 4), 'Both linked reports become returned');
    assert.ok(!(await json(ownerContext, '/api/items/matches')).matches.some(m => m.id === pair.id), 'Returned lead leaves the match list');
    await route(owner, 'profile');
    const nameField = owner.locator('#profile-form [name=name]');
    await nameField.fill('Ayesha Rahman');
    const renamed=owner.waitForResponse(r=>r.url().endsWith('/api/auth/me')&&r.request().method()==='PATCH');
    await owner.locator('#profile-form button:not([type=button])').click();
    assert.equal((await renamed).status(),200);
    await ready(owner);
    assert.equal((await json(ownerContext, '/api/auth/me')).user.name, 'Ayesha Rahman');
    const beforeEmail = (await json(ownerContext, '/api/auth/me')).user.email;
    assert.equal(await owner.locator('#profile-form input[readonly]').isEditable(), false, 'Email stays read-only');
    assert.equal((await json(ownerContext, '/api/auth/me')).user.email, beforeEmail);
    await route(owner, 'inbox');
    assert.doesNotMatch(await owner.locator('#screen').innerText(), /Open this update for current details|• match|verification_passed/);
    await route(owner,'reports');
    await owner.locator('[data-action=filters]').click();
    await owner.locator('#feed-q').fill('wallet');
    await owner.locator('#feed-form [name=category]').selectOption('Wallet');
    await owner.locator('#feed-form [name=zone]').selectOption('Farmgate Metro Station');
    await owner.locator('#feed-form [name=sort]').selectOption('oldest');
    await owner.locator('[data-action=feed-type][data-id=LOST]').click();
    await owner.locator('#feed-form button:not([type])').click();
    const savedRequest = owner.waitForResponse(r => new URL(r.url()).pathname === '/api/watchlists/searches' && r.request().method() === 'POST');
    await owner.locator('[data-action=save-search]').click();
    assert.equal((await savedRequest).status(), 201);
    await route(owner,'saved');
    assert.match(await owner.locator('#screen').innerText(),/wallet/i,'Saved search is reachable from account');
    const savedSearch=(await json(ownerContext,'/api/watchlists')).searches.find(search=>JSON.parse(search.queryJson).q==='wallet');
    assert.ok(savedSearch);
    await owner.locator(`[data-action=apply-search][data-id="${savedSearch.id}"]`).click();
    await ready(owner);
    for (const [field, value] of Object.entries({ q: 'wallet', type: 'LOST', category: 'Wallet', zone: 'Farmgate Metro Station', sort: 'oldest' })) {
      assert.equal(await owner.locator(`#feed-form [name=${field}]`).inputValue(), value, `A saved search restores ${field}`);
    }
    assert.equal(await owner.locator('[data-action=feed-type][data-id=LOST]').getAttribute('aria-pressed'), 'true');
    await route(owner,'saved');
    const removed=owner.waitForResponse(r=>r.url().endsWith('/searches/'+savedSearch.id)&&r.request().method()==='DELETE');
    await owner.locator(`[data-action=remove-search][data-id="${savedSearch.id}"]`).click();
    assert.equal((await removed).status(),200);
    assert.ok(!(await json(ownerContext,'/api/watchlists')).searches.some(search=>search.id===savedSearch.id));
    metrics.flows.push({ browser: name, width, prepared, report: true, match: true, claim: true, approval: true, handover: true, returned: true, profile: true, savedSearchRestored: true });
    console.log(`PASS ${name} ${width}${prepared ? ' prepared Farmgate story' : ''}: report → possible match → claim → human approval → code handover → returned → profile`);
  } finally { await Promise.all(contexts.map(context => context.close())); }
}
async function photoGallery(browser, name, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  await context.addInitScript(() => {
    const live = new Set(), create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    window.__campusfindPreviewUrls = live;
    URL.createObjectURL = blob => { const url = create(blob); live.add(url); return url; };
    URL.revokeObjectURL = url => { live.delete(url); revoke(url); };
  });
  const page = await context.newPage();
  monitor(page);
  try {
    // Each gallery owns an account so repeated flows do not exhaust a demo account's login budget.
    await json(context, '/api/auth/register', {
      name: 'Photo gallery reporter', email: `gallery-${name.toLowerCase()}-${width}@example.test`, password: 'photo-gallery-fixture',
    });
    const item = await publish(page, 'FOUND', `Photo gallery ${name} ${width}`, { multiPhoto: true });
    assert.equal(item.publicImageUrls.length, 5, 'All five selected photos reach the server');
    await page.locator('#report-form').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => window.__campusfindPreviewUrls.size), 0, 'All preview URLs are revoked after publication');
    await route(page, 'edit/' + item.id);
    const form = page.locator('#report-form');
    await form.locator('[name=title]').fill(`Photo gallery corrected ${name} ${width}`);
    await page.locator('[data-action=wizard-next]').click();
    await page.locator('[data-action=wizard-next]').click();
    assert.equal(await page.locator('#photo-preview img').count(), 5, 'Editing shows every saved photo');
    assert.equal(await form.locator('[name=photo]').evaluate(input => input.files.length), 0, 'Saved photos are preserved without reuploading');
    await page.locator('[data-action=wizard-next]').click();
    const saved = page.waitForResponse(response => new URL(response.url()).pathname === '/api/items/' + item.id && response.request().method() === 'PATCH');
    await form.locator('#publish-report').click();
    assert.equal((await saved).status(), 200);
    const edited = (await json(context, '/api/items/' + item.id)).item;
    assert.equal(edited.publicImageUrls.length, 5, 'A text-only edit preserves all photos');
    await context.clearCookies();
    for (const theme of ['light', 'dark']) {
      await route(page, 'detail/' + item.id, theme);
      const thumbnails = page.locator('.gallery-thumbnails button[data-action=select-photo]');
      assert.equal(await thumbnails.count(), 5, 'A guest can browse every public photo');
      await page.locator('#gallery-image').evaluate(image => image.decode());
      assert.equal(await page.locator('#gallery-image').getAttribute('src'), edited.publicImageUrls[0]);
      await thumbnails.nth(4).click();
      assert.equal(await page.locator('#gallery-image').getAttribute('src'), edited.publicImageUrls[4]);
      assert.equal(await thumbnails.nth(4).getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('#gallery-count').innerText(), /5.*5/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'The gallery fits narrow screens');
      if (name === 'Chromium') await capture(page, 'item-photo-gallery', width, theme);
      const axe = await new AxeBuilder({ page }).include('.item-gallery').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      metrics.accessibility.push({ name: 'item-photo-gallery', width, theme, violations: axe.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => ({ id: v.id, impact: v.impact })) });
      await page.locator('[data-action=open-photo]').click();
      const viewer = page.locator('.photo-viewer');
      await viewer.locator('img.photo-lightbox').evaluate(image => image.decode());
      assert.equal(await viewer.locator('img.photo-lightbox').getAttribute('src'), edited.publicImageUrls[4]);
      await viewer.locator('[data-action=select-photo]').first().click();
      assert.equal(await viewer.locator('img.photo-lightbox').getAttribute('src'), edited.publicImageUrls[3], 'The enlarged viewer can move to the previous photo');
      await viewer.locator('[data-action=select-photo]').last().click();
      assert.equal(await viewer.locator('img.photo-lightbox').getAttribute('src'), edited.publicImageUrls[4], 'The enlarged viewer can move to the next photo');
      if (name === 'Chromium') await capture(page, 'item-photo-viewer', width, theme);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#modal').evaluate(dialog => dialog.open), false, 'Escape closes the photo viewer');
      assert.equal(await page.evaluate(() => document.activeElement?.matches('[data-action=open-photo]')), true, 'Closing the viewer restores keyboard focus');
    }
    const errorsBeforeNavigation = metrics.errors.length;
    await page.evaluate(() => { location.hash = 'reports'; });
    await page.locator('#feed-form').waitFor();
    await ready(page);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(metrics.errors.slice(errorsBeforeNavigation), [], 'Closing a photo viewer then navigating leaves no stale arrow-key handlers');
    metrics.flows.push({ browser: name, width, multiplePhotos: true, uploadLimit: 5, photoRemoval: true, gallery: true, enlargedViewer: true, galleryEdit: true });
    console.log(`PASS ${name} ${width}: five-photo upload, validation, removal, guest gallery and enlarged viewer`);
  } finally { await context.close(); }
}
async function reportCustomization(browser, name, width) {
  const [authorContext, guestContext, staffContext] = await Promise.all(
    [0, 1, 2].map(() => browser.newContext({ viewport: { width, height: 900 } })));
  const [author, guest, staff] = await Promise.all([authorContext, guestContext, staffContext].map(context => context.newPage()));
  for (const page of [author, guest, staff]) monitor(page);
  try {
    await login(author, 'finder@diu.edu.bd');
    const account = (await json(authorContext, '/api/auth/me')).user;
    const place = width === 360 ? 'bashundhara' : 'diu';
    const zone = place === 'diu' ? 'Daffodil International University' : 'Bashundhara City';
    const publicSubplace = place === 'diu' ? 'Robotics workshop beside the east staircase' : 'Level 6, repair kiosk behind the lift';
    await author.evaluate(id => sessionStorage.setItem('campusfind-draft-' + id, JSON.stringify({ zone: 'Bashundhara City', publicSubplace: 'Old mall shop' })), account.id);
    await route(author, 'report/diu');
    assert.equal(await author.locator('#report-form [name=publicSubplace]').inputValue(), '', 'Choosing a place starts without a stale custom subplace');
    const item = await publish(author, 'LOST', `Custom place ${name} ${width}`, { zone, publicSubplace, anonymous: true });
    assert.equal(item.publicSubplace, publicSubplace);
    assert.equal(item.anonymous, true);
    const publicReport = async () => (await json(guestContext, '/api/items/' + item.id)).item;
    const hidden = await publicReport();
    assert.equal('userId' in hidden, false, 'Anonymous report omits account identifiers from guest JSON');
    for (const value of [account.id, account.email, account.name]) {
      assert.ok(!JSON.stringify(hidden).includes(value), 'Anonymous report hides the actual poster');
    }
    await route(guest, 'detail/' + item.id);
    assert.match(await guest.locator('.detail-facts').innerText(), /Anonymous/i);
    assert.ok((await guest.locator('.detail-facts').innerText()).includes(publicSubplace));
    const activity = (await json(guestContext, '/api/ui/places/' + place + '/activity')).reports;
    assert.ok(activity.some(report => report.id === item.id && report.publicSubplace === publicSubplace), 'Custom location stays with the selected venue');
    await route(guest, 'reports');
    const card = guest.locator('.report-card').filter({ has: guest.locator(`a[href="#detail/${item.id}"]`) }).first();
    assert.ok((await card.innerText()).includes(publicSubplace));
    assert.match(await card.innerText(), /Anonymous/i);
    assert.equal(await guest.locator('.photo-credit').count(), 0, 'Report photos have no attribution captions');
    for (const theme of ['light', 'dark']) {
      await route(guest, 'detail/' + item.id, theme);
      if (name === 'Chromium') await capture(guest, 'custom-report', width, theme);
      const active = width === 360 ? '.bottom-nav [data-nav=reports]' : '.primary-nav [data-nav=reports]';
      await route(guest, 'reports', theme);
      assert.equal(await guest.locator(active).getAttribute('aria-current'), 'page');
      if (name === 'Chromium') await capture(guest, 'custom-reports-nav', width, theme);
    }
    await login(staff, 'desk@diu.edu.bd');
    const staffReport = (await json(staffContext, '/api/items/' + item.id)).item;
    assert.ok(JSON.stringify(staffReport).includes(account.email), 'Staff retains the anonymous poster identity');
    await route(staff, 'detail/' + item.id);
    assert.ok((await staff.locator('.detail-facts').innerText()).includes(account.email), 'Staff can inspect reporter contact details in the UI');
    await route(author, 'edit/' + item.id);
    const form = author.locator('#report-form');
    assert.equal(await form.locator('[name=publicSubplace]').inputValue(), publicSubplace);
    assert.equal(await form.locator('[name=anonymous]').isChecked(), true);
    await author.locator('[data-action=wizard-next]').click();
    const revised = publicSubplace + ' · desk 2';
    await form.locator('[name=publicSubplace]').fill(revised);
    await author.locator('[data-action=wizard-next]').click();
    await author.locator('[data-action=wizard-next]').click();
    await form.locator('[name=anonymous]').uncheck();
    const saving = author.waitForResponse(response => new URL(response.url()).pathname === '/api/items/' + item.id && response.request().method() === 'PATCH');
    await form.locator('#publish-report').click();
    const saved = await saving;
    assert.equal(saved.status(), 200);
    assert.match(saved.request().postData(), /name="expectedUpdatedAt"\r\n\r\n0/, 'Edits send the loaded revision so a stale form cannot undo anonymity');
    const named = await publicReport();
    assert.equal(named.publicSubplace, revised);
    assert.equal(named.anonymous, false);
    assert.ok(JSON.stringify(named).includes(account.name), 'Named reports show the current profile name');
    await route(guest, 'detail/' + item.id);
    assert.ok((await guest.locator('.detail-facts').innerText()).includes(account.name));
    metrics.flows.push({ browser: name, width, customSubplace: true, anonymous: true, staffIdentity: true, edit: true });
    console.log(`PASS ${name} ${width}: custom subplace, anonymous/public/staff identities, edit persistence, navbar and report images`);
  } finally { await Promise.all([authorContext, guestContext, staffContext].map(context => context.close())); }
}
async function capture(page, name, width, theme) {
  if (name !== 'styleguide') await ready(page);
  await page.evaluate(async()=>{
    const images=[...document.images];
    // Full-page artifacts must resolve lazy images below the viewport as well.
    for(const image of images){image.loading='eager';try{await image.decode();}catch{}}
  });
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  await pause(80);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, `${name} ${width} ${theme} has no horizontal overflow`);
  const source = await page.locator('body').innerText();
  assert.doesNotMatch(source,/We lost the thread|Invalid time value|The request could not be completed/,'Normal screens render their intended content');
  assert.doesNotMatch(source, /Browser 1440|Inbox FOUND|Inbox LOST|demo-hero|lorem|TODO|undefined|\bnull\b|NaN|\[object|verification_passed|#CF-/i, `R10 visible text on ${name}`);
  assert.doesNotMatch(source, /BEACON \/ DHAKA|Campus app|Persisted events|Stored Candidate|unplaced placement/);
  const file = `${name}-${width}-${theme}.png`;
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme, 'Screenshot theme matches its filename');
  if (await page.locator('#theme').count()) assert.equal(await page.locator('#theme').getAttribute('aria-pressed'), String(theme === 'dark'), 'Theme toggle describes the rendered theme');
  const options = { fullPage: true, scale: 'css', animations: 'disabled', mask: [page.locator('[data-private]:visible, [name=proofText]:visible, [name=privateVerificationDetail]:visible, [name=handoverCode]:visible, .handover-code:visible, .pickup-code:visible')] };
  const size = await page.evaluate(() => ({ width: Math.ceil(document.documentElement.scrollWidth), height: Math.ceil(document.documentElement.scrollHeight) }));
  if (size.height <= 7000) await page.screenshot({ ...options, path: path.join(shots, file) });
  else {
    const tiles = [];
    for (let top = 0; top < size.height; top += 4096) {
      // Full-page clip uses document coordinates and captureBeyondViewport without scrolling.
      const input = await page.screenshot({ ...options, clip: { x: 0, y: top, width: size.width, height: Math.min(4096, size.height - top) } });
      tiles.push({ input, left: 0, top });
    }
    await sharp({ create: { ...size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(tiles).png().toFile(path.join(shots, file));
  }
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const violations = axe.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) }));
  metrics.accessibility.push({ name, width, theme, violations });
  metrics.screens.push({ name, width, theme, file, overflow, height: size.height, tiled: size.height > 7000 });
  fs.writeFileSync(metricsFile,JSON.stringify(metrics,null,2)+'\n');
}
async function gallery(browser) {
  const context = await browser.newContext();
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.hostname === 'tile.openstreetmap.org') return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64') });
    metrics.external.push(url.href); return route.abort();
  });
  const page = await context.newPage();
  monitor(page);
  const resources = [];
  page.on('request', request => resources.push(request.url()));
  try {
    await login(page, 'student@diu.edu.bd');
    const items = (await json(context, '/api/items')).items;
    const detail = items.find(item => item.type === 'FOUND' && item.status === 'OPEN') || items[0];
    const views = [['home', 'home'], ['reports', 'reports'], ['places', 'places'], ['place', 'place/metro-farmgate'], ['explorer', 'explorer/diu'], ['report-detail', `detail/${detail.id}`], ['report-wizard', 'report'], ['matches', 'matches'], ['my-recovery', 'recovery'], ['inbox', 'inbox'], ['profile', 'profile'], ['saved-searches', 'saved'], ['how-it-works', 'how'], ['not-found', 'unknown-page']];
    for (const width of [360, 768, 1280]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      for (const [name, hash] of views) {
        await route(page, hash, theme, name === 'explorer' ? '2d' : '3d');
        if (name === 'explorer') {
          await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer);
          await page.waitForSelector('.leaflet-container');
          assert.equal(await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().mode), '2d', 'The place explorer opens the 2D map by default');
          assert.equal(await page.locator('.venue-view-switch [data-venue-command="2d"][aria-pressed="true"]').count(), 1);
          assert.equal(await page.locator('.venue-map-marker').count() > 0, true, 'The 2D map displays available public report locations');
          const marker = page.locator('.venue-map-marker').first();
          await marker.click();
          await page.waitForFunction(() => document.querySelector('.venue-report-row.selected') !== null, null, { timeout: 5000 });
          assert.equal(await page.locator('.venue-report-row.selected').count(), 1, 'Selecting a map marker selects its companion report');
          await page.locator('[data-venue-command="3d"]').click();
          await page.waitForSelector('.venue-canvas');
          assert.equal(await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().mode), '3d', 'The 3D view remains available');
          await page.locator('[data-venue-command="2d"]').click();
          await page.waitForSelector('.leaflet-container');
          await page.locator('[data-venue-command="3d"]').click();
          await page.waitForSelector('.venue-canvas');
        }
        await capture(page, name, width, theme);
        if (name === 'report-wizard') {
          const form = page.locator('#report-form');
          await form.locator('[name=type]').selectOption('LOST');
          await form.locator('[name=title]').fill('Grey canvas backpack');
          await form.locator('[name=description]').fill('Light grey canvas with a daffodil patch and a front pocket.');
          for (const step of ['report-where', 'report-photos', 'report-private-proof']) {
            await page.locator('[data-action=wizard-next]').click();
            await capture(page, step, width, theme);
          }
        }
      }
      await persistTheme(page, theme);
      await page.goto(base + '/styleguide.html');
      await capture(page, 'styleguide', width, theme);
      console.log(`Captured ${width} ${theme}: all public and account screens plus styleguide`);
    }
    for (const width of [390, 1024, 1440]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      for (const [name, hash] of views) {
        await route(page, hash, theme);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        assert.equal(overflow, false, `${name} ${width} ${theme} has no horizontal overflow`);
        metrics.responsive.push({ name, width, theme, overflow });
      }
    }
    for (const width of [360, 768, 1280]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({width,height:900});
      await route(page,`detail/${detail.id}`,theme);
      if(await page.locator('[data-action=claim]').count()){
        await page.locator('[data-action=claim]').click();
        await page.locator('#claim-form').waitFor();
        await capture(page,'claim',width,theme);
        await page.keyboard.press('Escape');
      }
      await route(page,'recovery',theme);
      await page.locator('[data-action=recovery-tab][data-id=returned]').click();
      await page.waitForFunction(()=>document.querySelector('#recovery-cases')?.textContent.includes('Back where it belongs'));
      await capture(page,'returned',width,theme);
    }
    assert.ok(resources.some(url => url.includes('/vendor/scene.js')), 'The local 3D engine loads when opening a place explorer');
    await route(page, 'explorer/metro-farmgate');
    await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer);
    await page.waitForSelector('.venue-canvas');
    await pause(500);
    const scene = await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
    metrics.scene = scene;
    assert.ok(scene.modelTriangles > 0 && scene.modelTriangles <= 40000, 'The supplied station model meets its geometry budget');
    // Physical glass, transmission and shadows render the same model in multiple passes.
    assert.ok(scene.triangles > 0 && scene.triangles <= 100000, 'Actual station render passes meet the rendering budget');
    assert.ok(await page.locator('.venue-canvas').count(), 'The 3D scene remains active for place activity');
    await context.clearCookies();
    await login(page,'desk@diu.edu.bd');
    for (const width of [360,768,1280]) for(const theme of ['light','dark']){
      await page.setViewportSize({width,height:900});
      await route(page,'desk',theme);
      await capture(page,'desk',width,theme);
    }
    await context.clearCookies();
    for (const width of [360, 768, 1280]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await route(page, 'home', theme);
      await page.locator('#account-toggle').click(); await page.locator('#auth-btn').click();
      await capture(page, 'auth', width, theme);
      await page.keyboard.press('Escape');
    }
    for (const width of [360, 768, 1280]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await persistTheme(page, theme);
      await page.goto(`${base}/?present=1&verification=${++navigation}#home`); await ready(page);
      await page.locator('#presenter:not([hidden])').waitFor();
      await capture(page, 'presenter', width, theme);
    }
  } finally { await context.close(); }
}
async function campusModel(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.hostname === 'tile.openstreetmap.org') return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64') });
    metrics.external.push(url.href); return route.abort();
  });
  const page = await context.newPage();
  monitor(page);
  const campusShots = path.join(sceneShots, 'campus');
  fs.mkdirSync(campusShots, { recursive: true });
  metrics.campus = [];
  const sceneMetrics = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
  const waitIdle = () => page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().idle === true, null, { timeout: 120000 }).catch(async error => {
    console.error('Campus idle timeout:', await sceneMetrics().catch(() => null));
    throw error;
  });
  const directoryOrder = () => page.locator('.venue-zone-heading').evaluateAll(buttons => buttons.map(button => button.dataset.venueZone));
  const reportKeys = () => page.locator('.venue-report-row').evaluateAll(buttons => buttons.map(button => button.dataset.venueItem).sort());
  const assertPrioritized = async (id, defaultOrder) => {
    assert.deepEqual(await directoryOrder(), [id, ...defaultOrder.filter(zoneId => zoneId !== id)], 'Selection moves only the active area ahead of the default order');
    assert.equal(await page.locator('[data-venue="list"] > .venue-zone-group').first().locator('.venue-zone-heading').getAttribute('data-venue-zone'), id, 'The active area reports precede possible matches');
    assert.equal(await page.locator('.venue-zone-heading.selected[aria-pressed="true"]').getAttribute('data-venue-zone'), id, 'The prioritized area has a visible and accessible active indicator');
    assert.equal(await page.locator('[data-venue="zone"]').inputValue(), id, 'The dropdown reflects the selected area');
  };
  const openScene = async theme => {
    await route(page, 'explorer/diu', theme);
    await page.waitForSelector('.venue-canvas');
    await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().triangles > 0);
    await waitIdle();
  };
  try {
    await login(page, 'student@diu.edu.bd');
    const { zones } = await json(context, '/api/ui/places/diu/zones');
    const expectedIds = ['diu-campus-grounds', ...sceneAreas.diu.map(zone => zone.id)].sort();
    assert.deepEqual(zones.map(zone => zone.id).sort(), expectedIds, 'Every supplied campus POI and the existing campus grounds have separate selectable areas');
    let releaseZones, continuedZones, zonesArrived;
    const loadingZones = new Promise(resolve => { releaseZones = resolve; });
    const interceptedZones = new Promise(resolve => { zonesArrived = resolve; });
    const holdZones = intercepted => {
      continuedZones = loadingZones.then(() => intercepted.continue());
      zonesArrived();
      return continuedZones;
    };
    await page.route('**/api/ui/places/diu/zones', holdZones);
    try {
      await page.goto(base + '/?verification=' + (++navigation) + '#explorer/diu', { waitUntil: 'domcontentloaded' });
      await interceptedZones;
      await page.locator('[data-venue="stage"][aria-busy="true"]').waitFor();
      await page.locator('[data-venue-command="reset"]').click();
      assert.equal(await page.locator('[data-venue="zone"]').inputValue(), '', 'Reset can clear selection before the initial area data arrives');
      assert.equal(await page.locator('[data-venue="stage"]').getAttribute('aria-busy'), 'true', 'Reset leaves the pending initial load intact');
    } finally {
      releaseZones();
      await continuedZones;
      await page.unroute('**/api/ui/places/diu/zones', holdZones);
    }
    await page.locator('[data-venue-command="3d"]').click();
    await page.waitForSelector('.venue-canvas');
    await waitIdle();
    assert.deepEqual(metrics.errors, [], 'Reset during initial loading causes no browser errors');
    for (const width of [1280, 360]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await openScene(theme);
      const defaultOrder = await directoryOrder();
      const defaultReports = await reportKeys();
      assert.equal(defaultOrder.at(-1), 'unspecified', 'Reports without an area always follow the named campus areas');
      assert.equal(defaultOrder.length, expectedIds.length + 1, 'The directory includes all campus areas and unspecified reports');
      const scene = await sceneMetrics();
      metrics.campus.push({ width, theme, ...scene });
      assert.equal(scene.mode, '3d');
      assert.equal(scene.campusModel, 'diuCampus.html', 'DIU uses the supplied campus model');
      assert.equal(scene.surroundings, 'rural-green', 'DIU has its rural green surroundings');
      assert.ok(scene.ruralTrees > 0 && scene.ruralPonds >= 2 && scene.ruralBuildings > 0, 'The surrounding landscape includes trees, ponds and scattered local buildings');
      assert.ok(scene.modelTriangles > 0 && scene.modelTriangles <= 350000, 'The preserved campus geometry stays within its model budget');
      assert.ok(scene.triangles > 0 && scene.triangles <= 1000000, 'The campus render passes stay within their rendering budget');
      assert.deepEqual(scene.zonePositions.map(zone => zone.id).sort(), expectedIds, 'Every existing campus zone maps into the supplied model');
      assert.ok(scene.zonePositions.every(zone => [zone.x, zone.y, zone.z].every(Number.isFinite)), 'All campus interaction positions are finite');
      const positions = Object.fromEntries(scene.zonePositions.map(zone => [zone.id, zone]));
      assert.deepEqual([positions['ab4-knowledge-tower'].x, positions['ab4-knowledge-tower'].z], [-111, 8], 'Knowledge Tower keeps its supplied position');
      assert.deepEqual([positions['ab1-inspiration'].x, positions['ab1-inspiration'].z], [116, 72], 'Inspiration Building keeps its supplied position');
      assert.equal(await page.locator('[data-venue-command="levels"]').isVisible(), false, 'The campus does not offer unsupported indoor level separation');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Campus ${width}px ${theme} has no horizontal overflow`);
      await page.screenshot({ path: path.join(campusShots, `diu-${width}-${theme}-daylight.png`), fullPage: true, scale: 'css', animations: 'disabled' });
      const lighting = page.locator('[data-venue-command="dusk"]');
      await lighting.click();
      assert.equal(await lighting.getAttribute('aria-pressed'), 'true', 'Dusk lighting remains available on the supplied campus');
      await waitIdle();
      assert.equal((await sceneMetrics()).dusk, true, 'The dusk control updates the actual scene lighting');
      await page.screenshot({ path: path.join(campusShots, `diu-${width}-${theme}-dusk.png`), fullPage: true, scale: 'css', animations: 'disabled' });
      await lighting.click();
      assert.equal(await lighting.getAttribute('aria-pressed'), 'false', 'Daylight can be restored');
      assert.equal((await sceneMetrics()).dusk, false, 'The scene returns to daylight');
      const zone = page.locator('.venue-zone-heading[data-venue-zone="ab4-knowledge-tower"]');
      await zone.click();
      assert.equal(await zone.getAttribute('aria-pressed'), 'true', 'The existing directory selects Knowledge Tower in the supplied model');
      await assertPrioritized('ab4-knowledge-tower', defaultOrder);
      assert.match(await page.locator('[data-venue="panel"]').innerText(), /Knowledge Tower/);
      await waitIdle();
      if (width === 1280 && theme === 'light') {
        await page.locator('[data-venue-command="reset"]').click();
        await waitIdle();
        assert.equal(await page.locator('.venue-zone-heading[aria-pressed="true"]').count(), 0, 'Reset clears campus selection');
        assert.deepEqual(await directoryOrder(), defaultOrder, 'Reset restores the default directory order');
        assert.equal(await page.locator('[data-venue="zone"]').inputValue(), '', 'Reset clears the area dropdown');
        const canvas = page.locator('.venue-canvas');
        await canvas.scrollIntoViewIfNeeded();
        const rect = await canvas.boundingBox();
        // Project supplied building surfaces using the already-installed engine;
        // no extra browser runtime or network dependency is loaded by this check.
        const { PerspectiveCamera, Vector3 } = await import('three');
        const view = await sceneMetrics();
        const projection = new PerspectiveCamera(43, rect.width / rect.height, .1, 2400);
        projection.position.set(view.cameraPosition.x, view.cameraPosition.y, view.cameraPosition.z);
        projection.lookAt(new Vector3(view.cameraTarget.x, view.cameraTarget.y, view.cameraTarget.z));
        projection.updateMatrixWorld();
        let meshPoint;
        for (const position of [[-131,31.6,-3], [-120,18,27.2], [-82.5,14,10]]) {
          const point = new Vector3(...position).project(projection);
          const candidate = { x: rect.x + (point.x + 1) * rect.width / 2, y: rect.y + (1 - point.y) * rect.height / 2 };
          if (await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.matches('.venue-canvas'), candidate)) { meshPoint = candidate; break; }
        }
        assert.ok(meshPoint, 'A supplied Knowledge Tower surface is reachable in the canvas');
        const scrolled = await page.locator('[data-venue="list"]').evaluate(list => { list.scrollTop = list.scrollHeight; return list.scrollTop; });
        assert.ok(scrolled > 0, 'The directory is scrolled away from its first reports before selecting architecture');
        await page.mouse.click(meshPoint.x, meshPoint.y);
        assert.equal(await zone.getAttribute('aria-pressed'), 'true', 'Clicking the supplied Knowledge Tower architecture selects its existing report zone');
        await assertPrioritized('ab4-knowledge-tower', defaultOrder);
        await page.waitForFunction(() => document.querySelector('[data-venue="list"]').scrollTop === 0);
        assert.deepEqual(await reportKeys(), defaultReports, 'Selecting architecture retains reports from every area');
        await page.locator('[data-venue-command="reset"]').click();
        await waitIdle();
        await canvas.scrollIntoViewIfNeeded();
        const beforeOrbit = await sceneMetrics();
        await page.mouse.move(rect.x + rect.width * .12, rect.y + rect.height * .85);
        await page.mouse.down();
        await page.mouse.move(rect.x + rect.width * .28, rect.y + rect.height * .75, { steps: 8 });
        await page.mouse.up();
        await waitIdle();
        const afterOrbit = await sceneMetrics();
        assert.notDeepEqual(afterOrbit.cameraPosition, beforeOrbit.cameraPosition, 'Dragging orbits the supplied campus');
        const distanceBefore = afterOrbit.cameraDistance;
        assert.ok(Number.isFinite(distanceBefore), 'Campus navigation exposes its camera distance');
        await page.mouse.wheel(0, -250);
        await page.waitForFunction(before => document.querySelector('#venue-root').__venueExplorer.getMetrics().cameraDistance < before - .1, distanceBefore);
        await waitIdle();
        await page.locator('[data-venue-command="reset"]').click();
        await waitIdle();
        const draws = (await sceneMetrics()).draws;
        await pause(150);
        assert.equal((await sceneMetrics()).draws, draws, 'The campus stops rendering while idle');
        await page.locator('.venue-filters > summary').click();
        const records = (await sceneMetrics()).records;
        assert.ok(records > 0, 'The campus explorer shows real fixture reports');
        await page.locator('[data-venue="search"]').fill('campus-test-no-matching-report-9271');
        assert.equal((await sceneMetrics()).records, 0, 'Search filters the campus activity');
        assert.equal((await sceneMetrics()).markers, 0, 'Search also removes the filtered 3D markers');
        await page.locator('[data-venue="zone"]').selectOption('ab4-knowledge-tower');
        await assertPrioritized('ab4-knowledge-tower', []);
        assert.equal((await sceneMetrics()).records, 0, 'Selecting an area keeps report search filtering active');
        assert.equal((await sceneMetrics()).markers, 0, 'Selecting an area keeps searched-out 3D markers hidden');
        await page.locator('[data-venue="search"]').fill('');
        assert.equal((await sceneMetrics()).records, records, 'Clearing search restores real activity');
        await page.locator('[data-venue="zone"]').selectOption('engineering-complex');
        await assertPrioritized('engineering-complex', defaultOrder);
        assert.deepEqual(await reportKeys(), defaultReports, 'Selecting Engineering Campus retains other areas and their reports');
        assert.equal((await sceneMetrics()).records, records, 'Area selection preserves activity in the 3D scene');
        await page.locator('[data-venue="zone"]').selectOption('ab4-knowledge-tower');
        await assertPrioritized('ab4-knowledge-tower', defaultOrder);
        await page.locator('[data-venue="zone"]').selectOption('');
        assert.deepEqual(await directoryOrder(), defaultOrder, 'Clearing the dropdown restores the default directory order');
        assert.equal(await page.locator('.venue-zone-heading[aria-pressed="true"]').count(), 0, 'Clearing the dropdown deselects the active area');
        await page.locator('[data-venue="zone"]').selectOption('unspecified');
        assert.deepEqual(await directoryOrder(), defaultOrder, 'Selecting unspecified reports leaves their section at the bottom');
        assert.deepEqual(await reportKeys(), defaultReports, 'Selecting unspecified reports keeps all other activity');
        await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.selectZone(null));
        assert.deepEqual(await directoryOrder(), defaultOrder, 'Deselecting through the shared selection API restores the default order');
        assert.equal(await page.locator('[data-venue="zone"]').inputValue(), '', 'Deselecting clears the dropdown');
        const refresh = page.waitForResponse(response => new URL(response.url()).pathname === '/api/ui/places/diu/zone-activity');
        await page.locator('[data-venue-command="refresh"]').click();
        assert.equal((await refresh).status(), 200, 'Refresh requests current campus activity');
        await page.waitForFunction(() => document.querySelector('[data-venue="stage"]').getAttribute('aria-busy') === 'false');
        assert.equal((await sceneMetrics()).records, records, 'Refresh keeps the current public activity');
      }
      if (theme === 'light') {
        await zone.click();
        const report = page.locator('[data-venue="list"] > .venue-zone-group').first().locator('.venue-report-row:not(.sighting)').first();
        const key = await report.getAttribute('data-venue-item');
        const reportId = key.slice(key.indexOf(':') + 1);
        const reportTitle = await report.locator('strong').innerText();
        assert.equal(await report.getAttribute('data-venue-report'), reportId, 'The prioritized report card retains its public report identifier');
        await report.click();
        await page.waitForURL(url => url.hash === '#detail/' + reportId);
        await page.waitForFunction(title => document.querySelector('#screen h1')?.textContent.trim() === title, reportTitle);
        assert.equal(await page.locator('#screen h1').innerText(), reportTitle, 'One click opens the prioritized report details at ' + width + 'px');
        assert.equal(await page.locator('#screen h1').isVisible(), true, 'The opened report title is visible');
        await openScene(theme);
        await zone.click();
      }
      await page.locator('[data-venue-command="new-report"][data-venue-zone-id="ab4-knowledge-tower"]').click();
      await ready(page);
      assert.equal(await page.locator('#report-form [name=zone]').inputValue(), 'AB4 · ' + zones.find(zone => zone.id === 'ab4-knowledge-tower').name, 'A new report retains the existing campus and selected zone');
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openScene('light');
    await page.locator('[data-venue="list"]').evaluate(list => { list.scrollTop = list.scrollHeight; });
    await page.locator('.venue-zone-heading[data-venue-zone="ab1-inspiration"]').click();
    assert.equal(await page.locator('[data-venue="list"]').evaluate(list => list.scrollTop), 0, 'Reduced motion brings the prioritized reports to the top immediately');
    await waitIdle();
    assert.equal(await page.locator('.venue-zone-heading[data-venue-zone="ab1-inspiration"]').getAttribute('aria-pressed'), 'true', 'Reduced motion preserves campus zone interaction');
    await page.evaluate(() => document.querySelector('.venue-canvas').dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    await page.locator('.venue-error').waitFor();
    assert.equal(await page.locator('.venue-zone-heading[data-venue-zone="ab1-inspiration"]').isVisible(), true, 'The directory survives a graphics context loss');
    await page.locator('.venue-zone-heading[data-venue-zone="ab4-knowledge-tower"]').click();
    assert.match(await page.locator('[data-venue="panel"]').innerText(), /Knowledge Tower/, 'Public zone details remain interactive after graphics fail');
    await page.locator('.venue-error [data-venue-command="refresh"]').click();
    await page.waitForSelector('.venue-canvas');
    await page.waitForFunction(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().triangles > 0);
    await waitIdle();
    assert.equal((await sceneMetrics()).campusModel, 'diuCampus.html', 'Retry restores the supplied campus model');
    console.log('PASS supplied campus model: mapped zones, rural landscape, themes, mobile, orbit, zoom, filters, reports, reduced motion and graphics recovery');
  } finally { await context.close(); }
}
async function dmcCampus(browser) {
  const supplied = fs.readFileSync(path.join(root, 'tests/fixtures/maps/dmcCampus.html'), 'utf8').replace(/\r\n/g, '\n');
  const integrated = fs.readFileSync(path.join(root, 'public/dmc-campus.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(integrated.slice(integrated.indexOf('const mat = '), integrated.indexOf('// Connect existing report areas')),
    supplied.slice(supplied.indexOf('const mat = '), supplied.indexOf('// Camera locations / transitions')),
    'Every supplied model, material and surrounding object remains verbatim');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await offlineAssets(context);
  const page = await context.newPage();
  monitor(page);
  const dmcShots = path.join(sceneShots, 'dmc');
  fs.mkdirSync(dmcShots, { recursive: true });
  metrics.dmc = [];
  const sceneMetrics = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
  const waitIdle = () => page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().idle === true, null, { timeout: 120000 });
  const openScene = async theme => {
    await route(page, 'explorer/hospital', theme);
    await page.waitForSelector('.venue-canvas');
    await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().triangles > 0);
    await waitIdle();
  };
  let reportId, modelTriangles;
  try {
    await login(page, 'student@diu.edu.bd');
    const { zones } = await json(context, '/api/ui/places/hospital/zones');
    const expectedPositions = {
      ...Object.fromEntries(sceneAreas.hospital.map(zone => [zone.id, [zone.x, zone.y, zone.z]])),
      'information-desk': [0, 1, 122], 'public-pickup': [0, 1, 175], 'outside-walkway': [0, 1, 143],
    };
    assert.deepEqual(zones.map(zone => zone.id).sort(), Object.keys(expectedPositions).sort(), 'DMC includes all supplied landmarks and its existing public report areas');
    const title = 'Ochre medical textbook sleeve with a teal border';
    const { item } = await json(context, '/api/items', {
      type: 'LOST', title, category: 'Other', description: 'An ochre fabric textbook sleeve with a teal geometric border.',
      zone: 'Dhaka Medical College Hospital · Outpatient public area',
    });
    reportId = item.id;
    const activity = await json(context, '/api/ui/places/hospital/zone-activity');
    assert.ok(activity.zones.find(zone => zone.id === 'outpatient-area').items.some(report => report.id === reportId), 'A real hospital report maps to its existing outpatient zone');
    for (const width of [1280, 360]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await openScene(theme);
      const scene = await sceneMetrics();
      metrics.dmc.push({ width, theme, ...scene });
      assert.equal(scene.mode, '3d');
      assert.equal(scene.dmcModel, 'dmcCampus.html', 'The hospital uses the supplied DMC scene');
      assert.equal(scene.surroundings, 'supplied-dhaka', 'DMC retains its supplied city surroundings');
      assert.equal(scene.contextBuildings, 72, 'All 72 supplied surrounding buildings remain');
      assert.equal(scene.landmarkCount, 24, 'All 24 supplied campus landmarks remain');
      assert.ok(scene.modelTriangles > 0, 'The supplied DMC geometry is rendered');
      modelTriangles ??= scene.modelTriangles;
      assert.equal(scene.modelTriangles, modelTriangles, 'Mobile and theme changes preserve the entire supplied model');
      assert.deepEqual(Object.fromEntries(scene.zonePositions.map(zone => [zone.id, [zone.x, zone.y, zone.z]])), expectedPositions, 'Existing report interactions follow supplied scene positions');
      assert.equal(await page.locator('[data-venue-command="levels"]').isVisible(), false, 'DMC retains the existing outdoor scene controls');
      assert.equal(await page.locator('#leftPanel,#rightPanel,.bottom-ui,.topbar').count(), 0, 'The source HTML does not add a second interface');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `DMC ${width}px ${theme} has no horizontal overflow`);
      await page.screenshot({ path: path.join(dmcShots, `dmc-${width}-${theme}-daylight.png`), fullPage: true, scale: 'css', animations: 'disabled' });
      const lighting = page.locator('[data-venue-command="dusk"]');
      await lighting.click(); await waitIdle();
      assert.equal((await sceneMetrics()).dusk, true, 'The existing dusk control updates the supplied DMC scene');
      await lighting.click(); await waitIdle();
      assert.equal((await sceneMetrics()).dusk, false, 'The existing control restores supplied daylight');
      const zone = page.locator('.venue-zone-heading[data-venue-zone="outpatient-area"]');
      await zone.click(); await waitIdle();
      assert.equal(await zone.getAttribute('aria-pressed'), 'true', 'The existing directory selects the supplied outpatient building');
      assert.match(await page.locator('[data-venue="panel"]').innerText(), /Outpatient Department/);
      await page.locator('[data-venue-command="reset"]').click(); await waitIdle();
      assert.equal(await zone.getAttribute('aria-pressed'), 'false', 'Reset clears the hospital selection');
      if (width === 1280 && theme === 'light') {
        const reset = await sceneMetrics();
        for (const [axis, expected] of Object.entries({ x: 330, y: 270, z: 355 })) assert.ok(Math.abs(reset.cameraPosition[axis] - expected) < .01, 'Reset restores the supplied overview camera');
        assert.deepEqual(reset.cameraTarget, { x: 0, y: 8, z: 0 }, 'Reset restores the supplied overview target');
        const canvas = page.locator('.venue-canvas');
        await canvas.scrollIntoViewIfNeeded();
        const rect = await canvas.boundingBox();
        const { PerspectiveCamera, Vector3 } = await import('three');
        const projection = new PerspectiveCamera(47, rect.width / rect.height, .1, 1800);
        projection.position.set(reset.cameraPosition.x, reset.cameraPosition.y, reset.cameraPosition.z);
        projection.lookAt(new Vector3(reset.cameraTarget.x, reset.cameraTarget.y, reset.cameraTarget.z));
        projection.updateMatrixWorld();
        let meshPoint;
        for (const position of [[66, 22.1, 75], [50, 22.1, 82], [82, 15, 86.2]]) {
          const point = new Vector3(...position).project(projection);
          const candidate = { x: rect.x + (point.x + 1) * rect.width / 2, y: rect.y + (1 - point.y) * rect.height / 2 };
          if (await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.matches('.venue-canvas'), candidate)) { meshPoint = candidate; break; }
        }
        assert.ok(meshPoint, 'A supplied outpatient building surface is reachable');
        await page.mouse.click(meshPoint.x, meshPoint.y); await waitIdle();
        assert.equal(await zone.getAttribute('aria-pressed'), 'true', 'Clicking the supplied architecture selects its existing report zone');
        await page.locator('[data-venue-command="reset"]').click(); await waitIdle();
        await canvas.scrollIntoViewIfNeeded();
        const beforeOrbit = await sceneMetrics();
        await page.mouse.move(rect.x + rect.width * .12, rect.y + rect.height * .85);
        await page.mouse.down();
        await page.mouse.move(rect.x + rect.width * .28, rect.y + rect.height * .75, { steps: 8 });
        await page.mouse.up(); await waitIdle();
        const afterOrbit = await sceneMetrics();
        assert.notDeepEqual(afterOrbit.cameraPosition, beforeOrbit.cameraPosition, 'Dragging orbits the supplied DMC scene');
        await page.mouse.wheel(0, -250);
        await page.waitForFunction(before => document.querySelector('#venue-root').__venueExplorer.getMetrics().cameraDistance < before - .1, afterOrbit.cameraDistance);
        await waitIdle();
        await page.locator('[data-venue-command="reset"]').click(); await waitIdle();
        const draws = (await sceneMetrics()).draws;
        await pause(150);
        assert.equal((await sceneMetrics()).draws, draws, 'The supplied scene stops rendering while idle');
        await page.locator('.venue-filters > summary').click();
        const search = page.locator('[data-venue="search"]');
        await search.fill('dmc-no-matching-report-9271');
        assert.equal((await sceneMetrics()).records, 0, 'Existing search filters hospital activity');
        assert.equal((await sceneMetrics()).markers, 0, 'Search removes filtered report markers');
        await search.fill(title);
        await page.locator('.venue-marker-label.lost').click();
        await page.locator(`[data-venue="panel"] [data-venue-report="${reportId}"]`).click();
        await page.waitForURL(url => url.hash === '#detail/' + reportId); await ready(page);
        await page.waitForFunction(expected => document.querySelector('#screen h1')?.textContent === expected, title);
        assert.equal(await page.locator('#screen h1').innerText(), title, 'The DMC marker opens its actual public report');
        await openScene(theme);
      }
      await zone.click();
      await page.locator('[data-venue-command="new-report"][data-venue-zone-id="outpatient-area"]').click();
      await ready(page);
      assert.equal(await page.locator('#report-form [name=zone]').inputValue(), 'Dhaka Medical College Hospital · Outpatient public area', 'A report started in DMC retains its existing public area');
    }
    console.log('PASS supplied DMC scene: exact landmarks and surroundings, mapped report zones, themes, mobile, navigation, filters and actual reports');
  } finally {
    try { if (reportId) await json(context, '/api/ui/items/' + encodeURIComponent(reportId) + '/withdraw', {}); }
    finally { await context.close(); }
  }
}

function assertTrafficMoving(before, after) {
  assert.equal(before.trafficPositions.length, 11, 'All supplied traffic is tracked');
  assert.equal(after.trafficPositions.length, 11);
  before.trafficPositions.forEach((vehicle, index) => {
    const next = after.trafficPositions[index];
    const distance = ((next.x - vehicle.x) * vehicle.direction + 356) % 356;
    assert.ok(distance > 0 && distance < 20, `${vehicle.type} ${index} moves in its supplied lane direction`);
    assert.equal(next.z, vehicle.z, 'Traffic stays in its supplied lane');
  });
  assert.ok(after.draws > before.draws, 'Traffic keeps the mall rendering');
}

async function mallTraffic(browser) {
  metrics.traffic = [];
  for (const width of [1280, 360]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await offlineAssets(context);
    const page = await context.newPage();
    monitor(page);
    const read = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
    const open = async () => {
      await route(page, 'explorer/bashundhara', 'light');
      await page.waitForSelector('.venue-canvas');
      await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().triangles > 0);
      await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().idle);
    };
    try {
      await route(page, 'home'); await open();
      const before = await read();
      await pause(300);
      const after = await read();
      assertTrafficMoving(before, after);
      assert.deepEqual(after.cameraPosition, before.cameraPosition, 'Street traffic does not move the camera');
      assert.deepEqual(after.cameraTarget, before.cameraTarget);
      await page.emulateMedia({ reducedMotion: 'reduce' }); await open();
      const still = await read();
      await pause(300);
      const reduced = await read();
      assert.deepEqual(reduced.trafficPositions, still.trafficPositions, 'Reduced motion pauses every vehicle');
      assert.equal(reduced.draws, still.draws, 'Reduced motion leaves the mall idle');
      metrics.traffic.push({ width, movingVehicles: after.trafficPositions.length, reducedMotionPaused: true });
    } finally { await context.close(); }
  }
  console.log('PASS Bashundhara traffic: all 11 vehicles move in their original directions on desktop and mobile; reduced motion pauses them');
}

async function bashundharaCity(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await offlineAssets(context);
  const page = await context.newPage();
  monitor(page);
  const screenshots = path.join(sceneShots, 'bashundhara');
  fs.mkdirSync(screenshots, { recursive: true });
  metrics.bashundhara = [];
  const read = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
  const idle = () => page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().idle, null, { timeout: 120000 });
  const open = async theme => {
    await route(page, 'explorer/bashundhara', theme);
    await page.waitForSelector('.venue-canvas');
    await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().triangles > 0);
    await idle();
  };
  let reportId, modelTriangles;
  try {
    await login(page, 'student@diu.edu.bd');
    const expectedPositions = {
      'public-entry': [0, 11.15, -1.2], 'shopping-floors': [-28, 21.8, 9],
      'information-desk': [21, .2, -5], 'public-pickup': [-71, 4.1, -14.2], 'outside-walkway': [-27, .5, -14.7],
    };
    const { zones } = await json(context, '/api/ui/places/bashundhara/zones');
    assert.deepEqual(zones.map(zone => zone.id).sort(), Object.keys(expectedPositions).sort(), 'Bashundhara retains its existing report areas');
    const title = 'Ochre shopping pouch with a teal stitched border';
    const { item } = await json(context, '/api/items', {
      type: 'LOST', title, category: 'Other', description: 'An ochre fabric shopping pouch with a teal stitched border.',
      zone: 'Bashundhara City · Shopping floors',
    });
    reportId = item.id;
    const activity = await json(context, '/api/ui/places/bashundhara/zone-activity');
    assert.ok(activity.zones.find(zone => zone.id === 'shopping-floors').items.some(report => report.id === reportId), 'A real mall report maps to the shopping area');
    for (const width of [1280, 360]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await open(theme);
      const scene = await read();
      metrics.bashundhara.push({ width, theme, ...scene });
      assert.equal(scene.mode, '3d');
      assert.equal(scene.bashundharaModel, 'bashundharaCity.html', 'The mall uses the supplied Bashundhara scene');
      assert.equal(scene.surroundings, 'supplied-panthapath');
      assert.equal(scene.contextBuildings, 28, 'All supplied detailed buildings and skyline silhouettes remain');
      assert.equal(scene.trafficCount, 11, 'All supplied vehicles and rickshaws remain');
      assert.ok(scene.modelTriangles > 0, 'The supplied mall geometry is rendered');
      modelTriangles ??= scene.modelTriangles;
      assert.equal(scene.modelTriangles, modelTriangles, 'Viewport and theme changes preserve the supplied model');
      assert.deepEqual(Object.fromEntries(scene.zonePositions.map(zone => [zone.id, [zone.x, zone.y, zone.z]])), expectedPositions, 'Report markers follow the supplied architecture');
      assert.deepEqual(scene.pickableZoneIds.slice().sort(), Object.keys(expectedPositions).sort(), 'Every report area has a 3D hit target');
      assert.equal(await page.locator('[data-venue-command="levels"]').isVisible(), false);
      assert.equal(await page.locator('#trafficBtn,#lightsBtn,[data-view="street"]').count(), 0, 'The source HTML does not add a second interface');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Bashundhara ${width}px ${theme} has no horizontal overflow`);
      await page.screenshot({ path: path.join(screenshots, `bashundhara-${width}-${theme}-daylight.png`), fullPage: true, scale: 'css', animations: 'disabled' });
      const lighting = page.locator('[data-venue-command="dusk"]');
      await lighting.click(); await idle();
      assert.equal((await read()).dusk, true, 'The existing dusk control updates the supplied mall');
      if (width === 1280 && theme === 'light') await page.screenshot({ path: path.join(screenshots, 'bashundhara-1280-light-dusk.png'), fullPage: true, scale: 'css', animations: 'disabled' });
      await lighting.click(); await idle();
      assert.equal((await read()).dusk, false, 'The existing control restores supplied daylight');
      const zone = page.locator('.venue-zone-heading[data-venue-zone="shopping-floors"]');
      await zone.click(); await idle();
      assert.equal(await zone.getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('[data-venue="panel"]').innerText(), /Shopping floors/);
      const focused = await read();
      for (const [axis, value] of Object.entries({ x: -28, y: 21.8, z: 9 })) assert.ok(Math.abs(focused.cameraTarget[axis] - value) < .01, 'Area selection focuses the supplied shopping building');
      await page.locator('[data-venue-command="reset"]').click(); await idle();
      assert.equal(await zone.getAttribute('aria-pressed'), 'false');
      if (width === 1280 && theme === 'light') {
        const reset = await read();
        for (const [axis, value] of Object.entries({ x: 86, y: 56, z: -104 })) assert.ok(Math.abs(reset.cameraPosition[axis] - value) < .01, 'Reset restores the supplied overview camera');
        assert.deepEqual(reset.cameraTarget, { x: 0, y: 19, z: 14 });
        await pause(300);
        assertTrafficMoving(reset, await read());
        await page.locator('.venue-filters > summary').click();
        const search = page.locator('[data-venue="search"]');
        await search.fill('bashundhara-no-matching-report-9271');
        assert.equal((await read()).records, 0);
        assert.equal((await read()).markers, 0, 'Search removes filtered mall markers');
        await search.fill(title);
        await page.locator('.venue-marker-label.lost').click();
        await page.locator(`[data-venue="panel"] [data-venue-report="${reportId}"]`).click();
        await page.waitForURL(url => url.hash === '#detail/' + reportId); await ready(page);
        await page.waitForFunction(expected => document.querySelector('#screen h1')?.textContent === expected, title);
        assert.equal(await page.locator('#screen h1').innerText(), title, 'The mall marker opens its real public report');
        await open(theme);
      }
      await zone.click();
      await page.locator('[data-venue-command="new-report"][data-venue-zone-id="shopping-floors"]').click();
      await ready(page);
      assert.equal(await page.locator('#report-form [name=zone]').inputValue(), 'Bashundhara City · Shopping floors', 'New reports retain the selected mall area');
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open('light');
    await page.locator('.venue-zone-heading[data-venue-zone="public-entry"]').click(); await idle();
    assert.equal(await page.locator('[data-venue="zone"]').inputValue(), 'public-entry', 'Reduced motion preserves mall selection');
    await page.evaluate(() => document.querySelector('.venue-canvas').dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
    await page.waitForSelector('.venue-error');
    assert.equal(await page.locator('.venue-canvas').count(), 0, 'Graphics fallback releases the supplied model');
    await page.locator('.venue-zone-heading[data-venue-zone="shopping-floors"]').click();
    assert.match(await page.locator('[data-venue="panel"]').innerText(), /Shopping floors/, 'The accessible directory works after graphics loss');
    await page.locator('.venue-error [data-venue-command="refresh"]').click();
    await page.waitForSelector('.venue-canvas');
    await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().triangles > 0); await idle();
    assert.equal((await read()).bashundharaModel, 'bashundharaCity.html', 'Retry restores the supplied mall');
    console.log('PASS supplied Bashundhara scene: surroundings, mapped areas, themes, mobile, dusk, real reports and graphics recovery');
  } finally {
    try { if (reportId) await json(context, '/api/ui/items/' + encodeURIComponent(reportId) + '/withdraw', {}); }
    finally { await context.close(); }
  }
}

async function navigationControls(browser, placeIds) {
  const { PerspectiveCamera, Vector3 } = await import('three');
  const cases = [
    { id: 'diu', focus: 'bonomaya-2', oldMin: 55, bounds: [310, 230], fov: 43 },
    { id: 'hospital', focus: 'main-academic', oldMin: 75, bounds: [320, 300], fov: 47 },
    { id: 'metro-farmgate', focus: 'ticketing', oldMin: 16, bounds: [110, 90], fov: 43 },
    { id: 'bashundhara', focus: 'shopping-floors', oldMin: 25, bounds: [170, 90], fov: 42 },
    { id: 'diu', focus: 'bonomaya-2', oldMin: 55, bounds: [310, 230], fov: 43, mobile: true },
    { id: 'hospital', focus: 'main-academic', oldMin: 75, bounds: [320, 300], fov: 47, mobile: true },
    { id: 'bashundhara', focus: 'shopping-floors', oldMin: 25, bounds: [170, 90], fov: 42, mobile: true },
  ];
  metrics.navigation = [];
  for (const venue of cases.filter(venue => !placeIds || placeIds.includes(venue.id))) {
    const context = await browser.newContext({ viewport: { width: venue.mobile ? 360 : 1280, height: 900 },
      hasTouch: Boolean(venue.mobile), reducedMotion: venue.mobile ? 'reduce' : 'no-preference' });
    await offlineAssets(context);
    const page = await context.newPage();
    monitor(page);
    const read = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
    const idle = () => page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().idle, null, { timeout: 120000 });
    const canvas = page.locator('.venue-canvas');
    const point = async () => {
      await canvas.scrollIntoViewIfNeeded();
      return page.evaluate(() => {
        const canvas = document.querySelector('.venue-canvas'), rect = canvas.getBoundingClientRect();
        for (const [x, y] of [[.5,.5],[.5,.7],[.2,.8],[.8,.8],[.15,.15],[.85,.15]]) {
          const p = { x: rect.x + rect.width*x, y: rect.y + rect.height*y };
          if (document.elementFromPoint(p.x,p.y) === canvas) return p;
        }
        throw Error('No unobstructed map surface');
      });
    };
    const reset = async () => {
      await page.locator('[data-venue-command="reset"]').click();
      await idle(); await canvas.scrollIntoViewIfNeeded();
    };
    const projection = (view, rect) => {
      const camera = new PerspectiveCamera(venue.fov, rect.width / rect.height, .1, 10000);
      camera.position.set(view.cameraPosition.x,view.cameraPosition.y,view.cameraPosition.z);
      camera.lookAt(new Vector3(view.cameraTarget.x,view.cameraTarget.y,view.cameraTarget.z));
      camera.updateMatrixWorld(); return camera;
    };
    const zoomWheel = async (delta, position) => {
      const start = await read(), scroll = await page.evaluate(() => scrollY);
      await page.mouse.move(position.x,position.y);
      await page.evaluate(() => {
        const capture = window.__navigationCapture = { active:true, samples:[] };
        const sample = () => {
          if (!capture.active) return;
          capture.samples.push(document.querySelector('#venue-root').__venueExplorer.getMetrics().cameraDistance);
          requestAnimationFrame(sample);
        };
        sample();
      });
      await page.mouse.wheel(0, delta);
      await page.waitForFunction(({before,delta}) => {
        const distance = document.querySelector('#venue-root').__venueExplorer.getMetrics().cameraDistance;
        return delta < 0 ? distance < before-.001 : distance > before+.001;
      }, { before:start.cameraDistance, delta });
      await idle();
      const samples = await page.evaluate(() => { window.__navigationCapture.active=false; return window.__navigationCapture.samples; });
      assert.equal(await page.evaluate(() => scrollY),scroll, `${venue.id}: map wheel input never scrolls the page`);
      assert.ok(samples.every((value,index) => index === 0 || (delta < 0 ? value <= samples[index-1]+1e-6 : value >= samples[index-1]-1e-6)), `${venue.id}: each zoom frame follows the wheel direction`);
      if (!venue.mobile) assert.ok(new Set(samples.map(value=>value.toFixed(5))).size > 2, `${venue.id}: wheel zoom eases over multiple frames`);
      return read();
    };
    try {
      await route(page,'home'); await route(page,`explorer/${venue.id}`,'light');
      await page.waitForSelector('.venue-canvas'); await idle(); await canvas.scrollIntoViewIfNeeded();
      const initial = await read();
      assert.equal(initial.navigation.zoomToCursor,true);
      assert.equal(initial.navigation.screenSpacePanning,true);
      assert.equal(initial.navigation.minDistance,.5);
      assert.equal(initial.navigation.maxDistance,'unlimited');
      // A point on the view plane must stay under the cursor while zooming.
      const p = await point(), rect = await canvas.boundingBox(), camera = projection(initial,rect);
      const ray = new Vector3((p.x-rect.x)/rect.width*2-1,1-(p.y-rect.y)/rect.height*2,.5).unproject(camera).sub(camera.position).normalize();
      const forward = new Vector3(initial.cameraTarget.x,initial.cameraTarget.y,initial.cameraTarget.z).sub(camera.position).normalize();
      const anchor = camera.position.clone().addScaledVector(ray,initial.cameraDistance/ray.dot(forward));
      const zoomed = await zoomWheel(-180,p), projected = anchor.project(projection(zoomed,rect));
      assert.ok(Math.hypot(rect.x+(projected.x+1)*rect.width/2-p.x,rect.y+(1-projected.y)*rect.height/2-p.y)<2, `${venue.id}: zoom follows the cursor instead of the model centre`);
      const restored = await zoomWheel(180,p);
      assert.ok(Math.abs(restored.cameraDistance-initial.cameraDistance)/initial.cameraDistance<.01, `${venue.id}: equal opposite wheel input restores the zoom distance`);
      if (!venue.mobile) {
        const label = await page.evaluate(() => {
          for (const button of document.querySelectorAll('.venue-zone-label:not([hidden]),.venue-marker-label:not([hidden])')) {
            const r=button.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
            if (x>0&&y>0&&x<innerWidth&&y<innerHeight&&button.contains(document.elementFromPoint(x,y))) return {x,y};
          }
        });
        assert.ok(label, `${venue.id}: a real label is visible for the overlay wheel check`);
        await zoomWheel(-120,label);
        const beforeReverse=await read(),reversePoint=await point();
        await page.evaluate(({x,y}) => {
          const canvas=document.querySelector('.venue-canvas');
          for (const deltaY of [-240,120]) canvas.dispatchEvent(new WheelEvent('wheel',{clientX:x,clientY:y,deltaY,bubbles:true,cancelable:true}));
        },reversePoint);
        await page.waitForFunction(before=>document.querySelector('#venue-root').__venueExplorer.getMetrics().cameraDistance>before+.001,beforeReverse.cameraDistance);
        await idle();
        assert.ok((await read()).cameraDistance>beforeReverse.cameraDistance, `${venue.id}: reversing the wheel discards pending movement in the old direction`);
      }
      // Real right drags must move beyond the old target box and stay there.
      await reset();
      for (let i=0;i<3;i++) {
        const start=await point(),r=await canvas.boundingBox(),direction=start.x<r.x+r.width/2?1:-1;
        await page.mouse.move(start.x,start.y); await page.mouse.down({button:'right'});
        await page.mouse.move(start.x+direction*r.width*.55,start.y-r.height*.12,{steps:8});
        await page.mouse.up({button:'right'}); await idle();
      }
      const panned=await read();
      assert.ok(Math.abs(panned.cameraTarget.x)>venue.bounds[0]+1 || Math.abs(panned.cameraTarget.z)>venue.bounds[1]+1, `${venue.id}: panning can cross the former centre lock`);
      await pause(100);
      assert.deepEqual((await read()).cameraTarget,panned.cameraTarget, `${venue.id}: the camera does not snap back after panning`);
      assert.equal(await page.locator('[data-venue="zone"]').inputValue(),'', `${venue.id}: panning does not select an area`);
      const panPoint=await point(),scroll=await page.evaluate(()=>scrollY);
      await page.mouse.move(panPoint.x,panPoint.y); await page.mouse.down({button:'right'});
      await page.mouse.wheel(0,120); await pause(50); await page.mouse.up({button:'right'}); await idle();
      assert.equal(await page.evaluate(()=>scrollY),scroll, `${venue.id}: wheel input during a drag cannot escape to page scrolling`);
      // Orbit around the new focus, and allow keyboard pan without moving the page.
      const orbitStart=await read(),orbitPoint=await point();
      await page.mouse.move(orbitPoint.x,orbitPoint.y); await page.mouse.down();
      await page.mouse.move(orbitPoint.x+35,orbitPoint.y-15,{steps:5}); await page.mouse.up(); await idle();
      const orbited=await read();
      assert.notDeepEqual(orbited.cameraPosition,orbitStart.cameraPosition);
      assert.ok(new Vector3(orbited.cameraTarget.x,orbited.cameraTarget.y,orbited.cameraTarget.z).distanceTo(new Vector3(orbitStart.cameraTarget.x,orbitStart.cameraTarget.y,orbitStart.cameraTarget.z))<.001, `${venue.id}: orbit retains the freely panned focus`);
      await canvas.focus(); const keyScroll=await page.evaluate(()=>scrollY),beforeKey=await read();
      await page.keyboard.press('ArrowRight'); await idle();
      assert.notDeepEqual((await read()).cameraTarget,beforeKey.cameraTarget, `${venue.id}: arrow keys pan the map`);
      assert.equal(await page.evaluate(()=>scrollY),keyScroll, `${venue.id}: keyboard pan keeps the page still`);
      if (!venue.mobile) {
        await page.evaluate(id=>document.querySelector('#venue-root').__venueExplorer.selectZone(id),venue.focus);
        await page.keyboard.press('ArrowRight'); await idle();
        const interrupted=await read(),destination=interrupted.zonePositions.find(zone=>zone.id===venue.focus);
        assert.ok(Math.hypot(interrupted.cameraTarget.x-destination.x,interrupted.cameraTarget.z-destination.z)>.1, `${venue.id}: keyboard navigation interrupts automatic area framing`);
      }
      await reset(); const clickPoint=await point();
      await page.mouse.click(clickPoint.x,clickPoint.y,{button:'right'}); await idle();
      await page.keyboard.down('Shift'); await page.mouse.click(clickPoint.x,clickPoint.y); await page.keyboard.up('Shift'); await idle();
      assert.equal(await page.locator('[data-venue="zone"]').inputValue(),'', `${venue.id}: pan gestures never trigger click-to-focus`);
      await page.mouse.move(clickPoint.x,clickPoint.y); await page.mouse.down();
      await page.mouse.move(clickPoint.x+40,clickPoint.y,{steps:4}); await page.mouse.move(clickPoint.x,clickPoint.y,{steps:4}); await page.mouse.up(); await idle();
      assert.equal(await page.locator('[data-venue="zone"]').inputValue(),'', `${venue.id}: a drag returning to its start never becomes a tap`);
      await page.evaluate(id=>document.querySelector('#venue-root').__venueExplorer.selectZone(id),venue.focus);
      await idle();
      const closeLimit=venue.id==='diu'?45:venue.oldMin-.5;
      for (let i=0;i<24&&(await read()).cameraDistance>=closeLimit;i++) {
        await page.locator('[data-venue-command="zoom-in"]').click(); await idle();
      }
      const close=await read();
      assert.ok(close.cameraDistance<venue.oldMin-.5, `${venue.id}: close inspection passes the previous minimum zoom distance`);
      if (venue.id==='diu') assert.ok(close.cameraNear<.5, 'Close campus views use a near plane that preserves nearby detail');
      await page.setViewportSize({width:venue.mobile?390:1180,height:900}); await idle();
      assert.ok(Math.abs((await read()).cameraDistance-close.cameraDistance)<.001, `${venue.id}: resize preserves the chosen zoom`);
      if (venue.mobile) {
        await reset();
        const session=await context.newCDPSession(page);
        const touch=await page.evaluate(() => {
          const canvas=document.querySelector('.venue-canvas'),r=canvas.getBoundingClientRect();
          for (const f of [.75,.6,.4,.85]) {
            const x=r.x+r.width/2,y=r.y+r.height*f;
            if ([-25,25].every(dx=>document.elementFromPoint(x+dx,y)===canvas)) return {x,y};
          }
          throw Error('No unobstructed two-finger gesture surface');
        });
        const {x,y}=touch;
        const start=await read(),touchScroll=await page.evaluate(()=>scrollY);
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:x-25,y},{id:2,x:x+25,y}]});
        for(let i=1;i<=5;i++) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x-25-i*4,y:y+i*3},{id:2,x:x+25+i*8,y:y+i*3}]});
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await idle();
        const pinched=await read();
        assert.ok(pinched.cameraDistance<start.cameraDistance, `${venue.id}: two-finger pinch zooms the model`);
        assert.notDeepEqual(pinched.cameraTarget,start.cameraTarget, `${venue.id}: the same touch gesture pans freely`);
        assert.equal(await page.locator('[data-venue="zone"]').inputValue(),'', `${venue.id}: pinch release never selects or recentres an area`);
        assert.equal(await page.evaluate(()=>scrollY),touchScroll, `${venue.id}: touch navigation cannot scroll the page`);
        await session.detach();
      }
      metrics.navigation.push({place:venue.id,mobile:Boolean(venue.mobile),smoothZoom:!venue.mobile,freePan:true,closeDistance:close.cameraDistance});
      console.log(`PASS map navigation: ${venue.id} ${venue.mobile?'360px reduced motion + touch':'1280px mouse + keyboard'}`);
    } finally { await context.close(); }
  }
}


async function clickableAreas(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await offlineAssets(context);
  const page = await context.newPage();
  monitor(page);
  metrics.clickableAreas = [];
  const sceneMetrics = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
  const waitIdle = () => page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().idle === true, null, { timeout: 120000 });
  const selected = async (area, placeId) => {
    assert.equal(await page.locator('[data-venue="zone"]').inputValue(), area.id, `${placeId}: dropdown selects ${area.name}`);
    assert.equal(await page.locator(`.venue-zone-heading[data-venue-zone="${area.id}"]`).getAttribute('aria-pressed'), 'true', `${placeId}: directory selects ${area.name}`);
    assert.equal(await page.locator('[data-venue="panel"] h3').innerText(), area.model_label || area.label || area.name, `${placeId}: panel shows ${area.name}`);
    assert.equal(await page.locator(`[data-venue-command="new-report"][data-venue-zone-id="${area.id}"]`).count(), 1, `${placeId}: ${area.name} supports reporting`);
  };
  const clickArchitecture = async (area, environment) => {
    await page.locator(`.venue-zone-heading[data-venue-zone="${area.id}"]`).click();
    await waitIdle();
    // Keep the focused camera while clearing the UI selection, so only a real
    // pointer hit can reselect the previously missing landmark.
    await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.selectZone(null, false));
    const canvas = page.locator('.venue-canvas');
    await canvas.scrollIntoViewIfNeeded();
    const rect = await canvas.boundingBox();
    const view = await sceneMetrics();
    const { PerspectiveCamera, Vector3 } = await import('three');
    const projection = new PerspectiveCamera(environment === 'hospital' ? 47 : 43, rect.width / rect.height, .1, 2400);
    projection.position.set(view.cameraPosition.x, view.cameraPosition.y, view.cameraPosition.z);
    projection.lookAt(new Vector3(view.cameraTarget.x, view.cameraTarget.y, view.cameraTarget.z));
    projection.updateMatrixWorld();
    const anchor = view.zonePositions.find(zone => zone.id === area.id);
    const points = [[-.2,.2],[.2,.2],[-.2,-.2],[.2,-.2]].map(([dx,dz]) => {
      const point = new Vector3(anchor.x + dx * area.width, anchor.y + .1, anchor.z + dz * area.depth).project(projection);
      return { x: rect.x + (point.x + 1) * rect.width / 2, y: rect.y + (1 - point.y) * rect.height / 2 };
    });
    let reachable = false;
    for (const point of points) {
      if (!await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.matches('.venue-canvas'), point)) continue;
      await page.mouse.click(point.x, point.y);
      if (await page.locator('[data-venue="zone"]').inputValue() === area.id) { reachable = true; break; }
    }
    assert.ok(reachable, `${environment}: clicking the previously missing ${area.name} surface selects its own area`);
    await selected(area, environment);
  };
  try {
    await login(page, 'student@diu.edu.bd');
    const { places } = await json(context, '/api/ui/places');
    for (const place of places) {
      const { zones } = await json(context, `/api/ui/places/${place.id}/zones`);
      const expectedIds = zones.map(area => area.id).sort();
      const expectedCount = place.id === 'diu' ? 32 : place.id === 'hospital' ? 27 : place.scene === 'station' ? 8 : 5;
      assert.equal(zones.length, expectedCount, `${place.id} exposes the complete set of areas`);
      for (const width of ['diu', 'hospital'].includes(place.id) ? [1280, 360] : [1280]) {
        await page.setViewportSize({ width, height: 900 });
        await route(page, `explorer/${place.id}`, 'light');
        await page.waitForSelector('.venue-canvas');
        await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer?.getMetrics().triangles > 0);
        await waitIdle();
        const scene = await sceneMetrics();
        assert.equal(scene.zoneCount, zones.length, `${place.id}: the 3D model includes every API area`);
        assert.deepEqual(scene.pickableZoneIds.slice().sort(), expectedIds, `${place.id}: every area has a 3D hit target`);
        assert.deepEqual(await page.locator('.venue-zone-heading').evaluateAll(nodes => nodes.map(node => node.dataset.venueZone).filter(id => id !== 'unspecified').sort()), expectedIds, `${place.id}: every area is in the directory`);
        assert.deepEqual(await page.locator('[data-venue="zone"] option').evaluateAll(nodes => nodes.map(node => node.value).filter(id => id && id !== 'unspecified').sort()), expectedIds, `${place.id}: every area is in the dropdown`);
        assert.equal(await page.locator('.venue-zone-label').count(), zones.length, `${place.id}: all areas have keyboard-accessible scene labels`);
        await page.locator('.venue-filters > summary').click();
        for (const area of zones) {
          await page.locator(`.venue-zone-heading[data-venue-zone="${area.id}"]`).click();
          await selected(area, place.id);
        }
        if (width === 1280 && ['diu', 'hospital'].includes(place.id)) {
          const area = sceneAreas[place.id].find(area => area.model_id === (place.id === 'diu' ? 'innovation' : 'Main Academic Building'));
          await clickArchitecture(area, place.id);
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${place.id} ${width}px has no horizontal overflow`);
        // Loss of graphics must retain the entire accessible area/report flow.
        await page.evaluate(() => document.querySelector('.venue-canvas').dispatchEvent(new Event('webglcontextlost', { cancelable: true })));
        await page.waitForSelector('.venue-error');
        assert.equal(await page.locator('.venue-canvas').count(), 0, 'Fallback releases the failed 3D canvas');
        for (const area of zones) {
          await page.locator('[data-venue="zone"]').selectOption(area.id);
          await selected(area, place.id);
        }
        const sample = ['diu', 'hospital'].includes(place.id)
          ? sceneAreas[place.id].find(area => area.model_id === (place.id === 'diu' ? 'rasgExtension' : 'Main Academic Building'))
          : zones.find(area => area.id === 'ticketing') || zones[0];
        await page.locator('[data-venue="zone"]').selectOption(sample.id);
        await page.locator(`[data-venue-command="new-report"][data-venue-zone-id="${sample.id}"]`).click();
        await ready(page);
        const prefix = place.id === 'diu' ? 'AB4' : place.id === 'metro-farmgate' ? 'Farmgate Metro Station' : place.id === 'metro-agargaon' ? 'Agargaon Metro Station' : place.name;
        assert.equal(await page.locator('#report-form [name=zone]').inputValue(), `${prefix} · ${sample.name}`, `${place.id}: reporting keeps the selected area including internal separators`);
        metrics.clickableAreas.push({ place: place.id, width, areas: zones.length, fallback: true, meshClick: width === 1280 && ['diu', 'hospital'].includes(place.id) });
      }
    }
    console.log('PASS all clickable areas: complete 3D hits, directory and dropdown selection, graphics fallback and report context across all places');
  } finally { await context.close(); }
}

async function metroStations(browser) {
  const context = await browser.newContext();
  await offlineAssets(context);
  const page = await context.newPage();
  monitor(page);
  const metroShots = path.join(sceneShots, 'metro');
  fs.mkdirSync(metroShots, { recursive: true });
  metrics.metroStations = [];
  const sceneMetrics = () => page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics());
  let markerReportId;
  try {
    await login(page, 'student@diu.edu.bd');
    const markerTitle = 'Ochre telescope sleeve with a red geometric border';
    const { item: markerReport } = await json(context, '/api/items', {
      type: 'LOST', title: markerTitle, category: 'Other',
      description: 'An ochre fabric telescope sleeve with a red geometric border.',
      zone: 'Farmgate Metro Station · Ticketing',
    });
    markerReportId = markerReport.id;
    const markerActivity = await json(context, '/api/ui/places/metro-farmgate/zone-activity');
    assert.ok(markerActivity.zones.find(zone => zone.id === 'ticketing').items.some(item => item.id === markerReport.id), 'The real public report maps into the station ticketing zone');
    for (const [placeId, name, surroundings] of [
      ['metro-farmgate', 'Farmgate', 'urban'],
      ['metro-agargaon', 'Agargaon', 'urban'],
      ['metro-uttara-center', 'Uttara', 'lake-and-greenery'],
    ]) {
      const { zones } = await json(context, `/api/ui/places/${placeId}/zones`);
      for (const width of [1280, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await route(page, `explorer/${placeId}`, 'light');
        await page.waitForSelector('.venue-canvas');
        await page.waitForFunction(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().triangles > 0);
        const scene = await sceneMetrics();
        metrics.metroStations.push({ placeId, width, ...scene });
        assert.equal(scene.mode, '3d');
        assert.equal(scene.stationModel, 'metroStation.html', `${name} uses the supplied station model`);
        assert.match(scene.stationName, new RegExp(name, 'i'), `${name} has its own station signage`);
        assert.equal(scene.surroundings, surroundings, `${name} has the requested surrounding landscape`);
        assert.ok(scene.modelTriangles > 0 && scene.modelTriangles <= 40000, `${name} ${width}px stays within the model geometry budget`);
        // Preserve the supplied physical materials and shadows, including their extra passes.
        assert.ok(scene.triangles <= 100000, `${name} ${width}px stays within the rendering budget`);
        assert.deepEqual(scene.zonePositions.map(zone => zone.id).sort(), zones.map(zone => zone.id).sort(), 'Every existing station zone maps into the replacement model');
        assert.ok(scene.zonePositions.every(zone => [zone.x, zone.y, zone.z].every(Number.isFinite)), 'Every station zone has a finite model position');
        const positions = Object.fromEntries(scene.zonePositions.map(zone => [zone.id, zone]));
        assert.ok(positions['platform-1'].y > positions.concourse.y, 'The platforms sit above the concourse');
        assert.ok(positions['platform-1'].z * positions['platform-2'].z < 0, 'The two platform markers sit on opposite sides of the tracks');
        assert.ok(positions.ticketing.x < positions.gates.x, 'The ticketing marker follows the supplied ticket office');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} ${width}px has no horizontal overflow`);
        await page.screenshot({ path: path.join(metroShots, `${placeId}-${width}-light.png`), fullPage: true, scale: 'css', animations: 'disabled' });
        if (placeId === 'metro-farmgate' && width === 1280) {
          const reportMarker = page.locator('.venue-marker-label.lost[title="' + markerTitle + '"]');
          await reportMarker.waitFor({ state: 'visible' });
          await reportMarker.click();
          const reportButton = page.locator('[data-venue="panel"] [data-venue-report="' + markerReport.id + '"]');
          await reportButton.waitFor({ state: 'visible' });
          assert.match(await page.locator('[data-venue="panel"]').innerText(), new RegExp(markerTitle), 'Selecting the station marker opens its actual report panel');
          assert.equal(await reportButton.getAttribute('data-source'), 'campus');
          await reportButton.click();
          await page.waitForURL(url => url.hash === '#detail/' + markerReport.id);
          await ready(page);
          assert.match(await page.locator('#screen').innerText(), new RegExp(markerTitle), 'The marker panel opens the real public report');
          await route(page, 'explorer/' + placeId, 'light');
          await page.waitForSelector('.venue-canvas');
          await page.waitForFunction(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().triangles > 0);
        }
        await page.locator('.venue-zone-heading[data-venue-zone="ticketing"]').click();
        assert.equal(await page.locator('.venue-zone-heading[data-venue-zone="ticketing"]').getAttribute('aria-pressed'), 'true', 'The existing zone directory selects its model zone');
        if (width === 1280) {
          await page.locator('[data-venue-command="levels"]').click();
          await page.waitForFunction(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().platformOffset === 12);
          const separated = await sceneMetrics();
          const moved = Object.fromEntries(separated.zonePositions.map(zone => [zone.id, zone]));
          assert.equal(moved['platform-1'].y, positions['platform-1'].y + 12, 'Separating levels moves the platform markers with the platform');
          assert.equal(moved.concourse.y, positions.concourse.y, 'Separating levels keeps the concourse in place');
          await page.locator('[data-venue-command="levels"]').click();
          await page.waitForFunction(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().platformOffset === 0);
          await page.locator('[data-venue-command="dusk"]').click();
          assert.equal(await page.locator('[data-venue-command="dusk"]').getAttribute('aria-pressed'), 'true', 'Dusk lighting remains available');
          await page.locator('[data-venue-command="dusk"]').click();
          await page.locator('[data-venue-command="reset"]').click();
          // The shared directory marks its unspecified row selected when reset.
          const definedSelection = '.venue-zone-heading:not([data-venue-zone="unspecified"])[aria-pressed="true"]';
          try {
            await page.waitForFunction(selector => document.querySelectorAll(selector).length === 0, definedSelection, { timeout: 5000 });
          } catch (error) {
            metrics.metroResetFailure = { placeId, scene: await sceneMetrics(), selected: await page.locator('.venue-zone-heading[aria-pressed="true"]').allTextContents() };
            throw error;
          }
          assert.equal(await page.locator(definedSelection).count(), 0, 'Reset clears the selected station zone');
          assert.equal(await page.locator('.venue-zone-heading[data-venue-zone="ticketing"]').getAttribute('aria-pressed'), 'false', 'Reset clears the prior ticketing selection');
          await page.locator('.venue-zone-heading[data-venue-zone="ticketing"]').click();
        }
        await page.locator('[data-venue-command="new-report"][data-venue-zone-id="ticketing"]').click();
        await ready(page);
        assert.match(await page.locator('#report-form [name=zone]').inputValue(), new RegExp(`${name}.*Ticketing`, 'i'), `${name} reports retain the station and selected zone`);
      }
    }
    console.log('PASS supplied metro model: three stations, Uttara landscape, mapped zones, level controls, mobile views and report navigation');
  } finally {
    try {
      if (markerReportId) await json(context, '/api/ui/items/' + encodeURIComponent(markerReportId) + '/withdraw', {});
    } finally { await context.close(); }
  }
}
async function performanceProbe(browser){
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage();
 let feedRequests=0;page.on('request',request=>{if(request.method()==='GET'&&new URL(request.url()).pathname==='/api/items')feedRequests++;});
 await page.addInitScript(()=>{window.__uiPerformance={cls:0,lcp:0,shifts:[]};if(PerformanceObserver.supportedEntryTypes.includes('layout-shift'))new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput){window.__uiPerformance.cls+=e.value;const rect=r=>({x:r.x,y:r.y,width:r.width,height:r.height});window.__uiPerformance.shifts.push({time:e.startTime,value:e.value,fonts:document.fonts.status,sources:e.sources.map(source=>({node:source.node?.nodeName,id:source.node?.id,class:source.node?.getAttribute?.('class'),previous:rect(source.previousRect),current:rect(source.currentRect)}))});}}).observe({type:'layout-shift',buffered:true});if(PerformanceObserver.supportedEntryTypes.includes('largest-contentful-paint'))new PerformanceObserver(list=>{for(const e of list.getEntries())window.__uiPerformance.lcp=e.startTime;}).observe({type:'largest-contentful-paint',buffered:true});});
 try{
  const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:100000});
  await route(page,'reports');await pause(800);
  metrics.feedPerformance={...await page.evaluate(()=>({...window.__uiPerformance,navigation:performance.getEntriesByType('navigation')[0].toJSON()})),feedRequests};
  assert.equal(feedRequests,1,'Initial unfiltered feed reuses the reports already fetched for the shell');
  assert.ok(metrics.feedPerformance.cls<.05,'Feed layout shift stays below 0.05');
 }finally{await context.close();}
}
async function artifactProbe(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  monitor(page);
  try {
    await login(page, 'student@diu.edu.bd');
    for (const width of [360, 1280]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await route(page, 'matches', theme); await capture(page, 'matches', width, theme);
      await route(page, 'recovery', theme);
      await page.locator('[data-action=recovery-tab][data-id=returned]').click();
      await ready(page); await capture(page, 'returned', width, theme);
    }
    const file = path.join(shots, 'matches-360-light.png');
    const { width, height } = await sharp(file).metadata();
    assert.ok(height > 8192, 'Artifact probe exercises a page taller than the GPU wrap boundary');
    await sharp(file).extract({ left: 0, top: height - 1500, width, height: 1500 }).png().toFile(path.join(shots, 'matches-360-light-bottom.png'));
  } finally { await context.close(); }
}
async function dataStates(browser) {
  const context = await browser.newContext({ viewport: { width: 360, height: 900 } });
  const page = await context.newPage();
  monitor(page);
  try {
    await login(page, 'student@diu.edu.bd');
    const original = (await json(context, '/api/items')).items[0];
    let count = 0;
    await page.route('**/api/items*', intercepted => {
      const request = intercepted.request();
      if (request.method() !== 'GET' || new URL(request.url()).pathname !== '/api/items') return intercepted.continue();
      const items = Array.from({ length: count }, (_, index) => ({ ...original, id: `layout-check-${index}`, publicImageUrl: null,
        title: 'হারানো জিনিস চেনা মানুষের হাত ধরে ঘরে ফিরুক। A long campus report title with familiar details and a stitched corner.',
        description: 'A photo-free report with Bengali and English public details.', type: 'LOST', status: 'OPEN' }));
      return intercepted.fulfill({ json: { items } });
    });
    for (const theme of ['light', 'dark']) for (count of [0, 1, 50]) {
      await route(page, 'reports', theme);
      assert.equal(await page.locator('#feed-results .report-card').count(), Math.min(count, 12), 'Feed renders a bounded first page');
      if (count === 0) assert.equal(await page.locator('#feed-results .empty a[href="#report"]').count(), 1, 'Empty feed offers a next action');
      if (count === 1) assert.equal(await page.locator('#feed-results [lang=bn]').count() > 0, true, 'Bengali titles carry their language');
      if (count === 50) {
        for (const expected of [24, 36, 48, 50]) {
          await page.locator('[data-action=more]').click();
          await page.waitForFunction(expected => document.querySelectorAll('#feed-results .report-card').length === expected, expected);
        }
        assert.equal(await page.locator('[data-action=more]').isVisible(), false, 'Incremental rendering finishes after the last report');
      }
      await capture(page, `reports-${count ? count === 1 ? 'long-bangla' : 'fifty' : 'empty'}`, 360, theme);
      metrics.states.push({ screen: 'reports', count, theme, noPhoto: true, longTitle: count > 0, bangla: count > 0 });
    }
    await page.unroute('**/api/items*');
    let resume;
    const delayed = new Promise(resolve => { resume = resolve; });
    await page.route('**/api/claims/my-activity', async intercepted => { await delayed; await intercepted.continue(); });
    await page.goto(base + '/#recovery');
    await page.locator('#screen[aria-busy=true] .skeleton').waitFor();
    resume(); await ready(page);
    await page.unroute('**/api/claims/my-activity');
    let fail = true;
    await page.route('**/api/claims/my-activity', intercepted => fail
      ? intercepted.fulfill({ status: 503, json: { error: 'The connection took a wrong turn. Please try again.' } })
      : intercepted.continue());
    const failedRequest = page.waitForResponse(response => new URL(response.url()).pathname === '/api/claims/my-activity' && response.status() === 503);
    await route(page, 'recovery');
    await failedRequest;
    assert.match(await page.locator('#screen').innerText(), /Please try again/);
    fail = false;
    const recovered = page.waitForResponse(response => new URL(response.url()).pathname === '/api/claims/my-activity' && response.status() === 200);
    await page.locator('[data-action=retry]').click();
    await recovered;
    await page.locator('[data-action=retry]').waitFor({ state: 'detached' });
    assert.equal(await page.locator('[data-action=retry]').count(), 0, 'Retry recovers from a failed screen request');
    recordExpectedHttpFailure(page, '/api/claims/my-activity', 503, 'retry-screen mock');
    metrics.states.push({ screen: 'recovery', loading: true, errorRetry: true });
    console.log('PASS empty, one-item, fifty-item, long Bengali/no-photo, loading and recoverable error states');
  } finally { await context.close(); }
}
async function gating(browser) {
  const context = await browser.newContext({ viewport: { width: 360, height: 844 } });
  await offlineAssets(context);
  const page = await context.newPage();
  monitor(page);
  try {
    await route(page, 'matches');
    assert.match(await page.locator('#screen').innerText(), /Sign in/i);
    assert.equal(await page.locator('#presenter').isVisible(), false, 'Presenter hidden by default');
    await page.goto(base + '/?present=1#home'); await ready(page);
    assert.equal(await page.locator('#presenter').isVisible(), true, 'Explicit presenter query opens docked drawer in demo mode');
    const history = async () => (await json(context, '/api/items')).items.map(({ id, status }) => ({ id, status })).sort((a, b) => a.id.localeCompare(b.id));
    const beforeGuide = await history();
    const scenarioMutations = [];
    page.on('request', request => {
      if (request.method() !== 'GET' && new URL(request.url()).pathname.startsWith('/api/network/demo/')) scenarioMutations.push(request.url());
    });
    const heroBeat = await page.locator('#present-beat').innerText();
    await page.locator('#present-scenario').selectOption('authority');
    await page.waitForURL(/#places$/); await ready(page);
    assert.notEqual(await page.locator('#present-beat').innerText(), heroBeat, 'Scenario picker changes the guide narrative');
    assert.equal(await page.locator('[data-action=present-back]').isEnabled(), false);
    await page.locator('[data-action=present-next]').click();
    await page.waitForURL(/#desk$/); await ready(page);
    await page.locator('[data-action=present-back]').click();
    await page.waitForURL(/#places$/); await ready(page);
    for (const action of ['present-replay', 'present-reset']) {
      await page.locator('[data-action=present-next]').click();
      await page.waitForURL(/#desk$/); await ready(page);
      await page.locator(`[data-action=${action}]`).click();
      await page.waitForURL(/#places$/); await ready(page);
      assert.equal(await page.evaluate(() => sessionStorage.getItem('campusfind-guide-beat')), '0', 'Replay and Reset restart only guide progress');
    }
    await page.locator('#present-scenario').selectOption('sighting');
    await page.waitForURL(/#reports$/); await ready(page);
    await page.locator('[data-action=present-next]').click();
    await page.waitForURL(/#detail\//); await ready(page);
    const sightingTarget = (await json(context, '/api/items/' + decodeURIComponent(new URL(page.url()).hash.slice('#detail/'.length)))).item;
    assert.equal(sightingTarget.type, 'LOST', 'Sighting guide opens a real lost report');
    assert.equal(sightingTarget.status, 'OPEN', 'Sighting guide chooses a report accepting new sightings');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.locator('#present-persona').selectOption('desk')]);
    await ready(page);
    assert.equal((await json(context, '/api/auth/me')).user.email, 'desk@diu.edu.bd');
    assert.equal(await page.locator('#present-scenario').inputValue(), 'sighting', 'Persona switching preserves the chosen story');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('campusfind-guide-beat')), '1');
    assert.deepEqual(await history(), beforeGuide, 'Guide controls preserve campus report history');
    assert.deepEqual(scenarioMutations, [], 'Guide controls never reset a separate data scenario');
    await context.clearCookies();
    await page.keyboard.press('Shift+P');
    assert.equal(await page.locator('#presenter').isVisible(), false);
    const productionContext = await browser.newContext({ viewport: { width: 360, height: 844 } });
    const production = await productionContext.newPage();
    monitor(production);
    await production.route('**/api/auth/me', route => route.fulfill({ json: { user: null, unreadNotifications: 0, demoEnabled: false } }));
    const productionSession = production.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me');
    await production.goto(base + '/?present=1#home');
    assert.equal((await (await productionSession).json()).demoEnabled, false, 'The production gate receives a non-demo session');
    await ready(production);
    assert.equal(await production.locator('#presenter').isVisible(), false, 'Production session cannot enable presenter mode');
    await production.keyboard.press('Shift+P');
    assert.equal(await production.locator('#presenter').isVisible(), false, 'Production session cannot open presenter mode with the keyboard');
    await productionContext.close();
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await route(page, 'explorer/metro-farmgate', undefined, '2d');
    await page.waitForSelector('.venue-map');
    assert.equal(await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().mode), '2d', 'Reduced motion retains the default 2D explorer');
    await page.goto(base + '/network.html#reports'); await ready(page);
    assert.equal(new URL(page.url()).pathname, '/', 'Legacy network URL redirects');
    assert.equal(new URL(page.url()).hash, '#reports');
    await page.goto(base + '/index.html#places'); await ready(page);
    assert.equal(new URL(page.url()).pathname, '/', 'Legacy index URL redirects');
    assert.equal(new URL(page.url()).hash, '#places');
    await login(page, 'student@diu.edu.bd');
    await route(page, 'place/metro-farmgate');
    await page.locator('a[href="#report/metro-farmgate"]').first().click();
    await ready(page);
    assert.equal(await page.locator('#report-form [name=zone]').inputValue(), 'Farmgate Metro Station', 'A place report starts at the selected place');
    await route(page, 'explorer/metro-farmgate', undefined, '2d');
    await page.waitForSelector('.venue-map');
    const { zones } = await json(context, '/api/ui/places/metro-farmgate/zones');
    const zone = zones.find(zone => zone.name === 'Ticketing') || zones[0];
    assert.ok(zone, 'The explorer exposes a real selectable zone');
    await page.locator(`.venue-zone-heading[data-venue-zone="${zone.id}"]`).click();
    await page.locator(`[data-venue-command=new-report][data-venue-zone-id="${zone.id}"]`).click();
    await ready(page);
    assert.equal(await page.locator('#report-form [name=zone]').inputValue(), 'Farmgate Metro Station · ' + zone.name, 'An explorer report retains the broad place and selected zone');
    await route(page, 'reports');
    const found = (await json(context, '/api/items')).items.find(item => item.type === 'FOUND' && item.status === 'OPEN' && item.userId !== 'showcase-student');
    await route(page, 'detail/' + found.id);
    const opener = page.locator('[data-action=claim]');
    await opener.focus();
    await page.keyboard.press('Enter');
    await page.locator('#claim-form').waitFor();
    for (let count = 0; count < 10; count++) {
      await page.keyboard.press(count % 2 ? 'Shift+Tab' : 'Tab');
      assert.equal(await page.evaluate(() => document.querySelector('#modal').contains(document.activeElement)), true, 'Keyboard focus stays inside a modal');
    }
    const ring = await page.evaluate(() => { const css = getComputedStyle(document.activeElement); return css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) > 0; });
    assert.equal(ring, true, 'Keyboard focus has a visible outline');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.matches('[data-action=claim]'));
    console.log('PASS guest gates, presenter opt-in and production exclusion, reduced motion, old URL redirect');
  } finally { await context.close(); }
}
async function scenarios(browser) {
  const context = await browser.newContext();
  try {
    for (const scenario of ['hero', 'authority', 'hybrid', 'sighting', 'competing']) {
      await json(context, '/api/network/demo/session', { scenario, persona: 'presenter' });
      await json(context, '/api/network/demo/reset', { scenario });
      const script = await json(context, '/api/network/demo/script');
      for (let count = 1; count <= script.steps.length; count++) {
        await json(context, '/api/network/demo/play', { count });
        assert.equal((await json(context, '/api/network/demo/script')).cursor, count, 'Every scenario beat persists');
      }
      const reports = (await json(context, '/api/network/reports')).reports;
      assert.equal(reports.filter(report => report.state === 'returned').length, scenario === 'sighting' ? 0 : 2);
      assert.ok((await json(context, '/api/network/events')).events.length > 1);
      console.log(`PASS persisted ${scenario} scenario: ${script.steps.length} API beats`);
    }
  } finally { await context.close(); }
}
async function pdf(browser) {
  const page = await browser.newPage();
  const images = metrics.screens.filter(s => s.theme === 'light' && [360, 1280].includes(s.width));
  await page.setContent(`<!doctype html><html><head><style>@page{size:A4;margin:12mm}body{font-family:sans-serif}article{break-after:page;height:270mm;display:flex;flex-direction:column}h1{font-size:14pt}img{max-height:250mm;max-width:100%;object-fit:contain;object-position:top left}</style></head><body>${images.map(s => `<article><h1>CampusFind · ${s.name} · ${s.width}px · ${s.theme}</h1><img src="data:image/png;base64,${fs.readFileSync(path.join(shots, s.file)).toString('base64')}"></article>`).join('')}</body></html>`);
  assert.ok(images.length > 0, 'The screenshot PDF includes the actual captured screens');
  await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  await page.pdf({ path: path.join(shots, 'final_screenshots.pdf'), printBackground: true });
  await page.close();
}
(async () => {
  for (const [name, engine] of [['Chromium', chromium], ['Firefox', firefox]]) {
    if (reportsOnly && process.env.CAMPUSFIND_BROWSER_ENGINE && name !== process.env.CAMPUSFIND_BROWSER_ENGINE) continue;
    if ((performanceOnly || artifactOnly || metroOnly || campusOnly || dmcOnly || bashundharaOnly || trafficOnly || areasOnly || navigationOnly) && name !== 'Chromium') continue;
    if (matchesOnly && name !== 'Chromium' && process.env.CAMPUSFIND_MATCHES_BROWSERS !== 'all') continue;
    const localBrowsers = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
    const installed = name === 'Chromium' ? path.join(localBrowsers,'chromium-1254/chrome-win64/chrome.exe') : path.join(localBrowsers,'firefox-1572/firefox/firefox.exe');
    // Repeated cookie clearing on loopback is test isolation, not cross-site tracking.
    const browser = await engine.launch({ headless: true, ...(fs.existsSync(installed)?{executablePath:installed}:{}), ...(name === 'Chromium' ? { args: ['--use-angle=swiftshader', '--enable-webgl'] } : { firefoxUserPrefs: { 'privacy.bounceTrackingProtection.mode': 0 } }) });
    try {
      if (polishOnly) {
        const result = await require('./polish-browser.cjs')(browser, base, shots, name);
        for (const [key, entries] of Object.entries(result)) metrics[key].push(...entries);
        metrics.browsers.push(name);
        continue;
      }
      if (authOnly) { await authLanguage(browser, name); metrics.browsers.push(name); continue; }
      if (gatesOnly) { await gating(browser); metrics.browsers.push(name); continue; }
      if (homeOnly) {
        const result = await require('./home-motion-browser.cjs')(browser, base, shots);
        for (const [key, entries] of Object.entries(result)) metrics[key].push(...entries);
        metrics.browsers.push(name);
        continue;
      }
      if (mapOnly) {
        const result = await require('./public-map-browser.cjs')(browser, base, shots);
        for (const [key, entries] of Object.entries(result)) metrics[key].push(...entries);
        metrics.browsers.push(name);
        continue;
      }
      if (matchesOnly) {
        const result = await require('./matches-polish-browser.cjs')(browser, base, shots, Number(process.env.CAMPUSFIND_MATCHES_PHASE ?? 12), name);
        for (const [key, entries] of Object.entries(result)) metrics[key].push(...entries);
        metrics.browsers.push(name);
        continue;
      }
      if (performanceOnly) { await performanceProbe(browser); metrics.browsers.push(name); continue; }
      if (artifactOnly) { await artifactProbe(browser); metrics.browsers.push(name); continue; }
      if (metroOnly) { await metroStations(browser); metrics.browsers.push(name); continue; }
      if (campusOnly) { await campusModel(browser); metrics.browsers.push(name); continue; }
      if (dmcOnly) { await dmcCampus(browser); metrics.browsers.push(name); continue; }
      if (trafficOnly) { await mallTraffic(browser); metrics.browsers.push(name); continue; }
      if (bashundharaOnly) { await bashundharaCity(browser); await navigationControls(browser, ['bashundhara']); metrics.browsers.push(name); continue; }
      if (areasOnly) { await clickableAreas(browser); metrics.browsers.push(name); continue; }
      if (navigationOnly) { await navigationControls(browser); metrics.browsers.push(name); continue; }
      if (reportsOnly) {
        for (const width of [1280, 360]) {
          if (process.env.CAMPUSFIND_BROWSER_WIDTH && width !== Number(process.env.CAMPUSFIND_BROWSER_WIDTH)) continue;
          await photoGallery(browser, name, width);
          await reportCustomization(browser, name, width);
          await workflow(browser, name, width);
        }
        metrics.browsers.push(name);
        continue;
      }
      await authLanguage(browser, name);
      if (!flowOnly) {
        for (const check of ['home-motion-browser', 'public-map-browser', 'polish-browser']) {
          const result = await require(`./${check}.cjs`)(browser, base, shots, name);
          for (const [key, entries] of Object.entries(result)) metrics[key].push(...entries);
        }
      }
      if (name === 'Chromium' && !flowOnly) {
        await navigationControls(browser);
        await clickableAreas(browser);
        await dmcCampus(browser);
        await bashundharaCity(browser);
        await campusModel(browser);
        await metroStations(browser);
      }
      if(name==='Chromium'&&!flowOnly){await gallery(browser);await dataStates(browser);await pdf(browser);await performanceProbe(browser);}
      if (name === 'Chromium') await workflow(browser, name, 1280, true);
      for (const width of [1280, 360]) {
        await photoGallery(browser, name, width);
        await reportCustomization(browser, name, width);
        await workflow(browser, name, width);
      }
      await gating(browser);
      if (name === 'Chromium' || metrics.suite === 'beacon') await scenarios(browser);
      metrics.browsers.push(name);
    } finally { await browser.close(); }
  }
  if (!authOnly && !performanceOnly && !artifactOnly && !metroOnly && !campusOnly && !dmcOnly && !bashundharaOnly && !trafficOnly && !areasOnly && !navigationOnly) fs.writeFileSync(path.join(shots, 'INDEX.md'), '# CampusFind final screenshots\n\nGenerated from real disposable data. Private proof and pickup codes are masked.\n\n' + metrics.screens.map(s => `- [${s.file}](${s.file}) — Captured ${s.width}px ${s.theme}; no horizontal overflow; automated accessibility result recorded in browser-metrics.json. Visual critique pending human review.`).join('\n') + '\n');
  classifyExpectedConsoleErrors();
  fs.writeFileSync(metricsFile, JSON.stringify(metrics, null, 2) + '\n');
  assert.deepEqual(metrics.external, [], 'No runtime network dependencies');
  assert.deepEqual(metrics.errors, [], 'No uncaught browser errors');
  assert.deepEqual(metrics.warnings, [], 'No browser console warnings');
  assert.equal(metrics.accessibility.flatMap(a => a.violations).length, 0, 'Zero serious or critical axe violations');
  if (authOnly) { console.log(`PASS auth: language switching and persistent registration (${metrics.browsers.join(', ')})`); return; }
  if (gatesOnly) { console.log(`PASS focused gates (${metrics.browsers.join(', ')})`); return; }
  if (polishOnly) { console.log(`PASS focused polish: ${metrics.screens.length} screenshots, ${metrics.accessibility.length} axe scans (${metrics.browsers.join(', ')})`); return; }
  if (flowOnly) { console.log(`PASS focused recovery: ${metrics.flows.filter(flow => flow.handover).length} complete handovers, ${metrics.flows.length} workflow checks (${metrics.browsers.join(', ')})`); return; }
  if (homeOnly) { console.log(`PASS homepage: ${metrics.states.length} motion/data checks, ${metrics.screens.length} screenshots, ${metrics.accessibility.length} axe scans, both engines`); return; }
  if (mapOnly) { console.log(`PASS public maps: ${metrics.states.length} venue/viewport checks (${metrics.browsers.join(', ')})`); return; }
  console.log(matchesOnly ? `PASS Matches: ${metrics.screens.length} screenshots, ${metrics.accessibility.length} axe scans (${metrics.browsers.join(', ')})` : trafficOnly ? `PASS traffic: ${metrics.traffic.length} viewport checks` : navigationOnly ? `PASS navigation: ${metrics.navigation.length} place/input checks` : areasOnly ? `PASS clickable areas: ${metrics.clickableAreas.length} place/viewport checks` : bashundharaOnly ? `PASS Bashundhara: ${metrics.bashundhara.length} viewport/theme checks` : dmcOnly ? `PASS DMC: ${metrics.dmc.length} viewport/theme checks` : campusOnly ? `PASS campus: ${metrics.campus.length} viewport/theme checks` : metroOnly ? `PASS metro stations: ${metrics.metroStations.length} station/viewport checks` : performanceOnly ? `PASS performance: CLS ${metrics.feedPerformance.cls}, ${metrics.feedPerformance.feedRequests} initial report request` : artifactOnly ? `PASS artifacts: ${metrics.screens.length} theme-checked screenshots and axe scans` : `PASS unified app: ${metrics.flows.length} full flows, ${metrics.screens.length} screenshots, ${metrics.accessibility.length} axe scans, both engines`);
})().catch(error => { fs.writeFileSync(metricsFile, JSON.stringify({ ...metrics, failure: {name:error.name,operator:error.operator,location:error.stack?.split('\n').find(line=>line.includes('unified-browser.cjs:'))?.trim()} }, null, 2) + '\n'); console.error(error); process.exitCode = 1; });

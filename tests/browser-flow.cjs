const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { firefox } = require('playwright');
const sharp = require('sharp');

const baseURL = process.env.CAMPUSFIND_TEST_URL || 'http://127.0.0.1:3100';
const screenshots = process.env.CAMPUSFIND_TEST_TMP || os.tmpdir();
const desktopOnly = process.argv.includes('--desktop-only');
const sizes = desktopOnly ? [{ width: 1440, height: 900 }] : [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

async function ready(page) {
  await page.waitForFunction(() => document.getElementById('ai-engine-badge').textContent.startsWith('AI: '));
}

async function signIn(page, role) {
  await page.goto(`${baseURL}/`);
  await ready(page);
  await page.locator('#auth-btn').click();
  await page.locator('#auth-modal').getByRole('button', { name: role, exact: true }).click();
  await page.waitForFunction(() => document.getElementById('auth-btn').textContent.includes('Sign Out'));
}

async function demoGate(page) {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let flag;
  await page.route('**/api/auth/me', async (route) => {
    await pending;
    await route.fulfill({ json: { user: null, unreadNotifications: 0, demoEnabled: flag } });
  });
  try {
    await page.goto(`${baseURL}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('#auth-btn').click();
    const quickLogin = page.locator('#auth-modal button').filter({ hasText: /^Student$/ });
    const visibleBeforeResponse = await quickLogin.isVisible();
    release();
    await ready(page);
    assert.equal(visibleBeforeResponse, false, 'No demo shortcut before the session response');
    for (flag of [undefined, false, 'true', true, false]) {
      await page.evaluate(() => loadSession());
      assert.equal(await quickLogin.isVisible(), flag === true, 'Require an affirmative boolean demoEnabled');
    }
    await page.keyboard.press('Escape');
    await view(page, 'activity');
    assert.doesNotMatch(await page.locator('#activity-content').innerText(), /demo/i);
    await view(page, 'matches');
    assert.match(await page.locator('#matches-container').innerText(), /Sign in to compare reports/);
    assert.equal(await page.locator('#matches-container [data-match-id]').count(), 0);
    await page.getByRole('button', { name: 'Browse reports', exact: true }).click();
    assert.equal(await page.evaluate(() => currentView), 'feed');
    await page.locator('[onclick="switchView(\'report\')"]:visible').first().click();
    assert.equal(await page.locator('#report-form').isVisible(), false, 'Guest is gated before entering a draft');
    await page.locator('#auth-modal.open').waitFor();
    assert.doesNotMatch(await page.locator('#toast-message').innerText(), /demo/i);
    await page.keyboard.press('Escape');
    await page.goto(`${baseURL}/?cold-entry#report`);
    await ready(page);
    assert.equal(await page.locator('#report-form').isVisible(), false, 'Direct report URL is gated too');
    assert.equal(await page.getByRole('dialog', { name: /sign in/i }).isVisible(), true, 'Cold guest report link asks for sign-in');
  } finally { release(); await page.unroute('**/api/auth/me'); }
}

async function view(page, name) {
  const nav = page.viewportSize().width < 768 ? 'data-mobile-nav' : 'data-nav';
  await page.locator(`[${nav}="${name}"]`).click();
  await page.waitForFunction((expected) => currentView === expected, name);
}

async function activity(page) {
  await page.goto(`${baseURL}/#activity`);
  await page.reload();
  await ready(page);
  assert.equal(await page.evaluate(() => location.hash), '#activity');
}

async function shot(page, label, target) {
  if (['feed', 'noticeboard'].includes(label)) await page.locator('#feed-grid article').first().waitFor();
  if (label === 'claim-modal') await page.waitForFunction(() => {
    const modal = document.getElementById('detail-modal');
    return modal.classList.contains('open') && getComputedStyle(modal).opacity === '1';
  });
  if (target) await target.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  else if (label === 'preview' && page.viewportSize().width < 768) await page.locator('#view-report aside').scrollIntoViewIfNeeded();
  else await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'No horizontal overflow');
  await page.screenshot({ path: path.join(screenshots, `campusfind-phase12-${page.viewportSize().width}-${label}.png`), fullPage: false,
    mask: [page.locator('[data-private]:visible, :is(#rep-private, #verify-answer, input[id^="handover-code-"]):not(:placeholder-shown):visible')], maskColor: '#CBD5E1' });
}

async function publish(page, type, title, privateDetail, image) {
  await view(page, 'report');
  await page.getByRole('button', { name: type === 'FOUND' ? 'I Found Something' : 'I Lost Something', exact: true }).click();
  assert.equal(await page.locator('#rep-photo').evaluate((el) => el.required), type === 'FOUND', 'Found reports require a photo');
  await page.locator('#rep-title').fill(title);
  await page.locator('#rep-category').selectOption('Wallet');
  await page.locator('#rep-zone').selectOption('AB4');
  await page.locator('#rep-location-detail').fill('Room 504');
  await page.locator('#rep-occurred-at').fill('2026-11-20T10:30');
  await page.locator('#rep-desc').fill('Black leather wallet with a scratch on the back, near the classroom door.');
  await page.locator('#rep-private').fill(privateDetail);
  if (image) await page.locator('#rep-photo').setInputFiles({ name: 'dummy-wallet.png', mimeType: 'image/png', buffer: image });
  const saved = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/items' && response.request().method() === 'POST');
  await page.locator('#rep-submit-btn').click();
  const response = await saved;
  assert.equal(response.status(), 201, await response.text());
  await page.waitForFunction(() => currentView === 'feed');
  const body = await response.json();
  assert.equal(body.item.occurredAt, Date.parse('2026-11-20T10:30:00+06:00'), 'Campus-local occurrence is stored as UTC');
  if (body.matchesCreated) assert.ok((await page.locator('#toast-message').innerText()).includes(`Match score: ${body.bestMatchScore}/100`), 'Published matches use the ranking scale');
  return body.item;
}

async function previewStates(page) {
  await view(page, 'report');
  // Resolve each previous scan in the same task as the edit, before the debounce can fire.
  const states = await page.evaluate(async () => {
    const input = document.getElementById('rep-title');
    const box = document.getElementById('live-match-results');
    const form = document.getElementById('report-form');
    const original = window.fetch;
    const results = [];
    let reply;
    window.fetch = (url, options) => url === '/api/items/preview-matches'
      ? new Promise((resolve) => { reply = resolve; }) : original(url, options);
    try {
      for (const action of ['edit', 'empty', 'reset', 'account']) {
        input.value = 'Previous draft';
        const scan = updateLiveMatches();
        input.value = action === 'empty' ? '' : 'Current draft';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (action === 'reset') form.reset();
        if (action === 'account') await loadSession(true);
        const response = action === 'empty' ? { error: 'Stale failure' } : { candidates: [{ id: 'CF-1041', title: 'Stale candidate', location: 'AB4', createdAt: Date.now(), score: 75, reasons: [] }] };
        reply(new Response(JSON.stringify(response), { status: action === 'empty' ? 503 : 200 }));
        await scan;
        results.push({ action, text: box.innerText, busy: box.getAttribute('aria-busy') === 'true' });
      }
      form.reset();
    } finally { window.fetch = original; }
    return results;
  });
  for (const { action, text, busy } of states) {
    assert.doesNotMatch(text, /Stale candidate|Stale failure|Retry/, `Stale response after ${action}`);
    assert.equal(busy, action === 'edit', `Busy state after ${action}`);
    if (busy) assert.match(text, /scanning|loading/i);
  }

  const box = page.locator('#live-match-results');
  await page.locator('#rep-private').fill('Preview-only private sentinel');
  await page.route('**/api/items/preview-matches', (route) => route.fulfill({ status: 503, json: { error: 'Fixture scan unavailable' } }), { times: 1 });
  await page.locator('#rep-title').fill('Matte Black AirPods Pro Case');
  const scan = page.waitForResponse((r) => r.url().endsWith('/api/items/preview-matches') && r.ok());
  await box.getByRole('button', { name: 'Retry' }).click();
  const preview = box.locator('[onclick^="openModal"]').filter({ hasText: 'Matte Black AirPods Pro Case' });
  await preview.waitFor();
  assert.match(await preview.innerText(), /Match score: \d+\/100/);
  const scanned = await scan;
  assert.doesNotMatch(scanned.request().postData(), /private|sentinel|photo/i, 'Preview sends only public report facts');
  const candidate = (await scanned.json()).candidates.find((row) => row.title === 'Matte Black AirPods Pro Case');
  assert.ok(candidate.evidence.missing.length, 'Incomplete draft produces real missing facts');
  await checkEvidence(preview.locator('..'), candidate.evidence.method, ['Lost draft', 'Found report'], {
    Title: ['Matte Black AirPods Pro Case', 'Matte Black AirPods Pro Case', /shared/i],
    Category: ['Not provided', 'Electronics', /missing/i],
  });
  assert.match(await page.locator('#view-report aside').innerText(), /not proof of ownership/i);
  await shot(page, 'preview');
  await preview.focus();
  await page.keyboard.press('Space');
  await page.locator('#detail-modal.open').waitFor();
  assert.equal(await page.locator('#modal-title').innerText(), 'Matte Black AirPods Pro Case');
  // Intercept submission itself, so a broken shortcut cannot publish an extra fixture.
  await page.evaluate(() => {
    const form = document.getElementById('report-form');
    form.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); form.dataset.shortcutSubmitted = 'yes'; }, { capture: true, once: true });
  });
  await page.keyboard.press('Control+Enter');
  assert.equal(await page.locator('#report-form').getAttribute('data-shortcut-submitted'), null);
  assert.equal(await page.locator('#detail-modal').isVisible(), true, 'Ctrl+Enter must not activate the focused close button');
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => location.hash), '#report');
  await page.keyboard.press('Escape');
  assert.equal(await preview.evaluate((el) => el === document.activeElement), true);
  await preview.click();
  await page.locator('#detail-modal.open').waitFor();
  const resume = page.locator('#modal-verify-section').getByRole('button', { name: /(?:back|return|continue).*draft/i });
  assert.equal(await resume.count(), 1, 'A preview offers a return to the ordinary Lost draft, not a claim on an older report');
  await resume.click();
  assert.equal(await page.locator('#rep-private').inputValue(), 'Preview-only private sentinel');
  assert.equal(await page.locator('#rep-type-found').isEnabled(), true, 'An ordinary draft did not become a claim prerequisite');
}

async function checkEvidence(card, method, sides, expected) {
  const details = card.locator('details');
  assert.equal(await details.count(), 1, 'Public evidence is available on this pair');
  if (!await details.evaluate((el) => el.open)) await details.locator('summary').press('Enter');
  const table = details.getByRole('table', { name: /public.*comparison/i });
  assert.equal(await table.count(), 1, 'A named table relates each public field to its Lost and Found values');
  assert.deepEqual((await table.getByRole('columnheader').allInnerTexts()).slice(-2), sides);
  for (const [label, [lost, found, state]] of Object.entries(expected)) {
    const header = table.getByRole('rowheader', { name: new RegExp(`^${label}\\b`, 'i') });
    assert.match(await header.innerText(), state, label);
    assert.deepEqual(await header.locator('..').getByRole('cell').allInnerTexts(), [lost, found], label);
  }
  assert.match(await details.innerText(), new RegExp(method.replace('-', '[- ]'), 'i'));
  assert.match(await details.innerText(), /photos.*not.*scor/i);
  return table;
}

async function flow(student, finder, size) {
  const title = `Browser ${size.width} ${Date.now()} black wallet`;
  const privateDetail = `Dummy wallet owner note ${size.width}: 742`;
  const image = await sharp({ create: { width: 100, height: 80, channels: 3, background: '#71513e' } }).png().toBuffer();
  const found = await publish(finder, 'FOUND', title, privateDetail, image);
  const lost = await publish(student, 'LOST', title, 'Dummy owner-only lost note');
  await shot(student, 'feed');
  const foundCard = student.locator('#feed-grid article').filter({ has: student.locator(`img[src="${found.publicImageUrl}"]`) });
  const imageBox = await foundCard.locator('img').boundingBox(), cardBox = await foundCard.boundingBox();
  assert.ok(Math.abs(imageBox.width / imageBox.height - 4 / 3) < 0.01 && Math.abs(imageBox.width - cardBox.width) <= 2 && Math.abs(imageBox.y - cardBox.y) <= 1, 'The public photo fills the 4:3 top edge of the listing');
  assert.ok((await foundCard.getByRole('heading').boundingBox()).y >= imageBox.y + imageBox.height, 'The report title follows the photo');
  assert.match(await foundCard.innerText(), /View report/);
  if (!lost.publicImageUrl) {
    const noPhoto = student.locator('#feed-grid article').filter({ hasText: title }).filter({ has: student.locator('.badge-lost') }).first();
    assert.equal(await noPhoto.locator('img, svg, picture').count(), 0, 'No stock image represents a report without a public derivative');
    assert.match(await noPhoto.innerText(), /no public photo/i);
  }
  await student.locator('#status-filter-group [data-status="FOUND"]').click();
  await student.locator('#filter-category').selectOption('Keys');
  await student.locator('#filter-zone').selectOption('Central Library');
  await student.waitForFunction(() => document.getElementById('feed-count-label').textContent.startsWith('Showing 0'));
  await student.locator('button[onclick="clearFeedFilters()"]').first().click();
  await student.locator('#feed-grid article').first().waitFor();
  assert.equal(await student.locator('#filter-category').inputValue(), 'ALL');
  assert.equal(await student.locator('#filter-zone').inputValue(), 'ALL');
  assert.equal(await student.locator('#feed-sort').inputValue(), 'newest');
  assert.equal(await student.locator('#status-filter-group .active').getAttribute('data-status'), 'ALL');
  const oldestFeed = student.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/items' && url.searchParams.get('sort') === 'oldest';
  });
  await student.locator('#feed-sort').selectOption('oldest');
  await oldestFeed;
  assert.equal(await student.locator('[data-nav="feed"]').getAttribute('aria-current'), 'page');
  await view(student, 'matches');
  assert.equal(await student.locator('[data-nav="matches"]').getAttribute('aria-current'), 'page');
  await student.locator('#matches-container [data-match-id]').first().waitFor();
  assert.match(await student.locator('#matches-container').textContent(), /Match score: \d+\/100/);
  assert.match(await student.locator('#view-matches').innerText(), /not proof of ownership/i);
  const rescored = student.waitForResponse((r) => new URL(r.url()).pathname === '/api/items/matches/rescore' && r.request().method() === 'POST');
  await student.locator('#refresh-matches-btn').click();
  assert.equal((await rescored).status(), 200);
  await student.waitForFunction(() => document.getElementById('refresh-matches-btn').textContent === 'Refresh suggestions');
  const pair = (await (await student.request.get(`${baseURL}/api/items/matches`)).json()).matches
    .find((row) => row.lostReport.id === lost.id && row.foundCandidate.id === found.id);
  assert.ok(pair, 'The published pair appears in the match dashboard');
  const suggestion = student.locator(`#matches-container [data-match-id="${pair.id}"]`);
  await suggestion.getByRole('button', { name: /This is mine/ }).click();
  await shot(student, 'claim-modal');
  await student.locator('#verify-answer').fill('The note inside includes the dummy number 742.');
  if (size.width === 1440) {
    await student.route('**/api/claims', (route) => route.fulfill({ status: 503, json: { error: 'Service unavailable.' } }), { times: 1 });
    await student.locator('#modal-verify-section button[type="submit"]').click();
    await student.locator('#modal-verify-section').getByRole('alert').filter({ hasText: /confirm.*My Activity.*retry/i }).waitFor();
    assert.match(await student.locator('#verify-answer').inputValue(), /dummy number 742/);
  }
  const submitted = student.waitForResponse((response) => new URL(response.url()).pathname === '/api/claims' && response.request().method() === 'POST');
  await student.locator('#modal-verify-section button[type="submit"]').click();
  const response = await submitted;
  assert.equal(response.status(), 201, 'The real UI must submit the corresponding LOST report');
  const claimId = (await response.json()).claimId;
  assert.equal(response.request().postDataJSON().lostItemId, lost.id);

  await activity(student);
  await activity(finder);
  const incoming = finder.locator('#activity-content .card-surface.p-5').filter({ hasText: title });
  await finder.getByRole('button', { name: 'Notifications' }).click();
  await finder.locator(`#notif-list button[data-item="${found.id}"]`).filter({ hasText: /review/i }).click();
  await incoming.waitFor();
  assert.equal(await incoming.evaluate((el) => el === document.activeElement), true, 'A review notice opens the reviewer card');
  assert.match(await incoming.textContent(), /Pending|PENDING/);
  assert.ok(!(await student.locator('#activity-content').textContent()).includes(privateDetail));
  await shot(finder, 'pending');
  const reviewed = finder.waitForResponse((r) => r.url().includes(`/api/claims/${claimId}/review`) && r.request().method() === 'PATCH');
  await incoming.getByRole('button', { name: /Approve.*Code/ }).click();
  assert.equal((await reviewed).status(), 200);
  await activity(student);
  await activity(finder);
  const studentState = await student.request.get(`${baseURL}/api/claims/my-activity`);
  const approved = (await studentState.json()).outgoingClaims.find((row) => row.id === claimId);
  assert.match(approved.handoverCode, /^\d{6}$/);
  assert.ok((await student.locator('#activity-content').textContent()).includes(approved.handoverCode));
  assert.ok(!(await incoming.textContent()).includes(approved.handoverCode));
  const pickup = student.locator(`[data-claim-id="${claimId}"]`);
  assert.match(await pickup.innerText(), /Asia\/Dhaka/);
  assert.match(await pickup.innerText(), /[\u0980-\u09ff]/);
  const notices = (await (await student.request.get(`${baseURL}/api/auth/notifications`)).json()).notifications;
  const read = student.waitForResponse((r) => r.url().endsWith('/api/auth/notifications/read'));
  await student.getByRole('button', { name: 'Notifications' }).click();
  const ack = await read;
  assert.equal(ack.status(), 200);
  assert.deepEqual(ack.request().postDataJSON().ids.sort(), notices.filter((n) => !n.read).map((n) => n.id).sort());
  assert.equal((await student.locator('#notif-list').innerText()).includes(approved.handoverCode), false);
  await student.locator(`#notif-list button[data-item="${found.id}"]`).filter({ hasText: /pickup/i }).click();
  await pickup.waitFor();
  assert.equal(await pickup.evaluate((el) => el === document.activeElement), true, 'Approval opens the claimant pickup card');
  await shot(student, 'approved');
  const input = incoming.locator('input[maxlength="6"]');
  const wrong = approved.handoverCode === '111111' ? '222222' : '111111';
  await input.fill(wrong);
  let completed = finder.waitForResponse((r) => r.url().includes(`/api/claims/${claimId}/complete-handover`) && r.request().method() === 'POST');
  await incoming.getByRole('button', { name: /Verify Code/ }).click();
  assert.equal((await completed).status(), 400);
  await incoming.getByRole('alert').filter({ hasText: /code/i }).waitFor();
  await activity(finder);
  await incoming.locator('input[maxlength="6"]').fill(approved.handoverCode.replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d))));
  assert.equal(await incoming.locator('input').evaluate((el) => el.checkValidity()), true, 'Bengali digits can be submitted');
  completed = finder.waitForResponse((r) => r.url().includes(`/api/claims/${claimId}/complete-handover`) && r.request().method() === 'POST');
  await incoming.getByRole('button', { name: /Verify Code/ }).click();
  assert.equal((await completed).status(), 200);
  await activity(student);
  await activity(finder);
  assert.match(await incoming.textContent(), /Handover completed\./i);
  assert.equal(await incoming.locator('input[maxlength="6"]').count(), 0);
  const outgoing = student.locator(`#activity-content [data-claim-id="${claimId}"]`);
  assert.ok(!(await outgoing.textContent()).includes(approved.handoverCode));
  for (const item of [found, lost]) assert.equal((await (await student.request.get(`${baseURL}/api/items/${item.id}`)).json()).item.status, 'RETURNED');
  const activeMatches = (await (await student.request.get(`${baseURL}/api/items/matches`)).json()).matches;
  assert.ok(!activeMatches.some((row) => row.foundCandidate.id === found.id || row.lostReport.id === lost.id));
  for (const page of [student, finder]) {
    const notifications = (await (await page.request.get(`${baseURL}/api/auth/notifications`)).json()).notifications;
    const notice = notifications.find((row) => row.itemId === found.id && row.title === 'Handover Completed');
    assert.ok(notice);
    await page.getByRole('button', { name: 'Notifications' }).click();
    await page.locator(`[data-notice-id="${notice.id}"] button`).click();
    const history = page.locator(`[data-claim-id="${claimId}"]`);
    await history.waitFor();
    assert.equal(await history.evaluate((el) => el === document.activeElement), true, 'Completion opens the resolved claim for either participant');
  }
  await shot(finder, 'completed');
  await view(student, 'report');
  await shot(student, 'report');
  await view(student, 'feed');
  await student.locator('#auth-btn').click();
  await student.waitForFunction(() => document.getElementById('auth-btn').textContent === 'Sign In');
  assert.equal(await student.locator('#activity-content').textContent(), '', 'Logout clears cached private Activity DOM');
  await signIn(student, 'Student');
}

async function cardKeys(page) {
  await view(page, 'feed');
  await page.locator('#feed-grid article').first().waitFor();
  const duringReload = await page.evaluate(() => {
    void loadFeed();
    return document.getElementById('feed-count-label').textContent;
  });
  assert.match(duringReload, /loading/i, 'A pending feed must not display a previous result count');
  for (const [section, container, key] of [['feed', '#feed-grid', 'Enter'], ['activity', '#activity-content', 'Space']]) {
    await view(page, section);
    const card = page.locator(`${container} [onclick^="openModal"]`).first();
    const id = section === 'feed' ? await card.getAttribute('data-item-id') : (await card.getAttribute('onclick')).match(/openModal\('([^']+)'/)[1];
    assert.ok(await card.evaluate((el) => el.tabIndex >= 0), `${section} card must be keyboard focusable`);
    await card.focus();
    await page.keyboard.press(key);
    await page.locator('#detail-modal.open').waitFor();
    assert.equal(await page.locator('#modal-item-id').innerText(), `#${id}`);
    assert.equal(await page.getByRole('dialog', { name: await page.locator('#modal-title').innerText() }).count(), 1);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#detail-modal').evaluate((el) => el.contains(document.activeElement)), true);
    if (section === 'feed') await page.goBack(); else await page.keyboard.press('Escape');
    await page.locator('#detail-modal').waitFor({ state: 'hidden' });
    assert.equal(await card.evaluate((el) => el === document.activeElement), true, 'Restore focus to the listing');
  }
}

async function rejectedAndDismissed(student, finder, size) {
  const title = `Rejected ${size.width} ${Date.now()} wallet`;
  const image = await sharp({ create: { width: 160, height: 120, channels: 3, background: '#52716f' } }).png().toBuffer();
  const found = await publish(finder, 'FOUND', title, 'Dummy reject-only private note', image);
  const lost = await publish(student, 'LOST', title, 'Dummy lost note');
  await student.locator(`#feed-grid [data-item-id="${found.id}"]`).click();
  await student.locator('#modal-verify-section select').selectOption(lost.id);
  await student.locator('#verify-answer').fill('Deliberately wrong dummy proof');
  const pending = student.waitForResponse((r) => new URL(r.url()).pathname === '/api/claims' && r.request().method() === 'POST');
  await student.locator('#modal-verify-section button[type="submit"]').click();
  const c = await pending;
  assert.equal(c.status(), 201);
  assert.equal(c.request().postDataJSON().lostItemId, lost.id);
  const id = (await c.json()).claimId;
  await activity(finder);
  const incoming = finder.locator(`#activity-content [data-claim-id="${id}"]`);
  const reviewed = finder.waitForResponse((r) => r.url().includes(`/api/claims/${id}/review`) && r.request().method() === 'PATCH');
  await incoming.getByRole('button', { name: 'Reject', exact: true }).click();
  assert.equal((await reviewed).status(), 200);
  await activity(finder);
  const text = await incoming.textContent();
  assert.match(text, /Rejected|REJECTED/);
  assert.doesNotMatch(text, /Handover completed\./i, 'A rejected claim must not imply successful handover');
  await shot(finder, 'rejected');
  await activity(student);
  const rejected = student.locator(`#activity-content [data-claim-id="${id}"]`);
  assert.match(await rejected.textContent(), /Rejected|REJECTED/);
  assert.doesNotMatch(await rejected.textContent(), /Handover completed\./i);
  const nextClaim = await student.request.post(`${baseURL}/api/claims`, { data: { itemId: found.id, lostItemId: lost.id, proofText: 'Another review request' } });
  assert.equal(nextClaim.status(), 201);
  await student.getByRole('button', { name: 'Notifications' }).click();
  await student.locator(`#notif-list button[data-item="${found.id}"]`).filter({ hasText: /history/i }).click();
  await rejected.waitFor();
  assert.equal(await rejected.evaluate((el) => el === document.activeElement), true, 'Rejection must not focus the newer pending claim on the same item');
  await view(student, 'matches');
  const match = (await (await student.request.get(`${baseURL}/api/items/matches`)).json()).matches.find((row) => row.lostReport.id === lost.id && row.foundCandidate.id === found.id);
  assert.ok(match);
  const card = student.locator('#matches-container > .card-surface').filter({ has: student.locator(`button[onclick*="dismissMatch('${match.id}')"]`) });
  const hide = card.getByRole('button', { name: 'Hide for me', exact: true });
  assert.equal(await hide.count(), 1, 'Hiding is a personal preference, not a verdict on the reports');
  await hide.press('Enter');
  await student.locator('#toast-undo').waitFor({ state: 'visible' });
  assert.match(await student.locator('#toast-message').innerText(), /hidden.*(you|your)/i);
  assert.ok((await (await finder.request.get(`${baseURL}/api/items/matches`)).json()).matches.some((row) => row.id === match.id));
  await student.locator('#toast-undo').click();
  await student.waitForFunction((id) => [...document.querySelectorAll('#matches-container button')].some((button) => button.getAttribute('onclick')?.includes(id)), match.id);
  await student.waitForFunction(() => getComputedStyle(document.getElementById('toast')).opacity === '0');
  await shot(student, 'matches');
}

async function editReport(student, finder, size) {
  const title = `Browser edit ${size.width} ${Date.now()} black wallet`;
  const created = await student.request.post(`${baseURL}/api/items`, { data: { type: 'LOST', title, category: 'Field kit <B>', zone: 'West "Annex"' } });
  assert.equal(created.status(), 201);
  const { item } = await created.json();
  await view(student, 'feed');
  await student.locator('#feed-grid article').filter({ hasText: title }).first().click();
  await student.locator('#detail-modal.open').waitFor();
  assert.equal(await student.locator('#modal-edit-btn').isVisible(), true, 'Owner sees the edit action');
  assert.match(await student.locator('#modal-edit-deadline').innerText(), /\d+[hm].*left/, 'Owner sees the remaining edit time');
  await student.locator('#modal-edit-btn').click();
  assert.equal(await student.evaluate(() => currentView), 'report');
  assert.equal(await student.locator('#rep-type-lost').isDisabled(), true, 'Report type is locked while editing');
  assert.equal(await student.locator('#rep-submit-btn').innerText(), 'Save changes');
  assert.equal(await student.locator('#rep-title').inputValue(), title);
  assert.match(await student.locator('#view-report h1').innerText(), /edit/i);
  const openEdit = async () => {
    await view(student, 'feed');
    await student.locator('#feed-grid article').filter({ hasText: title }).first().click();
    await student.locator('#modal-edit-btn').click();
  };
  for (const exit of ['cancel', 'back', 'new']) {
    await student.locator('#rep-private').fill('Unsaved edit sentinel');
    if (exit === 'cancel') await student.getByRole('button', { name: 'Cancel', exact: true }).click();
    if (exit === 'back') await student.goBack();
    await view(student, 'report');
    assert.equal(await student.locator('#rep-submit-btn').innerText(), 'Publish Report', `New report after ${exit}`);
    assert.equal(await student.locator('#rep-private').inputValue(), '');
    assert.equal(await student.locator('#rep-title').inputValue(), '');
    assert.equal(await student.locator('#rep-type-found').isEnabled(), true);
    for (const key of ['category', 'zone']) assert.equal(await student.locator(`#rep-${key}`).getByRole('option', { name: item[key], exact: true }).count(), 0, `No temporary ${key} in a fresh report`);
    await openEdit();
  }

  const renamed = `${title} with red strap`;
  await student.locator('#rep-title').fill(renamed);
  const saved = student.waitForResponse((response) => new URL(response.url()).pathname === `/api/items/${item.id}` && response.request().method() === 'PATCH');
  await student.locator('#rep-submit-btn').click();
  const response = await saved;
  assert.equal(response.status(), 200, await response.text());
  assert.match(response.request().postData(), /name="expectedUpdatedAt"\r\n\r\n0\r\n/);
  const body = await response.json();
  assert.equal(body.item.title, renamed);
  assert.deepEqual([body.item.category, body.item.zone], [item.category, item.zone], 'A title-only edit preserves both custom values on disk');
  assert.ok(body.matchesUpdated >= 0);
  await student.waitForFunction(() => currentView === 'feed');
  await student.locator('#feed-grid article').filter({ hasText: renamed }).first().waitFor();
  await shot(student, 'edited');
  await student.locator('#feed-grid article').filter({ hasText: renamed }).first().click();
  await student.locator('#modal-edit-btn').click();
  const otherSave = await student.request.patch(`${baseURL}/api/items/${item.id}`, { data: { ...item, title: 'A newer revision', expectedUpdatedAt: body.item.editedAt } });
  assert.equal(otherSave.status(), 200);
  const stale = student.waitForResponse((r) => r.url().endsWith(`/api/items/${item.id}`) && r.request().method() === 'PATCH');
  await student.locator('#rep-submit-btn').click();
  const conflict = await stale;
  assert.equal(conflict.status(), 409, 'An edit of a nonzero revision cannot overwrite a newer save');
  await student.locator('#report-form').getByRole('alert').filter({ hasText: /refresh/i }).waitFor();
  assert.equal(await student.locator('#report-error').innerText(), (await conflict.json()).error);
  assert.equal(await student.locator('#rep-title').inputValue(), renamed, 'A conflict does not discard the draft');
}

async function guestClaim(page, size) {
  const register = size.width > 768;
  const email = `journey-${size.width}-${Date.now()}@diu.edu.bd`;
  const account = { email, name: 'Journey Student', password: 'browser-only-account' };
  if (!register) {
    assert.equal((await page.request.post(`${baseURL}/api/auth/register`, { data: account })).status(), 201);
    await page.request.post(`${baseURL}/api/auth/logout`);
  }
  await page.goto(`${baseURL}/`);
  await ready(page);
  const card = page.locator('#feed-grid article').filter({ hasText: 'Brown Leather Wallet' }).filter({ has: page.locator('.badge-found') }).first();
  await card.click();
  await page.locator('#detail-modal.open').waitFor();
  const foundId = (await page.locator('#modal-item-id').innerText()).slice(1);
  assert.match(await page.locator('#modal-custody-badge').innerText(), /reporter-reported/i);
  await page.locator('#modal-verify-section').getByRole('button', { name: /sign in/i }).click();
  const auth = page.getByRole('dialog', { name: /sign in/i });
  assert.equal(await auth.isVisible(), true, 'Guest claim opens a named sign-in dialog');
  if (register) {
    await page.locator('#auth-toggle-mode').click();
    await page.getByLabel('Full Name').fill(account.name);
  }
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.locator('#auth-submit-btn').click();
  await page.locator('#modal-verify-section').getByRole('button', { name: /report a lost item/i }).click();
  assert.equal(await page.locator('#rep-custody').isVisible(), false);
  for (const selector of ['#rep-category', '#rep-zone']) {
    assert.equal(await page.locator(selector).inputValue(), '');
    assert.match(await page.locator(`${selector} option:checked`).innerText(), /not sure/i);
  }
  assert.equal(await page.locator('#rep-category option[value="Backpack"]').count(), 1);
  assert.equal(await page.locator('#filter-category option[value="Backpack"]').count(), 1);
  if (!register) {
    const jump = page.getByRole('button', { name: /jump to.*preview/i });
    assert.ok(await jump.evaluate((el) => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().bottom <= innerHeight), 'Mobile preview link is discoverable before scrolling through the form');
    await jump.click();
    assert.equal(await page.locator('#view-report aside').evaluate((el) => el.contains(document.activeElement)), true);
  }
  await page.locator('#rep-title').fill('Matte Black AirPods Pro Case');
  await page.locator('#rep-private').fill('Private journey note - not evidence');
  await page.locator('#live-match-results').getByRole('button', { name: /Matte Black AirPods Pro Case/ }).click();
  await page.locator('#detail-modal.open').waitFor();
  assert.notEqual(await page.locator('#modal-item-id').innerText(), `#${foundId}`);
  await page.locator('#modal-verify-section').getByRole('button').click();
  assert.equal(await page.locator('#rep-title').inputValue(), 'Matte Black AirPods Pro Case', 'Comparing a second Found item does not replace the prerequisite draft');
  assert.equal(await page.locator('#rep-private').inputValue(), 'Private journey note - not evidence');
  await page.locator('#rep-title').fill('Brown Leather Wallet');
  const save = page.waitForResponse((r) => r.url().endsWith('/api/items') && r.request().method() === 'POST');
  await page.locator('#rep-submit-btn').click();
  const response = await save;
  assert.equal(response.status(), 201);
  const { item } = await response.json();
  assert.equal(item.occurredAt, 0);
  assert.equal(item.type, 'LOST');
  await page.locator('#verify-lost-item').waitFor();
  assert.equal(await page.locator('#modal-item-id').innerText(), `#${foundId}`);
  assert.equal(await page.locator('#verify-lost-item').inputValue(), item.id);
  assert.equal(await page.locator('#verify-answer').inputValue(), '');
  await page.locator('#verify-answer').fill('Private proof - not evidence');
  await page.keyboard.press('Escape');
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])), /Private journey|Private proof|Brown Leather Wallet|browser-only-account/);
  await view(page, 'matches');
  await page.locator('#matches-container').getByText(/loading/i).waitFor({ state: 'hidden' });
  const mine = await page.locator('[data-match-id]').count();
  await page.getByRole('button', { name: /all campus/i }).click();
  await page.waitForFunction((mine) => document.querySelectorAll('[data-match-id]').length > mine, mine);
  await view(page, 'feed');
  await page.locator(`#feed-grid [data-item-id="${item.id}"]`).click();
  await page.locator('#detail-modal.open').waitFor();
  assert.match(await page.locator('#modal-time').innerText(), /last seen.*not specified/i);
  await page.locator('#modal-edit-btn').click();
  assert.equal(await page.locator('#rep-occurred-at').inputValue(), '', 'Unknown is not January 1970');
  await page.locator('#auth-btn').click();
  await page.waitForFunction(() => document.getElementById('auth-btn').textContent === 'Sign In');
  assert.equal(await page.locator('#rep-private').inputValue(), '');
  assert.equal(await page.locator('#report-form').isVisible(), false);
}

async function cancelAndSwitch(page) {
  await view(page, 'feed');
  assert.ok(await page.locator('#auth-btn').evaluate((el) => el.scrollWidth <= el.clientWidth), 'Sign Out action is not clipped');
  await page.route('**/api/auth/logout', (route) => route.fulfill({ status: 503, json: { error: 'Session service unavailable.' } }), { times: 1 });
  await page.locator('#auth-btn').click();
  await page.getByRole('alert').filter({ hasText: /sign out/i }).waitFor();
  assert.match(await page.locator('#auth-btn').innerText(), /Sign Out/);
  await page.locator('#auth-btn').click();
  await page.waitForFunction(() => document.getElementById('auth-btn').textContent === 'Sign In');
  const card = page.locator('#feed-grid [data-item-id="CF-1040"]');
  await card.click();
  await page.locator('#modal-verify-section').getByRole('button', { name: /sign in/i }).click();
  await page.goBack();
  await page.getByRole('button', { name: 'Report found item', exact: true }).click();
  await page.locator('#auth-modal').getByRole('button', { name: 'Student', exact: true }).click();
  await page.locator('#report-form').waitFor();
  assert.equal(await page.locator('#rep-custody').isVisible(), true, 'Canceled claim does not hijack a new Found report');
  await page.locator('#rep-private').fill('Unsaved private state on another tab');
  const peer = await page.context().newPage();
  try {
    await peer.goto(`${baseURL}/`);
    await ready(peer);
    await peer.locator('#auth-btn').click();
    await page.waitForFunction(() => document.getElementById('auth-btn').textContent === 'Sign In');
    assert.equal(await page.locator('#rep-private').inputValue(), '');
    assert.equal(await page.locator('#report-form').isVisible(), false, 'Sign-out in a second tab exits the original report');
  } finally { await peer.close(); }
  await signIn(page, 'Student');
}

async function notificationBatches(student, finder) {
  // A desk claimant is also authorized to see reviewer cards for the same claims.
  await student.context().clearCookies();
  await signIn(student, 'Security Desk');
  const photo = await sharp({ create: { width: 160, height: 120, channels: 3, background: '#52716f' } }).png().toBuffer();
  const create = async (page, type) => {
    const response = await page.request.post(`${baseURL}/api/items`, {
      multipart: { type, title: `Inbox ${type} item`, photo: { name: 'inbox.png', mimeType: 'image/png', buffer: photo } },
    });
    assert.equal(response.status(), 201);
    return (await response.json()).item.id;
  };
  const itemId = await create(finder, 'FOUND');
  const lostItemId = await create(student, 'LOST');
  for (let i = 0; i < 21; i++) {
    const claim = await student.request.post(`${baseURL}/api/claims`, { data: { itemId, lostItemId, proofText: 'Disposable inbox fixture' } });
    assert.equal(claim.status(), 201);
    const { claimId } = await claim.json();
    assert.equal((await finder.request.patch(`${baseURL}/api/claims/${claimId}/review`, { data: { decision: 'REJECTED' } })).status(), 200);
  }
  let renderedIds;
  const url = '**/api/auth/notifications/read';
  await finder.route(url, async (route) => {
    renderedIds = await finder.locator('#notif-list [data-notice-id]').filter({ hasText: /unread/i }).evaluateAll((rows) => rows.map((el) => el.dataset.noticeId));
    await route.continue();
  });
  try {
    const first = new Set();
    for (const batch of [1, 2]) {
      const ack = finder.waitForResponse((r) => r.url().endsWith('/api/auth/notifications/read'));
      await finder.getByRole('button', { name: 'Notifications' }).click();
      const response = await ack;
      assert.equal(response.status(), 200);
      const { ids } = response.request().postDataJSON();
      assert.deepEqual(ids.sort(), renderedIds.sort(), 'Acknowledge exactly the rendered unread rows');
      if (batch === 1) {
        assert.equal(ids.length, 20);
        ids.forEach((id) => first.add(id));
      } else assert.ok(ids.length && ids.every((id) => !first.has(id)), 'Next opening exposes older unread rows');
      const remaining = (await response.json()).unreadNotifications;
      await finder.waitForFunction((count) => document.getElementById('notif-dot').classList.contains('hidden') === !count, remaining);
      assert.equal(remaining > 0, batch === 1);
      await finder.keyboard.press('Escape');
    }
  } finally { await finder.unroute(url); }

  // Hold the real acknowledgment after commit, then change the cookie before delivery.
  const claim = await student.request.post(`${baseURL}/api/claims`, { data: { itemId, lostItemId, proofText: 'Disposable inbox fixture' } });
  assert.equal(claim.status(), 201);
  let committed, release;
  const hold = new Promise((resolve) => { release = resolve; });
  const marked = new Promise((resolve) => { committed = resolve; });
  await finder.route(url, async (route) => {
    const response = await route.fetch();
    committed(await response.json());
    await hold;
    await route.fulfill({ response });
  });
  const opening = finder.evaluate(() => openNotifications());
  try {
    assert.equal((await marked).unreadNotifications, 0);
    assert.equal((await finder.request.post(`${baseURL}/api/auth/login`, { data: { email: 'desk@diu.edu.bd', password: 'demo1234' } })).status(), 200);
    await finder.evaluate(() => loadSession());
    assert.equal(await finder.locator('#notif-modal').isVisible(), false);
    assert.equal(await finder.locator('#notif-list').textContent(), '');
    release();
    await opening;
    assert.equal(await finder.locator('#notif-dot').isVisible(), true, 'A previous account cannot clear this account\'s unread dot');
  } finally { release(); await finder.unroute(url); }

  await student.getByRole('button', { name: 'Notifications' }).click();
  await student.locator(`#notif-list button[data-item="${itemId}"]`).filter({ hasText: /history/i }).first().click();
  await student.locator(`#activity-content [data-case="${itemId}"]`).first().waitFor();
  const group = student.locator('#activity-content :focus');
  assert.equal(await group.locator('[data-claim-id]').count(), 21, 'An item-only rejection notice groups all matching past claims, not the new pending one');
  assert.doesNotMatch(await group.innerText(), /Waiting for finder|Claimed by/i, 'Neither pending nor reviewer copies belong in this claimant history');
  await group.getByRole('button', { name: /all activity/i }).click();
  await student.getByText(/Waiting for finder or desk review/).first().waitFor();
  await student.route('**/api/auth/notifications', (route) => route.fulfill({ json: { notifications: [
    { id: 'legacy-pickup', read: true, itemId, title: 'Pickup update', message: '', createdAt: Date.now() },
  ] } }), { times: 1 });
  await student.getByRole('button', { name: 'Notifications' }).click();
  await student.locator('[data-notice-id="legacy-pickup"] button').click();
  await student.locator(`#activity-content [data-case="${itemId}"]`).first().waitFor();
  assert.equal(await group.locator('[data-claim-id]').count(), 22, 'A normalized historical title does not invent a status or single out a pending claim');
}

async function unconfirmedSubmit(page) {
  await view(page, 'report');
  const title = `Delivery check ${Date.now()}`;
  await page.locator('#rep-title').fill(title);
  await page.locator('#rep-private').fill('Keep this draft');
  const messages = [];
  for (const disconnected of [false, true]) {
    await page.route('**/api/items', async (route) => {
      if (!disconnected) return route.fulfill({ status: 503, json: { error: 'Service unavailable.' } });
      await route.fetch(); // Commit the real POST, then lose its response.
      await route.abort();
    }, { times: 1 });
    await page.locator('#rep-submit-btn').click();
    await page.locator('#report-form:not([aria-busy]) #report-error:not(:empty)').waitFor();
    messages.push(await page.locator('#report-error').innerText());
    assert.equal(await page.locator('#rep-private').inputValue(), 'Keep this draft');
  }
  const { myReports } = await (await page.request.get(`${baseURL}/api/claims/my-activity`)).json();
  assert.equal(myReports.filter((r) => r.title === title).length, 1);
  for (const message of messages) {
    assert.match(message, /confirm.*My Activity.*(?:retry|try again)/i);
    assert.doesNotMatch(message, /not (?:been )?saved/i);
  }
}

async function pendingDetails(page) {
  const dialogs = [];
  for (const action of ['Escape', 'Notifications']) {
    await page.goto(`${baseURL}/`);
    await ready(page);
    const url = `${baseURL}/api/items${action === 'Escape' ? '/CF-1041' : '?type=LOST'}`;
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route(url, async (route) => {
      await held;
      if (action === 'Escape') return route.continue();
      return route.fulfill({ status: 503, json: { error: 'Late item lookup' } });
    }, { times: 1 });
    const requested = page.waitForRequest(url);
    const opening = page.evaluate(() => openModal('CF-1041'));
    try {
      await requested;
      if (action === 'Escape') await page.keyboard.press('Escape');
      else await page.getByRole('button', { name: 'Notifications' }).click();
    } finally { release(); await opening; }
    dialogs.push(await page.locator('dialog[open]').evaluateAll((els) => els.map((el) => el.id)));
  }
  await page.keyboard.press('Escape');
  assert.deepEqual(dialogs, [[], ['notif-modal']], 'Neither a late detail nor a late lookup error may take focus');
}

async function publicComparison(student, finder, size) {
  const data = { zone: 'AB4', category: 'Accessories', privateVerificationDetail: 'Comparison private note - never a public fact' };
  const description = 'A cloth-bound sketchbook with a stitched spine. The cover has a faded print and a little pocket for loose sheets. The last page has the words <em>studio notes</em> & a drawing.';
  const photo = await sharp({ create: { width: 160, height: 120, channels: 3, background: '#52716f' } }).png().toBuffer();
  const create = async (page, type, fields) => {
    const response = await page.request.post(`${baseURL}/api/items`, { multipart: { ...data, type, ...fields, photo: { name: 'folio.png', mimeType: 'image/png', buffer: photo } } });
    assert.equal(response.status(), 201);
    return (await response.json()).item;
  };
  const lost = await create(student, 'LOST', { title: 'Cloth-bound sketchbook', description, locationDetail: 'Window seat', sensitive: 'true' });
  const found = await create(finder, 'FOUND', { title: 'Sketchbook with a stitched spine', description: 'Cloth cover with a pocket at the back.', locationDetail: 'Reading desk', occurredAt: '2026-11-20T18:15:00Z' });
  await view(finder, 'feed');
  const gallery = finder.locator('#feed-grid article');
  const first = gallery.nth(0), second = gallery.nth(1);
  await first.locator(`img[src="${found.publicImageUrl}"]`).evaluate((img) => img.decode());
  const a = await first.boundingBox(), b = await second.boundingBox();
  if (size.width < 768) {
    assert.ok(b.y >= a.y + a.height && Math.abs(a.x - b.x) < 2, 'One card per row on mobile');
    const image = await first.locator('img').boundingBox();
    assert.ok(image.y + image.height <= size.height, 'The first public photo fits below the mobile header and filters');
  } else {
    const c = await gallery.nth(2).boundingBox(), next = await gallery.nth(3).boundingBox();
    assert.ok(Math.abs(a.y - b.y) < 2 && Math.abs(a.y - c.y) < 2 && b.x > a.x + a.width && c.x > b.x + b.width && next.y > a.y, 'Three cards per desktop row');
  }
  await shot(finder, 'photo-board');
  await view(finder, 'matches');
  const { matches } = await (await finder.request.get(`${baseURL}/api/items/matches`)).json();
  const pair = matches.find((m) => m.lostReport.id === lost.id && m.foundCandidate.id === found.id);
  assert.ok(pair && pair.evidence.shared.length && pair.evidence.different.length && pair.evidence.missing.length);
  const card = finder.locator(`[data-match-id="${pair.id}"]`);
  await card.waitFor();
  const expected = {
    Title: [lost.title, found.title, /wording differs/i],
    Description: [description, found.description, /wording differs/i],
    Category: ['Accessories', 'Accessories', /shared/i],
    'Campus zone': ['AB4', 'AB4', /shared/i],
    'Specific location': ['Window seat', 'Reading desk', /different/i],
    'Occurrence time': ['Not provided', '21 Nov 2026, 00:15', /missing/i],
  };
  const table = await checkEvidence(card, pair.evidence.method, ['Lost report', 'Found report'], expected);
  assert.match(await table.innerText(), /Asia\/Dhaka/);
  assert.deepEqual(await table.locator('img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src'))), [lost.publicImageUrl, found.publicImageUrl]);
  assert.match(await table.innerText(), /masked/i);
  await shot(finder, 'paired-reports', card.locator('summary'));
  assert.match(await card.locator('details').innerText(), /wording.*contradict/i, 'Different report text is not proof that the accounts contradict');
  assert.match(await finder.locator('#ai-engine-badge').innerText(), /^AI: .*configur/i, 'The badge identifies configuration, not the method used for this pair');
  assert.equal(await card.locator('em').count(), 0, 'Reported markup is shown as literal text');
  assert.ok(!(await card.textContent()).includes(data.privateVerificationDetail));
  await card.getByRole('button', { name: /view lost report/i }).click();
  await finder.locator('#detail-modal.open').waitFor();
  assert.equal(await finder.locator('#modal-item-id').innerText(), `#${lost.id}`);
  assert.equal(await finder.locator('#modal-custody-badge').isVisible(), false);
  await finder.keyboard.press('Escape');

  await view(finder, 'report');
  await finder.locator('#rep-type-found').click();
  await finder.locator('#rep-photo').setInputFiles({ name: 'unpublished.png', mimeType: 'image/png', buffer: photo });
  await finder.locator('#rep-private').fill(data.privateVerificationDetail);
  await finder.locator('#rep-title').fill(found.title);
  await finder.locator('#rep-category').selectOption(data.category);
  await finder.locator('#rep-zone').selectOption(data.zone);
  await finder.locator('#rep-location-detail').fill(found.locationDetail);
  await finder.locator('#rep-occurred-at').fill('2026-11-21T00:15');
  const scan = finder.waitForResponse((r) => r.url().endsWith('/api/items/preview-matches') && r.request().postDataJSON().description === found.description);
  await finder.locator('#rep-desc').fill(found.description);
  const scanned = await scan;
  assert.doesNotMatch(scanned.request().postData(), /private|unpublished|photo/i);
  const candidate = (await scanned.json()).candidates.find((c) => c.id === lost.id);
  assert.equal(candidate.publicImageUrl, lost.publicImageUrl, 'Preview uses the published, versioned derivative');
  assert.doesNotMatch(JSON.stringify(candidate), /privateVerificationDetail|privateImageUrl|data:image|original-photo/i);
  const preview = finder.locator('.preview-card').filter({ has: finder.locator(`button[onclick*="${lost.id}"]`) });
  await preview.waitFor();
  const draftTable = await checkEvidence(preview, candidate.evidence.method, ['Lost report', 'Found draft'], expected);
  assert.deepEqual(await draftTable.locator('img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('src'))), [lost.publicImageUrl], 'Only the published side has an image');
  assert.equal(await draftTable.locator('em').count(), 0);
  await shot(finder, 'paired-draft', preview.locator('summary'));
}

(async () => {
  const browser = await firefox.launch({ headless: true });
  const failures = [];
  try {
    for (const size of sizes) {
      const a = await browser.newContext({ viewport: size });
      const b = await browser.newContext({ viewport: size });
      for (const context of [a, b]) {
        await context.route(/^https:\/\/fonts\./, (route) => route.fulfill({ contentType: 'text/css', body: '' }));
      }
      const student = await a.newPage();
      const finder = await b.newPage();
      const errors = [];
      for (const page of [student, finder]) {
        page.on('dialog', (dialog) => dialog.accept());
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      }
      try {
        if (size === sizes[0]) {
          await signIn(student, 'Student');
          await student.reload();
          await ready(student);
          for (const viewport of sizes) {
            await student.setViewportSize(viewport);
            await view(student, 'feed');
            await shot(student, 'noticeboard');
            await view(student, 'matches');
            await student.locator('[data-match-id]').first().waitFor();
            await shot(student, 'compare');
          }
          await student.setViewportSize(size);
          await a.clearCookies();
        }
        try { await demoGate(student); } catch (error) { failures.push(`${size.width} demo gate: ${error.message}`); }
        try { await guestClaim(student, size); console.log(`PASS Firefox ${size.width}: guest claim continuation`); }
        catch (error) { failures.push(`${size.width} guest claim: ${error.message}`); }
        await a.clearCookies();
        await signIn(student, 'Student');
        await signIn(finder, 'Finder');
        for (const [name, scenario] of [['listing and report keyboard controls', cardKeys], ['full workflow', flow], ['rejection and personal dismissal', rejectedAndDismissed], ['time-limited report editing', editReport], ['preview and modal shortcuts', previewStates], ['public comparison and finder counterpart', publicComparison], ['cancel intent and cross-tab sign-out', cancelAndSwitch], ...(size.width === 1440 ? [['unconfirmed report submission', unconfirmedSubmit], ['pending detail cancellation', pendingDetails], ['unread inbox batches', notificationBatches]] : [])]) {
          try { await scenario(student, finder, size); console.log(`PASS Firefox ${size.width}x${size.height}: ${name}`); }
          catch (error) {
            const site = error.stack?.split('\n').find((line) => line.includes('browser-flow.cjs:'));
            failures.push(`${size.width} ${name}: ${error.message}${site ? `\n${site.trim()}` : ''}`);
            for (const page of [student, finder]) { await page.goto(`${baseURL}/`); await ready(page); }
          }
        }
        assert.deepEqual(errors, [], 'No browser console errors or unhandled JavaScript errors');
        if (process.env.CAMPUSFIND_BROWSER_AI === 'local') {
          const snapshot = await student.request.get(`${baseURL}/__test__/snapshot`);
          assert.equal(snapshot.status(), 200);
          const { reports, embeddedReports, dimensions, finite, nonZero } = await snapshot.json();
          assert.ok(reports > 0);
          assert.equal(embeddedReports, reports, 'Every seeded and newly published report has a stored vector');
          assert.deepEqual(dimensions, [384]);
          assert.ok(finite && nonZero);
          console.log(`ONNX stored vectors: ${embeddedReports}/${reports}, ${dimensions[0]} dimensions, finite and nonzero`);
        }
      } finally { await a.close(); await b.close(); }
    }
  } finally { await browser.close(); }
  assert.deepEqual(failures, []);
})().catch((error) => { console.error(error); process.exitCode = 1; });

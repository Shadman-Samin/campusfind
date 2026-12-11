const assert = require('node:assert/strict');
const path = require('node:path');
const AxeBuilder = require('@axe-core/playwright').default;

async function ready(page) {
  await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') === 'false');
}

async function navigate(page, hash) {
  await page.evaluate(async hash => {
    if (location.hash === '#' + hash) await (await import('/js/app.js')).render();
    else location.hash = hash;
  }, hash);
  await page.waitForFunction(hash => location.hash === '#' + hash && document.querySelector('#screen')?.getAttribute('aria-busy') === 'false', hash);
  await page.waitForLoadState('networkidle');
}

module.exports = async function polish(browser, base, shots, engine) {
  const result = { screens: [], accessibility: [], responsive: [], states: [], errors: [] };
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => result.errors.push(error.message));
  const request = async (url, data) => {
    const response = await context.request.fetch(base + url, data === undefined ? {} : { method: 'POST', data });
    assert.ok(response.ok(), `${url}: ${response.status()} ${await response.text()}`);
    return response.json();
  };
  try {
    await request('/api/auth/login', { email: 'student@diu.edu.bd', password: 'demo1234' });
    await page.goto(base + '/#reports'); await ready(page);
    const initialCount = await page.locator('#feed-results .report-card').count();
    await page.locator('[data-action=more]').click();
    await page.waitForFunction(count => document.querySelectorAll('#feed-results .report-card').length > count, initialCount);
    const expandedCount = await page.locator('#feed-results .report-card').count();
    const report = page.locator('#feed-results .report-card h3 a').last();
    await report.scrollIntoViewIfNeeded();
    const previousScroll = await page.evaluate(() => scrollY);
    await report.click(); await ready(page);
    await page.goBack(); await ready(page);
    await page.waitForFunction(count => document.querySelectorAll('#feed-results .report-card').length === count, expandedCount);
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - previousScroll) < 120, 'Back restores the loaded feed and scroll');

    await page.locator('[data-action=filters]').click();
    const filter = { q: 'backpack', category: 'Backpack', zone: 'Farmgate Metro Station', colour: 'grey', since: '2020-01-01', sort: 'oldest' };
    for (const [key, value] of Object.entries(filter)) {
      const field = page.locator(`#feed-form [name=${key}]`);
      if (['category', 'zone', 'sort'].includes(key)) await field.selectOption(value);
      else await field.fill(value);
    }
    await page.locator('[data-action=feed-type][data-id=LOST]').click();
    await page.waitForLoadState('networkidle');
    await page.locator('#feed-form button:not([type])').click();
    await page.waitForLoadState('networkidle');
    const savedResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/watchlists/searches' && r.request().method() === 'POST');
    await page.locator('[data-action=save-search]').click();
    const saved = await (await savedResponse).json();
    const savedQuery = JSON.parse(saved.search.queryJson);
    assert.equal(savedQuery.colour, filter.colour);
    assert.equal(savedQuery.since, filter.since);
    await page.locator('#feed-results h3 a').first().click(); await ready(page);
    await page.goBack(); await ready(page); await page.waitForLoadState('networkidle');
    for (const [key, value] of Object.entries(filter)) assert.equal(await page.locator(`#feed-form [name=${key}]`).inputValue(), value, `${key} survives opening a report`);
    assert.equal(await page.locator('#feed-form [name=type]').inputValue(), 'LOST');
    await navigate(page, 'saved');
    await page.locator(`[data-action=apply-search][data-id="${saved.search.id}"]`).click(); await ready(page);
    await page.waitForLoadState('networkidle');
    for (const key of ['colour', 'since']) assert.equal(await page.locator(`#feed-form [name=${key}]`).inputValue(), filter[key], `${key} survives applying a saved search`);
    assert.ok((await context.request.delete(base + '/api/watchlists/searches/' + saved.search.id)).ok());
    result.states.push({ screen: 'reports', engine, restoredFilters: true, savedColourSince: true, restoredMoreAndScroll: true });

    const { matches } = await request('/api/items/matches');
    await navigate(page, 'matches');
    const claimButton = page.locator('.lead-card [data-action=claim]').first();
    const matchId = await claimButton.locator('xpath=ancestor::article[contains(@class,"lead-card")]').getAttribute('data-match-id');
    const pair = matches.find(match => match.id === matchId);
    await claimButton.click();
    await page.locator('#claim-form').waitFor();
    assert.equal(await page.locator('#claim-form [name=lostItemId]').inputValue(), pair.lostReport.id, 'A claim selects the lost report from its match');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(':focus').getAttribute('data-action'), 'claim', 'Closing a claim restores keyboard focus to its opener');
    const card = page.locator(`.lead-card[data-match-id="${matchId}"]`);
    await card.locator('[data-action=dismiss]').click();
    await card.waitFor({ state: 'detached' });
    await page.locator('#toast button').click();
    await card.waitFor();
    assert.ok((await request('/api/items/matches')).matches.some(match => match.id === matchId), 'Undo restores the stored personal lead');

    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/api/items/matches/rescore', async route => { await held; await route.continue(); });
    const check = page.locator('[data-action=rescore]');
    await check.click();
    await page.waitForFunction(() => document.querySelector('[data-action=rescore]')?.getAttribute('aria-busy') === 'true');
    assert.equal(await check.isDisabled(), true, 'Checking has visible busy state and prevents repeat requests');
    release(); await page.waitForLoadState('networkidle');
    await page.unroute('**/api/items/matches/rescore');
    await ready(page);
    await page.waitForFunction(() => !document.querySelector('[data-action=rescore]')?.disabled);
    assert.equal(await page.locator('.match-translate').count(), 0, 'Unavailable translation controls are absent');
    result.states.push({ screen: 'matches', engine, claimPairPreserved: true, dismissalUndo: true, busyState: true });

    const foundId = pair.foundCandidate.id;
    await navigate(page, 'detail/' + foundId);
    assert.equal(await page.locator('#screen h1').count(), 1);
    assert.equal(await page.locator('.detail-facts h2').count(), 0, 'The item title appears once');
    assert.equal(await page.locator('.bottom-nav [data-nav=matches]').getAttribute('aria-current'), 'location', 'Details retain their parent destination');
    const watching = page.locator('[data-action=watch]');
    const wasWatching = await watching.getAttribute('aria-pressed') === 'true';
    const watchResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/watchlists/items/' + foundId && r.request().method() === (wasWatching ? 'DELETE' : 'POST'));
    await watching.click();
    const watched = await watchResponse;
    assert.ok(watched.ok(), `Watching: ${watched.status()} ${await watched.text()}`);
    await page.waitForFunction(expected => document.querySelector('[data-action=watch]')?.getAttribute('aria-pressed') === expected, String(!wasWatching));
    assert.equal(await watching.getAttribute('aria-pressed'), String(!wasWatching));
    if (wasWatching) {
      await page.waitForFunction(() => !document.querySelector('[data-action=watch]')?.disabled);
      await watching.click();
      await page.waitForFunction(() => document.querySelector('[data-action=watch]')?.getAttribute('aria-pressed') === 'true');
    }
    assert.equal(await watching.getAttribute('aria-pressed'), 'true');
    await page.reload(); await ready(page);
    assert.equal(await page.locator('[data-action=watch]').getAttribute('aria-pressed'), 'true', 'Watching survives refresh');

    await navigate(page, 'profile');
    assert.ok(await page.locator('#screen a[href="#recovery"]').count(), 'Me offers a direct My Recovery shortcut');
    await navigate(page, 'recovery');
    assert.ok(await page.locator('.recovery-progress').count());
    assert.equal(await page.locator('.recovery-progress[open]').count(), 0, 'Recovery timelines start collapsed');
    await page.locator('.recovery-progress summary').first().click();
    assert.equal(await page.locator('.recovery-progress').first().getAttribute('open'), '');

    for (const language of ['en', 'bn']) for (const theme of ['light', 'dark']) {
      await page.evaluate(({ language, theme }) => {
        localStorage.setItem('campusfind-language', language);
        localStorage.setItem('campusfind-network-theme', theme);
      }, { language, theme });
      await page.reload(); await ready(page);
      for (const hash of ['reports', 'matches', 'recovery', 'profile', 'inbox']) {
        await navigate(page, hash);
        assert.doesNotMatch(await page.locator('#screen').innerText(), /undefined|NaN|\[object Object\]/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${hash} ${language} ${theme} fits a phone`);
        const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        const violations = scan.violations.filter(v => ['serious', 'critical'].includes(v.impact))
          .map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) }));
        result.accessibility.push({ name: hash, engine, language, theme, violations });
        assert.deepEqual(violations, [], `${hash} ${language} ${theme} accessibility`);
        const file = `polish-${engine.toLowerCase()}-${hash}-${language}-${theme}.png`;
        await page.screenshot({ path: path.join(shots, file), animations: 'disabled', mask: [page.locator('[data-private],.pickup-code,.segmented-code')] });
        result.screens.push({ name: hash, engine, width: 390, theme, language, file });
      }
    }
    const newcomer = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      const registered = await newcomer.request.post(base + '/api/auth/register', { data: { name: 'Polish Claimant', email: `polish-${engine.toLowerCase()}-${Date.now()}@example.test`, password: 'polish-claim-password' } });
      assert.equal(registered.status(), 201);
      const claimPage = await newcomer.newPage();
      claimPage.on('pageerror', error => result.errors.push(error.message));
      await claimPage.goto(base + '/#detail/' + foundId); await ready(claimPage);
      await claimPage.locator('[data-action=claim]').click();
      await claimPage.locator('#modal a[href^="#report-claim/"]').click(); await ready(claimPage);
      assert.equal(await claimPage.locator('#report-form [name=type]').inputValue(), 'LOST');
      const form = claimPage.locator('#report-form');
      await form.locator('[name=title]').fill('Grey canvas backpack for claim continuity');
      await form.locator('[name=description]').fill('Grey canvas with a public daffodil patch and a front zip pocket.');
      await form.locator('[data-action=wizard-next]').click();
      await form.locator('[name=occurredAt]').fill('2026-11-29T10:30');
      await form.locator('[data-action=wizard-next]').click();
      await form.locator('[data-action=wizard-next]').click();
      await form.locator('[name=privateVerificationDetail]').fill('Private folded copper star for the continuation check');
      assert.doesNotMatch(await claimPage.evaluate(() => JSON.stringify(sessionStorage)), /Private folded copper star/);
      const published = claimPage.waitForResponse(r => new URL(r.url()).pathname === '/api/items' && r.request().method() === 'POST');
      await form.locator('#publish-report').click();
      const created = await (await published).json();
      await claimPage.locator('#claim-form').waitFor();
      assert.equal(new URL(claimPage.url()).hash, '#detail/' + foundId);
      assert.equal(await claimPage.locator('#claim-form [name=itemId]').inputValue(), foundId);
      assert.equal(await claimPage.locator('#claim-form [name=lostItemId]').inputValue(), created.item.id, 'Publishing the missing lost report resumes the original claim with the new report selected');
      await claimPage.keyboard.press('Escape');
      await navigate(claimPage, 'profile'); await navigate(claimPage, 'detail/' + foundId);
      assert.equal(await claimPage.locator('#modal').isVisible(), false, 'A completed continuation does not reopen the claim on later visits');
      result.states.push({ screen: 'claim', engine, newReportContinuation: true, consumedOnce: true });
    } finally { await newcomer.close(); }
    assert.deepEqual(result.errors, []);
    console.log(`PASS ${engine}: browsing continuity, complete saved filters, selected claim, Undo, busy states, watching, recovery and 20 localized theme checks`);
    return result;
  } finally { await context.close(); }
};

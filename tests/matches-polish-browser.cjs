// Focused view checks reuse the disposable server owned by test:browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const AxeBuilder = require('@axe-core/playwright').default;

const isStrong = match => match.distinctive && match.band === 'Strong lead';
const same = (a, b) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());
const languagesDiffer = match => ['title', 'description'].some(key => {
  const a = match.lostReport[key], b = match.foundCandidate[key];
  return a && b && /[\u0980-\u09ff]/.test(a) !== /[\u0980-\u09ff]/.test(b);
});

async function ready(page) {
  await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') === 'false');
  await page.locator('.lead-card').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function ids(page) {
  return page.locator('.lead-card').evaluateAll(cards => cards.map(card => card.dataset.matchId));
}

async function checkRows(page, rows, phase) {
  const expected = phase >= 3 ? [...rows].sort((a, b) => Number(isStrong(b)) - Number(isStrong(a))) : rows;
  assert.deepEqual(await ids(page), expected.map(row => row.id), 'The view preserves order within each strength group');
  const locale = await page.evaluate(() => document.documentElement.lang);
  for (const match of expected) {
    const card = page.locator(`.lead-card[data-match-id="${match.id}"]`);
    if (phase >= 1) {
      const { lostReport: lost, foundCandidate: found } = match;
      const close = Boolean(lost.occurredAt && found.occurredAt && Math.abs(lost.occurredAt - found.occurredAt) < 172800000);
      const count = Number(same(lost.category, found.category)) + Number(same(lost.zone, found.zone)) + Number(close) + Number(Boolean(match.distinctive));
      assert.equal(await card.locator('.match-signals .chip').count(), count, 'Only true matching signals become chips');
      assert.ok(await card.locator('details p').count() >= (match.plainReasons || []).length, 'Long ranking explanations remain available');
    }
    if (phase >= 2) {
      const meter = card.locator('.strength-meter');
      assert.equal(await meter.getAttribute('data-strength'), isStrong(match) ? 'strong' : 'possible');
      assert.equal(await meter.locator('span').count(), 3, 'Strength has exactly three segments');
      assert.equal(await meter.locator('[data-filled=true]').count(), isStrong(match) ? 3 : 2);
      assert.ok(await meter.getAttribute('aria-label'), 'Strength is announced without relying on color');
      const title = await page.evaluate(async strong => { const { strings } = await import('/js/strings.js'); return strong ? strings.strong : strings.possible; }, Boolean(isStrong(match)));
      assert.equal(await card.locator(':scope > .section-head h2').innerText(), title, `Strength title uses ${locale}`);
    }
    if (phase >= 4 && await card.locator('.match-differences').count()) {
      assert.ok((await card.locator('.match-differences').innerText()).trim().length > 0);
    }
    if (phase >= 5) {
      const valid = [match.lostReport.occurredAt, match.foundCandidate.occurredAt].every(time => typeof time === 'number' && time > 0 && Number.isFinite(new Date(time).getTime()));
      assert.equal(await card.locator('.match-time-gap').count(), Number(valid), 'A time gap requires two valid incident timestamps');
      assert.equal(await card.locator('.report-card time').count(), 2, 'Original timestamps remain on both reports');
    }
    if (phase >= 6) {
      const connector = card.locator('.connection-badge');
      assert.equal(await connector.count(), 1);
      const geometry = await card.locator('.compare-grid').evaluate(grid => {
        const [a, b] = [...grid.children].filter(node => node.tagName === 'DIV').map(node => node.getBoundingClientRect());
        const badge = grid.querySelector('.connection-badge').getBoundingClientRect();
        return { width: badge.width, height: badge.height, centered: innerWidth < 768 ? Math.abs((badge.top + badge.height / 2) - (a.bottom + b.top) / 2) : Math.abs((badge.left + badge.width / 2) - (a.right + b.left) / 2) };
      });
      assert.ok(geometry.width >= 28 && geometry.width <= 36 && geometry.height === geometry.width, 'Connector is a small circular badge');
      assert.ok(geometry.centered < 2, 'Connector stays centered between report panels');
    }
    if (phase >= 10) {
      const images = await card.locator('.report-art').evaluateAll(elements => elements.map(element => {
        const box = element.getBoundingClientRect(), image = element.querySelector('img');
        return { ratio: box.width / box.height, fit: image && getComputedStyle(image).objectFit };
      }));
      assert.ok(images.every(image => Math.abs(image.ratio - 1.6) < .02), 'Match images use a 16:10 frame');
      assert.ok(images.every(image => !image.fit || image.fit === 'cover'));
    }
    if (phase >= 11 && !match.foundCandidate.isOwn) {
      assert.equal(await card.locator('.claim-helper').count(), 1);
      const claim = await card.locator('[data-action=claim]').boundingBox();
      const dismiss = await card.locator('[data-action=dismiss]').boundingBox();
      assert.ok(claim.height >= 40 && dismiss.height === claim.height, 'Claim and Not mine have equal accessible tap heights');
      assert.ok(await card.locator('[data-action=dismiss]').evaluate(element => element.classList.contains('ghost') || element.classList.contains('outline')));
    }
  }
  if (phase >= 3) {
    let fetches = 0;
    const countFetch = request => { if (new URL(request.url()).pathname === '/api/items/matches') fetches++; };
    page.on('request', countFetch);
    for (const filter of ['strong', 'possible', 'all']) {
      const button = page.locator(`.match-filters [data-id=${filter}]`);
      await button.click();
      const filtered = filter === 'all' ? expected : expected.filter(row => Boolean(isStrong(row)) === (filter === 'strong'));
      assert.deepEqual(await ids(page), filtered.map(row => row.id));
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      const count = new Intl.NumberFormat(locale === 'bn' ? 'bn-BD' : 'en-GB').format(filtered.length);
      assert.equal((await button.innerText()).match(/\(([^)]+)\)/)?.[1], count, 'Each filter announces its localized result count');
      assert.ok((await button.boundingBox()).height >= 40, 'Filter tap target is at least 40px');
    }
    page.off('request', countFetch);
    assert.equal(fetches, 0, 'Filtering does not refetch or rerank matches');
  }
  if (phase >= 7) {
    assert.equal(await page.locator('.matches-demo-banner').count(), 1, 'Demo data is identified once per page');
    const repeatedDemoLabels = await page.locator('.lead-card .report-card').evaluateAll(async cards => {
      const { strings } = await import('/js/strings.js');
      return cards.some(card => card.textContent.includes(strings.copyDemoData));
    });
    assert.equal(repeatedDemoLabels, false);
  }
  if (phase >= 8) {
    const overlays = page.locator('.privacy-overlay');
    const privatePhotos = rows.flatMap(match => [match.lostReport, match.foundCandidate]).filter(report => report.sensitive && report.publicImageUrl);
    assert.equal(await overlays.count(), privatePhotos.length, 'Every protected public photo carries exactly one privacy overlay');
    for (let i = 0; i < await overlays.count(); i++) {
      assert.ok((await overlays.nth(i).innerText()).trim());
      assert.equal(await overlays.nth(i).locator('svg').count(), 1);
    }
  }
  if (phase >= 9) {
    assert.equal(await page.locator('.match-translate').count(), rows.filter(languagesDiffer).length * 2, 'Both reports offer Translate only when nonempty text languages differ');
    for (const link of await page.locator('.match-translate').all()) {
      assert.equal(await link.getAttribute('aria-disabled'), 'true');
      assert.ok(await link.getAttribute('title'), 'Unavailable translation explains Coming soon');
      assert.ok((await link.boundingBox()).height >= 40);
    }
  }
  if (phase >= 12) {
    const time = page.locator('#matches-last-checked time');
    assert.equal(await time.count(), 1);
    assert.ok(Number.isFinite(Date.parse(await time.getAttribute('datetime'))), 'Last checked stores the actual successful fetch timestamp');
  }
  if (phase >= 6) {
    const purple = await page.locator('#screen').evaluate(screen => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const colors = ['--match', '--match-bg'].map(token => {
        probe.style.color = `var(${token})`;
        return getComputedStyle(probe).color;
      });
      probe.remove();
      const failures = [];
      for (const element of screen.querySelectorAll('*')) {
        if (!element.getClientRects().length) continue;
        for (const pseudo of [null, '::before', '::after']) {
          const css = getComputedStyle(element, pseudo);
          if (css.display === 'none' || css.visibility === 'hidden' || (pseudo && ['none', 'normal'].includes(css.content))) continue;
          const properties = ['color', 'backgroundColor'];
          for (const edge of ['Top', 'Right', 'Bottom', 'Left']) {
            if (parseFloat(css[`border${edge}Width`]) > 0 && css[`border${edge}Style`] !== 'none') properties.push(`border${edge}Color`);
          }
          for (const property of properties) {
            if (colors.includes(css[property])) failures.push({ element: element.className.baseVal ?? element.className, pseudo, property });
          }
        }
      }
      return failures;
    });
    assert.deepEqual(purple, [], 'Matches does not render the purple match tokens');
  }
}

async function fixtureChecks(page, base, original, phase) {
  const timestamp = Date.UTC(2026, 10, 29, 8);
  const sample = original[0];
  const fixture = (id, strong, gap) => ({ ...structuredClone(sample), id,
    distinctive: strong, band: strong ? 'Strong lead' : 'Possible match', plainReasons: [],
    lostReport: { ...sample.lostReport, title: 'Public backpack', description: 'A public report', category: 'Backpack', zone: 'AB4', occurredAt: timestamp },
    foundCandidate: { ...sample.foundCandidate, title: 'Public backpack', description: 'A public report', category: 'Backpack', zone: 'AB4', occurredAt: timestamp + gap },
    evidence: { fields: [], different: [], shared: [], missing: [] }
  });
  let rows = [fixture('possible-a', false, 1500000), fixture('strong-a', true, 172800000), fixture('possible-b', false, -600000), fixture('strong-b', true, 10000)];
  if (phase >= 4) {
    rows[0].foundCandidate.zone = 'Cafeteria';
    rows[0].evidence.fields = [{ key: 'zone', state: 'different', lost: 'AB4', found: 'Cafeteria' }];
    rows[0].evidence.different = ['Place: lost "AB4"; found "Cafeteria"'];
    rows[1].lostReport.category = '';
    rows[1].foundCandidate.category = '';
  }
  if (phase >= 5) {
    rows.push(fixture('missing-time', false, 0), fixture('invalid-time', false, 0), fixture('one-day', false, 86400000));
    rows[4].lostReport.occurredAt = null;
    rows[4].foundCandidate.occurredAt = null;
    rows[5].lostReport.occurredAt = 'not-a-date';
  }
  if (phase >= 9) {
    rows[0].lostReport.title = 'হারানো ব্যাগ';
    rows[0].lostReport.description = 'ক্যাম্পাসে ব্যাগটি হারিয়েছে।';
    rows[0].foundCandidate.title = 'Found backpack';
    rows[0].foundCandidate.description = 'A backpack found on campus.';
    rows[5].lostReport.title = '';
  }
  await page.route('**/api/items/matches', route => route.fulfill({ json: { matches: rows } }));
  if (phase >= 12) await page.clock.install();
  await page.goto(`${base}/?matches-fixtures#matches`);
  await ready(page);
  await checkRows(page, rows, phase);
  if (phase >= 4) {
    const difference = page.locator('[data-match-id=possible-a] .match-differences');
    assert.match(await difference.innerText(), /AB4/);
    assert.match(await difference.innerText(), /Cafeteria/);
    assert.equal(await page.locator('[data-match-id=strong-a] .match-differences').count(), 0, 'Missing or identical structured values never invent differences');
  }
  if (phase >= 5) {
    assert.match(await page.locator('[data-match-id=possible-a] .match-time-gap').innerText(), /25.*after/i);
    assert.match(await page.locator('[data-match-id=strong-a] .match-time-gap').innerText(), /2.*days/i);
    assert.match(await page.locator('[data-match-id=possible-b] .match-time-gap').innerText(), /10.*before/i);
    assert.match(await page.locator('[data-match-id=strong-b] .match-time-gap').innerText(), /nearly the same/i);
    assert.match(await page.locator('[data-match-id=one-day] .match-time-gap').innerText(), /1 day\b/);
    await page.evaluate(() => localStorage.setItem('campusfind-language', 'bn'));
    await page.reload();
    await ready(page);
    await checkRows(page, rows, phase);
    assert.match(await page.locator('[data-match-id=possible-a] .match-time-gap').innerText(), /২৫/);
    assert.match(await page.locator('[data-match-id=strong-a] .match-time-gap').innerText(), /২/);
    assert.match(await page.locator('[data-match-id=possible-b] .match-time-gap').innerText(), /১০/);
    assert.match(await page.locator('[data-match-id=one-day] .match-time-gap').innerText(), /১/);
    await page.evaluate(() => localStorage.setItem('campusfind-language', 'en'));
    await page.reload();
    await ready(page);
  }
  if (phase >= 9) assert.ok(await page.locator('[data-match-id=possible-a] .match-translate').count(), 'Mixed Bengali/English reports offer the unavailable translation affordance');
  if (phase >= 12) {
    const previous = await page.locator('#matches-last-checked time').getAttribute('datetime');
    let fetches = 0;
    const countFetch = request => { if (new URL(request.url()).pathname === '/api/items/matches') fetches++; };
    page.on('request', countFetch);
    await page.clock.fastForward(120000);
    assert.match(await page.locator('#matches-last-checked').innerText(), /2\s*min/i, 'Last checked ages while the page stays open');
    assert.equal(await page.locator('#matches-last-checked time').getAttribute('datetime'), previous, 'The relative-time ticker retains the last successful fetch timestamp');
    page.off('request', countFetch);
    assert.equal(fetches, 0, 'Updating relative time does not refetch matches');
    await page.locator('[data-action=rescore]').click();
    await ready(page);
    await page.waitForFunction(previous => document.querySelector('#matches-last-checked time')?.getAttribute('datetime') !== previous, previous);
    assert.equal(await page.evaluate(() => Math.abs(Date.now() - Date.parse(document.querySelector('#matches-last-checked time').getAttribute('datetime'))) < 2000), true, 'Check for updates records the new successful fetch time');
  }
  if (phase >= 3) {
    rows = rows.filter(row => !isStrong(row));
    await page.reload();
    await ready(page);
    await page.locator('.match-filters [data-id=strong]').click();
    assert.equal(await page.locator('.lead-card').count(), 0);
    assert.ok(await page.locator('#match-results .empty').count(), 'A zero-result strength filter has an empty state');
  }
}

module.exports = async function matchesPolish(browser, base, shots, phase = 12, engine = 'Chromium') {
  const result = { screens: [], accessibility: [], responsive: [], states: [], errors: [] };
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  try {
    const login = await context.request.post(base + '/api/auth/login', { data: { email: 'student@diu.edu.bd', password: 'demo1234' } });
    assert.equal(login.status(), 200, 'The real demo student can sign in');
    const response = await context.request.get(base + '/api/items/matches');
    assert.ok(response.ok());
    const { matches } = await response.json();
    assert.ok(matches.length > 0, 'Disposable seeded data contains real matches');
    const page = await context.newPage();
    page.on('pageerror', error => result.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') result.errors.push(message.text()); });
    await page.goto(base);
    for (const language of ['en', 'bn']) for (const width of [1280, 375]) for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(({ language, theme }) => {
        localStorage.setItem('campusfind-language', language);
        localStorage.setItem('campusfind-network-theme', theme);
      }, { language, theme });
      await page.goto(`${base}/?matches-polish=${phase}-${language}-${width}-${theme}#matches`);
      await ready(page);
      assert.equal(await page.evaluate(() => document.documentElement.lang), language);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
      await checkRows(page, matches, phase);
      await page.evaluate(async () => {
        await Promise.all([...document.images].map(async image => { image.loading = 'eager'; try { await image.decode(); } catch {} }));
      });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${language} ${width}px ${theme} has no overflow`);
      const rendered = await page.locator('#screen').innerText();
      assert.doesNotMatch(rendered, /undefined|NaN|\[object Object\]|Invalid time value/);
      const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const violations = scan.violations.filter(violation => ['serious', 'critical'].includes(violation.impact));
      assert.deepEqual(violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.target) })), [], `${language} ${width}px ${theme} has no serious or critical accessibility violations`);
      const file = `matches-polish-${phase}-${engine.toLowerCase()}-${language}-${width}-${theme}.png`;
      await page.screenshot({ path: path.join(shots, file), fullPage: true, animations: 'disabled' });
      result.screens.push({ name: 'matches-polish', engine, language, width, theme, file });
      result.accessibility.push({ name: 'matches-polish', engine, language, width, theme, violations: [] });
      result.responsive.push({ language, width, theme, overflow: false });
    }
    await page.evaluate(() => localStorage.setItem('campusfind-language', 'en'));
    if (phase >= 3) await fixtureChecks(page, base, matches, phase);
    assert.deepEqual(result.errors, [], 'Matches emits no browser errors');
    result.states.push({ phase, checks: 'real seeded matches, localized themes, client filters, evidence and timestamp edge cases' });
    console.log(`PASS Matches phase ${phase}: ${result.screens.length} localized viewport/theme checks`);
    return result;
  } finally { await context.close(); }
};

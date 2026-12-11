// Runs inside the disposable test:browser lifecycle; only external tiles are stubbed.
const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function publicMap(browser, base, shots) {
  const result = { screens: [], accessibility: [], responsive: [], states: [], errors: [], warnings: [], external: [], resourceFailures: [] };
  const engine = browser.browserType().name();
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    if (url.hostname === 'tile.openstreetmap.org') return route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64') });
    result.external.push(url.href);
    return route.abort();
  });
  await context.route('**/vendor/leaflet/leaflet.js', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + '\n;const originalMap = L.map; L.map = function (...args) { return window.__publicMap = originalMap.apply(this, args); };' });
  });
  const page = await context.newPage();
  page.on('pageerror', error => result.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') result.errors.push(message.text());
    if (message.type() === 'warning') result.warnings.push(message.text());
  });
  page.on('requestfailed', request => result.resourceFailures.push({ url: request.url(), error: request.failure()?.errorText }));

  async function nearby(radius) {
    await page.locator('[data-map-radius]').selectOption(String(radius));
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === '/api/ui/nearby');
    await page.locator('[data-map-nearby]').click();
    const response = await pending;
    assert.equal(response.status(), 200);
    const body = await response.json();
    await page.waitForFunction(() => !document.querySelector('[data-map-nearby]').disabled);
    assert.equal(await page.locator('.venue-map-marker').count(), body.results.length, 'Map markers agree with the nearby response');
    return { body, query: new URL(response.url()).searchParams };
  }

  try {
    const directory = await context.request.get(base + '/api/ui/places');
    assert.ok(directory.ok());
    const { places } = await directory.json();
    assert.equal(places.length, 6, 'Every listed place is exercised');
    for (const width of [1280, 360]) {
      await page.goto('about:blank');
      await page.setViewportSize({ width, height: 1000 });
      for (const place of places) {
        const expectedZoom = place.id === 'diu' ? 17 : 18;
        const center = [place.lat ?? 23.8768, place.lng ?? 90.31998];
        const prefix = `CF-DEMO-MAP-${place.id.toUpperCase()}-`;
        const activity = await context.request.get(`${base}/api/ui/places/${place.id}/activity`);
        assert.ok(activity.ok());
        const { reports } = await activity.json();
        const origin = reports.find(report => report.id === prefix + 'CENTER');
        assert.ok(origin?.mapLocation, `${place.id} has an exact public center fixture`);
        assert.equal(origin.mapLocation.precision, 'exact');

        await page.goto(`${base}/?public-map=${engine}-${width}-${place.id}#explorer/${place.id}`);
        await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') === 'false' && document.querySelector('#venue-root')?.__venueExplorer && window.__publicMap);
        await page.waitForLoadState('networkidle');
        assert.equal(await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.getMetrics().mode), '2d');
        assert.equal(await page.evaluate(() => window.__publicMap.getZoom()), expectedZoom, `${place.id} opens close to the actual venue`);
        const loadedCenter = await page.evaluate(() => { const { lat, lng } = window.__publicMap.getCenter(); return [lat, lng]; });
        center.forEach((value, index) => assert.ok(Math.abs(loadedCenter[index] - value) < .00001, 'Initial view uses the venue center, not distant report bounds'));

        await page.locator('[data-venue-command="zoom-out"]').click();
        await page.waitForFunction(zoom => window.__publicMap.getZoom() === zoom, expectedZoom - 1);
        await page.locator('[data-venue-command="zoom-in"]').click();
        await page.waitForFunction(zoom => window.__publicMap.getZoom() === zoom, expectedZoom);
        const map = page.locator('.venue-map');
        await map.focus();
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(lng => Math.abs(window.__publicMap.getCenter().lng - lng) > .00001, center[1]);
        await page.locator('[data-venue-command="reset"]').click();
        await page.waitForFunction(({ center, zoom }) => {
          const current = window.__publicMap.getCenter();
          return window.__publicMap.getZoom() === zoom && Math.abs(current.lat - center[0]) < .00001 && Math.abs(current.lng - center[1]) < .00001;
        }, { center, zoom: expectedZoom });

        // Keyboard activation identifies the correct marker even at a shared point.
        await page.getByTitle(origin.title, { exact: true }).press('Enter');
        await page.locator(`.venue-report-row.selected[data-venue-report="${origin.id}"]`).waitFor();
        assert.equal(await page.locator('[data-map-nearby]').isEnabled(), true);
        const radiusCounts = {};
        for (const radius of [250, 500, 1000]) {
          const { body, query } = await nearby(radius);
          assert.equal(Number(query.get('lat')), origin.mapLocation.lat);
          assert.equal(Number(query.get('lng')), origin.mapLocation.lng);
          assert.equal(Number(query.get('originRadius')), 0, 'Exact report selection sends no invented uncertainty');
          assert.equal(Number(query.get('radius')), radius);
          const ids = new Set(body.results.map(report => report.id));
          for (const suffix of ['CENTER', 'COLOCATED', 'CLOSE', `INSIDE-${radius}`]) assert.ok(ids.has(prefix + suffix), `${place.id}: ${suffix} belongs inside ${radius}m`);
          for (const suffix of [`OUTSIDE-${radius}`, 'HIDDEN', 'LOST', 'RETURNED', 'WITHDRAWN']) assert.equal(ids.has(prefix + suffix), false, `${place.id}: ${suffix} must not appear in nearby findings`);
          assert.ok(body.results.every(report => report.type === 'FOUND' && ['OPEN', 'CLAIMED'].includes(report.status)));
          radiusCounts[radius] = body.results.length;
        }
        assert.ok(radiusCounts[250] < radiusCounts[500] && radiusCounts[500] < radiusCounts[1000], 'Increasing the radius reveals the seeded boundary reports');
        if (['diu', 'metro-farmgate'].includes(place.id)) {
          const file = `public-map-${engine}-${place.id}-${width}.png`;
          await page.locator('#venue-root').screenshot({ path: path.join(shots, file), animations: 'disabled' });
          result.screens.push({ name: 'public-map', engine, place: place.id, width, file });
        }
        await page.route('**/api/ui/nearby?*', route => route.fulfill({ json: { results: [], total: 0 } }));
        await nearby(250);
        assert.equal(await page.locator('.venue-map-marker').count(), 0, 'An empty successful search clears markers from the preceding search');
        assert.ok((await page.locator('[data-map-status]').textContent()).trim());
        await page.unroute('**/api/ui/nearby?*');
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        assert.equal(overflow, false, `${place.id} fits at ${width}px`);
        result.responsive.push({ name: 'public-map', engine, place: place.id, width, overflow });
        result.states.push({ engine, place: place.id, width, defaultZoom: expectedZoom, radiusCounts, emptyResultsClearMarkers: true });
        await page.waitForLoadState('networkidle');
      }
    }
    assert.deepEqual(result.errors, [], 'Public maps emit no browser errors');
    assert.deepEqual(result.warnings, [], 'Public maps emit no console warnings');
    assert.deepEqual(result.external, [], 'Only the explicitly stubbed tile service is external');
    assert.deepEqual(result.resourceFailures, [], 'Local map resources load');
    console.log(`PASS public map ${engine}: six venues at desktop/mobile, load/reset, pan/zoom, report selection and nearby boundaries`);
    return result;
  } finally { await context.close(); }
};

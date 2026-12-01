const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { firefox } = require('playwright');
const base = process.env.CAMPUSFIND_TEST_URL;
const shots = path.resolve(__dirname, '../docs/screenshots');
fs.mkdirSync(shots, { recursive: true });
async function settled(page) { await page.waitForFunction(() => !state.busy && state.session?.actor && document.querySelector('#screen h1,#screen h2'), { timeout: 60000 }); }
async function click(page, selector) { await page.locator(selector).click(); await settled(page); const error = page.locator('#toast'); if (await error.isVisible()) {
    const text = await error.innerText();
    assert.doesNotMatch(text, /failed|not allowed|could not|unavailable|Sign in|Illegal/i, text);
} }
(async () => {
    const browser = await firefox.launch({ headless: true });
    const context = await browser.newContext();
    const external = [];
    const errors = [];
    await context.route('**/*', route => { if (new URL(route.request().url()).origin === new URL(base).origin)
        return route.continue(); external.push(route.request().url()); return route.abort(); });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    try {
        await page.setViewportSize({ width: 1280, height: 900 });
        const start = Date.now();
        await page.goto(base + '/network.html');
        await settled(page);
        console.log(`Network first interactive: ${Date.now() - start} ms`);
        for (const scenario of ['hero', 'authority', 'hybrid', 'sighting', 'competing']) {
            await page.selectOption('#scenario', scenario);
            await settled(page);
            await click(page, '[data-action="reset"]');
            const script = await context.request.get(base + '/api/network/demo/script');
            const { steps } = await script.json();
            for (let i = 0; i < steps.length; i++) {
                await click(page, '[data-action="next"]');
                assert.equal(await page.locator('#step-position').innerText(), `${i + 1} / ${steps.length}`);
            }
            const reports = await (await context.request.get(base + '/api/network/reports')).json();
            assert.equal(reports.reports.filter(r => r.state === 'returned').length, scenario === 'sighting' ? 0 : 2);
            assert(await page.locator('#timeline li').count() > 1);
            console.log(`PASS Firefox offline scenario: ${scenario} (${steps.length} real API beats)`);
        }
        await page.selectOption('#scenario', 'hero');
        await settled(page);
        await click(page, '[data-action="reset"]');
        // Exercise the actual forms as well as scripted commands.
        for (const persona of ['owner', 'finder']) {
            await page.selectOption('#persona', persona);
            await settled(page);
            await click(page, '[data-nav="reports"]');
            await click(page, '[data-action="new-report"]');
            await page.selectOption('#report-type', persona === 'owner' ? 'lost' : 'found');
            await page.fill('#report-title', 'Light grey canvas backpack');
            await page.fill('#report-desc', 'Light grey canvas backpack with red brand patch and a front pocket.');
            await page.fill('#report-color', 'grey');
            await click(page, '#report-next');
            await page.selectOption('#report-place', 'metro-farmgate');
            await page.fill('#report-time', persona === 'owner' ? '2026-11-29T10:00' : '2026-11-29T11:00');
            await click(page, '#report-next');
            await page.setInputFiles('#report-photo', path.resolve(__dirname, '../src/db/photos/backpack.jpg'));
            await click(page, '#report-next');
            await page.fill('#report-answer', 'folded copper star');
            await page.locator('#report-publish').click();
            await settled(page);
        }
        await page.selectOption('#persona', 'owner');
        await settled(page);
        await click(page, '[data-nav="reports"]');
        await click(page, '[data-action="claim"]');
        await page.locator('#claim-form button.primary').click();
        await settled(page);
        await page.locator('form[data-form="verify"] input').fill('folded copper star');
        await page.locator('form[data-form="verify"] button').click();
        await settled(page);
        await page.locator('form[data-form="message"] input').fill('Please meet at the public service desk.');
        await page.locator('form[data-form="message"] button').click();
        await settled(page);
        await page.selectOption('#persona', 'finder');
        await settled(page);
        await page.locator('form[data-form="review"] input').fill('Human ownership check completed.');
        await page.locator('form[data-form="review"] button[value="approved"]').click();
        await settled(page);
        await click(page, '[data-action="handover"]');
        await page.selectOption('#persona', 'owner');
        await settled(page);
        await click(page, '[data-action="token"]');
        const token = (await page.locator('#screen').innerText()).match(/token \(shown once\): ([a-f0-9]{48})/)[1];
        await page.selectOption('#persona', 'finder');
        await settled(page);
        await page.locator('form[data-form="complete-token"] input').fill(token);
        await page.locator('form[data-form="complete-token"] button').click();
        await settled(page);
        const manual = await (await context.request.get(base + '/api/network/reports')).json();
        assert.equal(manual.reports.filter(r => r.state === 'returned').length, 2);
        console.log('PASS Firefox manual forms: reports, photo upload, claim, private verification, message, human approval and one-time token handover');

        await page.evaluate(() => show('explorer', 'diu'));
        await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer);
        assert.match(await page.locator('[data-venue=list]').innerText(), /Sign in to the CampusFind app/);
        const accountLogin = await page.evaluate(async () => {
            const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'student@diu.edu.bd', password: 'demo1234' }) });
            return response.status;
        });
        assert.equal(accountLogin, 200, 'CampusFind account session enables stored Beacon matches');
        await page.evaluate(() => document.querySelector('#venue-root').__venueExplorer.refresh());
        assert(await page.locator('[data-venue-item="lost:CF-1043"]').isVisible(), 'Beacon lost report appears in the Knowledge Tower zone');
        assert(await page.locator('[data-venue-item="found:CF-1041"]').isVisible(), 'Beacon found report appears in the Knowledge Tower zone');
        assert(await page.locator('[data-venue-item="found:CF-1040"]').isVisible(), 'Mapped cafeteria report appears in its area');
        assert(await page.locator('[data-venue-item="found:CF-1039"]').isVisible(), 'A report with an unsupported area remains discoverable in the list');
        assert.match(await page.locator('[data-venue-item="found:CF-1039"]').innerText(), /Innovation Lab · unplaced/);
        assert.equal(await page.locator('[data-venue-zone="innovation-lab"]').count(), 0, 'Unsupported area aliases do not create map pins');
        assert(await page.locator('.venue-match-row').count() > 0, 'Signed-in stored Beacon match appears in the explorer');
        await page.locator('[data-venue=search]').fill('earbuds');
        await page.waitForFunction(() => document.querySelectorAll('.venue-match-row').length > 0);
        await page.evaluate(() => { const toast = document.querySelector('#toast'); if (toast) toast.hidden = true; });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(100);
        await page.screenshot({ path: path.join(shots, 'network-diu-explorer-1280-light.png'), fullPage: true });
        await page.setViewportSize({ width: 360, height: 900 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(200);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'DIU explorer has no horizontal overflow at 360px');
        await page.screenshot({ path: path.join(shots, 'network-diu-explorer-360-light.png'), fullPage: true });
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.locator('[data-venue-item="lost:CF-1043"]').click();
        assert.equal(await page.locator('[data-venue-report]').getAttribute('data-source'), 'beacon');
        await page.locator('[data-venue-report]').click();
        await page.waitForSelector('#detail-modal[open]');
        assert.match(await page.locator('#modal-title').innerText(), /Wireless Earbuds/);

        await page.goto(base + '/network.html');
        await settled(page);
        await page.evaluate(() => show('explorer', 'diu'));
        await page.waitForFunction(() => document.querySelector('#venue-root')?.__venueExplorer);
        await page.locator('.venue-match-row').first().click();
        await page.waitForFunction(() => location.hash === '#matches' && document.querySelector('#view-matches:not(.hidden) [data-match-id]'));
        assert(await page.locator('#view-matches [data-match-id]').count() > 0, 'Stored match deep link opens Beacon Match Intelligence');
        console.log('PASS DIU explorer merges public Beacon reports, maps supported zones, and opens stored report/match details');

        await page.goto(base + '/network.html');
        await settled(page);
        await click(page, '[data-action="reset"]');
        for (let i = 0; i < 5; i++)
            await click(page, '[data-action="next"]');
        for (const width of [360, 768, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            for (const theme of ['light', 'dark']) {
                if (await page.locator('html').getAttribute('data-theme') !== theme)
                    await page.locator('#theme').click();
                for (const view of ['home', 'places', 'matches', 'activity', 'inbox']) {
                    await click(page, `[data-nav="${view}"]`);
                    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No horizontal overflow: ${view}, ${width}, ${theme}`);
                    await page.mouse.move(0, 0);
                    await page.screenshot({ path: path.join(shots, `network-${view}-${width}-${theme}.png`), fullPage: true });
                }
                console.log(`PASS Firefox ${width}px ${theme}: discover, explorer, evidence, desk, inbox`);
            }
        }
        await click(page, '[data-nav="places"]');
        await page.locator('svg [role="button"]').first().focus();
        await page.keyboard.press('Enter');
        await settled(page);
        assert.match(await page.locator('#map-selection').innerText(), /DIU|Daffodil|Farmgate|Agargaon/);
        await page.selectOption('#persona', 'rival');
        await settled(page);
        assert.match(await page.locator('#screen').innerText(), /No claims to review/);
        assert.deepEqual(errors, [], 'No unhandled browser errors');
        assert.deepEqual(external, [], 'No external network requests; all internet destinations blocked');
        console.log('PASS network keyboard controls, persona isolation, local-only assets and screenshots');
    }
    finally {
        await browser.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });

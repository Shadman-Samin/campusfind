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

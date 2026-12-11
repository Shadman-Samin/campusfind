// Focused homepage checks run inside the disposable test:browser lifecycle.
const assert = require('node:assert/strict');
const path = require('node:path');
const AxeBuilder = require('@axe-core/playwright').default;

const words = {
  en: ['something', 'your ID card', 'your earbuds', 'your umbrella'],
  bn: ['জিনিস', 'পরিচয়পত্র', 'ইয়ারবাড', 'ছাতা'],
};
const currentWord = page => page.locator('.home-headline__word.is-current').textContent();
const currentReport = page => page.locator('.home-activity__link').getAttribute('href');
const reportHref = report => '#detail/' + encodeURIComponent(report.id);
let navigation = 0;
const decodedImages = new WeakMap();

async function settleImages(page) {
  await page.evaluate(() => [...document.images].forEach(image => { image.loading = 'eager'; }));
  await page.waitForLoadState('networkidle');
  await page.waitForFunction(() => [...document.images].every(image => image.complete));
  const broken = await page.evaluate(() => [...document.images]
    .filter(image => !image.naturalWidth).map(image => image.currentSrc || image.src));
  assert.deepEqual(broken, [], 'Every homepage image loads before navigation');
  await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  const evidence = await page.evaluate(() => [...document.images].map(image => ({
    url: image.currentSrc || image.src, responsiveLogo: image.matches('.masthead picture img'),
    width: image.naturalWidth,
  })));
  decodedImages.set(page, [...(decodedImages.get(page) || []), ...evidence.map(image => ({ ...image, verifiedAt: Date.now() }))]);
}

async function ready(page) {
  await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') === 'false');
  await page.locator('.home-title').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await settleImages(page);
}

async function open(page, base, language = 'en', theme = 'light') {
  // A viewport change can start a new <picture> source request in the old document.
  // Let it finish before navigation so our own reload does not abort a valid asset.
  await settleImages(page);
  page.__homeTestPhase = `navigate ${language} ${page.viewportSize().width}px ${theme}`;
  await page.evaluate(({ language, theme }) => {
    localStorage.setItem('campusfind-language', language);
    localStorage.setItem('campusfind-network-theme', theme);
  }, { language, theme });
  await page.goto(`${base}/?home-motion=${++navigation}-${language}-${theme}#home`);
  await ready(page);
}

async function geometry(page) {
  return page.evaluate(() => {
    const box = selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height };
    };
    return Object.fromEntries(['.home-title', '.home-headline__lead', '.home-headline__prefix', '#home-search'].map(selector => [selector, box(selector)]));
  });
}

async function checkReport(page, report) {
  const link = page.locator('.home-activity__link');
  assert.equal(await link.getAttribute('href'), reportHref(report), 'The ticker link opens its displayed report');
  assert.equal(await link.locator('strong').textContent(), report.title);
  assert.equal(await link.locator('time').getAttribute('datetime'), new Date(report.createdAt).toISOString());
  const place = await page.evaluate(async zone => {
    const { localizeValue, strings } = await import('/js/strings.js');
    return localizeValue(zone || strings.copyCampusCommunity);
  }, report.zone);
  assert.ok((await link.locator('.home-activity__meta').textContent()).includes(place), 'The ticker keeps its title, place, time and link together');
}

async function waitWord(page, word) {
  await page.waitForFunction(word => document.querySelector('.home-headline__word.is-current')?.textContent === word, word, { timeout: 4500 });
}

module.exports = async function homeMotion(browser, base, shots) {
  const result = { screens: [], accessibility: [], responsive: [], states: [], errors: [], warnings: [], external: [], resourceFailures: [] };
  const engine = browser.browserType().name();
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => result.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') result.errors.push(message.text());
    if (message.type() === 'warning') result.warnings.push(message.text());
  });
  page.__homeTestPhase = 'initial home load';
  page.on('requestfailed', request => {
    const failure = { url: request.url(), error: request.failure()?.errorText, resourceType: request.resourceType(),
      method: request.method(), phase: page.__homeTestPhase, width: page.viewportSize().width, page: page.url(), failedAt: Date.now() };
    result.resourceFailures.push(failure);
    console.log(`Homepage request failure: ${JSON.stringify(failure)}`);
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    result.external.push(url.href);
    return route.abort();
  });
  try {
    const response = await context.request.get(base + '/api/items');
    assert.ok(response.ok());
    const original = await response.json();
    const reports = original.items.filter(report => report.type === 'FOUND' && ['OPEN', 'CLAIMED'].includes(report.status))
      .sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
    assert.ok(reports.length > 1, 'Disposable seed supplies multiple recent found reports');
    await page.goto(base);
    await ready(page);

    for (const language of ['en', 'bn']) for (const width of [320, 360, 768, 1280]) for (const theme of ['light', 'dark']) {
      page.__homeTestPhase = `resize ${language} ${width}px ${theme}`;
      await page.setViewportSize({ width, height: 1000 });
      await open(page, base, language, theme);
      assert.equal(await page.evaluate(() => document.documentElement.lang), language);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
      assert.deepEqual(await page.locator('.home-headline__word').allTextContents(), words[language]);
      assert.equal(await page.locator('.home-headline__prefix').textContent(), language === 'bn' ? 'আপনার' : 'lose');
      assert.equal(await page.locator('.home-headline__suffix:visible').textContent(), '?');
      const layout = await page.evaluate(() => {
        const lead = document.querySelector('.home-headline__lead'), line = document.querySelector('.home-headline__line');
        const copy = document.querySelector('.hero-copy').getBoundingClientRect(), slot = document.querySelector('.home-headline__words').getBoundingClientRect();
        const word = document.querySelector('.home-headline__word.is-current'), css = getComputedStyle(word);
        const brush = getComputedStyle(word, '::before'), wordBox = word.getBoundingClientRect();
        const highlightProbe = document.createElement('span');
        highlightProbe.style.backgroundColor = 'var(--home-highlight)';
        document.body.append(highlightProbe);
        const highlightToken = getComputedStyle(highlightProbe).backgroundColor;
        highlightProbe.remove();
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          sameSize: getComputedStyle(lead).fontSize === getComputedStyle(line).fontSize,
          fits: [lead, line].every(element => element.getBoundingClientRect().right <= copy.right + 1),
          slotFits: [...document.querySelectorAll('.home-headline__word')].every(element => element.getBoundingClientRect().width <= slot.width + 1),
          underline: css.textDecorationLine, highlight: brush.backgroundColor, highlightImage: brush.backgroundImage, highlightToken, color: css.color,
          textClip: css.clipPath,
          brush: {
            content: brush.content, shape: brush.clipPath,
            visible: brush.display !== 'none' && brush.visibility === 'visible' && Number(brush.opacity) > 0,
            coversWord: parseFloat(brush.width) >= wordBox.width * .95 && parseFloat(brush.height) >= wordBox.height * .75,
            behindText: Number(brush.zIndex) < 0 && css.isolation === 'isolate',
          },
          pseudo: getComputedStyle(word, '::after').content,
        };
      });
      assert.equal(layout.overflow, false, `${language} ${width}px ${theme}: no horizontal overflow`);
      assert.equal(layout.sameSize, true, 'Both heading lines share the same responsive type size');
      assert.equal(layout.fits && layout.slotFits, true, 'The longest heading variant fits the reserved word slot');
      assert.ok(['none', 'initial'].includes(layout.underline), 'The rotating highlight has no underline');
      assert.ok(layout.brush.visible && !['none', 'normal'].includes(layout.brush.content), 'The brush highlight is visible');
      assert.match(layout.brush.shape, /^polygon\(/, 'The brush has irregular sketched edges');
      assert.equal(layout.brush.coversWord, true, 'The brush covers nearly the full word instead of only its lower edge');
      assert.equal(layout.brush.behindText, true, 'The brush sits behind the green text');
      assert.equal(layout.textClip, 'none', 'The brush shape does not clip the letters or descenders');
      assert.equal(layout.highlightImage, 'none', 'The brush uses a solid pastel wash');
      assert.match(layout.highlight, /^rgb\(/, 'The brush highlight color is opaque');
      assert.equal(layout.highlight, layout.highlightToken, 'The brush uses the theme highlight color');
      assert.equal(layout.color, theme === 'dark' ? 'rgb(143, 227, 176)' : 'rgb(23, 100, 67)', 'The green word color preserves contrast across themes');
      assert.ok(['none', 'normal'].includes(layout.pseudo), 'No old pseudo underline crosses the letters');
      await checkReport(page, reports[0]);
      const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const violations = scan.violations.filter(violation => ['serious', 'critical'].includes(violation.impact));
      assert.deepEqual(violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.target) })), [], `${language} ${width}px ${theme}: accessibility`);
      const file = `home-motion-${engine}-${language}-${width}-${theme}.png`;
      await page.screenshot({ path: path.join(shots, file), fullPage: true, animations: 'disabled' });
      result.screens.push({ name: 'home-motion', engine, language, width, theme, file });
      result.accessibility.push({ name: 'home-motion', engine, language, width, theme, violations: [] });
      result.responsive.push({ engine, language, width, theme, ...layout });
    }

    page.__homeTestPhase = 'resize for timed motion checks';
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, base);
    await page.mouse.move(0, 0);
    const initialGeometry = await geometry(page);
    await waitWord(page, words.en[1]);
    assert.equal(await page.locator('.home-headline__word.is-leaving').count(), 1, 'Outgoing and incoming words overlap only during the swap');
    assert.equal(await page.locator('.home-headline__word.is-leaving').isVisible(), true);
    const moving = await page.locator('.home-headline__word.is-current').evaluate(element => element.getAnimations().some(animation => {
      const frames = animation.effect.getKeyframes();
      return frames.some(frame => frame.opacity !== undefined && Number(frame.opacity) < 1) && frames.some(frame => frame.transform && frame.transform !== 'none');
    }));
    assert.equal(moving, true, 'Words slide and fade instead of changing abruptly');
    const midSwap = `home-motion-${engine}-mid-swap.png`;
    await page.screenshot({ path: path.join(shots, midSwap), animations: 'allow' });
    result.screens.push({ name: 'home-motion-mid-swap', engine, width: 1280, theme: 'light', file: midSwap });
    for (const word of [...words.en.slice(2), words.en[0]]) {
      await waitWord(page, word);
      assert.deepEqual(await geometry(page), initialGeometry, 'Word swaps never move the heading, fixed text or search');
    }

    const toggle = page.locator('.home-motion-toggle');
    await toggle.click();
    await page.mouse.move(0, 0);
    const pausedWord = await currentWord(page), pausedReport = await currentReport(page);
    await page.waitForTimeout(6600);
    assert.equal(await currentWord(page), pausedWord, 'Pause stops the headline');
    assert.equal(await currentReport(page), pausedReport, 'Pause stops the ticker');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await toggle.click();
    await page.locator('#home-q').focus();
    await page.mouse.move(0, 0);
    await page.waitForFunction(previous => document.querySelector('.home-headline__word.is-current')?.textContent !== previous, pausedWord, { timeout: 4500 });

    await open(page, base);
    await page.mouse.move(0, 0);
    await page.evaluate(() => {
      const link = document.querySelector('.home-activity__link');
      window.__tickerTransitions = [];
      new MutationObserver(() => window.__tickerTransitions.push({
        href: link.getAttribute('href'),
        animated: link.getAnimations().some(animation => animation.effect.getKeyframes().some(frame => frame.transform && frame.transform !== 'none')),
      })).observe(link, { attributes: true, attributeFilter: ['href'] });
    });
    let itemRequests = 0;
    const countItems = request => { if (new URL(request.url()).pathname === '/api/items') itemRequests++; };
    page.on('request', countItems);
    await checkReport(page, reports[0]);
    for (const report of [...reports.slice(1), reports[0]]) {
      await page.waitForFunction(href => document.querySelector('.home-activity__link')?.getAttribute('href') === href, reportHref(report), { timeout: 7300 });
      await checkReport(page, report);
      const animated = await page.evaluate(href => window.__tickerTransitions.some(transition => transition.href === href && transition.animated), reportHref(report));
      assert.equal(animated, true, 'The ticker uses a small sliding transition');
    }
    page.off('request', countItems);
    assert.equal(itemRequests, 0, 'The ticker cycles loaded reports without polling');

    for (const interaction of ['hover', 'focus']) {
      if (interaction === 'hover') await page.locator('.home-activity__link').hover();
      else { await page.mouse.move(0, 0); await page.locator('.home-activity__link').focus(); }
      const held = await currentReport(page), beforeWord = await currentWord(page);
      await page.waitForTimeout(6500);
      assert.equal(await currentReport(page), held, `Ticker ${interaction} keeps its link stable`);
      assert.notEqual(await currentWord(page), beforeWord, `Ticker ${interaction} leaves the headline running`);
    }
    await page.locator('#home-q').focus();
    await page.mouse.move(0, 0);
    await page.waitForFunction(previous => document.querySelector('.home-activity__link')?.getAttribute('href') !== previous, await currentReport(page), { timeout: 7300 });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(200);
    assert.equal(await currentWord(page), words.en[0]);
    await checkReport(page, reports[0]);
    assert.equal(await toggle.isVisible(), false);
    await page.waitForTimeout(6600);
    assert.equal(await currentWord(page), words.en[0], 'Reduced motion keeps the original heading static');
    await checkReport(page, reports[0]);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, base, 'bn');
    const banglaGeometry = await geometry(page);
    for (const word of words.bn.slice(1)) {
      await waitWord(page, word);
      assert.deepEqual(await geometry(page), banglaGeometry, 'Only the Bengali item word moves');
      assert.equal(await page.locator('.home-headline__prefix').textContent(), 'আপনার');
      assert.equal(await page.locator('.home-headline__suffix:visible').textContent(), '?');
    }

    await page.evaluate(() => { window.__detachedHome = document.querySelector('.hero'); location.hash = 'how'; });
    await page.waitForFunction(() => document.querySelector('#screen')?.getAttribute('aria-busy') === 'false' && !document.querySelector('.hero'));
    const detached = await page.evaluate(() => window.__detachedHome.querySelector('.home-headline__word.is-current').textContent);
    await page.waitForTimeout(6600);
    assert.equal(await page.evaluate(() => window.__detachedHome.querySelector('.home-headline__word.is-current').textContent), detached, 'Navigation disposes the old homepage timers');

    for (const items of [[], [reports[0]]]) {
      await page.route('**/api/items', route => route.fulfill({ json: { ...original, items } }));
      await open(page, base);
      assert.equal(await page.locator('.home-activity__link').count(), Number(items.length > 0));
      if (items.length) await checkReport(page, items[0]);
      else assert.ok((await page.locator('.home-activity__empty').textContent()).trim());
      await page.waitForTimeout(6500);
      if (items.length) await checkReport(page, items[0]);
      await page.unroute('**/api/items');
    }
    await settleImages(page);
    const expectedResponsiveAborts = [];
    result.resourceFailures = result.resourceFailures.filter(failure => {
      const laterDecode = (decodedImages.get(page) || []).find(image => image.url === failure.url
        && image.responsiveLogo && image.width > 0 && image.verifiedAt > failure.failedAt);
      if (failure.url === new URL('/logo/campusfind-mark.svg', base).href
        && failure.error === 'net::ERR_ABORTED' && failure.resourceType === 'image'
        && failure.method === 'GET' && laterDecode) {
        expectedResponsiveAborts.push({ ...failure, verifiedLaterAt: laterDecode.verifiedAt,
          reason: 'The responsive picture request was canceled; the same selected image subsequently loaded and decoded.' });
        return false;
      }
      return true;
    });
    if (expectedResponsiveAborts.length) result.states.push({ engine, expectedResponsiveAborts });
    assert.deepEqual(result.errors, [], 'Homepage emits no browser errors');
    assert.deepEqual(result.warnings, [], 'Homepage emits no console warnings');
    assert.deepEqual(result.resourceFailures, [], 'All homepage resources load');
    result.states.push({ engine, checks: 'timed headline/ticker cycles, fixed Bengali text, safe underline, pause, hover/focus, reduced motion, cleanup, empty/single record' });
    console.log(`PASS homepage ${engine}: ${result.screens.length} screenshots, ${result.accessibility.length} accessibility scans and timed motion checks`);
    return result;
  } finally { await context.close(); }
};

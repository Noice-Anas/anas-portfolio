const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { parse } = require('node-html-parser');
const routes = require('../assets/js/routes');
const dicts = require('../assets/js/i18n-data');
const fs = require('node:fs');

test.beforeEach(async ({ page }) => { await page.route('https://cloud.umami.is/**', route => route.abort()); await page.route('https://*.clarity.ms/**', route => route.abort()); await page.route(/googletagmanager\.com|google-analytics\.com|posthog\.com/, route => route.abort()); });
const active = page => page.locator('article.active');
async function settle(page) { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(100); }
// Before axe: let the margin notes finish fading in (a label caught mid-fade reads
// as low contrast). Only note fades are waited for, not decorative loops.
async function settleAnimations(page) {
  await settle(page);
  await page.waitForFunction(() => document.getAnimations()
    .filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.note'))
    .every(a => a.playState !== 'running'), null, { timeout: 2000 }).catch(() => {});
}
async function openAtPosition(page, selector) {
  const link = page.locator(selector);
  await link.evaluate(el => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 140, behavior: 'instant' }));
  await settle(page);
  const scroll = await page.evaluate(() => scrollY);
  await link.click();
  return scroll;
}

test('Back, Forward, reload and project return preserve category, position and focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/'); await settle(page);
  await page.locator('[data-filter="web"]').click();
  const selector = '.portfolio [data-project-open="project-saleh"]';
  await openAtPosition(page, selector);
  await expect(active(page)).toHaveAttribute('data-page', 'project-saleh');
  await expect(page).toHaveURL(/projects\/saleh\/$/);
  await page.goBack();
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
  await expect(page.locator('[data-filter="web"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(selector)).toBeFocused();
  const returnedCard = await page.locator(selector).boundingBox();
  expect(returnedCard.y).toBeGreaterThanOrEqual(0);
  expect(returnedCard.y).toBeLessThan(844);
  await page.goForward(); await expect(active(page)).toHaveAttribute('data-page', 'project-saleh');
  await page.reload(); await settle(page);
  await page.locator('article.active [data-project-back]').click();
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
  await expect(page.locator(selector)).toBeInViewport();
  await page.reload(); await settle(page);
  await expect(page.locator('[data-filter="web"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(selector)).toBeInViewport();
});

test('Skills link to matching work and the filter survives a project visit', async ({ page }) => {
  await page.goto('/skills/');
  await page.locator('[data-skill-tech="Swift"]').click();
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
  await expect(page.locator('.project-item.active')).toHaveCount(2);
  await page.locator('.portfolio [data-project-open="project-mykarage"]').click();
  await expect(active(page)).toHaveAttribute('data-page', 'project-mykarage');
  await page.waitForLoadState('load');   // Escape pressed before script.js runs does nothing
  await page.keyboard.press('Escape');
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
  await expect(page.locator('.project-item.active')).toHaveCount(2);
  await page.locator('[data-tech-clear]').click();
  await expect(page.locator('.project-item.active')).toHaveCount(19);
  await expect(page).not.toHaveURL(/tech=/);
});

test('Direct links, legacy links, formal variant and storage-denied browsing work', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage denied'); } }); });
  await page.goto('/?page=project-jamaatna&lang=ar&formal');
  await expect(active(page)).toHaveAttribute('data-page', 'project-jamaatna');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('[data-page="resume"]')).toHaveCount(0);
  await page.locator('article.active [data-project-back]').click();
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
  await expect(page).toHaveURL(/formal/);
  await page.goto('/#skills'); await expect(active(page)).toHaveAttribute('data-page', 'skills');
});

test('Screenshot dialog owns Escape, traps focus and restores its trigger', async ({ page }) => {
  await page.goto('/projects/jamaatna/');
  const img = page.locator('article.active .pd-hero img');
  await img.click(); await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.lb-next')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(active(page)).toHaveAttribute('data-page', 'project-jamaatna');
  await expect(img).toBeFocused();
});

for (const lang of ['en', 'ar']) {
  test(`All ${lang} routes contain indexable, localized HTML without JavaScript`, async ({ browser, request }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    for (const [key, route] of Object.entries(routes)) {
      const response = await request.get('/' + route[lang]); expect(response.ok()).toBeTruthy();
      const root = parse(await response.text());
      expect(root.querySelector('html').getAttribute('lang')).toBe(lang);
      expect(root.querySelector('article.active').getAttribute('data-page')).toBe(key);
      expect(root.querySelector('link[rel="canonical"]').getAttribute('href')).toBe('https://noiceanas.com/' + route[lang]);
      expect(root.querySelector('meta[http-equiv="refresh"]')).toBeNull();
      expect(root.querySelector('meta[name="robots"]')?.getAttribute('content') || '').not.toContain('noindex');
      expect(root.querySelector('meta[name="description"]').getAttribute('content')).toBe(dicts[lang][route.description]);
      const schema = JSON.parse(root.querySelector('script[type="application/ld+json"]').textContent);
      expect(schema['@graph'].find(el => el['@id'].endsWith('#page')).inLanguage).toBe(lang);
      for (const node of root.querySelectorAll('[data-i18n]')) expect(node.textContent).toBe(dicts[lang][node.getAttribute('data-i18n')]);
      await page.goto('http://127.0.0.1:8765/' + route[lang]);
      await expect(page.locator('article.active h1')).toBeVisible();
      expect(await page.locator('article.active').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    }
    await context.close();
  });
  for (const width of [320, 390, 768, 1024, 1440]) {
    test(`${lang} layouts fit ${width}px on every route`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      for (const [key, route] of Object.entries(routes)) {
        await page.goto('/' + route[lang]); await settle(page);
        await expect(active(page)).toHaveAttribute('data-page', key);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        expect(await page.locator('.navbar').evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(width);
        const minTarget = await page.locator('.navbar-link').evaluateAll(els => Math.min(...els.map(el => el.getBoundingClientRect().height)));
        expect(minTarget).toBeGreaterThanOrEqual(44);
      }
      expect(errors).toEqual([]);
    });
  }
  test(`${lang} pages pass automated WCAG AA checks`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of Object.values(routes)) {
      await page.goto('/' + route[lang]); await settleAnimations(page);
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
    }
  });
}

test('Deployment contains public pages and a complete bilingual sitemap', () => {
  for (const file of ['ignored', 'node_modules', '.git', 'tests', 'CLAUDE.md']) expect(fs.existsSync('_site/' + file)).toBe(false);
  const sitemap = fs.readFileSync('_site/sitemap.xml', 'utf8');
  for (const route of Object.values(routes)) for (const lang of ['en','ar']) expect(sitemap).toContain('<loc>https://noiceanas.com/' + route[lang] + '</loc>');
});

test('Same-tab links report analytics without Umami taking over the click', async ({ page }) => {
  // Umami's own [data-umami-event] handler cancels an anchor's click, waits for
  // its network request and only then restores the navigation — a ~700ms stall
  // per tap. Same-tab links must therefore carry data-track-event instead, which
  // script.js reports from the click while leaving it completely native.
  const blocked = [];
  for (const file of ['_site/index.html', '_site/portfolio-pricing/index.html', '_site/working-with-me/index.html']) {
    for (const anchor of parse(fs.readFileSync(file, 'utf8')).querySelectorAll('a[data-umami-event]')) {
      if (anchor.getAttribute('target') !== '_blank') blocked.push(file + ': ' + anchor.getAttribute('data-umami-event'));
    }
  }
  expect(blocked).toEqual([]);

  await page.addInitScript(() => {
    window.umami = { track: (name, props) => {
      const hits = JSON.parse(sessionStorage.getItem('hits') || '[]');
      sessionStorage.setItem('hits', JSON.stringify(hits.concat([[name, props]])));
    } };
  });
  const hits = () => page.evaluate(() => { const h = sessionStorage.getItem('hits'); sessionStorage.removeItem('hits'); return JSON.parse(h || '[]'); });
  await page.goto('/'); await settle(page);
  await page.locator('.navbar [data-nav-link][data-target="projects"]').click();
  await expect(page).toHaveURL(/\/projects\/$/);
  expect(await hits()).toEqual([['nav-projects', {}]]);
  await page.goto('/'); await settle(page);
  await page.locator('.about [data-project-open="project-turathiyat"]').click();
  await expect(page).toHaveURL(/\/projects\/turathiyat\/$/);
  expect(await hits()).toEqual([['project-open', { project: 'Turathiyat' }]]);
});

test('The formal variant survives navigation and never re-exposes Resume', async ({ page }) => {
  // Generated pages navigate with their own href, so ?formal only holds if every
  // in-site link carries it forward; /resume/?formal has no article left to show.
  await page.goto('/resume/?formal');
  await expect(page).toHaveURL(/^[^?]+\/\?formal/);
  await expect(active(page)).toHaveAttribute('data-page', 'about');
  for (const target of ['skills', 'projects', 'contact']) {
    await page.locator(`.navbar [data-nav-link][data-target="${target}"]`).click();
    await expect(active(page)).toHaveAttribute('data-page', target);
    await expect(page).toHaveURL(/formal/);
    await expect(page.locator('[data-nav-link][data-target="resume"]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveClass(/is-formal/);
  }
  await page.locator('[data-lang-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page).toHaveURL(/formal/);
  await expect(page.locator('[data-nav-link][data-target="resume"]')).toHaveCount(0);
});

test('The ar/ stub and legacy hash links resolve to real pages', async ({ page }) => {
  await page.goto('/ar/');
  await expect(page).toHaveURL(/index-ar\.html$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await page.goto('/#projects');
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
  // A project reached through a redirect has no history behind it: "back" must
  // land on /projects/, not on the blank entry location.replace() left behind.
  await page.goto('/?page=project-jamaatna');
  await expect(page).toHaveURL(/\/projects\/jamaatna\/$/);
  await page.locator('article.active [data-project-back]').click();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(active(page)).toHaveAttribute('data-page', 'projects');
});

test('The home page starts in Arabic for the region, without overriding explicit choices', async ({ browser }) => {
  const open = async (options, script) => {
    const context = await browser.newContext({ baseURL: 'http://127.0.0.1:8765', ...options });
    await context.route('https://cloud.umami.is/**', route => route.abort());
    await context.route('https://*.clarity.ms/**', route => route.abort());
    await context.route(/googletagmanager\.com|google-analytics\.com|posthog\.com/, route => route.abort());
    const page = await context.newPage();
    if (script) await page.addInitScript(script);
    return { context, page };
  };
  // Riyadh time zone, English browser: a fresh visit to / starts in Arabic, with no blank Back entry.
  let { context, page } = await open({ timezoneId: 'Asia/Riyadh', locale: 'en-US' });
  await page.goto('/');
  await expect(page).toHaveURL(/index-ar\.html$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  // Moving around inside the site never bounces: Home from an English page stays English.
  await page.goto('/projects/');
  await page.locator('.navbar [data-nav-link][data-target="about"]').click();
  await expect(page).toHaveURL(/127\.0\.0\.1:8765\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // Explicit links win.
  await page.goto('/?lang=en'); await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('/?formal'); await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // Choosing English with the toggle is remembered for the next fresh visit.
  await page.goto('/index-ar.html');
  await page.locator('[data-lang-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.goto('about:blank'); await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();

  // Arabic browser language anywhere: Arabic. London + English: English.
  ({ context, page } = await open({ timezoneId: 'America/New_York', locale: 'ar-SA' }));
  await page.goto('/'); await expect(page).toHaveURL(/index-ar\.html$/);
  await context.close();
  ({ context, page } = await open({ timezoneId: 'Europe/London', locale: 'en-GB' }));
  await page.goto('/'); await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();

  // Storage denied: no crash, still a single redirect.
  ({ context, page } = await open({ timezoneId: 'Africa/Cairo' }, () => {
    Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('Storage denied'); } });
  }));
  await page.goto('/'); await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();
});

test('A stale cached redirect stub cannot trap the page in a loop', async ({ page }) => {
  // /skills/ used to be a stub redirecting to /?page=skills and is now a real
  // page. A browser holding the old stub serves it from cache without a network
  // request, so it bounces forever: /?page=skills → cached stub → /?page=skills.
  // script.js counts redirect hops and gives up rather than ping-pong.
  await page.route('**/skills/', route => route.fulfill({
    status: 200, contentType: 'text/html',
    body: '<html><head><script>location.replace("../?page=skills")</script></head><body>stub</body></html>',
  }));
  let navigations = 0;
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations++;
  });
  await page.goto('/');
  await page.locator('.navbar [data-nav-link][data-target="skills"]').click().catch(() => {});
  await page.waitForTimeout(5000);
  expect(navigations).toBeLessThan(12);
  expect(new URL(page.url()).search).toBe('');       // the legacy params are cleared
  await expect(active(page)).toHaveAttribute('data-page', 'about');

  // The guard resets, so a legitimate legacy link still resolves in one hop.
  await page.unroute('**/skills/');
  await page.goto('/?page=skills');
  await expect(page).toHaveURL(/\/skills\/$/);
  await expect(active(page)).toHaveAttribute('data-page', 'skills');
});


/* ------------------------------------------------------------------ *
 * Tilda, the site guide. /api/chat is always mocked here, so these tests
 * never call the real model or spend API credit.
 * ------------------------------------------------------------------ */
function sse(events) {
  return events.map(([event, data]) => 'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n').join('');
}
const tildaChat = (page, body, status = 200) => page.route('**/api/chat', route => route.fulfill({
  status, headers: { 'content-type': status === 200 ? 'text/event-stream' : 'application/json' }, body,
}));

test('Tilda opens, offers intents, and points at the section after a page change', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tilda-launcher').click();
  const panel = page.locator('.tilda-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.tilda-chip')).toHaveCount(5);
  await panel.locator('.tilda-chip', { hasText: 'I need something built' }).click();
  await expect(page).toHaveURL(/\/skills\/$/);
  await expect(page.locator('.tilda-panel')).toBeVisible();   // the chat follows the visitor
  await expect(page.locator('.tilda-highlight')).toHaveCount(1);
  await expect(page.locator('.tilda-highlight [data-i18n="svc.title"]')).toHaveCount(1);
  await expect(page.locator('.tilda-msg.is-user')).toHaveCount(1);
  await expect(page.locator('.tilda-action.is-wa')).toHaveAttribute('href', /^https:\/\/wa\.me\/966\d+\?text=/);
});

test('Tilda streams an answer and only acts on whitelisted actions', async ({ page }) => {
  let sent = null;
  await page.route('**/api/chat', route => {
    sent = route.request().postDataJSON();
    route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([
      ['text', { t: 'Anas wrote the MCP server ' }], ['text', { t: 'and reworked the CLI.' }],
      ['action', { type: 'show', page: 'project-evil', anchor: '' }],                 // not a page: ignored
      ['action', { type: 'whatsapp', message: 'I need an MCP server for my product.' }],
      ['action', { type: 'show', page: 'project-sferecli', anchor: 'key:pd.role' }],
      ['done', {}],
    ]) });
  });
  await page.goto('/projects/');
  await page.locator('.tilda-launcher').click();
  await page.locator('.tilda-input').fill('What did Anas build for Sfere?');
  await page.locator('.tilda-input').press('Enter');
  await expect(page.locator('.tilda-msg.is-bot .tilda-bubble').last()).toHaveText('Anas wrote the MCP server and reworked the CLI.');
  expect(sent.page).toBe('projects');
  expect(sent.lang).toBe('en');
  expect(sent.messages.at(-1)).toEqual({ role: 'user', text: 'What did Anas build for Sfere?' });
  expect(sent.visitorId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  const wa = await page.locator('.tilda-action.is-wa').last().getAttribute('href');
  expect(decodeURIComponent(wa)).toContain('I need an MCP server for my product.');
  await expect(page).toHaveURL(/\/projects\/sfere-cli\/$/);
  await expect(page.locator('.tilda-highlight [data-i18n="pd.role"]')).toHaveCount(1);
  // Esc closes the panel first and stays on the project page.
  await page.keyboard.press('Escape');
  await expect(page.locator('.tilda-panel')).toBeHidden();
  await expect(page).toHaveURL(/\/projects\/sfere-cli\/$/);
});

test('Tilda walks to another page mid-answer and that page finishes the answer', async ({ page }) => {
  let exchangeId = null;
  await page.route('**/api/chat', route => {
    exchangeId = route.request().postDataJSON().exchangeId;
    // The move comes first and the stream stops early, as when the visitor's page leaves mid-answer.
    route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([
      ['action', { type: 'show', page: 'project-sferecli', anchor: 'key:pd.role' }],
      ['text', { t: 'Anas wrote ' }],
    ]) });
  });
  let polled = null;
  await page.route('**/api/chat/result**', route => {
    polled = new URL(route.request().url()).searchParams.get('exchange');
    route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      answer: 'Anas wrote the MCP server and reworked the CLI.', actions: [{ type: 'replies', replies: ['What was hard?'] }], error: null,
    }) });
  });
  await page.goto('/projects/');
  await page.locator('.tilda-launcher').click();
  await page.locator('.tilda-input').fill('What did Anas build for Sfere?');
  await page.locator('.tilda-input').press('Enter');
  await expect(page).toHaveURL(/\/projects\/sfere-cli\/$/);
  await expect(page.locator('.tilda-msg.is-bot .tilda-bubble').last()).toHaveText('Anas wrote the MCP server and reworked the CLI.');
  expect(exchangeId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  expect(polled).toBe(exchangeId);
  await expect(page.locator('.tilda-chip', { hasText: 'What was hard?' })).toHaveCount(1);
  await expect(page.locator('.tilda-highlight [data-i18n="pd.role"]')).toHaveCount(1);
});

test('Tilda falls back to the free tour when the chat is unavailable', async ({ page }) => {
  await tildaChat(page, JSON.stringify({ error: 'disabled' }), 503);
  await page.goto('/');
  await page.locator('.tilda-launcher').click();
  await page.locator('.tilda-input').fill('Hello?');
  await page.locator('.tilda-input').press('Enter');
  const last = page.locator('.tilda-msg.is-bot').last();
  await expect(last.locator('.tilda-bubble')).toContainText('quick tour');
  await expect(last.locator('.tilda-action.is-wa')).toHaveAttribute('href', /^https:\/\/wa\.me\/966\d+\?text=/);   // never a dead end
  await last.locator('.tilda-chip').click();
  await expect(page.locator('.tilda-highlight')).toHaveCount(1);
});

test('On a phone Tilda is a full-screen chat and only leaves it when the visitor asks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/chat', route => route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([
    ['text', { t: 'He wrote the MCP server. See ' }],
    ['action', { type: 'show', page: 'project-sferecli', anchor: 'key:pd.role' }],
    ['text', { t: 'the [[project-sferecli#key:pd.role|Sfere CLI page]].' }],
    ['done', {}],
  ]) }));
  await page.goto('/projects/');
  await page.locator('.tilda-launcher').click();
  const panel = page.locator('.tilda-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('aria-modal', 'true');
  const box = await panel.boundingBox();
  expect(box.x).toBe(0); expect(box.y).toBe(0);
  expect(box.width).toBe(390); expect(box.height).toBe(844);
  // A built-in intent offers the place instead of walking there.
  await panel.locator('.tilda-chip', { hasText: 'I need something built' }).click();
  await expect(panel.locator('.tilda-go')).toHaveCount(1);
  await expect(page).toHaveURL(/\/projects\/$/);
  // A streamed answer with a move: still no navigation, a button instead.
  await page.locator('.tilda-input').fill('What did Anas build for Sfere?');
  await page.locator('.tilda-input').press('Enter');
  await expect(page.locator('.tilda-msg.is-bot .tilda-bubble').last()).toHaveText('He wrote the MCP server. See the Sfere CLI page.');
  await expect(page.locator('.tilda-msg.is-bot').last().locator('.tilda-go')).toHaveCount(1);
  await expect(page.locator('.tilda-highlight')).toHaveCount(0);
  await expect(page).toHaveURL(/\/projects\/$/);
  // Tapping it closes the chat, goes there and rings the section.
  await page.locator('.tilda-msg.is-bot').last().locator('.tilda-go').click();
  await expect(page).toHaveURL(/\/projects\/sfere-cli\/$/);
  await expect(page.locator('.tilda-panel')).toBeHidden();
  await expect(page.locator('.tilda-highlight [data-i18n="pd.role"]')).toHaveCount(1);
  // The chat still holds the conversation when it is opened again.
  await page.locator('.tilda-launcher').click();
  await expect(page.locator('.tilda-msg.is-user')).toHaveCount(2);
});

test('Tilda can be carried off without opening the chat, and walks back home', async ({ page }) => {
  await page.goto('/');
  const launcher = page.locator('.tilda-launcher');
  const box = await launcher.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 40);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 - i * 30, box.y + 40 - i * 20);
  await expect(page.locator('.tilda-walker')).toHaveClass(/is-held/);
  await page.mouse.up();
  await expect(page.locator('.tilda-panel')).toBeHidden();          // a drag is not a click
  await expect(page.locator('.tilda-walker')).not.toHaveClass(/is-moving/, { timeout: 15000 });
  expect(await page.locator('.tilda-walker').evaluate(el => el.style.transform)).toBe('');
  // A plain click still opens the chat.
  await launcher.click();
  await expect(page.locator('.tilda-panel')).toBeVisible();
});

test('Dropping Tilda makes a sound only when her speaker is on, and she says Ouch!', async ({ page }) => {
  await page.addInitScript(() => {
    window.effectsPlayed = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { if (this.buffer && this.buffer.length > 100) window.effectsPlayed++; return start.apply(this, args); };
  });
  const fetched = [];
  page.on('request', request => { if (/audio\/tilda\/.*\.mp3/.test(request.url())) fetched.push(new URL(request.url()).pathname); });
  const carry = async () => {
    const box = await page.locator('.tilda-launcher').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 40);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 - i * 10, box.y + 40 - i * 40);
    await page.waitForTimeout(500);
    await page.mouse.up();
    await expect(page.locator('.tilda-quip')).toHaveText('Ouch!', { timeout: 5000 });
    await expect(page.locator('.tilda-walker')).not.toHaveClass(/is-moving/, { timeout: 15000 });
  };
  await page.goto('/index-ar.html');
  await carry();
  expect(fetched).toEqual([]);
  expect(await page.evaluate(() => window.effectsPlayed)).toBe(0);
  await page.evaluate(() => localStorage.setItem('tilda-voice', 'on'));
  const manifest = page.waitForResponse('**/assets/audio/tilda/manifest.json');
  await page.reload();
  await manifest;
  await carry();
  expect(fetched.some(path => path.endsWith('/effects/land.mp3'))).toBe(true);
  expect(fetched.some(path => path.endsWith('/ar/quipLand.mp3'))).toBe(true);
  expect(await page.evaluate(() => window.effectsPlayed)).toBeGreaterThanOrEqual(3);   // the fall, the landing and her line
});

test('Tapping the open Tilda: three reactions, then she gets angry', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tilda-launcher').click();
  const figure = page.locator('.tilda-figure');
  const moods = [];
  for (let i = 0; i < 4; i++) {
    const b = await figure.locator('.t-screen').boundingBox();
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    moods.push(await figure.getAttribute('data-mood'));
  }
  expect(moods).toEqual(['giggle', 'twirl', 'huff', 'angry']);
  await expect(page.locator('.tilda-quip')).toBeVisible();
  await expect(figure).not.toHaveAttribute('data-mood', /./, { timeout: 6000 });   // she calms down
  await expect(page.locator('.tilda-msg.is-user')).toHaveCount(0);                // taps never write in the chat
});

test('Tilda takes a voice order across a pause: the words fill the box and are sent', async ({ page }) => {
  // A stand-in for the browser's speech recognition, behaving like Chrome: the first
  // session hears half a sentence and ends at the pause; Tilda keeps listening in a
  // new session, which hears the rest; she sends after her own silence timer.
  await page.addInitScript(() => {
    let sessions = 0;
    const result = (rec, text) => rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });
    window.SpeechRecognition = class {
      start() {
        const n = sessions++;
        if (n === 0) setTimeout(() => { result(this, 'What did Anas'); this.onend(); }, 100);
        if (n === 1) setTimeout(() => result(this, 'build for Sfere?'), 400);
      }
      stop() { setTimeout(() => this.onend(), 0); }
      abort() {}
    };
  });
  let sent = null;
  await page.route('**/api/chat', route => {
    sent = route.request().postDataJSON();
    route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([['text', { t: 'He wrote the MCP server.' }], ['done', {}]]) });
  });
  await page.goto('/projects/');
  await page.locator('.tilda-launcher').click();
  const mic = page.locator('.tilda-mic');
  await expect(mic).toHaveAttribute('aria-pressed', 'false');
  await mic.click();
  await expect(page.locator('.tilda-msg.is-user')).toHaveText('What did Anas build for Sfere?');
  await expect(page.locator('.tilda-msg.is-bot .tilda-bubble').last()).toHaveText('He wrote the MCP server.');
  expect(sent.messages.at(-1)).toEqual({ role: 'user', text: 'What did Anas build for Sfere?' });
  await expect(mic).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.tilda-input')).toHaveValue('');
});

test('Tilda talks while she writes when spoken to, and her speaker button turns it off', async ({ page }) => {
  await page.addInitScript(() => {
    let sessions = 0;
    window.SpeechRecognition = class {
      start() {
        if (sessions++ === 0) setTimeout(() => {
          this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'What did Anas build?' }], { isFinal: true })] });
          this.onend();
        }, 100);
      }
      stop() { setTimeout(() => this.onend(), 0); }
      abort() {}
    };
  });
  // Her recorded voice exists (the manifest); each sentence's saved audio is served by key.
  await page.route('**/assets/audio/tilda/manifest.json', route => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ voice: 'test-voice', voices: {}, lines: { en: {}, ar: {} } }) }));
  const fetched = [];
  await page.route('**/api/voice/**', route => { fetched.push(new URL(route.request().url()).pathname.split('/api/voice/')[1]); route.fulfill({ status: 200, contentType: 'audio/wav', body: 'RIFF' }); });
  const asked = [];
  const key = n => 'v1/' + String(n).repeat(64).slice(0, 64) + '.wav';
  await page.route('**/api/chat', route => {
    const body = route.request().postDataJSON();
    asked.push(body.voice);
    const events = [['text', { t: 'He builds AI tools. ' }], ...(body.voice ? [['audio', { i: 0, key: key(1) }]] : []),
      ['text', { t: 'And apps.' }], ...(body.voice ? [['audio', { i: 1, key: key(2) }]] : []), ['done', {}]];
    route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse(events) });
  });
  await page.goto('/projects/');
  await page.locator('.tilda-launcher').click();
  const speaker = page.locator('.tilda-speaker');
  await expect(speaker).toBeVisible();
  await expect(speaker).toHaveAttribute('aria-pressed', 'false');
  // Spoken to: the mic turns her voice on, the answer asks for voice, and every sentence's audio is fetched as it arrives.
  await page.locator('.tilda-mic').click();
  await expect(page.locator('.tilda-msg.is-bot .tilda-bubble').last()).toHaveText('He builds AI tools. And apps.');
  await expect(speaker).toHaveAttribute('aria-pressed', 'true');
  expect(asked[0]).toBe(true);
  await expect.poll(() => fetched.length).toBe(2);
  expect(fetched).toEqual([key(1), key(2)]);
  // Voice off: a typed question asks for no voice and fetches no audio.
  await speaker.click();
  await expect(speaker).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.tilda-input').fill('And what else?');
  await page.locator('.tilda-input').press('Enter');
  await expect(page.locator('.tilda-msg.is-bot')).toHaveCount(2 + 1);   // greeting + two answers
  await page.waitForTimeout(500);
  expect(asked[1]).toBe(false);
  expect(fetched.length).toBe(2);
  const result = await new AxeBuilder({ page }).include('.tilda-head').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(result.violations.map(v => v.id)).toEqual([]);
});

for (const project of ['jamaatna', 'turathiyat']) test(`The ${project} film uses the same player in both languages: silent at first, sound on tap`, async ({ page }) => {
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.resolve(); });
  for (const url of [`/projects/${project}/`, `/projects/${project}/index-ar.html`]) {
    await page.goto(url);
    const video = page.locator('video[data-tilda-film]');
    await expect(video).toHaveCount(1);
    await expect(video).toHaveAttribute('muted', '');
    await expect(video).toHaveAttribute('playsinline', '');
    await expect(video).toHaveAttribute('poster', new RegExp(`${project}-film-poster\\.webp$`));
    await expect(video.locator('source')).toHaveAttribute('src', new RegExp(`${project}-film\\.mp4$`));
    // The film and its poster are really there, and its own shape is the one the page reserves.
    await expect.poll(() => video.evaluate(v => [v.videoWidth, v.videoHeight].join('x'))).toBe('720x1280');
    const sound = page.locator('[data-tilda-film-sound]');
    await sound.click();
    expect(await video.evaluate(v => v.muted)).toBe(false);
    await expect(sound).toBeHidden();
    // Beside the title on wide panels, never wider than the page on a phone.
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    expect((await page.locator('.pd-film-text').boundingBox()).width).toBeGreaterThan(200);
  }
});

test("Tilda's film plays muted on her page, opens full screen with sound, and she walks visitors to it", async ({ page }) => {
  await page.goto('/projects/tilda/');
  const video = page.locator('video[data-tilda-film]');
  // Muted and inline in the HTML itself (iOS autoplays only then), with a poster and controls.
  await expect(video).toHaveAttribute('muted', '');
  await expect(video).toHaveAttribute('playsinline', '');
  await expect(video).toHaveAttribute('controls', '');
  await expect(video).toHaveAttribute('poster', /tilda-film-poster\.webp$/);
  await expect(video.locator('source')).toHaveAttribute('src', /tilda-film\.mp4$/);
  // The full-screen button asks for full screen with sound and quiets Tilda (stubbed: headless has no real full screen).
  await page.evaluate(() => {
    const v = document.querySelector('video[data-tilda-film]');
    window.__film = { fullscreen: 0, quiet: 0 };
    v.requestFullscreen = () => { window.__film.fullscreen++; return Promise.resolve(); };
    v.play = () => Promise.resolve();
    document.addEventListener('tilda-film-sound', () => { window.__film.quiet++; });
  });
  // The nudge on the film turns the voice on in place, and goes away while it is on.
  const sound = page.locator('[data-tilda-film-sound]');
  await expect(sound).toBeVisible();
  await sound.click();
  expect(await video.evaluate(v => v.muted)).toBe(false);
  await expect(sound).toBeHidden();
  expect(await page.evaluate(() => window.__film.fullscreen)).toBe(0);
  await page.evaluate(() => { window.__film.quiet = 0; });
  await page.locator('[data-tilda-film-full]').click();
  expect(await page.evaluate(() => ({ ...window.__film, muted: document.querySelector('video[data-tilda-film]').muted }))).toEqual({ fullscreen: 1, quiet: 1, muted: false });

  // The words beside the film keep a readable width on every laptop size.
  for (const width of [1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect((await page.locator('.pd-film-text').boundingBox()).width).toBeGreaterThan(200);
  }

  // From the home page, "What can you do?" offers the film; the chip walks there and points at it.
  // She brings the visitor there, so it starts with its voice on.
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.resolve(); });
  await page.goto('/');
  await page.locator('.tilda-launcher').click();
  const panel = page.locator('.tilda-panel');
  await panel.locator('.tilda-chip', { hasText: 'What can you do, Tilda?' }).click();
  await panel.locator('.tilda-chip', { hasText: 'Show me your film' }).click();
  await expect(page).toHaveURL(/\/projects\/tilda\/$/);
  await expect(page.locator('.tilda-highlight [data-i18n="pd.tilda.filmT"]')).toHaveCount(1);
  expect(await video.evaluate(v => v.muted)).toBe(false);
  await expect(sound).toBeHidden();
  // Where the browser refuses sound, it plays silently and the next tap on the page turns it on.
  await page.addInitScript(() => {
    let tapped = false;
    addEventListener('click', () => { tapped = true; }, true);
    HTMLMediaElement.prototype.play = function () { return this.muted || tapped ? Promise.resolve() : Promise.reject(new DOMException('no', 'NotAllowedError')); };
  });
  await page.goto('/projects/tilda/');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('tilda-film-play')));
  await expect(sound).toBeVisible();
  expect(await video.evaluate(v => v.muted)).toBe(true);
  await page.locator('article.active .pd-answer').click();
  await expect.poll(() => video.evaluate(v => v.muted)).toBe(false);
});

test('Talk, then walk: Tilda finishes her sentence before changing page, and the next page talks on', async ({ page }) => {
  // A real one-second WAV, so playback has a length.
  const rate = 16000, samples = rate, wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + samples * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
  await page.addInitScript(() => {
    try { localStorage.setItem('tilda-voice', 'on'); } catch (e) { /* ignore */ }
    const log = () => JSON.parse(sessionStorage.getItem('voice-log') || '[]');
    const add = entry => sessionStorage.setItem('voice-log', JSON.stringify([...log(), entry]));
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && this.buffer.duration > 0.5) add({ play: location.pathname, at: Date.now(), ms: Math.round(this.buffer.duration * 1000) });
      return start.apply(this, args);
    };
    addEventListener('pagehide', () => add({ leave: location.pathname, at: Date.now() }));
  });
  await page.route('**/assets/audio/tilda/manifest.json', route => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ voice: 'test-voice', voices: {}, speed: 1.25, lines: { en: {}, ar: {} } }) }));
  const key = n => 'v1/' + String(n).repeat(64).slice(0, 64) + '.wav';
  const fetched = [];
  await page.route('**/api/voice/**', route => { fetched.push(new URL(route.request().url()).pathname.split('/api/voice/')[1]); route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }); });
  await page.route('**/api/chat', route => route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([
    ['text', { t: 'Let me show you. ' }], ['audio', { i: 0, key: key(1) }],
    ['action', { type: 'show', page: 'project-sferecli', anchor: 'key:pd.role' }],
    ['text', { t: 'He wrote the MCP server.' }], ['audio', { i: 1, key: key(2) }], ['done', {}],
  ]) }));
  await page.route('**/api/chat/result**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    answer: 'Let me show you. He wrote the MCP server.', actions: [], error: null, voice: [{ i: 0, key: key(1) }, { i: 1, key: key(2) }] }) }));
  await page.goto('/projects/');
  await page.locator('.tilda-launcher').click();
  await page.locator('.tilda-input').fill('What did Anas build for Sfere?');
  await page.locator('.tilda-input').press('Enter');
  await expect(page).toHaveURL(/\/projects\/sfere-cli\/$/, { timeout: 15000 });
  await expect.poll(() => fetched.filter(k => k === key(2)).length, { timeout: 10000 }).toBeGreaterThan(0);
  const log = await page.evaluate(() => JSON.parse(sessionStorage.getItem('voice-log') || '[]'));
  const firstPlay = log.find(e => e.play === '/projects/'), left = log.find(e => e.leave === '/projects/');
  expect(firstPlay, JSON.stringify(log)).toBeTruthy();
  expect(firstPlay.ms).toBe(800);   // the one-second file, at the manifest's speed
  expect(left.at - firstPlay.at).toBeGreaterThanOrEqual(firstPlay.ms - 100);   // the sentence ended before the page changed
  await expect.poll(async () => (await page.evaluate(() => JSON.parse(sessionStorage.getItem('voice-log') || '[]'))).some(e => e.play === '/projects/sfere-cli/'), { timeout: 10000 }).toBe(true);
});

for (const lang of ['en', 'ar']) {
  test(`Tilda's open panel passes WCAG AA (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/' + routes.about[lang]);
    await page.locator('.tilda-launcher').click();
    await expect(page.locator('.tilda-panel')).toBeVisible();
    await settleAnimations(page);
    const result = await new AxeBuilder({ page }).include('.tilda').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([]);
  });
}

test('On a phone the page is hidden, held still and silent behind the open chat', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/tilda/');
  await settle(page);
  // A stand-in for the film: only whether it plays matters here.
  await page.evaluate(() => {
    const v = document.querySelector('video[data-tilda-film]');
    let playing = false;
    Object.defineProperty(v, 'paused', { get: () => !playing });
    v.play = () => { playing = true; return Promise.resolve(); };
    v.pause = () => { playing = false; };
    v.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  const paused = () => page.evaluate(() => document.querySelector('video[data-tilda-film]').paused);
  await expect.poll(paused).toBe(false);
  const scroll = await page.evaluate(() => scrollY);
  await page.locator('.tilda-launcher').dispatchEvent('click');
  await expect(page.locator('.tilda-panel')).toBeVisible();
  await expect(page.locator('main')).toHaveCSS('visibility', 'hidden');
  expect(await paused()).toBe(true);
  // One short line of small print, with no supplier named.
  await expect(page.locator('.tilda-small')).toHaveText('Tilda is an AI and can get things wrong. Chats are saved.');
  await page.locator('.tilda-head-actions button').last().click();
  await expect(page.locator('main')).toHaveCSS('visibility', 'visible');
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await expect.poll(paused).toBe(false);
});

test('On a phone Tilda hides behind the side of the screen while the page scrolls down, and a tap brings her out', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/mykarage/');
  // A long page: her hint bubble comes 40% of the way down, and she never hides while it is up.
  await page.evaluate(() => document.querySelectorAll('.pd-fold').forEach(fold => { fold.open = true; }));
  await settle(page);
  const tilda = page.locator('.tilda');
  const launcher = page.locator('.tilda-launcher');
  // Where she is on the screen: her button's box, as the visitor sees it.
  const onScreen = () => launcher.evaluate(el => { const box = el.getBoundingClientRect(); return { left: box.left, right: box.right, width: innerWidth }; });
  const home = await onScreen();
  expect(home.right).toBeLessThanOrEqual(home.width);
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 500);
  await expect(tilda).toHaveClass(/is-peeking/);
  // Most of her is past the right edge, part of her still shows, and the page gets no wider.
  await expect.poll(async () => (await onScreen()).right).toBeGreaterThan(home.width + 30);
  expect((await onScreen()).left).toBeLessThan(home.width - 20);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(tilda).not.toHaveClass(/is-peeking/, { timeout: 4000 });   // stopped for a moment
  await page.mouse.wheel(0, 500);
  await expect(tilda).toHaveClass(/is-peeking/);
  await page.mouse.wheel(0, -200);
  await expect(tilda).not.toHaveClass(/is-peeking/, { timeout: 1000 });

  // A tap on the part that peeks out brings her out and opens nothing; the next tap opens the chat.
  await page.mouse.wheel(0, 500);
  await expect(tilda).toHaveClass(/is-peeking/);
  await expect.poll(async () => (await onScreen()).right).toBeGreaterThan(home.width + 30);
  const walker = await page.locator('.tilda-walker').boundingBox();
  await page.mouse.click(390 - 8, walker.y + 40);
  await expect(tilda).not.toHaveClass(/is-peeking/);
  await expect(page.locator('.tilda-panel')).toBeHidden();
  await expect.poll(async () => (await onScreen()).right).toBeLessThanOrEqual(home.width);
  await launcher.click();
  await expect(page.locator('.tilda-panel')).toBeVisible();
});

test('A case study ends with WhatsApp and the next project, and Back still reaches the list', async ({ page }) => {
  await page.goto('/projects/');
  await active(page).locator('[data-project-open="project-mykarage"]').click();
  await expect(page).toHaveURL(/\/projects\/mykarage\/$/);
  const ask = active(page).locator('.pd-end .js-wa');
  expect(decodeURIComponent(await ask.getAttribute('href'))).toContain('I saw "My Karage" on your site');
  await active(page).locator('.pd-next').click();
  await expect(page).toHaveURL(/\/projects\/turathiyat\/$/);
  await active(page).locator('[data-project-back]').click();
  await expect(page).toHaveURL(/\/projects\/$/);
  // Opened directly, with no list behind it: Back goes to Projects, not to the previous case study.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/projects/mykarage/');
  await active(page).locator('.pd-next').click();
  await expect(page).toHaveURL(/\/projects\/turathiyat\/$/);
  await active(page).locator('[data-project-back]').click();
  await expect(page).toHaveURL(/\/projects\/$/);
});

test('On a phone only Home opens with the full profile card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.sidebar .cert-chip')).toBeVisible();
  for (const path of ['/projects/', '/contact/index-ar.html', '/projects/mykarage/']) {
    await page.goto(path);
    expect((await page.locator('.sidebar').boundingBox()).height).toBeLessThan(80);
    await expect(page.locator('.sidebar [data-lang-toggle]')).toBeVisible();
  }
});

test('A finger that scrolls over a card is not counted as a click, a tap is', async ({ browser }) => {
  // data-track-event used to fire on pointerdown, so every scroll that started on a card
  // counted as an open or a WhatsApp tap (174 reported project opens for 12 real ones).
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:8765', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.route(/umami\.is|clarity\.ms|googletagmanager\.com|google-analytics\.com|posthog\.com|wa\.me/, route => route.abort());
  const page = await context.newPage();
  await page.addInitScript(() => { window.umami = { track: name => { const hits = JSON.parse(sessionStorage.getItem('hits') || '[]'); sessionStorage.setItem('hits', JSON.stringify([...hits, name])); } }; });
  const hits = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('hits') || '[]').filter(name => !name.startsWith('guide-')));
  await page.goto('/skills/'); await settle(page);
  const door = page.locator('.door').nth(1);
  const box = await door.boundingBox();
  const touch = await context.newCDPSession(page);
  const x = box.x + 80, y = box.y + box.height / 2;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 20 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
  expect(await hits()).toEqual([]);
  const link = door.locator('.door-link');
  expect(decodeURIComponent(await link.getAttribute('href'))).toContain('"Build my app or website"');
  await page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));   // count the tap, stay on the page
  await door.tap();
  await expect.poll(hits).toEqual(['service-whatsapp']);
  await context.close();
});

test('Projects shows six first, opens the rest on request, and Back keeps them open', async ({ page }) => {
  await page.goto('/projects/'); await settle(page);
  const shown = page.locator('.project-item:visible');
  await expect(shown).toHaveCount(6);
  await expect(shown.locator('.project-title')).toHaveText(['Tilda, my AI assistant', 'Jamaatna', 'My Karage', 'Turathiyat', 'Karage Kash', 'Sfere CLI & MCP']);
  const button = page.locator('[data-show-all]');
  expect(await button.textContent()).toContain('(' + await page.locator('.project-item').count() + ')');
  // "More work" is folded too, and opens on its heading.
  await expect(page.locator('.more-item').first()).toBeHidden();
  await page.locator('.more-work summary').click();
  await expect(page.locator('.more-item').first()).toBeVisible();
  // A filter always shows every match, and going back to All folds again.
  await page.locator('[data-filter="tools"]').click();
  await expect(shown).toHaveCount(await page.locator('.project-item[data-category="tools"]').count());
  await page.locator('[data-filter="all"]').click();
  await expect(shown).toHaveCount(6);
  await button.click();
  await expect(shown).toHaveCount(19);
  await expect(button).toBeHidden();
  await expect(page.locator('.project-item').nth(6).locator('a')).toBeFocused();
  await page.locator('.portfolio [data-project-open="project-wanas"]').click();
  await expect(page).toHaveURL(/\/projects\/wanas-tea\/$/);
  await page.goBack();
  await expect(shown).toHaveCount(19);
});

test('A case study folds its sections, and Tilda opens the one she points at', async ({ page }) => {
  await page.goto('/projects/jamaatna/'); await settle(page);
  await expect(page.locator('.pd-fold')).toHaveCount(6);
  await expect(page.locator('.pd-fold[open]')).toHaveCount(0);
  await expect(page.locator('.facts [data-i18n="result.jamaatna"]')).toHaveText('5+ events, 1,000+ guests');
  await page.locator('.pd-fold summary').first().click();
  await expect(page.locator('[data-i18n="pd.jamaatna.overview"]')).toBeVisible();
  await page.route('**/api/chat', route => route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: sse([
    ['text', { t: 'Here is what shipped.' }], ['action', { type: 'show', page: 'project-jamaatna', anchor: 'key:pd.features' }], ['done', {}]]) }));
  await page.locator('.tilda-launcher').click();
  await page.locator('.tilda-input').fill('What shipped?');
  await page.locator('.tilda-input').press('Enter');
  await expect(page.locator('.pd-fold.tilda-highlight[open] [data-i18n="pd.features"]')).toHaveCount(1);
});

for (const lang of ['en', 'ar']) {
  test(`WhatsApp is on the first screen of a small phone, with nothing over it (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto('/' + routes.about[lang]); await settle(page);
    await page.waitForTimeout(1500);   // past Tilda's first wave
    const button = page.locator('[data-track-event="home-whatsapp"]');
    const free = await button.evaluate(el => {
      const box = el.getBoundingClientRect();
      return [[box.left + 8, box.top + 4], [box.right - 8, box.top + 4], [box.left + 8, box.bottom - 4], [box.right - 8, box.bottom - 4]]
        .every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
    });
    expect(free).toBe(true);
    await expect(page.locator('.tilda-nudge')).toBeHidden();
    await page.mouse.wheel(0, 700);
    await expect(page.locator('.tilda-nudge')).toBeVisible({ timeout: 5000 });
  });
}

for (const lang of ['en', 'ar']) {
  test(`The profile photo leads to Home in the same language (${lang})`, async ({ page }) => {
    const homeURL = new URL(routes.about[lang], 'http://127.0.0.1:8765/').href;
    for (const key of ['projects', 'project-saleh', 'about']) {
      await page.goto('/' + routes[key][lang]); await settle(page);
      await page.locator('.avatar-box img').click();
      await page.waitForTimeout(500);   // long enough for a navigation to start and commit
      expect(page.url()).toBe(homeURL);
      await expect(active(page)).toHaveAttribute('data-page', 'about');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
    }
    await page.goto('/' + routes.projects[lang] + '?formal'); await settle(page);
    await page.locator('.avatar-box img').click();
    await expect(active(page)).toHaveAttribute('data-page', 'about');
    await expect(page).toHaveURL(/formal/);
  });
}

test('The pricing page still opens by its direct URL and stays out of search', async ({ page }) => {
  const response = await page.goto('/portfolio-pricing/');
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/portfolio-pricing\/$/);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

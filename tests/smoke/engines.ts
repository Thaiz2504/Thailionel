import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import next from 'next';
import { chromium, firefox, webkit } from 'playwright';
import { fixture, state, tripId } from './browser-fixture.ts';

const engines = {
  chrome: () => chromium.launch({ channel: 'chrome' }),
  msedge: () => chromium.launch({ channel: 'msedge' }),
  firefox: () => firefox.launch(),
  webkit: () => webkit.launch(),
};
const target = process.argv[2] ?? 'chrome';
assert.ok(Object.hasOwn(engines, target), 'Chọn chrome, msedge, firefox hoặc webkit');
const app = next({ dev: false, hostname: '127.0.0.1' });
const handle = app.getRequestHandler();
state.authenticated = state.created = true;
const server = createServer((req, res) => {
  const url = req.url ?? '/';
  if (!url.startsWith('/api/')) return void handle(req, res);
  if (req.method !== 'GET') {
    res.writeHead(405).end();
    return;
  }
  const result = fixture('GET', url, {});
  res.writeHead(result.status ?? 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(result.body));
});
try {
  await app.prepare();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const browser = await engines[target as keyof typeof engines]();
  try {
    const page = await browser.newPage({
      baseURL: 'http://127.0.0.1:' + address.port,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(15000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.name));
    await page.addInitScript(() => {
      if (location.pathname === '/' && PerformanceObserver.supportedEntryTypes.includes('event')) {
        let longest = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as PerformanceEventTiming[]) {
            if (!entry.interactionId || entry.duration <= longest) continue;
            longest = entry.duration;
            const target = entry.target instanceof Element ? entry.target.closest('button,input') : null;
            const control = target?.matches('.mobile-menu-toggle')
              ? 'menu'
              : target?.matches('#idea-search')
                ? 'search'
                : target?.matches('[data-filter-remove]')
                  ? 'filter'
                  : 'other';
            sessionStorage.setItem(
              'slowest-event',
              JSON.stringify({
                control,
                event: entry.name,
                durationMs: longest,
                inputDelayMs: Math.round(entry.processingStart - entry.startTime),
                handlerMs: Math.round(entry.processingEnd - entry.processingStart),
              }),
            );
          }
        }).observe({ type: 'event' });
      }
      if (location.pathname === '/')
        window.addEventListener('ck-vital', (e) => {
          const { name, value } = (e as CustomEvent).detail;
          sessionStorage.setItem('lab-' + name, String(value));
        });
    });
    await page.goto('/');
    await page.waitForSelector('html[data-motion="paused"]');
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const menu = page.locator('.mobile-menu-toggle');
    await menu.tap();
    await page.locator('#mobile-navigation').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.locator('#mobile-navigation').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.classList.contains('mobile-menu-toggle'));
    await page.locator('#idea-search').fill('bien');
    await page.locator('[data-filter-remove=query]').click();
    assert.equal(await page.locator('#idea-search').inputValue(), '');
    for (const [url, selector] of [
      ['/trips', '.trip-result-row'],
      ['/trips/' + tripId, '.trip-hero'],
      ['/account', '#profile-name'],
    ] as const) {
      await page.goto(url);
      await page.locator(selector).first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), url);
    }
    await page.locator('#profile-name').fill('Hải Anh');
    const avatar = page.locator('.account-options button').first();
    assert.equal(await avatar.textContent(), 'H');
    assert.equal(await avatar.getAttribute('aria-label'), 'Dùng chữ cái đầu H');
    assert.deepEqual(errors, []);
    const metrics = await page.evaluate(() =>
      Object.fromEntries(
        Object.keys(sessionStorage)
          .filter((key) => key.startsWith('lab-'))
          .map((key) => [key.slice(4), Number(sessionStorage.getItem(key))]),
      ),
    );
    mkdirSync('.next/browser-artifacts', { recursive: true });
    const slowestEvent = await page.evaluate(() =>
      JSON.parse(sessionStorage.getItem('slowest-event') ?? 'null'),
    );
    const report = { target, version: browser.version(), width: 390, home: metrics, slowestEvent };
    writeFileSync('.next/browser-artifacts/engine-' + target + '.json', JSON.stringify(report, null, 2));
    console.log(report);
    if (target === 'chrome' || target === 'msedge')
      for (const key of ['LCP', 'CLS', 'INP']) assert.ok(Number.isFinite(metrics[key]), key);
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  server.close();
  server.closeAllConnections();
  await app.close();
}

// Compare two local stores with the same browser, viewport and readiness signal.
// Arguments are an app id and a directory containing its *original built* index.html.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { resolve } from 'node:path';
import { target } from '../../scripts/targets.mjs';
const [id, original] = process.argv.slice(2);
const app = target(id);
assert(original && id !== 'portal');
const port = Number(process.env.CG_PREVIEW_PORT ?? 18199);
async function sample(before) {
  const server = await preview({
    root: process.cwd(),
    configFile: false,
    build: { outDir: resolve(before ? original : 'out') },
    appType: 'mpa',
    preview: { host: '127.0.0.1', port, strictPort: true },
  });
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1200, height: app.format === 'canvas' ? 760 : 750 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.setDefaultTimeout(90000);
    if (app.format === 'canvas')
      await page.addInitScript(() => {
        localStorage.setItem('cg-lang', 'en');
        localStorage.setItem('carrick.snooker.preferences.v1', '{"view":"2d"}');
      });
    const url = before ? (app.format === 'canvas' ? '/#/' + app.name : '/') : app.prefix;
    await page.goto('http://127.0.0.1:' + port + url, { waitUntil: app.format === 'canvas' ? 'commit' : 'load' });
    if (app.format === 'canvas')
      await page.waitForFunction((id) => {
        const c = document.querySelector('#gameCanvas');
        return (
          c?.dataset.gameId === id &&
          c.dataset.gameRunning === 'true' &&
          !document.querySelector('#loadingOverlay').classList.contains('active')
        );
      }, app.name);
    if (id === 'fps') {
      await page.locator('#formats button').first().waitFor();
      await page.locator('[data-do=play]').click();
      await page.locator('#field').waitFor();
      await page.locator('#loading').waitFor({ state: 'hidden' });
    }
    if (id === 'reality') {
      await page.locator('.choice').first().click();
      await page.locator('.start').click();
      await page.waitForURL('**/bantian.html');
      await page.locator('#switchCity:visible, #mapSwitch:visible, #openAtlas:visible').first().waitFor();
    }
    if (id === 'utopia') await page.locator('#loading').waitFor({ state: 'hidden' });
    const stats = await page.evaluate(async () => {
      const next = () => new Promise((done) => requestAnimationFrame(done));
      await next();
      const start = Math.round(performance.now()),
        times = [];
      let prev = await next();
      for (let i = 0; i < 20; i++) {
        const t = await next();
        times.push(t - prev);
        prev = t;
      }
      const r = performance.getEntriesByType('resource');
      return {
        start,
        frame: +times.sort((a, b) => a - b)[10].toFixed(1),
        req: r.length,
        bytes: r.reduce((n, x) => n + x.transferSize, 0),
      };
    });
    console.log(JSON.stringify({ id, before, ...stats, errors }));
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await server.close();
  }
}
// Alternate order to avoid assigning all late-session thermal drift to one build.
for (const before of [true, false, false, true]) await sample(before);

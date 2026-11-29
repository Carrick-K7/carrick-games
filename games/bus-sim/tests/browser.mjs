import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.BUS_URL || 'http://127.0.0.1:5188/bus';
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [], external = [];
page.on('pageerror', error => errors.push(error.message));
page.on('request', request => { if (new URL(request.url()).origin !== new URL(base).origin) external.push(request.url()); });
const assert = (condition, message) => { if (!condition) throw new Error(message); };
mkdirSync(resolve('test-results'), { recursive: true });
try {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), { timeout: 30000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().loadedChunks.length > 0, { timeout: 30000 });
  assert(await page.title() === 'Carrick Bus Sim · 深圳 M288', 'Wrong page title');
  assert(await page.locator('#station-list li').count() === 31, 'Expected 31 stations');
  assert((await page.locator('#current-stop').textContent()).includes('坂田旭景佳园总站'), 'Wrong initial station');
  assert((await page.locator('#next-stop').textContent()).includes('五园小学'), 'Wrong next station');
  await page.locator('#toggle').click();
  let state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(20));
  assert(state.travelledMeters > 0, 'Bus did not move');
  assert(state.speedKmh > 0, 'Bus did not accelerate');
  await page.locator('#toggle').click();
  const paused = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().distance);
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(30));
  assert(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().distance) === paused, 'Pause did not freeze the bus');
  for (const view of ['street', 'overview', 'follow']) {
    await page.locator(`[data-view="${view}"]`).click();
    assert(await page.locator(`[data-view="${view}"]`).getAttribute('aria-pressed') === 'true', `View ${view} did not activate`);
    assert(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().view) === view, `Scene view ${view} mismatch`);
  }
  await page.screenshot({ path: resolve('test-results/bus-sim-follow.png'), fullPage: true });
  await page.locator('#reset').click();
  state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  assert(state.travelledMeters === 0 && state.currentStop.sequence === 1, 'Reset did not restore the route');
  await page.locator('[data-view="overview"]').click();
  await page.screenshot({ path: resolve('test-results/bus-sim-overview.png'), fullPage: true });
  await page.locator('#toggle').click();
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(7200));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().loadedChunks.length > 0, { timeout: 30000 });
  state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  assert(state.finished && state.currentStop.sequence === 31, 'Bus did not complete all 31 stops');
  assert(state.loadedChunks.length <= 9, 'Loaded chunk set is not bounded');
  assert(state.nextStop === null && state.speedKmh === 0, 'Bus did not stop at the terminus');
  assert(errors.length === 0, `Browser errors: ${errors.join('; ')}`);
  assert(external.length === 0, `Unexpected external requests: ${external.join(', ')}`);
  console.log(JSON.stringify({ result: 'passed', title: await page.title(), stops: 31, completedDistanceMeters: state.travelledMeters, loadedChunks: state.loadedChunks.length, externalRequests: external.length, browserErrors: errors.length }, null, 2));
} finally {
  await browser.close();
}

// 抓隔离车厢渲染（interiorAudit）、开门侧视正交帧与车厢内视，用于人工核对车厢布局与踏步。
//
//   node games/bus-sim/scripts/capture-cabin.mjs [tag]
//
// Needs a dev server on BUS_URL (default http://127.0.0.1:5188/bus).
// Output: test-results/realism-capture/<tag>/cabin/{cabin-isolated,door-open-side,cabin-view}.png.
// test-results is git-ignored; copy the frames worth keeping into docs/ with the change that
// produced them.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const url = process.env.BUS_URL ?? 'http://127.0.0.1:5188/bus';
const dir = resolve('test-results/realism-capture', process.argv[2] ?? 'cabin', 'cabin');
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', error => errors.push('pageerror: ' + error.message));
page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });

await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  const handle = window.__CARRICK_BUS_SIM__;
  return Boolean(handle && handle.getState() && Number.isFinite(handle.loadingAudit()?.metrics?.firstRoadFrameAt));
}, { timeout: 300_000 });
await page.keyboard.press('Space');
await page.waitForTimeout(800);
await page.evaluate(() => window.__CARRICK_BUS_SIM__.setQuality('high'));
await page.waitForTimeout(1200);

const save = (name, result) => {
  if (!result || typeof result.dataUrl !== 'string') {
    console.log('[cabin] no dataUrl for', name);
    return;
  }
  writeFileSync(resolve(dir, name), Buffer.from(result.dataUrl.split(',')[1], 'base64'));
  console.log('[cabin] wrote', name);
};

const audit = await page.evaluate(() => window.__CARRICK_BUS_SIM__.interiorAudit());
save('cabin-isolated.png', audit);
console.log('[cabin] counts', JSON.stringify(audit?.counts));
console.log('[cabin] ratio', audit?.ratio, 'seats', audit?.seats, 'poles', audit?.verticalPoles, 'bars', audit?.horizontalBars, 'floor', audit?.floor);
save('door-open-side.png', await page.evaluate(() => window.__CARRICK_BUS_SIM__.orthographicSnapshot('side', { doorsOpen: true })));
save('cabin-view.png', await page.evaluate(() => window.__CARRICK_BUS_SIM__.interiorView()));
console.log('[cabin] errors:', errors.length, errors.slice(0, 5).join(' | '));
await browser.close();

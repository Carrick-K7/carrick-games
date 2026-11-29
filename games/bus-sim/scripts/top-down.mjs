// Orthographic top-down proof frame for the lane-width question.
//
// Renders the current build from directly above the bus with an orthographic camera and
// burns a 1 m grid plus a 10 m scale bar into the image, so 2.5 m bus / 3.5 m lane can be
// counted instead of eyeballed from an oblique view.
//
// Usage:
//   BUS_URL=http://127.0.0.1:5199/bus node scripts/top-down.mjs \
//     --distance 7317 --width 24 --quality high --out test-results/ratio-top-ortho.png
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const base = process.env.BUS_URL || 'http://127.0.0.1:5199/bus';
const distance = Number(option('distance', '7317'));
const widthMeters = Number(option('width', '24'));
const quality = option('quality', 'high');
const out = resolve(option('out', 'test-results/ratio-top-ortho.png'));
const title = option('title', `正交俯视 · 1 m 网格 · 里程 ${Math.round(distance)} m`);

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
try {
  await page.addInitScript(level => { try { localStorage.setItem('ds-bus-quality', level); } catch {} }, quality);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), { timeout: 60000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().loadedChunks.length > 0, { timeout: 60000 });
  await page.locator('[data-bus="toggle"]').click();
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setFramePaused(true));
  await page.evaluate(value => window.__CARRICK_BUS_SIM__.setDistance(value), distance);
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().pendingChunks === 0 && window.__CARRICK_BUS_SIM__.getState().queuedChunks === 0, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const shot = await page.evaluate(({ d, w, t }) => window.__CARRICK_BUS_SIM__.topDownSnapshot({ distance: d, widthMeters: w, title: t }), { d: distance, w: widthMeters, t: title });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(shot.dataUrl.split(',')[1], 'base64'));
  console.log(JSON.stringify({
    result: 'captured', out, distance: shot.distance, widthMeters: shot.widthMeters,
    heightMeters: shot.heightMeters, pixelsPerMetre: shot.pixelsPerMetre, gridStepM: shot.gridStepM, quality, pageErrors,
  }, null, 2));
  if (pageErrors.length) process.exitCode = 1;
} finally {
  await browser.close();
}

// Records a short one-take follow-camera clip from the local preview.
// Usage: BUS_QUALITY=medium BUS_SECONDS=30 node scripts/record-follow.mjs
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.BUS_URL || 'http://127.0.0.1:5188/bus';
const quality = process.env.BUS_QUALITY || 'medium';
const seconds = Number(process.env.BUS_SECONDS || 30);
const startMeters = Number(process.env.BUS_START_M || 0);
const rawDir = resolve('test-results/record-raw');
const outMp4 = resolve('test-results/bus-v2-follow.mp4');
mkdirSync(rawDir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1,
  recordVideo: { dir: rawDir, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.addInitScript(level => { try { localStorage.setItem('ds-bus-quality', level); } catch {} }, quality);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), { timeout: 30000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM__.getState().loadedChunks.length > 0, { timeout: 30000 });
  await page.waitForTimeout(2500);
  if (startMeters > 0) {
    await page.evaluate(distance => window.__CARRICK_BUS_SIM__.setDistance(distance), startMeters);
    await page.waitForTimeout(2000);
  }
  await page.locator('[data-bus="toggle"]').click();
  await page.waitForTimeout(seconds * 1000);
  const state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  const video = page.video();
  await context.close();
  const raw = await video.path();
  // Drop the load/warm-up portion, encode a broadly playable H.264 file.
  execFileSync('ffmpeg', ['-y', '-ss', '4', '-i', raw, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', outMp4], { stdio: 'ignore' });
  rmSync(raw, { force: true });
  console.log(JSON.stringify({ result: 'recorded', path: outMp4, quality, seconds, travelledMeters: state.travelledMeters, currentStop: state.currentStop.sequence, speedKmh: state.speedKmh, pageErrors: errors }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
}

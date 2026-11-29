// Deterministic 30 fps corner clip from the real preview.
// Playwright's real-time video is unusable on the server's software renderer
// (about 1 fps at high quality), so this script advances the simulation by
// exactly 1/30 s per rendered stage frame and encodes those frames. That is a
// recording of the actual game frames, not an interpolated animation.
// Usage: BUS_URL=... BUS_START_M=9700 BUS_CORNER_SECONDS=6 node scripts/record-corner.mjs
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.BUS_URL || 'http://127.0.0.1:5199/bus';
const startMeters = Number(process.env.BUS_START_M || 9700);
const seconds = Math.min(12, Math.max(4, Number(process.env.BUS_CORNER_SECONDS || 6)));
const quality = process.env.BUS_QUALITY || 'low';
const fps = 30;
const frameDir = resolve('test-results/corner-frames');
const output = resolve(process.env.BUS_CORNER_OUT || 'test-results/bus-030-corner.mp4');
rmSync(frameDir, { recursive: true, force: true }); mkdirSync(frameDir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.addInitScript(level => { try { localStorage.setItem('ds-bus-quality', level); } catch {} }, quality);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), { timeout: 30000 });
  await page.evaluate(distance => { window.__CARRICK_BUS_SIM__.setDistance(distance); window.__CARRICK_BUS_SIM__.setView('follow'); }, startMeters);
  // Wait for the full 3x3 chunk ring, not just the first chunk: at high/ultra a missing
  // neighbour would be recorded as a hole and misread as a surface regression.
  await page.waitForFunction(() => {
    const state = window.__CARRICK_BUS_SIM__.getState();
    return state.loadedChunks.length > 0 && state.pendingChunks === 0 && state.queuedChunks === 0;
  }, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.locator('[data-bus="toggle"]').click();
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setFramePaused(true));
  const headings = [];
  for (let frame = 0; frame < seconds * fps; frame++) {
    const state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.step(1 / 30));
    headings.push({ t: state.clockSeconds, heading: state.heading, speed: state.speedKmh, distance: state.distance });
    await page.locator('.stage').screenshot({ path: resolve(frameDir, `frame-${String(frame).padStart(4, '0')}.png`) });
  }
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.setFramePaused(false));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', resolve(frameDir, 'frame-%04d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output], { stdio: 'inherit' });
  const start = headings[0], end = headings.at(-1);
  console.log(JSON.stringify({
    result: 'recorded', output, seconds, quality: await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().quality), fps, frames: headings.length,
    start: { t: start.t, distance: start.distance, speed: start.speed, heading: start.heading },
    end: { t: end.t, distance: end.distance, speed: end.speed, heading: end.heading },
    headingChangeDeg: Number(((end.heading - start.heading) * 180 / Math.PI).toFixed(1)),
    pageErrors: errors,
  }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally { await browser.close(); }

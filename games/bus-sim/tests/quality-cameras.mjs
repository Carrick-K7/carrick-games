#!/usr/bin/env node
/**
 * Fixed-camera evidence set: ten deterministic views, one PNG each, plus a manifest
 * with SHA-256 so a before/after pair can be compared per camera instead of by eye.
 *
 * Same script on two builds = same-angle before/after (both runs use the same
 * wait pattern, so the smoothing converges before the shot).
 *
 * Usage (serialize with the host browser lock):
 *   node tests/with-browser-lock.mjs node games/bus-sim/tests/quality-cameras.mjs --out /root/bus-quality-evidence/after
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../../..');
const PORT = Number(process.env.CG_CAM_PORT ?? 8101);
const BASE = `http://127.0.0.1:${PORT}`;
const args = process.argv.slice(2);
const outFlag = args.indexOf('--out');
const OUT = resolve(outFlag >= 0 ? args[outFlag + 1] : '/root/bus-quality-evidence/shots');
const qualityFlag = args.indexOf('--quality');
const QUALITY = qualityFlag >= 0 ? args[qualityFlag + 1] : null; // null = whatever the machine picks
const lookFlag = args.indexOf('--look');
const LOOK = lookFlag >= 0 ? args[lookFlag + 1] : null; // null = default path
const queryFlag = args.indexOf('--query');
const QUERY = queryFlag >= 0 ? args[queryFlag + 1] : ''; // extra URL query, e.g. shadows=0
mkdirSync(OUT, { recursive: true });

/** name, line, route distance (m), view, optional orbit (yaw, pitch, zoom). */
const CAMERAS = [
  { name: 'm288-start-follow', line: 'm288', distance: 0, view: 'follow' },
  { name: 'm288-start-overview', line: 'm288', distance: 0, view: 'overview' },
  { name: 'm288-1200-follow', line: 'm288', distance: 1200, view: 'follow' },
  { name: 'm288-1200-street', line: 'm288', distance: 1200, view: 'street' },
  { name: 'm288-5000-follow', line: 'm288', distance: 5000, view: 'follow' },
  { name: 'm288-5000-look-right', line: 'm288', distance: 5000, view: 'follow', orbit: [0.7, 0.12, 1] },
  { name: 'm198-inbound-terminal-follow', line: 'm198-inbound', distance: 0, view: 'follow' },
  { name: 'm198-inbound-1500-overview', line: 'm198-inbound', distance: 1500, view: 'overview' },
  { name: 'm584-3000-follow', line: 'm584', distance: 3000, view: 'follow' },
  { name: 'm584-inbound-2000-street', line: 'm584-inbound', distance: 2000, view: 'street' },
];

function startPreview() {
  return spawn(resolve(ROOT, 'node_modules/.bin/vite'), ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
}
async function waitForPreview(timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try { if ((await fetch(`${BASE}/manifest.json`)).ok) return; } catch { /* not up */ }
    await new Promise(resolvePromise => setTimeout(resolvePromise, 300));
  }
  throw new Error('preview server did not start');
}
async function waitRevealed(page) {
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 120_000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit()?.scene?.masked === false, undefined, { timeout: 180_000 });
}
async function settle(page) {
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0 && debug.lod?.building === 0 && debug.lod?.queued === 0;
  }, undefined, { timeout: 120_000 });
}
/** 0.9.x Phase 2-7: the default high/ultra tier mounts the shell asynchronously, so those shots wait. */
async function waitShell(page) {
  await page.waitForFunction(() => {
    const state = window.__CARRICK_BUS_SIM_AUDIT__.shellState?.();
    return !state || !state.active || state.ready;
  }, undefined, { timeout: 120_000 });
}
/**
 * 0.8.x: the game opens on its own start screen, so the camera evidence has to enter the
 * drive screen first. Then freeze only the simulation (`setRunning(false)`): the frame loop
 * keeps rendering with a real dt, so the chase camera still settles, but the bus stays at
 * the exact `setDistance()` pose and two runs can be compared pixel by pixel.
 */
async function enterDrive(page) {
  // A DOM click bypasses Playwright hit-testing: on the 0.8.x start screen the button is
  // visible but a transient overlay can swallow the pointer during a line switch.
  const startOpen = await page.evaluate(() => document.querySelector('[data-bus="line-page"]')?.hidden === false);
  if (startOpen) {
    await page.waitForFunction(() => {
      const button = document.querySelector('[data-bus="line-start"]');
      return button instanceof HTMLButtonElement && !button.disabled;
    }, undefined, { timeout: 60_000 });
    await page.evaluate(() => document.querySelector('[data-bus="line-start"]')?.click());
    await page.waitForFunction(() => document.querySelector('[data-bus="line-page"]')?.hidden === true, undefined, { timeout: 30_000 });
    await page.waitForTimeout(350);
  }
  // R resets the simulation to clock 0 and pauses it, so the two evidence runs share the
  // same signal phase and the bus sits at the exact start pose before setDistance().
  await page.keyboard.press('r');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.setRunning(false));
}

const server = startPreview();
let browser;
const shots = [];
const errors = [];
try {
  await waitForPreview();
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(`${BASE}/?audit=1${LOOK ? `&look=${LOOK}` : ''}${QUERY ? `&${QUERY}` : ''}#/bus-sim`);
  await waitRevealed(page);
  await enterDrive(page);
  if (QUALITY) {
    await page.evaluate(level => window.__CARRICK_BUS_SIM_AUDIT__.setQuality(level), QUALITY);
    await page.waitForFunction(level => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene.quality === level, QUALITY, { timeout: 120_000 });
    await page.waitForFunction(() => {
      const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
      return debug.streamPending === 0 && debug.streamQueued === 0;
    }, undefined, { timeout: 180_000 });
    await waitShell(page);
  }
  let currentLine = 'm288';
  for (const [index, camera] of CAMERAS.entries()) {
    if (camera.line !== currentLine) {
      console.log(`[cam] switch ${currentLine} -> ${camera.line}`);
      await page.evaluate(id => window.__CARRICK_BUS_SIM_AUDIT__.switchLine(id), camera.line);
      await page.waitForFunction(id => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === id, camera.line, { timeout: 120_000 });
      await waitRevealed(page);
      await waitShell(page);
      await enterDrive(page);
      currentLine = camera.line;
    }
    await page.evaluate(({ distance, view, orbit }) => {
      const api = window.__CARRICK_BUS_SIM_AUDIT__;
      api.setDistance(distance);
      api.setView(view);
      api.setOrbit(...(orbit ?? [0, 0, 1]));
    }, camera);
    await page.waitForTimeout(400);
    await settle(page);
    await page.waitForTimeout(1200);
    const file = `cam-${String(index + 1).padStart(2, '0')}-${camera.name}.png`;
    await page.screenshot({ path: resolve(OUT, file) });
    console.log(`[cam] ${index + 1}/${CAMERAS.length} ${file}`);
    const sha256 = createHash('sha256').update(readFileSync(resolve(OUT, file))).digest('hex');
    // 0.5.4 has no `render` block; the shots are the comparison, the numbers are optional.
    const scene = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene);
    const shell = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState?.() ?? null);
    shots.push({ index: index + 1, ...camera, file, sha256, drawCalls: scene.render?.drawCalls ?? null, triangles: scene.render?.triangles ?? null, lighting: scene.lighting ?? null, shell });
  }
  await context.close();
  const manifest = { generatedAt: new Date().toISOString(), cameras: CAMERAS.length, quality: QUALITY ?? 'machine-default', look: LOOK ?? 'default', query: QUERY, shots, errors };
  writeFileSync(resolve(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ out: OUT, shots: shots.map(shot => ({ file: shot.file, sha256: shot.sha256.slice(0, 12), drawCalls: shot.drawCalls })), errors }, null, 1));
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
}

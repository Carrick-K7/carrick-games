#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
const ROOT = resolve(import.meta.dirname, '../../..');
const PORT = 8102, BASE = `http://127.0.0.1:${PORT}`;
const CAMS = [
  { name: 'cam-01-start-follow', line: 'm288', distance: 0, view: 'follow' },
  { name: 'cam-08-terminal-overview', line: 'm198-inbound', distance: 1500, view: 'overview' },
  { name: 'cam-06-look-right', line: 'm288', distance: 5000, view: 'follow', orbit: [0.7, 0.12, 1] },
];
const server = spawn(resolve(ROOT, 'node_modules/.bin/vite'), ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));
let browser;
try {
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/manifest.json`)).ok) break; } catch {} await wait(300); }
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', e => console.log('pageerror', String(e)));
  await page.goto(`${BASE}/?audit=1#/bus-sim`);
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit()?.scene?.masked === false, undefined, { timeout: 240_000 });
  await page.waitForFunction(() => { const d = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug(); return d.streamPending === 0 && d.streamQueued === 0; }, undefined, { timeout: 240_000 });
  let line = 'm288';
  for (const cam of CAMS) {
    if (cam.line !== line) {
      await page.evaluate(id => window.__CARRICK_BUS_SIM_AUDIT__.switchLine(id), cam.line);
      await page.waitForFunction(id => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === id, cam.line, { timeout: 120_000 });
      await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit()?.scene?.masked === false, undefined, { timeout: 180_000 });
      line = cam.line;
    }
    await page.evaluate(({ distance, view, orbit }) => {
      const api = window.__CARRICK_BUS_SIM_AUDIT__;
      api.setDistance(distance); api.setView(view); api.setOrbit(...(orbit ?? [0, 0, 1]));
    }, cam);
    await page.waitForTimeout(600);
    await page.waitForFunction(() => { const d = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug(); return d.streamPending === 0 && d.streamQueued === 0; }, undefined, { timeout: 120_000 });
    await page.waitForTimeout(800);
    const attribution = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.drawAttribution());
    console.log(cam.name, JSON.stringify(attribution));
  }
} finally { await browser?.close().catch(() => {}); server.kill('SIGTERM'); }

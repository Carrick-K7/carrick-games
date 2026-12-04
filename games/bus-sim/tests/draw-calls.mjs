#!/usr/bin/env node
/**
 * 0.5.5 M2 draw-call baseline: load each line, let the stream settle, report the
 * renderer's steady-state frame cost. Same script before/after the instancing change.
 *
 * Usage (serialize with the host browser lock):
 *   node tests/with-browser-lock.mjs node games/bus-sim/tests/draw-calls.mjs [--out file.json]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../../..');

const PORT = Number(process.env.CG_DRAW_PORT ?? 8099);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = resolve(process.env.CG_DRAW_OUT ?? '/root/bus-draw-evidence');
const args = process.argv.slice(2);
const outFlag = args.indexOf('--out');
mkdirSync(OUT, { recursive: true });

const LINES = process.env.CG_DRAW_LINES ? process.env.CG_DRAW_LINES.split(',') : ['m288', 'm288-inbound', 'm198', 'm198-inbound', 'm584', 'm584-inbound'];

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

async function waitAudit(page) {
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 120_000 });
  await page.waitForFunction(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return Boolean(audit?.scene && audit.scene.masked === false);
  }, undefined, { timeout: 180_000 });
}

async function settle(page) {
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    const lod = debug?.lod;
    return Boolean(lod) && debug.streamPending === 0 && debug.streamQueued === 0 && lod?.building === 0 && lod?.queued === 0;
  }, undefined, { timeout: 120_000 });
  await page.waitForTimeout(400);
}

const server = startPreview();
let browser;
try {
await waitForPreview();
browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
await page.goto(`${BASE}/?audit=1#/bus-sim`);
await waitAudit(page);
const results = [];
for (const line of LINES) {
  if (line !== 'm288') {
    await page.evaluate(id => window.__CARRICK_BUS_SIM_AUDIT__.switchLine(id), line);
    await page.waitForFunction(id => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === id, line, { timeout: 120_000 });
    await page.waitForFunction(id => {
      const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
      return Boolean(audit?.scene && audit.scene.masked === false);
    }, line, { timeout: 180_000 });
  }
  await settle(page);
  const sample = await page.evaluate(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return {
      render: audit.scene.render ?? null,
      tiers: audit.scene.tiers,
      meshed: audit.scene.meshed,
      lod: audit.scene.lod ? { mode: audit.scene.lod.mode, active: audit.scene.lod.active, baseGroups: audit.scene.lod.baseGroups } : null,
      geometry: audit.scene.geometry ? { builds: audit.scene.geometry.builds, workerBuilds: audit.scene.geometry.workerBuilds } : null,
      stream: debug ? { loaded: debug.streamLoaded, pending: debug.streamPending, queued: debug.streamQueued } : null,
    };
  });
  results.push({ line, ...sample });
}
await context.close();
await browser.close();
const report = { generatedAt: new Date().toISOString(), results, errors };
const path = outFlag >= 0 ? resolve(args[outFlag + 1]) : resolve(OUT, 'draw-calls.json');
writeFileSync(path, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out: path, results }, null, 1));
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
}

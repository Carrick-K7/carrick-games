#!/usr/bin/env node
/**
 * 0.5.4 M2 LOD A/B: same drive, same sampling, `?lod=legacy` (0.5.3 tiered single build)
 * vs the default layered path. Reports how many chunk geometry builds the stream paid
 * for over the same 2 km walk and how often the near-detail layer attached/dropped.
 *
 * Also writes fixed-angle screenshots at route 0 m and 1200 m for both variants, and
 * (with --prod) the live 0.5.3 production start frame for the before/after pair.
 *
 * Usage (serialize with the host browser lock):
 *   node tests/with-browser-lock.mjs node games/bus-sim/tests/lod-ab.mjs
 *   node tests/with-browser-lock.mjs node games/bus-sim/tests/lod-ab.mjs --prod
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../../..');
const PORT = Number(process.env.CG_LOD_PORT ?? 8098);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR = resolve(process.env.CG_LOD_OUT ?? '/root/bus-lod-evidence');
const PROD_URL = 'https://games.carrick7.com/#/bus-sim';
const STEP_M = Number(process.env.CG_LOD_STEP ?? 50);
const END_M = Number(process.env.CG_LOD_END ?? 2000);

const args = process.argv.slice(2);
const WITH_PROD = args.includes('--prod');
mkdirSync(OUT_DIR, { recursive: true });

function startPreview() {
  const bin = resolve(ROOT, 'node_modules/.bin/vite');
  return spawn(bin, ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
}

async function waitForPreview(timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      if ((await fetch(`${BASE}/manifest.json`)).ok) return;
    } catch { /* not up yet */ }
    await new Promise(resolvePromise => setTimeout(resolvePromise, 300));
  }
  throw new Error('preview server did not start');
}

async function waitAudit(page) {
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 120_000 });
  await page.waitForFunction(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return audit?.scene && audit.scene.masked === false;
  }, undefined, { timeout: 240_000 });
  await page.waitForFunction(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return audit.scene.dataLoaded >= audit.scene.dataTotal;
  }, undefined, { timeout: 240_000 });
}

async function settle(page) {
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    const lod = debug?.lod;
    return Boolean(lod) && debug.streamPending === 0 && debug.streamQueued === 0 && lod.building === 0 && lod.queued === 0;
  }, undefined, { timeout: 120_000 });
}

async function snapshot(page) {
  return page.evaluate(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    const state = window.__CARRICK_BUS_SIM_AUDIT__.getState();
    return {
      lod: audit.scene.lod,
      geometryBuilds: audit.scene.geometry?.builds ?? 0,
      geometryWorkerBuilds: audit.scene.geometry?.workerBuilds ?? 0,
      tiers: audit.scene.tiers,
      streamLoaded: debug?.streamLoaded ?? 0,
      drawCalls: audit.scene.drawCalls ?? null,
      x: state?.x ?? null, y: state?.y ?? null, distance: state?.distance ?? null,
    };
  });
}

async function runVariant(browser, label, query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(`${BASE}/?audit=1${query}#/bus-sim`);
  await waitAudit(page);
  await settle(page);
  const first = await snapshot(page);
  const samples = [];
  for (let distance = 0; distance <= END_M; distance += STEP_M) {
    await page.evaluate(d => window.__CARRICK_BUS_SIM_AUDIT__.setDistance(d), distance);
    await page.waitForTimeout(300);
    await settle(page);
    samples.push({ atM: distance, ...(await snapshot(page)) });
  }
  const last = samples[samples.length - 1];
  const result = {
    variant: label,
    start: first,
    end: last,
    geometryBuilds: last.geometryBuilds,
    geometryWorkerBuilds: last.geometryWorkerBuilds,
    baseBuilds: last.lod.baseBuilds,
    layerBuilds: last.lod.layerBuilds,
    layerDrops: last.lod.layerDrops,
    baseGroups: last.lod.baseGroups,
    activeLayers: last.lod.active,
    desiredLayers: last.lod.desired,
    tiers: last.tiers,
    samples: samples.map(sample => ({
      atM: sample.atM, builds: sample.geometryBuilds, base: sample.lod.baseBuilds,
      layer: sample.lod.layerBuilds, drops: sample.lod.layerDrops, tiers: sample.tiers,
    })),
    errors,
  };

  // Fixed-angle pair: route start and 1200 m in follow view (the camera is deterministic).
  for (const distance of [0, 1200]) {
    await page.evaluate(d => window.__CARRICK_BUS_SIM_AUDIT__.setDistance(d), distance);
    await page.waitForTimeout(400);
    await settle(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: resolve(OUT_DIR, `bus-0.5.4-${label}-${distance}m.png`) });
  }
  await context.close();
  return result;
}

async function runProduction(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto(PROD_URL);
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#gameCanvas');
    return canvas?.getAttribute('data-game-running') === 'true';
  }, undefined, { timeout: 180_000 });
  await page.waitForTimeout(10_000);
  await page.screenshot({ path: resolve(OUT_DIR, 'bus-0.5.3-prod-start.png') });
  const identity = await page.evaluate(() => ({
    version: document.querySelector('#gameCanvas')?.getAttribute('data-game-version'),
    revision: document.querySelector('#gameCanvas')?.getAttribute('data-game-revision'),
  }));
  await context.close();
  return { variant: 'production-0.5.3', identity, errors };
}

const server = startPreview();
let browser;
const report = { generatedAt: new Date().toISOString(), stepM: STEP_M, endM: END_M, results: [] };
try {
  await waitForPreview();
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  report.results.push(await runVariant(browser, 'legacy', '&lod=legacy'));
  report.results.push(await runVariant(browser, 'layered', ''));
  if (WITH_PROD) report.results.push(await runProduction(browser));
  const path = resolve(OUT_DIR, 'lod-ab.json');
  writeFileSync(path, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    out: path,
    variants: report.results.map(result => ({
      variant: result.variant,
      geometryBuilds: result.geometryBuilds,
      baseBuilds: result.baseBuilds,
      layerBuilds: result.layerBuilds,
      layerDrops: result.layerDrops,
      errors: result.errors.length,
    })),
  }, null, 1));
} finally {
  await browser?.close().catch(() => {});
  server.kill('SIGTERM');
}

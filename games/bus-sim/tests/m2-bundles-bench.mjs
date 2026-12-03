#!/usr/bin/env node
/**
 * 0.5.0 M2 transport benchmark (cold + warm, three network profiles).
 *
 * The change is a request-count change, so the unthrottled loopback run cannot show
 * its value. This script throttles the page with CDP `Network.emulateNetworkConditions`
 * (per-context, no host networking changes) and reports, for both transports:
 *   - first road frame / drivable / all chunks (seconds, from navigation start)
 *   - pack bytes already downloaded when the player could first drive
 *   - pack request count at that moment and in total
 *
 * Usage (serialize with the host browser lock):
 *   node tests/with-browser-lock.mjs node games/bus-sim/tests/m2-bundles-bench.mjs --quick
 *   node tests/with-browser-lock.mjs node games/bus-sim/tests/m2-bundles-bench.mjs --rounds 3
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '../../..');
const PORT = Number(process.env.CG_BENCH_PORT ?? 8097);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT_DIR = resolve(process.env.CG_BENCH_OUT ?? '/root/bus-m2-evidence');

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const QUICK = args.includes('--quick');
const ROUNDS = Number(flag('--rounds', QUICK ? 1 : 3));
const ONLY = flag('--only', null);

const Mbps = value => (value * 1024 * 1024) / 8; // bytes per second for CDP
const NETWORKS = {
  unthrottled: null,
  '4g': { latency: 80, downloadThroughput: Mbps(8), uploadThroughput: Mbps(8) },
  weak: { latency: 300, downloadThroughput: Mbps(2), uploadThroughput: Mbps(2) },
};
const MODES = {
  bundles: '/#/bus-sim',
  'bundles-main': '/?parse=main#/bus-sim',
  legacy: '/?packs=legacy#/bus-sim',
};

function startPreview() {
  const bin = resolve(ROOT, 'node_modules/.bin/vite');
  const server = spawn(bin, ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
  return server;
}

async function waitForPreview(timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${BASE}/manifest.json`);
      if (response.ok) return;
    } catch { /* not up yet */ }
    await new Promise(resolvePromise => setTimeout(resolvePromise, 300));
  }
  throw new Error('preview server did not start');
}

async function waitFunction(page, predicate, timeout = 300_000) {
  await page.waitForFunction(predicate, undefined, { timeout });
}

async function measure(browser, { network, mode, warm }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  if (network) {
    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false, latency: network.latency,
      downloadThroughput: network.downloadThroughput, uploadThroughput: network.uploadThroughput,
    });
  }
  const read = () => page.evaluate(() => {
    const audit = (window.__CARRICK_BUS_SIM_AUDIT__)?.loadingAudit?.();
    if (!audit) return null;
    return { scene: audit.scene, metrics: audit.metrics };
  });
  const url = `${BASE}${MODES[mode]}`;
  if (warm) {
    // Warm the HTTP cache once, then measure the second load in the same context.
    await page.goto(url, { waitUntil: 'load' });
    await waitFunction(page, () => Boolean(window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit), 120_000);
    await waitFunction(page, () => {
      const audit = window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
      return Boolean(audit && audit.scene?.dataLoaded === audit.scene?.dataTotal && audit.scene?.dataTotal > 0);
    });
  }
  await page.goto(url, { waitUntil: 'load' });
  await waitFunction(page, () => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return Boolean(audit && audit.scene?.masked === false && audit.metrics?.drivableAt !== null);
  });
  const atDrivable = await read();
  await waitFunction(page, () => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return Boolean(audit?.metrics?.allChunksAt !== null);
  });
  const atEnd = await read();
  await context.close();
  const m = atEnd.metrics;
  return {
    firstRoadS: round(m.firstRoadFrameAt / 1000),
    drivableS: round(m.drivableAt / 1000),
    allChunksS: round(m.allChunksAt / 1000),
    drivableBytes: atDrivable.metrics?.drivableBytes ?? 0,
    drivableRequests: atDrivable.metrics?.drivableRequests ?? 0,
    totalBytes: m.bytes,
    totalRequests: m.requests,
    parseMs: round(m.parseMs),
    fetchMs: round(m.fetchMs),
    meshBuildMs: round(m.meshBuildMs),
    bundles: atEnd.scene?.bundles ?? null,
    pageErrors,
  };
}

const round = value => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value);
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

async function main() {
  const server = startPreview();
  try {
    await waitForPreview();
    const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const results = [];
    try {
      for (const [networkName, network] of Object.entries(NETWORKS)) {
        if (ONLY && networkName !== ONLY) continue;
        for (const mode of Object.keys(MODES)) {
          for (const warm of [false, true]) {
            for (let index = 0; index < ROUNDS; index += 1) {
              const result = await measure(browser, { network, mode, warm });
              results.push({ network: networkName, mode, load: warm ? 'warm' : 'cold', round: index + 1, ...result });
              console.log(`${networkName.padEnd(11)} ${mode.padEnd(7)} ${warm ? 'warm' : 'cold'} #${index + 1}: ` +
                `drivable ${result.drivableS}s, all ${result.allChunksS}s, ` +
                `first-drive ${Math.round(result.drivableBytes / 1024)}KB/${result.drivableRequests} req, ` +
                `total ${Math.round(result.totalBytes / 1024)}KB/${result.totalRequests} req`);
            }
          }
        }
      }
    } finally {
      await browser.close();
    }
    const summary = [];
    for (const network of Object.keys(NETWORKS)) {
      for (const mode of Object.keys(MODES)) {
        for (const load of ['cold', 'warm']) {
          const rows = results.filter(item => item.network === network && item.mode === mode && item.load === load);
          if (!rows.length) continue;
          summary.push({
            network, mode, load,
            drivableS: median(rows.map(row => row.drivableS)),
            allChunksS: median(rows.map(row => row.allChunksS)),
            drivableBytes: median(rows.map(row => row.drivableBytes)),
            drivableRequests: median(rows.map(row => row.drivableRequests)),
            totalBytes: median(rows.map(row => row.totalBytes)),
            totalRequests: median(rows.map(row => row.totalRequests)),
            pageErrors: rows.reduce((total, row) => total + row.pageErrors.length, 0),
          });
        }
      }
    }
    const report = { generatedAt: new Date().toISOString(), rounds: ROUNDS, results, summary };
    mkdirSync(OUT_DIR, { recursive: true });
    const path = resolve(OUT_DIR, QUICK ? 'bundles-bench-quick.json' : 'bundles-bench.json');
    writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
    console.log('\n|--- network | mode | load | drivable s | all s | first-drive KB | first-drive req | total KB | total req |');
    for (const row of summary) {
      console.log(`| ${row.network} | ${row.mode} | ${row.load} | ${row.drivableS} | ${row.allChunksS} | ` +
        `${Math.round(row.drivableBytes / 1024)} | ${row.drivableRequests} | ${Math.round(row.totalBytes / 1024)} | ${row.totalRequests} |`);
    }
    console.log(`\nwrote ${path}`);
  } finally {
    server.kill('SIGTERM');
  }
}

await main();

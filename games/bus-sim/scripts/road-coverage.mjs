// Whole-route road-coverage audit.
//
// Walks the shipped M288 route every 50 m, puts the real follow camera behind the bus at
// that distance and reads the pixel the depth-tested render shows at the lane centre after
// swapping every surface to an identity colour. A sample fails when no carriageway mesh
// exists at road height or the render shows ground/background instead of road/paint.
//
// Usage:
//   BUS_URL=http://127.0.0.1:5199/bus node scripts/road-coverage.mjs --spacing 50 \
//     --out test-results/road-coverage.json [--quality low]
//
// Exit code is 1 when any sample fails, so CI and the release gate can use it directly.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const base = process.env.BUS_URL || 'http://127.0.0.1:5199/bus';
const quality = option('quality', process.env.BUS_QUALITY || 'low');
const spacing = Number(option('spacing', '50'));
const out = resolve(option('out', 'test-results/road-coverage.json'));

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
page.on('console', message => { if (message.type() === 'error') pageErrors.push(message.text()); });
try {
  await page.addInitScript(level => { try { localStorage.setItem('ds-bus-quality', level); } catch {} }, quality);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), { timeout: 60000 });
  await page.waitForTimeout(1200);
  const started = Date.now();
  const audit = await page.evaluate(value => window.__CARRICK_BUS_SIM__.roadCoverageAudit({ spacing: value }), spacing);
  audit.elapsedMs = Date.now() - started;
  audit.pageErrors = pageErrors;
  audit.url = base;
  audit.quality = quality;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(audit, null, 2) + '\n');
  const byCategory = {};
  for (const sample of audit.samples) byCategory[sample.category] = (byCategory[sample.category] || 0) + 1;
  console.log(JSON.stringify({
    result: audit.failures.length ? 'missing-road' : 'covered',
    out, spacing: audit.spacing, checked: audit.checked, elapsedMs: audit.elapsedMs,
    failures: audit.failures.length, byCategory, runs: audit.runs, pageErrors,
  }, null, 2));
  // Non-zero exit is the gate: CI and the release contract can call this directly.
  if (audit.failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}

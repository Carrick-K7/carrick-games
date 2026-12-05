// SPDX-License-Identifier: GPL-3.0-or-later
// Real browser verification only. No production/DSH server or original game files.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { readFile, mkdir, mkdtemp, writeFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { chromium } from '@playwright/test';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureRoot = join(packageRoot, 'tests/browser-init');
const srcRoot = join(packageRoot, 'src');
const cpuPath = process.env.RA2_CPU_WASM;
if (!cpuPath || !isAbsolute(cpuPath)) throw new Error('Set RA2_CPU_WASM to the absolute source-built CPU artifact path');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const CPU_SHA = 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3';
const DRIVER_SHA = '3157652f1b8db31bd21273c75757b740893b493ee274345a89b69273ab84aede';
const FIRMWARE_SHA = '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3';
const driverPath = join(srcRoot, 'vendor/v86-browser.mjs');
const firmwarePath = join(srcRoot, 'upstream/vm86/boot.bin');
const [cpu, driver, firmware] = await Promise.all([readFile(cpuPath), readFile(driverPath), readFile(firmwarePath)]);
assert.equal(sha256(cpu), CPU_SHA, 'Reject stock/unverified CPU');
assert.equal(sha256(driver), DRIVER_SHA, 'Browser-only driver identity changed; re-review before accepting');
assert.equal(sha256(firmware), FIRMWARE_SHA, 'Firmware identity changed');
assert.equal(firmware.length, 65536);
const outputRoot = join(fixtureRoot, 'artifacts');
await mkdir(outputRoot, { recursive: true });
const output = await mkdtemp(join(outputRoot, 'run-'));
assert.equal(await realpath(output), output, 'Refuse redirected evidence directory');
let vite, httpServer, browser, context, cleanupPromise;
const consoleMessages = [], pageErrors = [], requests = [], deniedRequests = [], sourceInputs = new Map();
const report = {
  schemaVersion: 1, scope: 'Initialization failures/cancellation plus unchanged CPU/PE/13 pause regressions; synthetic only, NOT original Red Alert 2',
  cpu: { path: cpuPath, sha256: CPU_SHA, bytes: cpu.length },
  browserDriver: { path: driverPath, sha256: DRIVER_SHA }, firmware: { path: firmwarePath, sha256: FIRMWARE_SHA, bytes: firmware.length },
  scriptSha256: sha256(await readFile(fileURLToPath(import.meta.url))),
  node: process.version, browser: null, url: null, passed: 0, results: [],
  consoleMessages, pageErrors, requests, deniedRequests, sourceInputs: [],
  transportChecks: [],
  cleanup: { browserClosed: false, viteClosed: false, serverClosed: false },
  limits: ['Synthetic 32MiB test configuration only, not RA2 640MiB gameplay', 'No original game EXE/resources, no filesystem upload, no external runtime download', 'Audio coverage: real static PCM, ScriptProcessor and AudioWorklet ring cursors; not original RA2 audio timing or perceptual listening', 'No original RA2 manual-pause gameplay, hardware RTC/TSC freeze, native frame or full Win32 compatibility claim', 'No production service, DSH GUI, package install, host configuration, commit, push or deployment'],
};
async function cleanup() {
  if (cleanupPromise) return cleanupPromise;
  cleanupPromise = (async () => {
    const errors = [];
    try { if (context) { await context.close(); context = undefined; } } catch (error) { errors.push(error); }
    try {
      if (browser) { await browser.close(); browser = undefined; }
      report.cleanup.browserClosed = true;
    } catch (error) { errors.push(error); }
    try {
      if (vite) { await vite.close(); vite = undefined; }
      report.cleanup.viteClosed = true;
    } catch (error) { errors.push(error); }
    try {
      if (httpServer) {
        httpServer.closeAllConnections();
        await new Promise((done, reject) => httpServer.close((error) => error ? reject(error) : done()));
        httpServer = undefined;
      }
      report.cleanup.serverClosed = true;
    } catch (error) { errors.push(error); }
    if (errors.length) throw new AggregateError(errors, 'Browser validation resource cleanup failed');
  })();
  return cleanupPromise;
}
const interrupted = () => { void cleanup().finally(() => process.exit(1)); };
process.once('SIGINT', interrupted); process.once('SIGTERM', interrupted);
let failure;
try {
  vite = await createViteServer({
    configFile: false, root: fixtureRoot, publicDir: false, mode: 'test',
    cacheDir: join(output, '.vite-cache'), appType: 'custom', logLevel: 'warn',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [srcRoot, join(packageRoot, 'tests')] } },
    plugins: [{
      name: 'record-exact-tested-inputs', enforce: 'pre',
      async transform(_code, id) {
        const path = id.split('?')[0];
        if (path && (path.startsWith(`${srcRoot}/`) || path.startsWith(`${join(packageRoot, 'tests')}/`)) && !path.startsWith(`${outputRoot}/`)) {
          const hash = sha256(await readFile(path));
          const previous = sourceInputs.get(path);
          if (previous && previous !== hash) throw new Error(`Source changed while testing: ${path}`);
          sourceInputs.set(path, hash);
        }
        return null;
      },
    }],
  });
  httpServer = createHttpServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const url = request.url ?? '';
    if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405); response.end(); return; }
    if (url === '/__cpu-reject.wasm') { response.writeHead(503); response.end('Injected unavailable CPU'); return; }
    if (url === '/__cpu-invalid.wasm') { response.writeHead(200, { 'Content-Type': 'application/wasm' }); response.end('Invalid WASM fixture'); return; }
    const binary = url === '/__cpu.wasm' ? cpu : url === '/__firmware.bin' ? firmware : null;
    if (binary) {
      response.writeHead(200, { 'Content-Type': url === '/__cpu.wasm' ? 'application/wasm' : 'application/octet-stream', 'Content-Length': binary.length });
      response.end(request.method === 'HEAD' ? undefined : binary); return;
    }
    if (url.startsWith('/__cpu') || url.startsWith('/__firmware')) { response.writeHead(404); response.end('Not found'); return; }
    if (url === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>Synthetic RA2-native CPU/Win32 validation</title><link rel="icon" href="data:,"><body><h1>Synthetic CPU/PE/Win32 validation — NOT Red Alert 2</h1><pre id="results">Running actual browser verification…</pre></body></html>'); return;
    }
    vite.middlewares(request, response, () => { response.writeHead(404); response.end('Not found'); });
  });
  await new Promise((done, reject) => { httpServer.once('error', reject); httpServer.listen(0, '127.0.0.1', done); });
  const address = httpServer.address();
  assert(address && typeof address === 'object' && address.address === '127.0.0.1');
  const origin = `http://127.0.0.1:${address.port}`;
  report.url = `${origin}/`;
  console.log(`Synthetic browser validation URL: ${report.url}`);
  for (const [route, expectedHash, contentType] of [
    ['/__cpu.wasm', CPU_SHA, 'application/wasm'], ['/__firmware.bin', FIRMWARE_SHA, 'application/octet-stream'],
  ]) {
    const response = await fetch(`${origin}${route}`);
    assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), contentType);
    assert.equal(sha256(Buffer.from(await response.arrayBuffer())), expectedHash);
    report.transportChecks.push({ route, status: 200, contentType, sha256: expectedHash, passed: true });
  }
  for (const [route, status] of [['/__cpu.wasm?unexpected=1', 404], [`/@fs${cpuPath}`, 403]]) {
    const response = await fetch(`${origin}${route}`);
    await response.arrayBuffer();
    assert.equal(response.status, status, `Artifact endpoint must not broaden access: ${route}`);
    report.transportChecks.push({ route, status, passed: true });
  }
  browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  report.browser = { product: 'Chromium', version: browser.version(), executablePath: chromium.executablePath() };
  context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin) {
      deniedRequests.push({ url: request.url(), method: request.method() });
      await route.abort('blockedbyclient');
    } else await route.continue();
  });
  const page = await context.newPage();
  page.on('console', (message) => consoleMessages.push({ type: message.type(), text: message.text() }));
  page.on('pageerror', (error) => pageErrors.push(error.stack ?? error.message));
  page.on('request', (request) => requests.push({ url: request.url(), method: request.method(), type: request.resourceType() }));
  await page.goto(report.url, { waitUntil: 'load' });
  const inBrowser = await page.evaluate(() => ({ userAgent: navigator.userAgent, processType: typeof globalThis.process, documentType: typeof document }));
  assert.equal(inBrowser.processType, 'undefined'); assert.equal(inBrowser.documentType, 'object');
  Object.assign(report.browser, inBrowser);
  const runWithDeadline = async (operation) => {
    let timer;
    try { return await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Browser verification exceeded 60 seconds')), 60000); })]); }
    finally { clearTimeout(timer); }
  };
  const runCase = async (path, method, argument) => {
    const result = await runWithDeadline(page.evaluate(async ([path, method, argument]) => (await import(/* @vite-ignore */ path))[method](argument), [path, method, argument]));
    assert.equal(result.passed, true);
    report.results.push(result);
    console.log(`PASS ${result.name}`);
  };
  for (const mode of ['reject', 'throw', 'continue', 'memory', 'state', 'http', 'invalid', 'bios']) await runCase('/entry.ts', 'runBindingFailure', mode);
  for (const mode of ['held', 'never', 'resource', 'timer']) await runCase('/entry.ts', 'runBindingCancellation', mode);
  for (const mode of ['reject', 'memory', 'held', 'never']) await runCase('/entry.ts', 'runCoreFailure', mode);
  await runCase('/entry.ts', 'runReadyDestroy');
  const cpuResults = await runWithDeadline(page.evaluate(async (path) => (await import(/* @vite-ignore */ path)).runBrowserCpuTests(), `/@fs${join(packageRoot, 'tests/browser-validation/browser-cpu.mjs')}`));
  assert.equal(cpuResults.cpuSha256, CPU_SHA); assert.equal(cpuResults.results.length, 6);
  report.results.push(...cpuResults.results.map((result) => ({ ...result, suite: 'unchanged-browser-cpu' })));
  for (const fast of [false, true]) await runCase(`/@fs${join(packageRoot, 'tests/browser-validation/entry.ts')}`, 'runSyntheticPe', fast);
  for (const [method, argument] of [
    ['runTickerPause', false], ['runTickerPause', true], ['runHostYieldPause', false],
    ['runPendingIoPause', false], ['runPendingIoPause', true],
    ['runStartupPause', false], ['runStartupPause', true],
    ['runWasmStartupRace', false], ['runWasmStartupRace', true], ['runResumeDestroyRace', false],
    ['runNativeAudioPause', false], ['runNativeAudioPause', true], ['runNativeAudioPause', 'worklet'],
  ]) await runCase(`/@fs${join(packageRoot, 'tests/browser-pause/entry.ts')}`, method, argument);
  assert(!requests.some((request) => request.url.includes('fallback')), 'No stock WASM fallback request');
  assert.equal(pageErrors.length, 0, `Browser page errors: ${pageErrors.join('\n')}`);
  assert.equal(deniedRequests.length, 0, 'No external network requests allowed');
  for (const [path, hash] of sourceInputs) assert.equal(sha256(await readFile(path)), hash, `Source changed during validation: ${path}`);
  assert.equal(sha256(await readFile(driverPath)), DRIVER_SHA);
  report.passed = report.results.filter((result) => result.passed).length;
  assert.equal(report.passed, 38);
  await page.locator('#results').evaluate((element, results) => { element.textContent = JSON.stringify(results, null, 2); }, report.results);
} catch (error) {
  failure = error;
  report.error = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  try { await cleanup(); } catch (error) { failure ??= error; report.cleanupError = String(error); }
  process.removeListener('SIGINT', interrupted); process.removeListener('SIGTERM', interrupted);
  report.sourceInputs = [...sourceInputs].map(([path, sha256]) => ({ path, sha256 }));
  report.passed = report.results.filter((result) => result.passed).length;
  const reportPath = join(output, 'report.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ report: reportPath, url: report.url, passed: report.passed, cleanup: report.cleanup }));
}
if (failure) throw failure;

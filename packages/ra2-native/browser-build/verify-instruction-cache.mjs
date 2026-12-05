// SPDX-License-Identifier: GPL-3.0-or-later
// Temporary loopback synthetic tests only. Never reads/serves any original game file.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, mkdir, mkdtemp, writeFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { chromium } from '@playwright/test';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureRoot = join(packageRoot, 'tests/browser-instruction-cache');
const builder = join(packageRoot, 'tests/browser-validation/fixture/peBuilder.ts');
const srcRoot = join(packageRoot, 'src');
const cpuPath = process.env.RA2_CPU_WASM;
assert(cpuPath && isAbsolute(cpuPath), 'Set RA2_CPU_WASM to the absolute source-built CPU path');
const sha = b => createHash('sha256').update(b).digest('hex');
const CPU_SHA = 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3';
const DRIVER_SHA = '3157652f1b8db31bd21273c75757b740893b493ee274345a89b69273ab84aede';
const FIRMWARE_SHA = '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3';
const driverPath = join(srcRoot, 'vendor/v86-browser.mjs'), firmwarePath = join(srcRoot, 'upstream/vm86/boot.bin');
const [cpu, driver, firmware] = await Promise.all([readFile(cpuPath), readFile(driverPath), readFile(firmwarePath)]);
assert.equal(sha(cpu), CPU_SHA); assert.equal(sha(driver), DRIVER_SHA); assert.equal(sha(firmware), FIRMWARE_SHA);
const artifacts = join(fixtureRoot, 'artifacts'); await mkdir(artifacts, { recursive: true });
const output = await mkdtemp(join(artifacts, 'run-'));
assert.equal(await realpath(output), output);
const inputs = new Map(), requests = [], pageErrors = [], deniedRequests = [], consoleMessages = [];
const report = {
  schemaVersion: 1, scope: 'Real Chromium / source-built CPU / synthetic PE instruction cache ONLY; no original RA2 execution',
  cpu: { path: cpuPath, sha256: CPU_SHA, bytes: cpu.length }, driver: { path: driverPath, sha256: DRIVER_SHA },
  firmware: { path: firmwarePath, sha256: FIRMWARE_SHA, bytes: firmware.length },
  runnerSha256: sha(await readFile(fileURLToPath(import.meta.url))), node: process.version,
  results: [], transportChecks: [], requests, pageErrors, deniedRequests, consoleMessages,
  cleanup: { browserClosed: false, viteClosed: false, serverClosed: false },
  limits: ['Only authored synthetic PE bytes are raw-patched to bypass automatic host-write JIT invalidation',
    'No original EXE/DLL/resources read, uploaded, served, executed, changed or checked in',
    'No foreign-process HANDLE support, page protection enforcement, VirtualProtect or memory writing added by cache API',
    'No commit/deploy, production/DSH server, host services or immutable artifact changes'],
};
let vite, server, browser, context, cleanupPromise, failure;
const cleanup = () => cleanupPromise ??= (async () => {
  const errors = [];
  try { if (context) await context.close(); } catch (e) { errors.push(e); }
  try { if (browser) await browser.close(); report.cleanup.browserClosed = true; } catch (e) { errors.push(e); }
  try { if (vite) await vite.close(); report.cleanup.viteClosed = true; } catch (e) { errors.push(e); }
  try { if (server) { server.closeAllConnections(); await new Promise((yes, no) => server.close(e => e ? no(e) : yes())); }
    report.cleanup.serverClosed = true; } catch (e) { errors.push(e); }
  if (errors.length) throw new AggregateError(errors, 'Synthetic cache cleanup failed');
})();
const interrupt = () => { void cleanup().finally(() => process.exit(1)); };
process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
try {
  vite = await createViteServer({
    configFile: false, root: fixtureRoot, publicDir: false, mode: 'test', appType: 'custom', logLevel: 'warn',
    cacheDir: join(output, '.vite-cache'), optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [srcRoot, fixtureRoot, builder] } },
    plugins: [{ name: 'instruction-cache-exact-inputs', enforce: 'pre', async transform(_code, id) {
      const path = id.split('?')[0];
      if (path && (path.startsWith(`${srcRoot}/`) || path.startsWith(`${fixtureRoot}/`) || path === builder) && !path.startsWith(`${artifacts}/`)) {
        const hash = sha(await readFile(path)); assert(!inputs.has(path) || inputs.get(path) === hash, `Source changed during test: ${path}`);
        inputs.set(path, hash);
      }
      return null;
    } }],
  });
  server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    const url = req.url ?? '', binary = url === '/__cpu.wasm' ? cpu : url === '/__firmware.bin' ? firmware : null;
    if (binary) {
      res.writeHead(200, { 'Content-Type': url === '/__cpu.wasm' ? 'application/wasm' : 'application/octet-stream', 'Content-Length': binary.length });
      res.end(req.method === 'HEAD' ? undefined : binary); return;
    }
    if (url.startsWith('/__cpu') || url.startsWith('/__firmware') || url.includes('/artifacts/')) { res.writeHead(404); res.end(); return; }
    if (url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>Synthetic instruction-cache test</title><link rel="icon" href="data:,"><h1>Synthetic PE — NOT RA2</h1>'); return;
    }
    vite.middlewares(req, res, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((yes, no) => { server.once('error', no); server.listen(0, '127.0.0.1', yes); });
  const address = server.address(); assert(address && typeof address === 'object' && address.address === '127.0.0.1');
  const origin = `http://127.0.0.1:${address.port}`; report.url = `${origin}/`;
  for (const [route, hash, mime] of [['/__cpu.wasm', CPU_SHA, 'application/wasm'], ['/__firmware.bin', FIRMWARE_SHA, 'application/octet-stream']]) {
    const response = await fetch(origin + route); assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), mime);
    assert.equal(sha(Buffer.from(await response.arrayBuffer())), hash); report.transportChecks.push({ route, status: 200, sha256: hash, mime });
  }
  for (const [route, status] of [['/__cpu.wasm?unexpected=1', 404], [`/@fs${cpuPath}`, 403],
    [`/@fs${join(packageRoot, 'tests/original-validation/trace-entry.ts')}`, 403], ['/artifacts/anything', 404]]) {
    const response = await fetch(origin + route); await response.arrayBuffer();
    assert.equal(response.status, status, `Strict filesystem guard: ${route}`); report.transportChecks.push({ route, status });
  }
  browser = await chromium.launch({ headless: true }); report.browser = { product: 'Chromium', version: browser.version() };
  context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    if (new URL(route.request().url()).origin !== origin) { deniedRequests.push(route.request().url()); await route.abort(); }
    else await route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', e => pageErrors.push(e.stack ?? e.message));
  page.on('console', m => consoleMessages.push({ type: m.type(), text: m.text() }));
  page.on('request', r => requests.push(r.url()));
  await page.goto(report.url);
  const realm = await page.evaluate(() => ({ userAgent: navigator.userAgent, processType: typeof globalThis.process, documentType: typeof document }));
  assert.equal(realm.processType, 'undefined'); assert.equal(realm.documentType, 'object'); Object.assign(report.browser, realm);
  const scenarios = ['range', 'null-zero', 'null-ignore-size', 'bounded-empty', 'missing-capability', 'pid-not-handle', 'foreign-handle', 'beyond-ram', 'overflow'];
  for (const scenario of scenarios) {
    let timer;
    try {
      const result = await Promise.race([page.evaluate(async name => (await import('/entry.ts')).runInstructionCache(name), scenario),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${scenario} exceeded 60 seconds`)), 60000); })]);
      assert.equal(result.passed, true); assert.equal(result.destroyed, true);
      report.results.push(result); console.log(`PASS ${scenario}: stale=${result.staleValue}, after=${result.after}, BOOL=${result.boolResult}, LastError=${result.lastError}`);
    } finally { clearTimeout(timer); }
  }
  assert.equal(report.results.length, 9); assert.equal(pageErrors.length, 0); assert.equal(deniedRequests.length, 0);
  for (const [path, hash] of inputs) assert.equal(sha(await readFile(path)), hash, `Source changed during validation: ${path}`);
  assert.equal(sha(await readFile(driverPath)), DRIVER_SHA);
} catch (error) { failure = error; report.error = error.stack ?? String(error); }
finally {
  try { await cleanup(); } catch (error) { failure ??= error; report.cleanupError = String(error); }
  process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', interrupt);
  report.sourceInputs = [...inputs].map(([path, sha256]) => ({ path, sha256 }));
  report.passed = report.results.filter(r => r.passed).length;
  const path = join(output, 'report.json'); await writeFile(path, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ report: path, passed: report.passed, cleanup: report.cleanup }));
}
if (failure) throw failure;

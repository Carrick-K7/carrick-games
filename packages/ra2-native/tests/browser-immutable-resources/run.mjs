// SPDX-License-Identifier: GPL-3.0-or-later
// Local real-CPU synthetic resource tests. No original game EXE, installation, or pixels are read/served.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { chromium } from '@playwright/test';
const fixture = dirname(fileURLToPath(import.meta.url)), root = resolve(fixture, '../..'), src = join(root, 'src');
const cpuPath = '/root/projects/red-homestead-native-reference/v86-build/cpu-847e34d-2AoU5c/cpu.wasm';
const artifacts = { cpu: { path: cpuPath, sha256: 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3' },
  driver: { path: join(src, 'vendor/v86-browser.mjs'), sha256: '3157652f1b8db31bd21273c75757b740893b493ee274345a89b69273ab84aede' },
  firmware: { path: join(src, 'upstream/vm86/boot.bin'), sha256: '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3' } };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
for (const artifact of Object.values(artifacts)) { artifact.bytes = await readFile(artifact.path); assert.equal(hash(artifact.bytes), artifact.sha256); }
await mkdir(join(fixture, 'artifacts'), { recursive: true });
const output = await mkdtemp(join(fixture, 'artifacts/run-'));
const report = { scope: 'Synthetic PE real-CPU resource-cache correctness only; NOT original RA2 playability or startup timing',
  runtime: Object.fromEntries(Object.entries(artifacts).map(([name, data]) => [name, data.sha256])),
  runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), results: [], sourceInputs: [], externalRequests: [], webSockets: [],
  pageErrors: [], console: [], cleanup: { browser: false, vite: false, server: false } };
const inputs = new Map(); let vite, server, browser, failure;
try {
  vite = await createViteServer({ configFile: false, root: fixture, publicDir: false, mode: 'test', appType: 'custom', logLevel: 'error',
    cacheDir: join(output, '.vite-cache'), esbuild: { target: 'es2020' }, optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [src, fixture, join(root, 'tests/browser-validation/fixture')] } },
    plugins: [{ name: 'resource-test-source-identity', enforce: 'pre', async transform(_code, id) {
      const path = id.split('?')[0]; if (path.startsWith(src + '/') || path.endsWith('/program.ts') || path.endsWith('/entry.ts') || path.endsWith('/peBuilder.ts')) {
        const digest = hash(await readFile(path)); if (inputs.has(path)) assert.equal(inputs.get(path), digest); inputs.set(path, digest);
      } return null;
    } }] });
  server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Synthetic immutable resources</title>'); return; }
    if (req.url === '/__cpu.wasm' || req.url === '/__firmware.bin') {
      const isCpu = req.url === '/__cpu.wasm'; res.setHeader('Content-Type', isCpu ? 'application/wasm' : 'application/octet-stream');
      res.end((isCpu ? artifacts.cpu : artifacts.firmware).bytes); return;
    }
    vite.middlewares(req, res, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((yes, no) => { server.once('error', no); server.listen(0, '127.0.0.1', yes); });
  const address = server.address(); assert.equal(address.address, '127.0.0.1');
  const origin = `http://127.0.0.1:${address.port}`; report.origin = origin;
  browser = await chromium.launch({ headless: true }); report.browser = browser.version();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => { const url = route.request().url(); if (new URL(url).origin !== origin) { report.externalRequests.push(url); return route.abort(); } return route.continue(); });
  await context.routeWebSocket('**/*', socket => { report.webSockets.push(socket.url()); socket.close(); });
  const page = await context.newPage(); page.on('pageerror', error => report.pageErrors.push(String(error)));
  page.on('console', message => report.console.push({ type: message.type(), text: message.text() }));
  await page.goto(origin);
  for (const fast of [false, true]) {
    const result = await page.evaluate(async fastFileRead => (await import('/entry.ts')).runImmutableResources(fastFileRead), fast);
    report.results.push(result); console.log(JSON.stringify({ fastFileRead: fast, passed: result.passed, guestAssertions: result.guestAssertions, elapsedMs: result.elapsedMs }));
  }
  assert.deepEqual(report.pageErrors, []); assert.deepEqual(report.externalRequests, []); assert.deepEqual(report.webSockets, []);
  assert.equal(report.results.length, 2); assert.ok(report.results.every(result => result.passed && result.exitCode === 0 && result.coreDestroyed));
  for (const [path, digest] of inputs) assert.equal(hash(await readFile(path)), digest, `Source changed during run: ${path}`);
} catch (error) { failure = error; report.error = error.stack ?? String(error); }
finally {
  try { await browser?.close(); report.cleanup.browser = true; } catch (error) { failure ??= error; }
  try { await vite?.close(); report.cleanup.vite = true; } catch (error) { failure ??= error; }
  try { if (server?.listening) { server.closeAllConnections(); await new Promise((yes, no) => server.close(error => error ? no(error) : yes())); } report.cleanup.server = true; } catch (error) { failure ??= error; }
  report.sourceInputs = [...inputs].map(([path, sha256]) => ({ path, sha256 }));
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ report: join(output, 'report.json'), cleanup: report.cleanup }));
}
if (failure) throw failure;

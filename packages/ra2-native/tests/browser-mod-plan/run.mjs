// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic browser DATA verification only. Never imports session/V86 or executes RA2.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { Server } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
const own = dirname(fileURLToPath(import.meta.url)), root = resolve(own, '../..');
const sourceFiles = ['src/modPlan.ts', 'src/modFiles.ts', 'src/installation.ts', 'src/files.ts', 'src/artifacts.ts',
  'src/nativeWriteError.ts', 'src/saveBackup.ts', 'src/saves.ts', 'src/scenario/index.ts', 'src/scenario/experimentalSingleHouse.ts', 'tests/browser-mod-plan/entry.ts'];
const allowed = new Set(['/', ...sourceFiles.map(path => '/' + path)]);
const artifacts = join(own, 'artifacts'); await mkdir(artifacts, { recursive: true });
const output = await mkdtemp(join(artifacts, 'run-'));
const hashes = async () => Object.fromEntries(await Promise.all(sourceFiles.map(async path => [path, createHash('sha256').update(await readFile(join(root, path))).digest('hex')])));
const report = { scope: 'Synthetic data only, no original executable or proprietary bytes', status: 'running',
  policy: { host: '127.0.0.1', port: 0, hmr: false, ws: false, strictFs: true, publicDir: false }, sourceHashes: await hashes(), requests: [], denied: [], errors: [] };
let vite, http, browser, failure;
const listen = Server.prototype.listen, binds = [];
Server.prototype.listen = function (...args) {
  const config = typeof args[0] === 'object' ? args[0] : { port: args[0], host: args[1] };
  assert.equal(config.port, 0); assert.equal(config.host, '127.0.0.1'); assert.equal(this, http); assert.equal(binds.length, 0);
  binds.push({ port: config.port, host: config.host }); return Reflect.apply(listen, this, args);
};
try {
  vite = await createServer({ configFile: false, envFile: false, root, appType: 'custom', publicDir: false, logLevel: 'error', cacheDir: join(output, 'cache'),
    optimizeDeps: { noDiscovery: true, include: [], entries: [] },
    server: { middlewareMode: true, host: '127.0.0.1', port: 0, strictPort: true, hmr: false, ws: false, watch: null, cors: false,
      fs: { strict: true, allow: [own, join(root, 'src')] } },
    plugins: [{ name: 'synthetic-mod-data-only', configureServer(server) { server.middlewares.use((req, res, next) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (req.method !== 'GET' || url.search || !allowed.has(url.pathname)) { report.denied.push(url.pathname); res.writeHead(403); res.end('Denied'); return; }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
      if (url.pathname === '/') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><meta charset="utf-8"><title>Synthetic native mod data verification</title>'); return; }
      next();
    }); } }],
  });
  http = createHttpServer(vite.middlewares);
  await new Promise((yes, no) => { http.once('error', no); http.listen(0, '127.0.0.1', yes); });
  const address = http.address(); assert.equal(address.address, '127.0.0.1'); assert.equal(http.listenerCount('upgrade'), 0);
  const origin = `http://127.0.0.1:${address.port}`; report.url = origin; report.binds = binds;
  for (const path of ['/src/session.ts', '/src/index.ts', '/@vite/client', '/@fs/etc/passwd', '/src/upstream/adapter/vmCore.ts']) assert.equal((await fetch(origin + path)).status, 403);
  assert.equal((await fetch(origin, { method: 'POST', body: 'synthetic' })).status, 403);
  browser = await chromium.launch({ headless: true, args: ['--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  report.chromium = browser.version(); const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET' || url.search || !allowed.has(url.pathname)) { report.errors.push(`Unexpected request ${request.url()}`); await route.abort(); return; }
    assert.equal(request.postData(), null); report.requests.push(url.pathname); await route.continue();
  });
  await context.routeWebSocket('**/*', socket => { report.errors.push('Unexpected WebSocket'); socket.close(); });
  const page = await context.newPage(); page.on('pageerror', error => report.errors.push(error.message));
  await page.goto(origin);
  report.result = await page.evaluate(async () => (await import('/tests/browser-mod-plan/entry.ts')).verify());
  assert.equal(report.result.results.length, 3); assert.deepEqual(report.errors, []); assert.deepEqual(await hashes(), report.sourceHashes);
  report.status = 'passed';
} catch (error) { failure = error; report.status = 'failed'; report.error = error.stack; }
finally {
  await browser?.close(); if (http) await new Promise(resolve => http.close(resolve)); await vite?.close(); Server.prototype.listen = listen;
  report.closed = true; await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ status: report.status, report: join(output, 'report.json'), binds }));
}
if (failure) throw failure;

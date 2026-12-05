// SPDX-License-Identifier: GPL-3.0-or-later
// Private parser/converter browser evidence only. Never starts a VM or serves game data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, readdir, realpath, mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createServer as createViteServer } from 'vite';
import { chromium } from '@playwright/test';
const fixtureRoot = dirname(fileURLToPath(import.meta.url)), packageRoot = resolve(fixtureRoot, '../..');
const scenarioRoot = join(packageRoot, 'src/scenario'), mixRoot = join(packageRoot, 'src/mix');
const installation = '/root/projects/red-homestead-native-reference/xwis-original-distribution/extracted';
const output = await mkdtemp('/root/projects/red-homestead-native-reference/peace-scenario-experiments/browser-scenario-');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function inventory(root) {
  const result = [];
  async function walk(dir) { for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name); assert(!entry.isSymbolicLink(), 'No redirected inputs');
    if (entry.isDirectory()) await walk(path); else if (entry.isFile()) { const bytes = await readFile(path); result.push({ path: relative(root, path), bytes: bytes.length, sha256: sha(bytes) }); }
  } } await walk(root); return result;
}
const originalBefore = await inventory(installation), stock = JSON.parse(await readFile('/root/projects/red-homestead-native-reference/xwis-original-distribution/installation-inventory.json', 'utf8')).files;
assert.equal(originalBefore.length, 179); for (const file of originalBefore) assert.deepEqual(file, stock.find(s => s.path === file.path));
const closure = [...await inventory(scenarioRoot), ...await inventory(mixRoot)];
const snapshots = new Map();
for (const root of [scenarioRoot, mixRoot]) for (const file of await inventory(root)) { const path = join(root, file.path); assert.equal(await realpath(path), path); snapshots.set(path, file.sha256); }
for (const name of ['index.html', 'entry.ts']) snapshots.set(join(fixtureRoot, name), sha(await readFile(join(fixtureRoot, name))));
const report = { scope: 'Browser selected original FileList → src/mix → src/scenario only; NO VM/SAV or peaceful-mode acceptance', output, originalBefore, closure: [...snapshots].map(([path, sha256]) => ({ path, sha256 })), runnerSha256: sha(await readFile(fileURLToPath(import.meta.url))), requests: [], externalRequests: [], pageErrors: [], cleanup: {}, startedAt: new Date().toISOString() };
let vite, server, browser, context, page, origin, failure;
async function assertSource(path) { assert.equal(await realpath(path), path); assert.equal(sha(await readFile(path)), snapshots.get(path), 'Scenario/MIX closure changed'); }
try {
  vite = await createViteServer({ configFile: false, root: fixtureRoot, publicDir: false, appType: 'custom', mode: 'test', logLevel: 'error', cacheDir: await mkdtemp(join(tmpdir(), 'ra2-scenario-vite-')),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [fixtureRoot, scenarioRoot, mixRoot] } },
    plugins: [{ name: 'scenario-exact-closure', enforce: 'pre', async transform(_code, id) { const path = id.split('?')[0]; assert(snapshots.has(path), 'Unexpected module dependency'); await assertSource(path); return null; } }],
  });
  assert.equal(vite.config.server.ws, false); assert.equal(vite.config.server.hmr, false);
  server = createServer(async (request, response) => {
    report.requests.push({ method: request.method, url: request.url });
    response.setHeader('Cache-Control', 'no-store'); response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    const end = (status, text) => { response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end(text); };
    try {
      if (request.method !== 'GET' || request.headers.host !== new URL(origin).host || request.headers['sec-fetch-site'] === 'cross-site' || (request.headers.origin && request.headers.origin !== origin)) return end(403, 'Read-only loopback host');
      const url = new URL(request.url, origin), path = decodeURIComponent(url.pathname);
      if (url.origin !== origin || path.includes('\\') || path.includes('\0') || (url.search && !/^\?v=[a-f0-9]+$/.test(url.search))) return end(403, 'Forbidden');
      if (path === '/') { const file = join(fixtureRoot, 'index.html'); await assertSource(file); response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(await readFile(file)); return; }
      const file = path === '/entry.ts' ? join(fixtureRoot, 'entry.ts') : path.startsWith('/@fs/') ? resolve(path.slice(4)) : null;
      if (!file || !snapshots.has(file) || !file.endsWith('.ts')) return end(403, 'Forbidden');
      await assertSource(file); vite.middlewares(request, response, () => end(404, 'Not found'));
    } catch (error) { end(409, String(error)); }
  });
  await new Promise((yes, no) => { server.once('error', no); server.listen(0, '127.0.0.1', yes); });
  const address = server.address(); assert(address && typeof address !== 'string' && address.address === '127.0.0.1'); origin = `http://127.0.0.1:${address.port}`;
  const listeners = process._getActiveHandles().filter(h => h.constructor.name === 'Server').map(h => h.address()).filter(Boolean);
  assert.deepEqual(listeners, [address], 'Unexpected auxiliary listener'); report.serverPolicy = { hmr: false, ws: false, strictFS: true, requestedPort: 0, listeners }; report.url = origin;
  for (const path of ['/multi.mix', '/ALL01T.MAP', '/@vite/client', '/@fs' + installation + '/multi.mix']) assert.equal((await fetch(origin + path)).status, 403);
  browser = await chromium.launch({ headless: true }); context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } }); report.browser = browser.version();
  await context.route('**/*', route => { const url = route.request().url(); if (url.startsWith(origin + '/')) return route.continue(); report.externalRequests.push(url); return route.abort(); });
  page = await context.newPage(); page.on('pageerror', error => report.pageErrors.push(String(error)));
  await page.goto(origin + '/'); await page.locator('#installation').setInputFiles(installation);
  await page.screenshot({ path: join(output, 'selected-local-files.png') });
  await page.locator('#convert').click(); await page.waitForFunction(() => globalThis.__scenario?.done === true, undefined, { timeout: 90000 });
  report.browserResult = await page.evaluate(() => globalThis.__scenario.report);
  await page.screenshot({ path: join(output, 'conversion-result.png') });
  assert.equal(await page.evaluate(() => globalThis.__scenario.error), null, 'Browser conversion failed');
  const outputs = await page.evaluate(() => globalThis.__scenario.outputs.map(value => ({ variant: value.variant, bytes: Array.from(value.bytes), manifest: value.manifest })));
  for (const value of outputs) {
    assert(/^(?:mcv|zero-player-objects)-(?:retain-stale|omit-authored)$/.test(value.variant));
    const dir = join(output, value.variant); await mkdir(dir, { mode: 0o700 });
    const bytes = Uint8Array.from(value.bytes); assert.equal(sha(bytes), value.manifest.output.sha256);
    await writeFile(join(dir, 'ALL01T.MAP'), bytes, { flag: 'wx', mode: 0o600 });
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(value.manifest, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  }
  assert.deepEqual(report.pageErrors, []); assert.deepEqual(report.externalRequests, []); assert.equal(report.browserResult.mixDisposed, true);
} catch (error) { failure = error; report.error = error.stack ?? String(error); if (page) try { await page.screenshot({ path: join(output, 'failure.png') }); } catch {} }
finally {
  try { await context?.close(); report.cleanup.contextClosed = true; } catch (error) { failure ??= error; report.cleanup.contextError = String(error); }
  try { await browser?.close(); report.cleanup.browserClosed = true; } catch (error) { failure ??= error; report.cleanup.browserError = String(error); }
  try { await vite?.close(); report.cleanup.viteClosed = true; } catch (error) { failure ??= error; report.cleanup.viteError = String(error); }
  try { if (server?.listening) { server.closeAllConnections(); await new Promise((yes, no) => server.close(error => error ? no(error) : yes())); } report.cleanup.serverClosed = !server?.listening; } catch (error) { failure ??= error; report.cleanup.serverError = String(error); }
  try { for (const path of snapshots.keys()) await assertSource(path); assert.deepEqual([...await inventory(scenarioRoot), ...await inventory(mixRoot)], closure); report.scenarioAndMixClosureUnchanged = true;
    report.originalAfter = await inventory(installation); assert.deepEqual(report.originalAfter, originalBefore); report.originalUnchanged = true;
  } catch (error) { failure ??= error; report.integrityError = String(error); }
  report.finishedAt = new Date().toISOString(); await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ report: join(output, 'report.json'), error: report.error, browserResult: report.browserResult && { source: report.browserResult.source, mix: report.browserResult.mix, abortObserved: report.browserResult.abortObserved, sourceUnchanged: report.browserResult.sourceUnchanged, outputs: report.browserResult.outputs?.map(o => ({ variant: o.variant, output: o.manifest.output })) }, cleanup: report.cleanup, scenarioAndMixClosureUnchanged: report.scenarioAndMixClosureUnchanged, originalUnchanged: report.originalUnchanged }, null, 2));
}
if (failure) throw failure;

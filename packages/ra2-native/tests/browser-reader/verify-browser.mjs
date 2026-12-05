// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. PRIVATE graduated-reader verification runner, not a VM/game entry.
// node verify-browser.mjs --out /root/projects/red-homestead-native-reference/browser-mix-prototype/graduation/NEW-RUN
// Only existing dev dependencies. Never runs an original EXE/DLL or installer.
import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import { open, readFile, realpath, lstat, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { dirname, resolve, join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
const own = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(own, '../..'), readerRoot = join(packageRoot, 'src/mix');
const external = '/root/projects/red-homestead-native-reference/browser-mix-prototype/graduation';
const source = '/root/projects/red-homestead-native-reference/xwis-original-distribution/extracted';
const inventoryPath = '/root/projects/red-homestead-native-reference/xwis-original-distribution/installation-inventory.json';
const referencePath = '/root/projects/red-homestead-native-reference/peace-scenario-inputs/extraction-final/inspection.json';
assert.equal(process.argv.length, 4); assert.equal(process.argv[2], '--out');
const output = resolve(process.argv[3]);
assert.equal(dirname(output), external, 'Output must be a new immediate child of owned external directory');
assert.equal(await realpath(external), external); assert.equal(await realpath(source), source);
await mkdir(output, { mode: 0o700 }); // exclusive, never overwrite existing evidence
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inventoryBytes = await readFile(inventoryPath), referenceBytes = await readFile(referencePath);
const inventory = JSON.parse(inventoryBytes), reference = JSON.parse(referenceBytes);
assert.equal(inventory.files.length, 179); assert.equal(reference.archives.length, 26);
const paths = inventory.files.map(item => {
  assert.ok(typeof item.path === 'string' && !item.path.includes('\\') && item.path.split('/').every(p => p && p !== '.' && p !== '..'));
  const path = resolve(source, item.path); assert.ok(relative(source, path) !== '..' && !relative(source, path).startsWith('../'));
  return path;
});
assert.equal(new Set(paths).size, 179);
async function identity(path) {
  const stat = await lstat(path); assert.ok(stat.isFile() && !stat.isSymbolicLink()); assert.equal(await realpath(path), path);
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const before = await file.stat(); assert.equal(before.ino, stat.ino); assert.equal(before.dev, stat.dev);
    const buffer = Buffer.alloc(1024 ** 2), hash = createHash('sha256'); let position = 0;
    while (position < before.size) {
      const { bytesRead } = await file.read(buffer, 0, Math.min(buffer.length, before.size - position), position);
      assert.ok(bytesRead > 0, 'Short source read'); hash.update(buffer.subarray(0, bytesRead)); position += bytesRead;
    }
    const after = await file.stat(); assert.deepEqual([after.size, after.mtimeMs, after.ctimeMs], [before.size, before.mtimeMs, before.ctimeMs]);
    return { bytes: before.size, sha256: hash.digest('hex'), inode: before.ino, device: before.dev, mtimeMs: before.mtimeMs, ctimeMs: before.ctimeMs };
  } finally { await file.close(); }
}
const plans = reference.archives.map(a => ({ root: a.archivePath[0], chain: a.ancestry.map(p => Number.parseInt(p.idHex, 16)),
  bytes: a.bytes, flags: a.flags, count: a.count, checksum: a.checksum.status,
  indexHash: sha(Buffer.from(JSON.stringify(a.entries.map(e => ({ id: e.id, offset: e.offset, bytes: e.bytes }))))) }));
const readerFiles = ['index.ts', 'mix.ts', 'reader.ts', 'filename-id.ts', 'mix-key.ts', 'blowfish.ts', 'blowfish-constants.ts', 'metadata.ts'];
const allowed = new Set(['/', '/tests/browser-reader/browser-fixture.mjs', ...readerFiles.map(name => `/src/mix/${name}`)]);
const report = { schemaVersion: 1, startedAt: new Date().toISOString(), status: 'in-progress',
  scope: 'Local selected-file format reading only; not peaceful gameplay, ownership, pristine retail, complete original support or a published feature.',
  inventorySha256: sha(inventoryBytes), referenceSha256: sha(referenceBytes),
  serverPolicy: { host: '127.0.0.1', port: 0, hmr: false, ws: false, strictFs: true, snapshotScope: 'Only src/mix closure, this test runner/fixture and selected inputs; NOT all runtime/upstream', allow: [own, readerRoot], publicDir: false, requestPaths: [...allowed], method: 'GET' },
  sourceIdentities: [], browserRequests: [], deniedBrowserRequests: [], deniedSockets: 0, servedRequests: [], blockedServerRequests: [], errors: [],
};
let vite, http, browser, context, failure;
try {
  for (let i = 0; i < paths.length; i++) {
    const before = await identity(paths[i]), expected = inventory.files[i];
    assert.equal(before.bytes, expected.bytes); assert.equal(before.sha256, expected.sha256);
    report.sourceIdentities.push({ path: expected.path, before });
  }
  report.readerSources = [];
  for (const file of [...readerFiles.map(name => `src/mix/${name}`), 'tests/browser-reader/browser-fixture.mjs', 'tests/browser-reader/verify-browser.mjs']) {
    const bytes = await readFile(join(packageRoot, file)); report.readerSources.push({ path: file, bytes: bytes.length, sha256: sha(bytes) });
  }
  vite = await createServer({ configFile: false, envFile: false, root: packageRoot, publicDir: false, logLevel: 'error',
    cacheDir: join(output, 'vite-cache'), optimizeDeps: { noDiscovery: true, include: [], entries: [] },
    server: { middlewareMode: true, host: '127.0.0.1', port: 0, strictPort: true, hmr: false, ws: false, watch: null, cors: false,
      fs: { strict: true, allow: [own, readerRoot] } },
    plugins: [{ name: 'graduated-reader-only-allowlist', configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (req.method !== 'GET' || url.search || !allowed.has(url.pathname)) {
          report.blockedServerRequests.push({ method: req.method, path: url.pathname }); res.statusCode = 403; res.end('Denied'); return;
        }
        report.servedRequests.push({ method: req.method, path: url.pathname });
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
        if (url.pathname === '/') {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end('<!doctype html><meta charset="utf-8"><title>Private graduated MIX reader</title><input type="file" multiple><p>Local format verification only. No assets served. GPL-3.0-or-later, no warranty.</p>'); return;
        }
        next();
      });
    } }],
  });
  // Vite.listen() treats configured port 0 as its default 5173. Use the supported
  // middleware mode with an explicitly ephemeral, private Node listener instead.
  http = createHttpServer(vite.middlewares);
  await new Promise((resolve, reject) => { http.once('error', reject); http.listen(0, '127.0.0.1', resolve); });
  const address = http.address(); assert.equal(address.address, '127.0.0.1'); assert.ok(address.port > 0);
  report.actualListenArguments = { port: 0, host: '127.0.0.1', middlewareMode: true };
  assert.equal(http.listenerCount('upgrade'), 0, 'No websocket upgrade listeners');
  const origin = `http://127.0.0.1:${address.port}`; report.url = origin;
  for (const suffix of ['/ra2.mix', `/@fs${source}/ra2.mix`, '/@fs/etc/passwd', '/@vite/client', '/COPYING', '/src/index.ts', '/src/session.ts', '/upstream/runtime.js']) {
    const response = await fetch(origin + suffix); assert.equal(response.status, 403); assert.equal(await response.text(), 'Denied');
  }
  const post = await fetch(origin, { method: 'POST', body: 'synthetic-not-game-data' }); assert.equal(post.status, 403);
  browser = await chromium.launch({ headless: true, args: ['--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  report.chromiumVersion = browser.version();
  context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET' || url.search || !allowed.has(url.pathname)) {
      report.deniedBrowserRequests.push({ method: request.method(), url: request.url() }); await route.abort('blockedbyclient'); return;
    }
    assert.equal(request.postData(), null); report.browserRequests.push({ method: request.method(), path: url.pathname }); await route.continue();
  });
  await context.routeWebSocket('**/*', socket => { report.deniedSockets++; socket.close(); });
  const page = await context.newPage(); page.on('pageerror', error => report.errors.push(error.message));
  await page.goto(origin, { waitUntil: 'load' });
  await page.locator('input[type=file]').setInputFiles(paths, { timeout: 60000 });
  report.result = await page.evaluate(async ({ paths, plans }) => {
    const module = await import('/tests/browser-reader/browser-fixture.mjs'); return module.verifySelectedFiles(paths, plans);
  }, { paths: inventory.files.map(e => e.path), plans });
  assert.equal(report.result.selectedFileCount, 179); assert.equal(report.result.indexes.length, 26);
  assert.equal(report.result.directTargetsBeforeReferenceAudit, true);
  assert.equal(report.result.targetStatsBefore.archives, 0); assert.equal(report.result.targetStatsAfter.archives, 3);
  assert.ok(report.result.targetStatsAfter.requestedBytes < 1024 ** 2);
  assert.deepEqual(report.result.indexStats, { requestedBytes: 79850, readCalls: 76 });
  assert.equal(report.result.stats.entries, 6529); assert.ok(report.result.stats.requestedBytes < 2 * 1024 ** 2);
  assert.ok(report.result.reads.every(r => r.length <= 1024 ** 2));
  assert.equal(report.result.targets[0].sha256, 'fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f');
  assert.equal(report.result.targets[1].sha256, '9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f');
  assert.equal(report.result.metadata.csfLabelCount, 4479);
  assert.equal(report.result.metadata.pkt.sha256, '71e604fe6d918fd25cf61aecd9aadd73a535681e457512c4b9ed6c93f4eeb5b3');
  assert.equal(report.result.metadata.csf.sha256, 'e46715fcdf038c4c3231a457873fc711174110d721a0a5390a508dbadcf4ff72');
  assert.equal(await page.locator('input').evaluate(el => el.files.length), 0, 'Release selected FileList');
  assert.deepEqual(report.errors, []);
  // Explicit egress test: CSP must reject in-page connections, without a network request.
  report.cspRejectsExternalFetch = await page.evaluate(async () => { try { await fetch('https://example.invalid/synthetic-probe'); return false; } catch { return true; } });
  assert.equal(report.cspRejectsExternalFetch, true);
  report.status = 'passed';
} catch (error) { failure = error; report.status = 'failed'; report.error = error.stack; }
finally {
  try { await context?.close(); } catch (error) { failure ??= error; report.errors.push(String(error)); }
  try { await browser?.close(); report.browserClosed = true; } catch (error) { failure ??= error; }
  try { if (http) await new Promise((resolve, reject) => http.close(error => error ? reject(error) : resolve())); }
  catch (error) { failure ??= error; }
  try { await vite?.close(); report.serverClosed = !http?.listening; } catch (error) { failure ??= error; }
  if (report.url) {
    try { const response = await fetch(report.url, { signal: AbortSignal.timeout(2000) }); await response.body?.cancel(); throw new Error('Listener still responds after close'); }
    catch (error) {
      if (error.cause?.code === 'ECONNREFUSED') report.listenerUnreachableAfterClose = true;
      else { failure ??= error; report.listenerCloseCheckError = String(error); }
    }
  }
  for (const item of report.sourceIdentities) {
    try { item.after = await identity(join(source, item.path)); item.unchanged = JSON.stringify(item.before) === JSON.stringify(item.after); assert.equal(item.unchanged, true); }
    catch (error) { item.afterError = String(error); failure ??= error; }
  }
  report.all179SourcesUnchanged = report.sourceIdentities.length === 179 && report.sourceIdentities.every(i => i.unchanged);
  if (failure || !report.all179SourcesUnchanged) report.status = 'failed';
  report.readerClosureUnchanged = true;
  for (const item of report.readerSources ?? []) {
    try { item.afterSha256 = sha(await readFile(join(packageRoot, item.path))); assert.equal(item.afterSha256, item.sha256); }
    catch (error) { report.readerClosureUnchanged = false; failure ??= error; report.status = 'failed'; }
  }
  report.finishedAt = new Date().toISOString();
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
}
console.log(JSON.stringify({ status: report.status, report: join(output, 'report.json'), chromiumVersion: report.chromiumVersion,
  files: report.result?.selectedFileCount, stats: report.result?.stats, targets: report.result?.targets, metadata: report.result?.metadata,
  readerClosureUnchanged: report.readerClosureUnchanged, all179SourcesUnchanged: report.all179SourcesUnchanged, browserClosed: report.browserClosed, serverClosed: report.serverClosed }, null, 2));
if (failure) throw failure;
assert.equal(report.status, 'passed');

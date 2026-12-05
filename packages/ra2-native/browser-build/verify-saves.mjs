// SPDX-License-Identifier: GPL-3.0-or-later
// Real Chromium IndexedDB only. Isolated profile + ephemeral localhost; no game/production/user data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { chromium } from '@playwright/test';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureRoot = join(root, 'tests/browser-saves'), srcRoot = join(root, 'src');
const outputRoot = join(fixtureRoot, 'artifacts');
await mkdir(outputRoot, { recursive: true });
const output = await mkdtemp(join(outputRoot, 'run-'));
assert.equal(await realpath(output), output, 'Refuse redirected test directory');
const profile = join(output, 'isolated-chromium-profile');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceInputs = new Map(), pageErrors = [], deniedRequests = [];
const report = { schemaVersion: 1, scope: 'SYNTHETIC opaque bytes in real Chromium IndexedDB; NOT original RA2 game/save/load or Windows SAV compatibility', scriptSha256: sha256(await readFile(fileURLToPath(import.meta.url))), node: process.version, browser: null, url: null, results: [], sourceInputs: [], pageErrors, deniedRequests, cleanup: { contextClosed: false, viteClosed: false, serverClosed: false }, limits: ['No original game resources or actual guest Save automation exercised', 'opaque-native-v1 is a storage container, not a verified RA2 save format', 'SGBYSTG1/Windows SAV interoperability is not asserted', 'No old city database, production service or user profile accessed', 'Per-snapshot limits: 64MiB, 32MiB/file, 128 files; previous backup is separate', 'SHA-256 is integrity checking, not authentication or licensed-content detection'] };
let vite, server, context, cleanupPromise;
async function cleanup() {
  if (cleanupPromise) return cleanupPromise;
  cleanupPromise = (async () => {
    const errors = [];
    try { if (context) await context.close(); context = undefined; report.cleanup.contextClosed = true; } catch (error) { errors.push(error); }
    try { if (vite) await vite.close(); vite = undefined; report.cleanup.viteClosed = true; } catch (error) { errors.push(error); }
    try { if (server) { server.closeAllConnections(); await new Promise((done, reject) => server.close(error => error ? reject(error) : done())); } server = undefined; report.cleanup.serverClosed = true; } catch (error) { errors.push(error); }
    if (errors.length) throw new AggregateError(errors, 'Save verification cleanup failed');
  })(); return cleanupPromise;
}
const interrupted = () => { void cleanup().finally(() => process.exit(1)); };
process.once('SIGINT', interrupted); process.once('SIGTERM', interrupted);
let failure;
try {
  vite = await createViteServer({ configFile: false, root: fixtureRoot, publicDir: false, mode: 'test', cacheDir: join(output, '.vite-cache'), appType: 'custom', logLevel: 'warn', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [fixtureRoot, srcRoot] } }, plugins: [{ name: 'record-tested-save-sources', enforce: 'pre', async transform(_code, id) {
    const path = id.split('?')[0];
    if (path === join(fixtureRoot, 'entry.ts') || path.startsWith(`${srcRoot}/`)) {
      const hash = sha256(await readFile(path)), previous = sourceInputs.get(path);
      if (previous && previous !== hash) throw new Error(`Source changed while testing: ${path}`);
      sourceInputs.set(path, hash);
    }
    return null;
  } }] });
  server = createHttpServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    try {
      if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      if (pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>SYNTHETIC native save persistence</title><link rel="icon" href="data:,"><body>SYNTHETIC bytes only — NOT original RA2 save/load</body></html>'); return;
      }
      // No blanket /root or workspace exposure, and no profile/artifact directory serving.
      let permitted = pathname === '/entry.ts';
      if (pathname.startsWith(`/@fs${srcRoot}/`) && ['.ts', '.js'].includes(extname(pathname))) {
        const path = resolve(pathname.slice(4));
        if (path.startsWith(`${srcRoot}/`)) {
          // Vite can map .js source imports to .ts; both resolutions must stay inside src.
          let actual;
          try { actual = await realpath(path); } catch { if (path.endsWith('.js')) actual = await realpath(path.slice(0, -3) + '.ts'); }
          permitted = Boolean(actual?.startsWith(`${srcRoot}/`));
        }
      }
      if (!permitted) { response.writeHead(403); response.end('Forbidden'); return; }
      vite.middlewares(request, response, () => { response.writeHead(404); response.end('Not found'); });
    } catch { response.writeHead(403); response.end('Forbidden'); }
  });
  await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
  const address = server.address(); assert(address && typeof address === 'object' && address.address === '127.0.0.1');
  const origin = `http://127.0.0.1:${address.port}`; report.url = `${origin}/`;
  for (const path of ['/@fs/root/.ssh/id_rsa', `/@fs${root}/package.json`, '/artifacts/', '/@vite/client']) {
    const response = await fetch(`${origin}${path}`); await response.arrayBuffer(); assert.equal(response.status, 403, `Unexpected source exposure: ${path}`);
  }
  async function openContext() {
    const next = await chromium.launchPersistentContext(profile, { headless: true, serviceWorkers: 'block' });
    report.browser ??= { product: 'Chromium', version: next.browser()?.version(), executablePath: chromium.executablePath() };
    await next.route('**/*', async route => { if (new URL(route.request().url()).origin !== origin) { deniedRequests.push(route.request().url()); await route.abort('blockedbyclient'); } else await route.continue(); });
    next.on('page', page => page.on('pageerror', error => pageErrors.push(error.stack ?? error.message)));
    return next;
  }
  async function newPage() { const page = await context.newPage(); page.setDefaultTimeout(180000); await page.goto(report.url); return page; }
  async function check(name, action) { await action(); report.results.push({ name, passed: true }); console.log(`PASS ${name}`); }
  let deadline;
  const verification = async () => {
    context = await openContext(); let page = await newPage();
    const cdp = await context.newCDPSession(page);
    try {
      // Apply before first database use: Chromium caches previously granted disk-space budgets.
      await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1024 * 1024 });
      const quotaId = await page.evaluate(async () => (await import('/entry.ts')).quotaSeed());
      report.quotaBefore = await cdp.send('Storage.getUsageAndQuota', { origin });
      await check('Actual Chromium quota override produces QuotaExceededError and preserves committed state', async () => {
        const message = await page.evaluate(async id => (await import('/entry.ts')).quotaWrite(id), quotaId); assert.match(message, /QuotaExceededError/);
      });
    } finally { await cdp.send('Storage.overrideQuotaForOrigin', { origin }); await cdp.detach(); }
    const seed = await page.evaluate(async () => (await import('/entry.ts')).seed());
    report.results.push({ name: 'Original read-only installation bytes excluded from database and exported backup', passed: true });
    await context.close(); context = undefined;
    context = await openContext(); page = await newPage();
    await check('Cold Chromium context/process with same isolated profile and origin re-reads exact bytes', async () => {
      const reopened = await page.evaluate(async id => (await import('/entry.ts')).coldRead(id), seed.sessionId); assert.deepEqual(reopened, seed);
    });
    const other = await newPage();
    await page.evaluate(async seed => (await import('/entry.ts')).adopt(seed.sessionId, seed.revision), seed);
    await other.evaluate(async seed => (await import('/entry.ts')).adopt(seed.sessionId, seed.revision), seed);
    await check('Two actual browser tabs race; old writer rejects without refreshing revision', async () => {
      const [oldResult, winner] = await Promise.all([page.evaluate(async () => (await import('/entry.ts')).raceCommit(10)), other.evaluate(async () => (await import('/entry.ts')).raceCommit(20))]);
      assert.equal(oldResult.ok, false); assert.match(oldResult.error, /stale-writer/); assert.equal(oldResult.revision, seed.revision); assert.equal(winner.ok, true);
      const secondFailure = await page.evaluate(async () => (await import('/entry.ts')).raceCommit(30)); assert.equal(secondFailure.ok, false); assert.equal(secondFailure.revision, seed.revision);
      assert.deepEqual(await other.evaluate(async id => (await import('/entry.ts')).raceSnapshot(id), seed.sessionId), [20]);
    });
    await check('Read-only snapshots and failed world-switch preflight do not replace a live writer fence', async () => {
      await other.evaluate(async id => (await import('/entry.ts')).readOnlyPreflightDoesNotUnlock(id), seed.sessionId);
      assert.equal((await page.evaluate(async () => (await import('/entry.ts')).raceCommit(40))).ok, false);
    });
    await other.close();
    const additional = await page.evaluate(async () => (await import('/entry.ts')).testCases());
    report.results.push(...additional); for (const result of additional) console.log(`PASS ${result.name}`);
    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('\n')}`); assert.equal(deniedRequests.length, 0, 'External network attempted');
  };
  try { await Promise.race([verification(), new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('Save browser verification exceeded 180 seconds')), 180000); })]); }
  finally { clearTimeout(deadline); }
  for (const [path, hash] of sourceInputs) assert.equal(sha256(await readFile(path)), hash, `Source changed during browser verification: ${path}`);
} catch (error) { failure = error; report.error = error.stack ?? String(error); }
finally {
  try { await cleanup(); } catch (error) { failure ??= error; report.cleanupError = String(error); }
  process.removeListener('SIGINT', interrupted); process.removeListener('SIGTERM', interrupted);
  report.sourceInputs = [...sourceInputs].map(([path, sha256]) => ({ path, sha256 })); report.passed = report.results.filter(result => result.passed).length;
  const reportPath = join(output, 'report.json'); await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ report: reportPath, passed: report.passed, cleanup: report.cleanup }));
}
if (failure) throw failure;

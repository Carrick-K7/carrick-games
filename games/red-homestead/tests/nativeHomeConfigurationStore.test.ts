// SPDX-License-Identifier: GPL-3.0-or-later
// Automatically collected by root Vitest AND scripts/ci.mjs packageUnitTests. CI installs Chromium
// before either gate. No skip/fake-IDB fallback: local runs also require the existing Playwright browser.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { chromium, type Browser } from '@playwright/test';

const cases = ['roundtrip-reopen', 'import-uuid-full-identity', 'caller-snapshots', 'concurrent-idempotence',
  'concurrent-count-capacity-remove', 'defensive-total-byte-budget', 'conflict-tampered-identity',
  'corrupt-noncanonical-no-fallback', 'corrupt-stored-key-bounds', 'corrupt-stored-key-schema', 'corrupt-stored-key-type', 'request-success-before-ack',
  'abort-preflight-no-transaction', 'abort-precommit', 'abort-after-commit', 'readonly-transaction-error',
  'request-constraint-error', 'injected-quota-error', 'close-inflight-is-not-rollback', 'open-schema-error', 'open-version-error'];
let http: Server | undefined, browser: Browser | undefined, origin = '', browserVersion = '';
const results: Array<{ name: string; assertions: number; evidence: string[] }> = [];
async function cleanup(): Promise<void> {
  let failure: unknown;
  try { await browser?.close(); } catch (error) { failure = error; } finally { browser = undefined; }
  if (http?.listening) {
    const server = http;
    try { await new Promise<void>((resolve, reject) => { server.close(error => error ? reject(error) : resolve()); server.closeAllConnections(); }); }
    catch (error) { failure ??= error; }
  }
  http = undefined; if (failure) throw failure;
}
beforeAll(async () => {
  try {
    // Build to memory, not dist/public. One bundled module uses the real public native imports.
    // No Vite dev server, HMR, WebSocket or filesystem-serving middleware exists in this harness.
    const output = await build({ configFile: false, envFile: false, publicDir: false, logLevel: 'silent',
      root: fileURLToPath(new URL('../../../', import.meta.url)),
      build: { write: false, emptyOutDir: false, copyPublicDir: false, minify: false, target: 'es2020', sourcemap: false, reportCompressedSize: false,
        lib: { entry: fileURLToPath(new URL('./nativeHomeConfigurationStore.fixture.ts', import.meta.url)), formats: ['es'], fileName: 'fixture' },
        rollupOptions: { output: { inlineDynamicImports: true } } },
    });
    if ('on' in output) throw new Error('Unexpected build watcher');
    const chunks = (Array.isArray(output) ? output : [output]).flatMap(item => item.output);
    expect(chunks).toHaveLength(1); const chunk = chunks[0]!; if (chunk.type !== 'chunk') throw new Error('Expected single in-memory JS chunk');
    const bundle = chunk.code;
    http = createServer((request, response) => {
      // Exact routes only: no filesystem reads, resource assets, uploads, query URLs or other methods.
      if (request.method !== 'GET' || !['/', '/fixture.js'].includes(request.url ?? '')) { response.writeHead(403); response.end('Denied'); return; }
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
      response.setHeader('Content-Type', request.url === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8');
      response.end(request.url === '/' ? '<!doctype html><meta charset="utf-8"><title>Synthetic configuration storage tests</title>' : bundle);
    });
    const server = http;
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const address = server.address(); if (!address || typeof address === 'string') throw new Error('Missing private test listener');
    expect(address.address).toBe('127.0.0.1'); expect(server.listenerCount('upgrade')).toBe(0);
    origin = `http://127.0.0.1:${address.port}`;
    for (const path of ['/@fs/etc/passwd', '/src/index.ts', '/game.exe', '/fixture.js?changed']) expect((await fetch(origin + path)).status).toBe(403);
    expect((await fetch(origin, { method: 'POST', body: 'synthetic' })).status).toBe(403);
    browser = await chromium.launch({ headless: true, args: ['--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    browserVersion = browser.version();
  } catch (error) { await cleanup(); throw error; }
}, 90_000);
afterAll(async () => {
  await cleanup();
  console.info(JSON.stringify({ scope: 'Real Chromium configuration IDB; synthetic metadata only; no VM/EA files', chromium: browserVersion,
    browserCasesPassed: results.length, assertions: results.reduce((sum, result) => sum + result.assertions, 0),
    policy: { host: '127.0.0.1', requestedPort: 0, memoryRoutesOnly: ['/', '/fixture.js'], filesystemServing: false, webSocket: false, allClosed: true },
    faultInjection: 'Readonly-mode and duplicate-add instrumentation produce real IDB errors; QuotaExceededError is injected, not physical disk exhaustion; 4MiB is logical admission only', results }));
});
describe('owning configuration store — real Chromium IDB, automatically collected', () => {
  it.each(cases)('%s', async name => {
    if (!browser) throw new Error('Browser fixture not initialized');
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false });
    const errors: string[] = [];
    try {
      await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== origin || request.method() !== 'GET' || url.search || !['/', '/fixture.js'].includes(url.pathname) || request.postData() !== null) {
          errors.push(`Unexpected browser request ${request.url()}`); await route.abort(); return;
        }
        await route.continue();
      });
      await context.routeWebSocket('**/*', socket => { errors.push('Unexpected WebSocket'); socket.close(); });
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin);
      // A string stays browser JavaScript: Vitest rewrites import() inside Node test closures to
      // __vite_ssr_dynamic_import__, which must never be passed into the browser's JS realm.
      const result = await page.evaluate<{ name: string; assertions: number; evidence: string[] }>(
        `import('/fixture.js').then(fixture => fixture.runConfigurationStoreCase(${JSON.stringify(name)}))`);
      expect(result.name).toBe(name); expect(result.assertions).toBeGreaterThan(0); expect(errors).toEqual([]); results.push(result);
    } finally { await context.close(); }
  }, 30_000);
});

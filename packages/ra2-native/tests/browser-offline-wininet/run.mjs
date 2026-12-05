// SPDX-License-Identifier: GPL-3.0-or-later
// Scoped in-memory browser bundle; no private game files, source snapshots or persistent server.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { chromium } from '@playwright/test';

const built = await build({
  configFile: false,
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false, minify: false, sourcemap: false,
    lib: { entry: fileURLToPath(new URL('./entry.ts', import.meta.url)), formats: ['es'], fileName: 'entry' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const outputs = Array.isArray(built) ? built.flatMap(b => b.output) : built.output;
const code = outputs.find(item => item.type === 'chunk' && item.isEntry)?.code;
assert.ok(code, 'actual shim browser bundle required');
assert.equal(outputs.length, 1, 'self-contained module only');
const server = createServer((request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  if (request.url === '/') {
    response.setHeader('Content-Type', 'text/html');
    response.end('<!doctype html><meta charset="utf-8"><title>Offline WinINet contracts</title><body><script type="module" src="/entry.js"></script>');
  } else if (request.url === '/entry.js') {
    response.setHeader('Content-Type', 'application/javascript'); response.end(code);
  } else if (request.url === '/favicon.ico') { response.writeHead(204); response.end(); }
  else { response.writeHead(404); response.end(); }
});
let browser;
try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const attempts = [], pageErrors = [];
  await context.route('**/*', route => {
    const url = route.request().url();
    if ([`${origin}/`, `${origin}/entry.js`, `${origin}/favicon.ico`].includes(url)) return route.continue();
    attempts.push(url); return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(String(error)));
  await page.goto(origin);
  await page.waitForFunction(() => Array.isArray(globalThis.offlineWininetResults));
  const results = await page.evaluate(() => globalThis.offlineWininetResults);
  console.log(JSON.stringify({ realm: 'real headless Chromium; synthetic guest RAM, no original DLL/game', cases: results.length, results, externalRequests: attempts, pageErrors }, null, 2));
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(attempts, []);
  assert.equal(results.length, 17);
  assert.ok(results.every(test => test.passed), 'all real-shim browser contract cases must pass');
} finally {
  try { await browser?.close(); }
  finally { if (server.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

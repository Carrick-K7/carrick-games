// SPDX-License-Identifier: GPL-3.0-or-later
// Synthetic codecs/API verification ONLY. No game assets, VM CPU, deployment or installs.
// node packages/ra2-native/browser-build/verify-encoding.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createServer as createHttpServer } from 'node:http';
import { readFile, mkdir, mkdtemp, writeFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixtures = join(root, 'tests/browser-encoding');
const sha256 = value => createHash('sha256').update(value).digest('hex');
const pins = [
  [950, 'cf8c23389a42a226ea707f7ec32c665556d1fc3364db25bd765ce64d54eaee2a'],
  [936, 'e5070a2d6ad26619f5872ddbe64d3381c11620af5adbb04cda0f0abb1a91fdae'],
  [1252, '72ea23c939c5b26fae7aded0207b327e2f3902d7d3c168d7087f5cfc38ee76a9'],
];
// Independently parse the published records, not our compressed representation.
// Literal LF matters: a GBK comment can contain byte 0x85 (NOT a line break).
function parseReference(raw, page) {
  const rows = raw.toString('latin1').split('\n').map(line => line.split(';')[0].trim()).filter(Boolean);
  const decode = [], encode = []; let i = 0;
  function records(count, into, lead = 0) {
    for (let n = 0; n < count; n++) {
      assert.match(rows[i], /^0x[0-9a-f]+\s+0x[0-9a-f]+$/i);
      const [a, b] = rows[i++].split(/\s+/).map(v => parseInt(v, 16));
      into.push([a | (lead << 8), b]);
    }
  }
  while (i < rows.length) {
    const [tag, value] = rows[i++].split(/\s+/);
    if (tag === 'MBTABLE') records(Number(value), decode);
    if (tag === 'WCTABLE') records(Number(value), encode);
    if (tag === 'DBCSRANGE') {
      for (let n = 0; n < Number(value); n++) {
        const [start, end] = rows[i++].split(/\s+/).map(v => parseInt(v, 16));
        for (let lead = start; lead <= end; lead++) {
          const [table, count] = rows[i++].split(/\s+/); assert.equal(table, 'DBCSTABLE');
          records(Number(count), decode, lead);
        }
      }
    }
  }
  assert(decode.length > 128 && encode.length >= decode.length);
  return { page, decode, encode };
}
const references = [];
for (const [page, hash] of pins) {
  const url = `https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/bestfit${page}.txt`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200); const data = Buffer.from(await response.arrayBuffer());
  assert.equal(sha256(data), hash); references.push(parseReference(data, page));
}
const source = await readFile(join(root, 'src/windowsEncoding.ts'), 'utf8');
// Import the isolated pure codec in Node without temp artifacts or runtime deps.
const moduleText = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ES2020 } }).outputText;
const codec = await import(`data:text/javascript;base64,${Buffer.from(moduleText).toString('base64')}`);
const python = spawnSync('python3', ['-c', `import json,sys
vectors=[]
for page,codec in [(950,'cp950'),(936,'cp936'),(1252,'cp1252'),(65001,'utf-8')]:
 # Independent standard-codec samples across all BMP ranges; unsupported points omitted.
 text=''.join(chr(c) for c in range(0x10000) if c%29==0 and not 0xd800<=c<=0xdfff)
 for c in ['中文','測試名稱','测试名称','café €–','ŒœŸ“”','A\\0B','😀','\\ufeff']+list(text):
  try:
   data=c.encode(codec); decoded=data.decode(codec)
   if decoded!=c: continue
  except UnicodeError: continue
  vectors.append([page,c,data.hex()])
print(json.dumps({'python':sys.version,'vectors':vectors}))`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
assert.equal(python.status, 0, python.stderr);
const standard = JSON.parse(python.stdout);
// Python CP950 also includes non-Windows extensions (e.g. Cyrillic in Windows
// EUDC slots) and has different duplicate canonical choices. Do not silently
// treat these as a Windows oracle: record each difference and require the
// independent Microsoft table to explain it. Common repertoire tests use Python.
const canonicalDifferences = [], sharedVectors = [];
for (const [page, text, hex] of standard.vectors) {
  const input = new Uint8Array(Buffer.from(hex, 'hex'));
  const decoded = codec.decodeWindowsBytes(input, page);
  const actual = Buffer.from(codec.encodeWindowsText(text, page, page === 65001 ? 0x80 : 0x400).bytes).toString('hex');
  if (decoded === text && actual === hex) { sharedVectors.push([page, text, hex]); continue; }
  assert.notEqual(page, 65001);
  const reference = references.find(r => r.page === page);
  const mb = new Map(reference.decode), wc = new Map(reference.encode);
  let expectedText = '', expectedBytes = [];
  for (let i = 0; i < input.length; i++) {
    const first = input[i];
    const key = page !== 1252 && first >= 0x81 && first <= 0xfe ? (first << 8) | input[++i] : first;
    assert(mb.has(key)); expectedText += String.fromCharCode(mb.get(key));
  }
  for (const c of text) {
    const unit = c.charCodeAt(0), b = wc.get(unit);
    if (b === undefined || mb.get(b) !== unit) expectedBytes.push(63);
    else expectedBytes.push(...(b > 255 ? [b >>> 8, b & 255] : [b]));
  }
  assert.equal(decoded, expectedText); assert.equal(actual, Buffer.from(expectedBytes).toString('hex'));
  canonicalDifferences.push({ page, text, python: hex, windowsDecoded: decoded, windowsEncoded: actual });
}
await mkdir(join(fixtures, 'artifacts'), { recursive: true });
const output = await mkdtemp(join(fixtures, 'artifacts/run-'));
assert.equal(await realpath(output), output);
const report = { scope: 'Synthetic Windows NLS mapping and real shim API calls; NOT native Windows/RA2 gameplay', node: process.version,
  sourceSha256: sha256(source), kernel32Sha256: sha256(await readFile(join(root, 'src/upstream/vm86/shim/kernel32.ts'))),
  python: standard.python, pythonVectors: standard.vectors.length, pythonSharedVectors: sharedVectors.length, canonicalDifferences, referencePins: pins,
  browser: null, shimCases: [], exhaustive: null, pageErrors: [], externalRequests: [],
  cleanup: { browserClosed: false, viteClosed: false, serverClosed: false },
  limits: ['No original game resources or game behavior tested', 'No native Windows execution; published Microsoft NLS mappings and API documentation are the Windows reference',
    'Composition/glyph flags and other code pages explicitly unsupported', 'Invalid encoding replacement targets documented Vista+ semantics, not Win9x/XP'], };
let vite, server, browser, failure;
try {
  vite = await createServer({ configFile: false, root: fixtures, publicDir: false, appType: 'custom', logLevel: 'warn',
    cacheDir: join(output, '.vite'), optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [root] } } });
  server = createHttpServer((req, res) => {
    if (req.url === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Synthetic encoding API tests</title>'); return; }
    vite.middlewares(req, res, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  report.browser = { version: browser.version(), origin };
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin !== origin) { report.externalRequests.push(route.request().url()); return route.abort(); }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', error => report.pageErrors.push(String(error)));
  await page.goto(origin);
  report.shimCases = await page.evaluate(async () => (await import('/cases.ts')).runShimCases());
  report.exhaustive = await page.evaluate(async refs => (await import('/cases.ts')).verifyReferencePages(refs), references);
  // Standards-based reference vectors also run in the real browser, not just Node.
  await page.evaluate(async vectors => (await import('/cases.ts')).verifyPythonVectors(vectors), sharedVectors);
  assert.equal(report.pageErrors.length, 0); assert.equal(report.externalRequests.length, 0);
  assert.equal(sha256(await readFile(join(root, 'src/windowsEncoding.ts'))), report.sourceSha256, 'Codec changed during verification');
  assert.equal(sha256(await readFile(join(root, 'src/upstream/vm86/shim/kernel32.ts'))), report.kernel32Sha256, 'Shim changed during verification');
} catch (error) { failure = error; }
finally {
  const errors = [];
  try { await browser?.close(); report.cleanup.browserClosed = true; } catch (error) { errors.push(error); }
  try { await vite?.close(); report.cleanup.viteClosed = true; } catch (error) { errors.push(error); }
  try { if (server) { server.closeAllConnections(); await new Promise((done, reject) => server.close(error => error ? reject(error) : done())); } report.cleanup.serverClosed = true; } catch (error) { errors.push(error); }
  if (errors.length && !failure) failure = new AggregateError(errors, 'Encoding test cleanup failed');
  if (failure) report.failure = String(failure.stack ?? failure);
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(report, null, 2)); console.log(`Report: ${join(output, 'report.json')}`);
}
if (failure) throw failure;

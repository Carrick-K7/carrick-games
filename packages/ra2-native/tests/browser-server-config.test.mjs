// SPDX-License-Identifier: GPL-3.0-or-later
// Prospective configuration fix: hmr:false alone does not disable Vite's WS listener.
// This does not revise historical reports or claim a whole-host listener inventory.
// node --test packages/ra2-native/tests/browser-server-config.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { Server } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runners = [
  ...['trace-original', 'verify-init', 'verify-instruction-cache', 'verify-saves',
    'verify-encoding', 'verify-memory', 'verify-dll', 'verify-browser',
    'verify-thread-tls', 'verify-pause'].map(name => `browser-build/${name}.mjs`),
  'tests/browser-immutable-resources/run.mjs',
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function properties(node) {
  assert(ts.isObjectLiteralExpression(node), 'Expected an explicit object literal');
  const result = new Map();
  for (const property of node.properties) {
    assert(ts.isPropertyAssignment(property) && ts.isIdentifier(property.name), 'No spread/computed/shorthand configuration');
    assert(!result.has(property.name.text), `Duplicate configuration: ${property.name.text}`);
    result.set(property.name.text, property.initializer);
  }
  return result;
}

function checkConfiguration(source, path) {
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.equal(ast.parseDiagnostics.length, 0, `${path}: valid JavaScript`);
  const viteNames = ast.statements.filter(node => ts.isImportDeclaration(node) && node.moduleSpecifier.text === 'vite')
    .flatMap(node => node.importClause?.namedBindings?.elements ?? [])
    .filter(node => (node.propertyName ?? node.name).text === 'createServer').map(node => node.name.text);
  const configs = [], listens = [];
  function visit(node) {
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && viteNames.includes(node.expression.text)) configs.push(node.arguments[0]);
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'listen') listens.push(node);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(configs.length, 1, `${path}: one explicit Vite configuration`);
  const config = properties(configs[0]);
  for (const key of ['configFile', 'publicDir']) assert.equal(config.get(key)?.kind, ts.SyntaxKind.FalseKeyword, `${path}: ${key}:false`);
  const serverNode = config.get('server'), server = properties(serverNode);
  for (const [key, kind] of [['middlewareMode', ts.SyntaxKind.TrueKeyword], ['hmr', ts.SyntaxKind.FalseKeyword],
    ['ws', ts.SyntaxKind.FalseKeyword], ['watch', ts.SyntaxKind.NullKeyword]]) {
    assert.equal(server.get(key)?.kind, kind, `${path}: explicit ${key}`);
  }
  assert(ts.isStringLiteral(server.get('host')) && server.get('host').text === '127.0.0.1', `${path}: explicit IPv4 loopback`);
  const fs = properties(server.get('fs'));
  assert.equal(fs.get('strict')?.kind, ts.SyntaxKind.TrueKeyword, `${path}: strict filesystem`);
  assert(ts.isArrayLiteralExpression(fs.get('allow')) && fs.get('allow').elements.length > 0, `${path}: explicit FS allowlist`);
  assert.equal(listens.length, 1, `${path}: one outer HTTP listen call`);
  const [port, host] = listens[0].arguments;
  assert(ts.isNumericLiteral(port) && port.text === '0', `${path}: ephemeral outer HTTP port`);
  assert(ts.isStringLiteral(host) && host.text === '127.0.0.1', `${path}: outer HTTP loopback`);
  return serverNode;
}

for (const path of runners) {
  test(`${path}: WS disabled and loopback-only configuration`, async () => {
    checkConfiguration(await readFile(join(packageRoot, path), 'utf8'), path);
  });
}

test('configuration contract rejects missing WS disablement and unsafe hosts', async () => {
  const path = 'browser-build/verify-browser.mjs';
  const source = await readFile(join(packageRoot, path), 'utf8');
  for (const [before, after] of [['ws: false, ', ''], ['ws: false', 'ws: true'],
    ["host: '127.0.0.1'", "host: '0.0.0.0'"], ["listen(0, '127.0.0.1'", 'listen(0, undefined'],
    ['strict: true', 'strict: false']]) {
    const changed = source.replace(before, after);
    assert.notEqual(changed, source);
    assert.throws(() => checkConfiguration(changed, path));
  }
});

// Materialize only data literals and the two known path identifiers, never import
// or execute a runner (which could launch a browser/CPU/original-game fixture).
function fixtureValue(node, paths) {
  if (ts.isStringLiteral(node)) return node.text;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isIdentifier(node) && Object.hasOwn(paths, node.text)) return paths[node.text];
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(item => fixtureValue(item, paths));
  return Object.fromEntries([...properties(node)].map(([key, value]) => [key, fixtureValue(value, paths)]));
}

test('actual verify-browser server options create only the owned port-0 HTTP listener', async t => {
  const path = 'browser-build/verify-browser.mjs';
  const source = await readFile(join(packageRoot, path), 'utf8');
  const paths = { srcRoot: join(packageRoot, 'src'), fixtureRoot: join(packageRoot, 'tests/browser-validation') };
  const serverOptions = fixtureValue(checkConfiguration(source, path), paths);
  const temporaryRoot = await realpath(tmpdir());
  const cacheDir = await mkdtemp(join(temporaryRoot, 'ra2-server-config-'));
  const originalListen = Server.prototype.listen;
  const attempts = [];
  let vite, httpServer, address;
  Server.prototype.listen = function (...args) {
    const options = args[0] && typeof args[0] === 'object' ? args[0] : { port: args[0], host: args[1] };
    attempts.push({ port: options.port, host: options.host });
    // Fail BEFORE native listen, even for unexpected loopback listeners/handles.
    assert.equal(options.host, '127.0.0.1', 'Refuse non-127.0.0.1 listener before binding');
    assert.equal(options.port, 0, 'Refuse fixed/default ports before binding');
    assert.equal(this, httpServer, 'Only the owned HTTP fixture may bind');
    assert.equal(attempts.length, 1, 'No extra Vite/WS listener');
    return Reflect.apply(originalListen, this, args);
  };
  try {
    // Install the guard before importing Vite as well as before createServer.
    const { createServer } = await import('vite');
    vite = await createServer({
      configFile: false, root: paths.fixtureRoot, publicDir: false, mode: 'test',
      cacheDir, appType: 'custom', logLevel: 'silent',
      optimizeDeps: { noDiscovery: true, include: [] }, server: serverOptions,
      plugins: [{ name: 'synthetic-listener-contract',
        resolveId(id) { if (id === '/listener-contract.js') return '\0listener-contract'; },
        load(id) { if (id === '\0listener-contract') return 'export const result = "loopback-only";'; },
      }],
    });
    assert.equal(vite.config.server.host, '127.0.0.1');
    assert.equal(vite.config.server.ws, false);
    assert.equal(vite.config.server.hmr, false);
    assert.equal(vite.config.server.middlewareMode, true);
    assert.equal(vite.config.server.fs.strict, true);
    assert.deepEqual(attempts, [], 'Middleware initialization must not listen');
    httpServer = createHttpServer((request, response) => {
      vite.middlewares(request, response, () => { response.writeHead(404); response.end(); });
    });
    await new Promise((done, reject) => { httpServer.once('error', reject); httpServer.listen(0, '127.0.0.1', done); });
    address = httpServer.address();
    assert.equal(address.address, '127.0.0.1');
    assert(address.port > 0);
    const origin = `http://127.0.0.1:${address.port}`;
    const response = await fetch(`${origin}/listener-contract.js`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /loopback-only/);
    const denied = await fetch(`${origin}/@fs${fileURLToPath(import.meta.url)}`, { signal: AbortSignal.timeout(5000) });
    await denied.arrayBuffer();
    assert.equal(denied.status, 403, 'Unlisted test source must remain inaccessible');
    assert.deepEqual(attempts, [{ port: 0, host: '127.0.0.1' }]);
    assert.equal(sha256(await readFile(join(packageRoot, path))), sha256(source), 'Fixture source stayed unchanged');
  } finally {
    try {
      const results = await Promise.allSettled([
        vite?.close(),
        (async () => {
          if (httpServer?.listening) {
            httpServer.closeAllConnections();
            await new Promise((done, reject) => httpServer.close(error => error ? reject(error) : done()));
          }
        })(),
      ]);
      const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
      if (errors.length) throw new AggregateError(errors, 'Listener fixture cleanup failed');
      assert(!httpServer?.listening);
      if (httpServer) assert.equal(httpServer.address(), null);
    } finally {
      Server.prototype.listen = originalListen;
      assert.equal(await realpath(cacheDir), cacheDir, 'Refuse redirected temporary directory cleanup');
      assert.equal(dirname(cacheDir), temporaryRoot, 'Cleanup only the test-owned temporary directory');
      await rm(cacheDir, { recursive: true });
    }
  }
  t.diagnostic(JSON.stringify({ scope: 'Current process only; no browser/CPU/original RA2',
    runner: path, sha256: sha256(source), attempts, address, closed: true }));
});

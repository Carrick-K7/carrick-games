// SPDX-License-Identifier: GPL-3.0-or-later
// CLI-only loopback validation host. Never exposes a user's installation directory.
import { createHash } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { readFile, readdir, realpath, mkdtemp } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, resolve, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer as createViteServer } from 'vite';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = resolve(packageRoot, '../..');
const validationRoot = join(packageRoot, 'validation'), srcRoot = join(packageRoot, 'src');
const sdkRender = resolve(packageRoot, '../game-sdk/src/render.ts');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const PINNED_ARTIFACTS = Object.freeze({
  cpu: { path: 'native/cpu.wasm', sha256: 'b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3', bytes: 1887751 },
  firmware: { path: 'native/boot.bin', sha256: '03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3', bytes: 65536 },
  worklet: { path: 'native/pcmStreamWorklet.js', sha256: 'a23e189d97747efe1cb30f26df616c8363e108a2cc3455d4252b34d334ac3c99', bytes: 6000 },
});
const validationFiles = ['index.html', 'style.css', 'entry.ts', 'canvas-host.ts', 'scenario-profile.ts'];
async function snapshotTree(root) {
  const result = [];
  async function walk(directory) {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Runtime source must not contain symlinks');
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) result.push(path);
    }
  }
  await walk(root); return result;
}

export async function startOriginalValidationServer({ port = 5319, cpuPath = process.env.RA2_CPU_WASM, onRequest } = {}) {
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535 || [3080, 8080].includes(port)) throw new Error('Use an independent local validation port (default 5319, tests 0)');
  if (!cpuPath || !isAbsolute(cpuPath)) throw new Error('RA2_CPU_WASM must name the absolute external source-built CPU cache artifact');
  const actualCpu = await realpath(cpuPath);
  if (actualCpu === workspaceRoot || actualCpu.startsWith(`${workspaceRoot}/`)) throw new Error('CPU artifact must remain in an external cache, not this checkout');
  for (const root of [validationRoot, srcRoot, sdkRender]) if (await realpath(root) !== root) throw new Error('Refuse redirected validation source');
  const paths = { cpu: actualCpu, firmware: join(srcRoot, 'upstream/vm86/boot.bin'), worklet: join(srcRoot, 'upstream/adapter/pcmStreamWorklet.js') };
  const artifacts = new Map();
  for (const [key, spec] of Object.entries(PINNED_ARTIFACTS)) {
    const bytes = await readFile(paths[key]);
    if (bytes.length !== spec.bytes || digest(bytes) !== spec.sha256) throw new Error(`Unverified native artifact: ${key}`);
    artifacts.set(`/${spec.path}`, { bytes, type: key === 'cpu' ? 'application/wasm' : key === 'worklet' ? 'text/javascript; charset=utf-8' : 'application/octet-stream' });
  }
  const sourcePaths = await snapshotTree(srcRoot), sourceSnapshots = new Map();
  const sources = [];
  for (const path of sourcePaths) {
    const bytes = await readFile(path), sha256 = digest(bytes); sourceSnapshots.set(path, sha256);
    sources.push({ path: relative(packageRoot, path).replaceAll('\\', '/'), bytes: bytes.length, sha256 });
  }
  const inputs = { algorithm: 'sha256-source-artifact-manifest-v1', sources, artifacts: Object.entries(PINNED_ARTIFACTS).map(([key, spec]) => ({ key, ...spec })) };
  const identity = { schemaVersion: 1, runtime: { id: 'carrick-ra2-native-local', version: 'validation-1', sha256: digest(JSON.stringify(inputs)) }, inputs };
  const hostSources = new Map();
  for (const path of [...validationFiles.map(file => join(validationRoot, file)), sdkRender]) hostSources.set(path, digest(await readFile(path)));
  const hashes = new Map([...sourceSnapshots, ...hostSources]);
  async function assertSnapshot(path) {
    const expected = hashes.get(path);
    if (!expected || await realpath(path) !== path || digest(await readFile(path)) !== expected) throw new Error('Validation source changed; stop and restart this CLI');
  }
  async function assertUnchanged() {
    const current = await snapshotTree(srcRoot);
    if (current.length !== sourcePaths.length || current.some((path, i) => path !== sourcePaths[i])) throw new Error('Native source inventory changed; restart this CLI');
    for (const path of hashes.keys()) await assertSnapshot(path);
    // Artifact bytes served below are captured, not lazily re-read from a mutable cache.
  }
  let vite, httpServer, origin, closing;
  const cleanup = { viteClosed: false, serverClosed: false };
  async function close() {
    if (closing) return closing;
    closing = (async () => {
      const errors = [];
      try { if (vite) await vite.close(); cleanup.viteClosed = true; } catch (error) { errors.push(error); }
      try { if (httpServer?.listening) { httpServer.closeAllConnections(); await new Promise((yes, no) => httpServer.close(error => error ? no(error) : yes())); } cleanup.serverClosed = true; } catch (error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors, 'Validation host cleanup failed');
    })(); return closing;
  }
  try {
    const cacheDir = await mkdtemp(join(tmpdir(), 'ra2-local-vite-'));
    vite = await createViteServer({
      configFile: false, root: validationRoot, publicDir: false, appType: 'custom', mode: 'test', logLevel: 'error', cacheDir,
      resolve: { alias: { '@carrick/game-sdk/render': sdkRender } },
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, host: '127.0.0.1', hmr: false, ws: false, watch: null, fs: { strict: true, allow: [srcRoot, validationRoot, sdkRender] } },
      plugins: [{ name: 'native-validation-source-identity', enforce: 'pre', async transform(_code, id) { await assertSnapshot(id.split('?')[0]); return null; } }],
    });
    if (vite.config.server.ws !== false || vite.config.server.hmr !== false) throw new Error('Validation tooling transports must be disabled');
    httpServer = createHttpServer(async (request, response) => {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Referrer-Policy', 'no-referrer');
      response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src data:; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
      const end = (code, message) => { response.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end(request.method === 'HEAD' ? undefined : message); };
      try {
        onRequest?.({ method: request.method, url: request.url });
        if (!['GET', 'HEAD'].includes(request.method)) { end(405, 'Read-only host; uploads are forbidden'); return; }
        if (request.headers.host !== new URL(origin).host || (request.headers.origin && request.headers.origin !== origin) || request.headers['sec-fetch-site'] === 'cross-site') { end(403, 'Loopback same-origin validation only'); return; }
        const url = new URL(request.url ?? '/', origin), pathname = decodeURIComponent(url.pathname);
        if (url.origin !== origin || pathname.includes('\\') || pathname.includes('\0') || (url.search && !/^\?v=[a-f0-9]+$/.test(url.search))) { end(403, 'Forbidden'); return; }
        if (pathname === '/native/identity.json' && !url.search) {
          await assertUnchanged(); const bytes = Buffer.from(JSON.stringify(identity));
          response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': bytes.length }); response.end(request.method === 'HEAD' ? undefined : bytes); return;
        }
        const artifact = artifacts.get(pathname);
        if (artifact && !url.search) { response.writeHead(200, { 'Content-Type': artifact.type, 'Content-Length': artifact.bytes.length }); response.end(request.method === 'HEAD' ? undefined : artifact.bytes); return; }
        if (pathname.startsWith('/native/')) { end(404, 'Unknown artifact'); return; }
        if (pathname === '/' || pathname === '/index.html' || pathname === '/style.css') {
          const path = join(validationRoot, pathname === '/style.css' ? 'style.css' : 'index.html'); await assertSnapshot(path);
          const bytes = await readFile(path); response.writeHead(200, { 'Content-Type': path.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8', 'Content-Length': bytes.length }); response.end(request.method === 'HEAD' ? undefined : bytes); return;
        }
        let path;
        if (pathname === '/entry.ts' || pathname === '/canvas-host.ts' || pathname === '/scenario-profile.ts') path = join(validationRoot, pathname.slice(1));
        else if (pathname.startsWith('/@fs/')) path = resolve(pathname.slice(4));
        // Exact inventory, code-only routes, and SDK public render.ts only. No broad filesystem fallback.
        if (!path || !hashes.has(path) || !['.ts', '.js', '.mjs'].includes(extname(path)) || path.endsWith('.d.ts')) { end(403, 'Forbidden'); return; }
        await assertSnapshot(path);
        vite.middlewares(request, response, () => end(404, 'Not found'));
      } catch (error) { end(409, error instanceof Error ? error.message : 'Source verification failed'); }
    });
    await new Promise((yes, no) => { httpServer.once('error', no); httpServer.listen(port, '127.0.0.1', yes); });
    const address = httpServer.address();
    if (!address || typeof address === 'string' || address.address !== '127.0.0.1') throw new Error('Loopback bind failed');
    origin = `http://127.0.0.1:${address.port}`;
    return { url: `${origin}/`, origin, identity, hostSources: [...hostSources].map(([path, sha256]) => ({ path, sha256 })), serverPolicy: { hmr: vite.config.server.hmr, ws: vite.config.server.ws, ownedHttpAddress: address }, assertUnchanged, close, cleanup };
  } catch (error) { await close(); throw error; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--port' || !/^\d+$/.test(args[1]))) throw new Error('Usage: RA2_CPU_WASM=/absolute/external/cpu.wasm node serve-original.mjs [--port 5319]');
  const server = await startOriginalValidationServer({ port: args.length ? Number(args[1]) : 5319 });
  console.log(`UNACCEPTED original-installation validation: ${server.url}`);
  console.log(`Runtime SHA-256: ${server.identity.runtime.sha256}. Original RA2 has NOT been accepted. No installer or upload endpoint.`);
  const stop = () => { void server.close().catch(error => { console.error(error); process.exitCode = 1; }); };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
}

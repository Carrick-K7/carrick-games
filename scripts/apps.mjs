import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './files.mjs';
import { closure, ids, target, output, redirects } from './targets.mjs';

const [command, ...args] = process.argv.slice(2);
const keys = args.filter((a) => !a.startsWith('-'));
if (['dev', 'install:app', 'verify'].includes(command) && keys.length !== 1) throw Error(command + ' needs one app id');
const apps = (keys.length ? keys : ids).map(target);
function run(cmd, args, extra = {}) {
  execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...extra } });
}
const node = (args, env) => run(process.execPath, args, env);
const npm = (args) => run('npm', args);
const envFor = (apps) => ({
  NO_PROXY: 'localhost,127.0.0.1',
  no_proxy: 'localhost,127.0.0.1',
  CG_APPS: apps.map((a) => a.id).join(','),
  CG_CANVAS: apps
    .filter((a) => a.format === 'canvas')
    .map((a) => a.name)
    .join(','),
});

function units(apps) {
  const dirs = closure(apps)
    .filter(
      (t) =>
        existsSync(join(t.dir, 'tests')) &&
        readdirSync(join(t.dir, 'tests'), { recursive: true }).some((name) => name.endsWith('.test.ts')),
    )
    .map((t) => t.path + '/tests/');
  if (apps.some((t) => t.format === 'canvas'))
    dirs.push(
      'tests/unit/controlGuide.test.ts',
      'tests/unit/viewport-contract.test.ts',
      'tests/unit/workspace-boundaries.test.ts',
    );
  if (dirs.length) node(['node_modules/vitest/vitest.mjs', 'run', ...dirs], envFor(apps));
  for (const app of apps) if (app.pkg.scripts?.test) npm(['test', '--workspace', app.path]);
}

async function build(apps) {
  const { buildApp, auditApp } = await import('./application-build.mjs');
  for (const app of apps) {
    await buildApp(app);
    await auditApp(app);
  }
}

function browser(apps, integration = false) {
  const filters = args.filter((x) => x.startsWith('--grep='));
  node(['tests/with-browser-lock.mjs', 'node', 'scripts/apps.mjs', 'browser', ...apps.map((a) => a.id), ...filters], {
    ...envFor(apps),
    CG_INTEGRATION: integration ? '1' : '0',
  });
}

async function serve(app, dev) {
  const vite = await import('vite');
  const port = Number(
    args.find((a) => a.startsWith('--port='))?.slice(7) ?? process.env.CG_PREVIEW_PORT ?? (dev ? 5173 : 8080),
  );
  const host = '127.0.0.1';
  const http = { port, host, strictPort: true };
  if (dev && app.format !== 'static') {
    const { viteOptions } = await import('./application-build.mjs');
    const config = viteOptions(app, app.prefix);
    const server = await vite.createServer({ ...config, server: { ...config.server, ...http } });
    await server.listen();
    console.log(`Developing http://${host}:${port}${app.prefix}`);
    return;
  }
  // Preview raw static ESM in development. Production tests only see the selected app(s).
  const allow = (req, res, next) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    // Explicit archives are downloads. Vite otherwise labels them as HTTP-compressed JSON.
    if (path.endsWith('.json.gz')) {
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader('Content-Encoding', 'identity');
    }
    if (apps.some((t) => t.prefix !== '/' && t.prefix === path + '/')) {
      return res.writeHead(308, { Location: path + '/' + new URL(req.url, 'http://localhost').search }).end();
    }
    const alias = path.replace(/^\//, '').replace(/\/$/, '');
    if (Object.hasOwn(redirects, alias) && (!app || app.id === redirects[alias])) {
      return res
        .writeHead(308, { Location: '/' + redirects[alias] + '/' + new URL(req.url, 'http://localhost').search })
        .end();
    }
    if (dev || !app) return next();
    if (
      app.id === 'portal' ? /^\/(?:$|index\.html$|current\.json$|releases\/)/.test(path) : path.startsWith(app.prefix)
    )
      return next();
    res.writeHead(404).end();
  };
  const server = await vite.preview({
    root: ROOT,
    configFile: false,
    appType: 'mpa',
    base: dev ? app.prefix : '/',
    build: { outDir: dev ? join(app.dir, 'dist') : output },
    preview: http,
    plugins: [
      {
        name: 'app-only',
        configurePreviewServer(s) {
          s.middlewares.use(allow);
        },
      },
    ],
  });
  console.log(`Serving http://${host}:${port}${app?.prefix ?? '/'}`);
  return server;
}

switch (command) {
  case 'browser': {
    // Bind the strict port first. An unreachable idle TCP port can take minutes
    // to reject on WSL, so this process owns both the server and its lifetime.
    const server = await serve(apps.length === 1 ? apps[0] : undefined, false);
    try {
      const child = spawn(
        process.execPath,
        ['node_modules/@playwright/test/cli.js', 'test', ...args.filter((a) => a.startsWith('--grep='))],
        {
          stdio: 'inherit',
          env: { ...process.env, ...envFor(apps), CG_MANAGED_PREVIEW: '1' },
        },
      );
      process.exitCode = await new Promise((resolve, reject) => {
        child.on('error', reject);
        child.on('exit', (code) => resolve(code ?? 1));
      });
      if (
        !process.exitCode &&
        apps.some((t) => t.id === 'utopia') &&
        process.env.CG_INTEGRATION !== '1' &&
        !args.some((a) => a.startsWith('--grep='))
      ) {
        const { port } = server.httpServer.address();
        // Keep the original long interaction suite against the same immutable build.
        const tour = spawn(process.execPath, ['tests/browser.mjs'], {
          cwd: target('utopia').dir,
          stdio: 'inherit',
          env: {
            ...process.env,
            ...envFor(apps),
            CG_UTOPIA_URL: 'http://127.0.0.1:' + port + '/utopia/',
            SWIFT: process.env.SWIFT ?? '1',
          },
        });
        process.exitCode = await new Promise((resolve, reject) => {
          tour.on('error', reject);
          tour.on('exit', (code) => resolve(code ?? 1));
        });
      }
    } finally {
      await server.close();
    }
    break;
  }
  case 'install:app':
    npm(['ci', '--include-workspace-root', '--include=dev', ...closure(apps).map((a) => '--workspace=' + a.path)]);
    break;
  case 'dev':
  case 'preview':
    await serve(apps.length === 1 ? apps[0] : undefined, command === 'dev');
    break;
  case 'typecheck':
  case 'check:boundaries':
  case 'verify': {
    const { checkApp } = await import('./application-check.mjs');
    for (const app of apps) await checkApp(app, command !== 'check:boundaries');
    if (command === 'verify') {
      if (process.env.VILLA_MODULE_URL || process.env.VILLA_LOCAL_FEEDBACK || process.env.CG_TEST_CATALOG)
        throw Error('Verification requires the complete built app without local overrides');
      if (args.some((a) => a.startsWith('--grep'))) throw Error('Verification cannot filter browser cases');
      units(apps);
      await build(apps);
      const { auditApp } = await import('./application-build.mjs');
      const before = await auditApp(apps[0]);
      browser(apps);
      const after = await auditApp(apps[0]);
      if (before.digest !== after.digest) throw Error('Tested build changed during verification');
    }
    break;
  }
  case 'test:unit':
    units(apps);
    break;
  case 'build':
    await build(apps);
    break;
  case 'test:e2e':
  case 'integration':
    await build(apps);
    browser(apps, command === 'integration');
    break;
  default:
    throw Error('Unknown application command: ' + command);
}

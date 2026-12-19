// Read-only compatibility rehearsal. Supply an existing v1 preview store, never rebuild it here.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { read } from '../../scripts/targets.mjs';

const old = resolve(process.argv[2] ?? 'dist');
const catalog = read(resolve(old, 'games/index.json'));
const shell = read(resolve(old, 'manifest.json'));
assert.equal(catalog.apiVersion, 1);
const port = Number(process.env.CG_PREVIEW_PORT ?? '18095');
const options = { configFile: false, appType: 'mpa', preview: { port: port + 1, host: '127.0.0.1', strictPort: true } };
const retained = await preview({ ...options, build: { outDir: old } });
let current, browser;
try {
  current = await preview({
    ...options,
    build: { outDir: 'out' },
    preview: { ...options.preview, port },
    plugins: [
      {
        name: 'retained-v1',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            const path = new URL(req.url, 'http://localhost').pathname;
            if (path === '/legacy/') req.url = '/index.html';
            else if (!/^\/(games\/|shell\/|manifest\.json$|assets\/|brand\/|app\.webmanifest$)/.test(path))
              return next();
            retained.middlewares(req, res);
          });
        },
      },
    ],
  });
  const base = 'http://127.0.0.1:' + port;
  let count = 0;
  async function inventory(prefix, files) {
    for (const [name, digest] of Object.entries(files)) {
      const url = new URL(prefix + name, base);
      assert(url.origin === base && url.pathname.startsWith(prefix));
      const response = await fetch(url, { redirect: 'error' });
      assert.equal(response.status, 200, url.pathname);
      assert.equal(
        createHash('sha256')
          .update(new Uint8Array(await response.arrayBuffer()))
          .digest('hex'),
        digest,
        url.pathname,
      );
      count++;
    }
  }
  await inventory('/shell/' + shell.revision + '/', shell.files);
  for (const game of catalog.games) {
    assert.equal(game.assetBase, '/games/' + game.id + '/' + game.version + '/' + game.revision + '/');
    const release = await (await fetch(base + game.assetBase + 'game.json')).json();
    assert.equal(release.revision, game.revision);
    assert.equal(release.version, game.version);
    assert.equal(release.id, game.id);
    await inventory(game.assetBase, release.files);
  }
  console.log('Retained', catalog.games.length, 'games and shell', shell.version, 'verified files', count);
  browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [hash, route, game] of [
    ['#/snake', '/legacy/', 'snake'],
    ['#/texashold', '/poker/', 'texashold'],
    ['#gacha', '/fortune/', 'gacha'],
  ]) {
    await page.goto(base + '/' + hash, { waitUntil: 'commit' });
    await page.waitForFunction(
      (game) =>
        document.querySelector('#gameCanvas')?.dataset.gameRunning === 'true' &&
        document.querySelector('#gameCanvas').dataset.gameId === game,
      game,
    );
    assert.equal(new URL(page.url()).pathname, route);
    console.log(hash, route, game, 'running');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await current?.close();
  await retained.close();
}

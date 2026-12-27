import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync,
  truncateSync, utimesSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { context } from '../../scripts/ci-apps.mjs';
import { archiveForRun } from '../../scripts/release-archive.mjs';
import { fileDigests } from '../../scripts/files.mjs';

const env = {
  GITHUB_ACTIONS: 'true', GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '2', GITHUB_SHA: 'a'.repeat(40),
  GITHUB_REPOSITORY: 'Carrick-K7/carrick-games', GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main',
  CG_BASE: 'b'.repeat(40),
};
const plan = { ...context(env), mode: 'main' };
const encode = (row) => JSON.stringify(row, null, 2) + '\n';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

function fixture(t, id = 'portal', asset = 'nested/' + 'x'.repeat(85) + '.bin') {
  const dir = mkdtempSync(join(tmpdir(), 'cg-release-archive-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'out');
  const dest = join(dir, id + '.tar');
  const prefix = id === 'portal' ? '/' : '/' + id + '/';
  const info = { schema: 2, id, version: '1.0.0', revision: env.GITHUB_SHA,
    base: prefix + 'releases/1.0.0/' + env.GITHUB_SHA + '/', updated: '2026-12-27' };
  const live = join(root, prefix);
  const release = join(root, info.base);
  const files = {};
  const add = (name, bytes) => {
    mkdirSync(dirname(join(release, name)), { recursive: true });
    writeFileSync(join(release, name), bytes);
    files[name] = hash(bytes);
  };
  add('index.html', 'test');
  add('app.webmanifest', '{}');
  if (id === 'portal') add('brand/logo.svg', '<svg/>');
  else {
    add('cover.webp', Buffer.alloc(0));
    add('icon.svg', '<svg/>');
  }
  add(asset, Buffer.alloc(513, 0x82));
  const descriptor = encode({ ...info, files });
  const identity = { ...info, digest: hash(descriptor) };
  writeFileSync(join(release, 'release.json'), descriptor);
  writeFileSync(join(live, 'index.html'), 'test');
  writeFileSync(join(live, 'current.json'), encode(identity));
  const pack = (e = env, p = plan) => archiveForRun(e, p, identity, root, dest);
  return { dir, root, dest, live, release, pack };
}

test('main archives round-trip through tar with complete, stable game and portal inventories', async (t) => {
  for (const id of ['portal', 'poker']) {
    const { dir, root, dest, release, pack } = fixture(t, id);
    const first = await pack();
    const bytes = readFileSync(dest);
    assert.deepEqual(first, { archiveDigest: hash(bytes), archiveBytes: bytes.length });
    const unpacked = join(dir, 'unpacked');
    mkdirSync(unpacked);
    execFileSync('tar', ['-xf', dest, '-C', unpacked]);
    assert.deepEqual(await fileDigests(unpacked), await fileDigests(root));
    const names = execFileSync('tar', ['-tf', dest], { encoding: 'utf8' }).trimEnd().split('\n');
    assert.deepEqual(names, Object.keys(await fileDigests(root)).sort());
    await assert.rejects(pack(), { code: 'EEXIST' });
    rmSync(dest);
    const page = join(release, 'index.html');
    chmodSync(page, 0o700);
    utimesSync(page, 101, 102);
    assert.deepEqual(await pack(), first);
  }
});

test('local checks, other refs and mismatched runs cannot produce a main archive', async (t) => {
  const { pack, dest } = fixture(t);
  assert.deepEqual(await pack({}), {});
  for (const override of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'workflow_dispatch' },
    { GITHUB_REF: 'refs/heads/codex/release/validation' }]) {
    const e = { ...env, ...override };
    assert.deepEqual(await pack(e, { ...context(e), mode: 'verification' }), {});
    await assert.rejects(pack(e));
  }
  for (const override of [{ GITHUB_RUN_ID: '124' }, { GITHUB_RUN_ATTEMPT: '3' }, { GITHUB_SHA: 'f'.repeat(40) },
    { GITHUB_REPOSITORY: 'other/repo' }]) await assert.rejects(pack({ ...env, ...override }));
  assert.ok(!existsSync(dest));
});

test('archives exclude unverified files, links, stale inputs and unsupported paths', async (t) => {
  for (const tamper of [
    ({ live }) => writeFileSync(join(live, 'index.html'), 'new'),
    ({ live }) => writeFileSync(join(live, 'current.json'), '{}'),
    ({ root }) => writeFileSync(join(root, 'extra.js'), 'extra'),
    ({ release }) => writeFileSync(join(release, 'app.webmanifest'), 'new'),
    ({ release }) => writeFileSync(join(release, 'release.json'), '{}'),
    ({ release }) => rmSync(join(release, 'index.html')),
    ({ release }) => truncateSync(join(release, 'index.html'), 100 * 1024 * 1024 + 1),
    ({ release, live }) => {
      rmSync(join(live, 'index.html'));
      symlinkSync(join(release, 'index.html'), join(live, 'index.html'));
    },
    ({ release, live }) => {
      rmSync(join(live, 'index.html'));
      linkSync(join(release, 'index.html'), join(live, 'index.html'));
    },
  ]) {
    const sample = fixture(t);
    tamper(sample);
    await assert.rejects(sample.pack());
    assert.ok(!existsSync(sample.dest));
  }
  for (const path of ['.env', 'bad file', 'unsafe@2x.webp', 'x'.repeat(101)]) {
    const { pack, dest } = fixture(t, 'portal', path);
    await assert.rejects(pack(), /path|ustar/i);
    assert.ok(!existsSync(dest));
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  canReuseBrowserCheck,
  download,
  releaseTarget,
  recomputeLock,
  checkMediaScope,
  checkScope,
  checkPlan,
  checkLive,
  resultOf,
  cli,
} from '../../scripts/ship.mjs';
import { graph, mediaOwner, portalMedia } from '../../scripts/plan.mjs';
import { readSnapshot } from '../../scripts/ci-apps.mjs';
import { ids, workspacePath } from '../../scripts/targets.mjs';

test('media task ownership is limited to the named game and refuses a stale edit', async () => {
  const file = (path) => ({ regular: true, path: 'apps/portal/public/' + path });
  const change = [file('media/villa/media.json'), file('media/villa/trailer.mp4'), file('covers/villa.webp')];
  checkMediaScope('villa', change, [file('scenes/reality.webp')]);
  assert.throws(() => checkMediaScope('villa', change, [file('media/villa/3.webp')]), { code: 'STALE_MEDIA' });
  assert.throws(() => checkMediaScope('reality', change, []), { code: 'OUTSIDE_MEDIA' });
  assert.throws(() => checkMediaScope('villa', [{ ...change[0], regular: false }], []));
  assert.equal(mediaOwner(file('covers/poker-2x.webp').path), 'poker');
  for (const path of ['media/fps/5.webp', 'media/portal/1.webp', 'media/other/media.json',
    'media/fps/../villa/trailer.mp4', 'media/fps/style.css', 'media/fps/1.webp\n', 'scenes/fps.svg', 'covers/poker@2x.webp'])
    assert.equal(mediaOwner(file(path).path), undefined, path);
  await assert.rejects(cli(['ship', 'media:portal']), { code: 'INVALID_ARGUMENTS' });
  await assert.rejects(cli(['ship', 'media:gacha']), { code: 'INVALID_ARGUMENTS' });
});

test('video probe reassembles exact bytes and retries only an interrupted range', async () => {
  const path = '/releases/1.3.0/' + 'f'.repeat(40) + '/media/fps/trailer.mp4';
  const size = 1024 * 1024;
  const calls = [];
  const range = (bytes, value) => new Response(bytes, { status: 206, headers: { 'content-range': value } });
  const bytes = await download(path, async (url, { headers }) => {
    calls.push(headers.range);
    if (calls.length === 1) return range(Buffer.alloc(size, 7), 'bytes 0-1048575/1048579');
    if (calls.length === 2) throw new TypeError('disconnected');
    return range('end', 'bytes 1048576-1048578/1048579');
  });
  assert.deepEqual(calls, ['bytes=0-1048575', 'bytes=1048576-2097151', 'bytes=1048576-2097151']);
  assert.deepEqual(bytes, Buffer.concat([Buffer.alloc(size, 7), Buffer.from('end')]));
  for (const bound of ['bytes 0-4/5', 'bytes 1-3/4', 'bytes 0-2/4', 'wrong', 'bytes 0-2/200000000'])
    await assert.rejects(download(path, async () => range('end', bound)), { code: 'HTTP_ERROR' });
  let first = true;
  await assert.rejects(download(path, async () => {
    if (!first) return range('end', 'bytes 1048576-1048578/1048579');
    first = false;
    return range(Buffer.alloc(size), 'bytes 0-1048575/1048580');
  }), { code: 'HTTP_ERROR' });
});

test('probe retries interrupted transfers once and rejects partial or missing responses', async () => {
  let calls = 0;
  const result = await download('/releases/file.mp4', async () => {
    if (++calls === 1) throw new DOMException('timeout', 'TimeoutError');
    return new Response('complete');
  });
  assert.equal(result.toString(), 'complete');
  assert.equal(calls, 2);
  for (const status of [206, 404]) {
    calls = 0;
    await assert.rejects(
      download('/entry', async () => {
        calls++;
        return new Response('bad', { status });
      }),
      { code: 'HTTP_ERROR' },
    );
    assert.equal(calls, 1);
  }
  calls = 0;
  await assert.rejects(
    download('/entry', async () => {
      calls++;
      throw new TypeError('interrupted');
    }),
    { code: 'HTTP_ERROR' },
  );
  assert.equal(calls, 2);
});

const records = graph();
const lock = JSON.parse(readFileSync('package-lock.json'));
test('local retries keep the same app, version and publication baseline', () => {
  const prior = {
    id: 'villa', generation: 5, baseline: 'a'.repeat(40), revision: 'b'.repeat(40), version: '1.0.1', runtime: true,
  };
  const next = { ...prior, revision: 'c'.repeat(40) };
  const diff = (...paths) => () => paths.map(path => ({ path, regular: true }));
  const unrelated = diff('games/utopia/src/main.ts', 'apps/portal/public/media/fps/1.webp');
  assert.equal(canReuseBrowserCheck(prior, next, unrelated), true);
  assert.equal(canReuseBrowserCheck(null, next, unrelated), false);
  assert.equal(canReuseBrowserCheck(prior, null, unrelated), false);
  for (const changed of [
    { id: 'fps' }, { generation: 6 }, { version: '1.0.2' }, { baseline: 'd'.repeat(40) },
    { runtime: false }, { revision: prior.revision },
  ]) assert.equal(canReuseBrowserCheck(prior, { ...next, ...changed }, unrelated), false);
  assert.equal(canReuseBrowserCheck({ ...prior, id: 'portal' }, { ...next, id: 'portal' }, unrelated), false);
  for (const path of [
    'games/villa/src/scene.ts', 'games/villa/tests/app.ts', 'games/retired/main.ts', 'scripts/ship.mjs',
    'packages/game-page/src/page.ts', 'package.json', 'package-lock.json', '.npmrc', 'tests/apps/ship.test.mjs',
    '.github/workflows/deploy.yml', 'playwright.config.ts', 'games/fps/package.json',
  ]) assert.equal(canReuseBrowserCheck(prior, next, diff('games/fps/index.html', path)), false, path);
  assert.equal(canReuseBrowserCheck(prior, next, () => [{ path: 'games/fps/file', regular: false }]), false);
  assert.equal(canReuseBrowserCheck(prior, next, () => { throw Error('unreadable diff'); }), false);
});

test('only matching sibling version bumps may change the lock on local retry', () => {
  const prior = {
    id: 'utopia', generation: 2, baseline: 'a'.repeat(40), revision: 'b'.repeat(40), version: '2.3.4', runtime: true,
  };
  const next = { ...prior, revision: 'c'.repeat(40) };
  const dir = 'games/fps';
  const diff = () => ['package-lock.json', dir + '/package.json'].map(path => ({ path, regular: true }));
  const before = { 'package-lock.json': lock, [dir + '/package.json']: { ...lock.packages[dir] } };
  const after = structuredClone(before);
  const retry = () => canReuseBrowserCheck(prior, next, diff,
    (sha, file) => (sha === prior.revision ? before : after)[file]);
  after[dir + '/package.json'].version = '9999.1.0';
  after['package-lock.json'].packages[dir].version = '9999.1.0';
  assert.equal(retry(), true);
  const valid = structuredClone(after);
  after['package-lock.json'].packages['games/utopia'].version = '9999.2.0';
  assert.equal(retry(), false);
  after['package-lock.json'] = structuredClone(valid['package-lock.json']);
  after['package-lock.json'].packages['node_modules/new-dependency'] = { version: '1.0.0' };
  assert.equal(retry(), false);
  after['package-lock.json'] = structuredClone(valid['package-lock.json']);
  after[dir + '/package.json'].version = '9999.2.0';
  assert.equal(retry(), false);
  after[dir + '/package.json'] = { ...valid[dir + '/package.json'], dependencies: { newDep: '1.0.0' } };
  assert.equal(retry(), false);
});

test('ship requires a single named workspace, including the lock and historical aliases', async () => {
  for (const id of ids) {
    const path = workspacePath(id),
      after = structuredClone(lock);
    after.packages[path].version = '77.1.5';
    checkScope(id, [path + '/index.html', 'package-lock.json'], lock, after, records);
    const other = id === 'portal' ? 'fps' : 'portal';
    assert.throws(() => checkScope(other, ['package-lock.json'], lock, after, records), { code: 'UNRELATED_LOCK' });
    for (const bad of ['scripts/check.mjs', 'README.md', workspacePath(other) + '/index.html', 'games/legacy/a'])
      assert.throws(() => checkScope(id, [bad], lock, lock, records), { code: 'OUTSIDE_APP' });
  }
  await assert.rejects(cli(['ship', 'fps', '--force']), { code: 'INVALID_ARGUMENTS' });
  await assert.rejects(cli(['ship', 'all']), { code: 'INVALID_ARGUMENTS' });
  const targets = [{ id: 'fps', version: '1.0.0', runtime: true }];
  assert.throws(() => checkPlan('fps', { targets }, { handledVersion: '1.0.0' }), {
    code: 'VERSION_NOT_INCREMENTED',
  });
  assert.throws(() => checkPlan('fps', { targets, full: true }), { code: 'OUTSIDE_APP' });
});
test('missing scoped state stays explicit, no seed and no unrelated state requests', async () => {
  const seen = [];
  const snap = await readSnapshot(
    async (url) => {
      seen.push(url);
      return new Response('', { status: 503 });
    },
    ['villa'],
    true,
  );
  assert.deepEqual(snap, { schema: 2, apps: { villa: null } });
  assert.deepEqual(seen, ['https://games.carrick7.com/release-state/villa.json']);
});
test('a green job alone cannot prove a live release, and rollback is distinct', () => {
  const run = { head_sha: 'a'.repeat(40), status: 'completed', conclusion: 'success' };
  const checks = [{ name: 'verify-fps', conclusion: 'success' }];
  assert.equal(resultOf('fps', {}, run, checks).status, 'VERIFIED');
  const live = { handledRevision: run.head_sha, active: { revision: run.head_sha } };
  assert.equal(
    resultOf('fps', live, { ...run, conclusion: 'failure' }, [{ name: 'verify-fps', conclusion: 'failure' }]).status,
    'CI_FAILED',
  );
  assert.equal(resultOf('fps', { handledRevision: run.head_sha }, run, checks).status, 'ROLLED_BACK');
  assert.equal(
    resultOf('fps', { active: { revision: run.head_sha }, handledRevision: run.head_sha }, run, checks).status,
    'LIVE',
  );
});
test('live check verifies pointer, entry, release and every immutable resource', async () => {
  const hash = (b) => createHash('sha256').update(b).digest('hex');
  const revision = 'a'.repeat(40),
    base = '/fps/releases/1.0.0/' + revision + '/';
  const id = { schema: 2, id: 'fps', updated: '2026-12-20', version: '1.0.0', revision, base };
  const manifest = JSON.stringify({ ...id, files: { 'index.html': hash('entry'), 'texture.bin': hash('pixels') } });
  id.digest = hash(manifest);
  const map = {
    '/fps/': 'entry',
    '/fps/current.json': JSON.stringify(id),
    [base + 'index.html']: 'entry',
    [base + 'texture.bin']: 'pixels',
    [base + 'release.json']: manifest,
  };
  await checkLive('fps', id, async (p) => map[p]);
  for (const field of ['schema', 'id', 'version', 'updated'])
    await assert.rejects(
      checkLive('fps', id, async (path) =>
        path === '/fps/current.json' ? JSON.stringify({ ...id, [field]: 'bad' }) : map[path],
      ),
    );
  for (const key of Object.keys(map))
    await assert.rejects(checkLive('fps', id, async (p) => (key === p ? '{}' : map[p])));
});

test('the actual main attempt decides if pending runtime is publishable after a test-only fix', () => {
  const run = { id: 17, run_attempt: 2, head_sha: 'a'.repeat(40) };
  const plan = {
    schema: 3,
    mode: 'main',
    main: true,
    repository: 'Carrick-K7/carrick-games',
    event: 'push',
    ref: 'refs/heads/main',
    run: '17',
    attempt: '2',
    revision: run.head_sha,
    targets: [{ id: 'villa', runtime: true }],
  };
  assert.equal(releaseTarget('villa', run, plan).runtime, true);
  assert.equal(releaseTarget('poker', run, plan), undefined);
  for (const change of [
    { attempt: '1' },
    { revision: 'b'.repeat(40) },
    { mode: 'verification' },
    { schema: 2 },
    { targets: [...plan.targets, ...plan.targets] },
  ])
    assert.throws(() => releaseTarget('villa', run, { ...plan, ...change }), { code: 'INVALID_PLAN' });
});
test('lock calculation uses only the owned manifest plus locked siblings and leaves the checkout intact', () => {
  const start = readFileSync('package-lock.json');
  const isolated = recomputeLock('portal', (cmd, args, cwd) => {
    assert.equal(cmd, 'npm');
    assert(args.includes('--ignore-scripts') && args.includes('--package-lock-only'));
    assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'games/villa/package.json'))), lock.packages['games/villa']);
    assert.notEqual(cwd, process.cwd());
    writeFileSync(join(cwd, 'package-lock.json'), '{}');
  });
  assert.equal(isolated.toString(), '{}');
  assert.deepEqual(readFileSync('package-lock.json'), start);
});
test('a sibling failure does not hide the successful job unless integration is required', () => {
  const run = { head_sha: 'a'.repeat(40), status: 'completed', conclusion: 'failure' };
  const checks = [
    { name: 'verify-portal', conclusion: 'success' },
    { name: 'verify-villa', conclusion: 'failure' },
  ];
  for (const [integration, expected] of [
    ['success', 'CI_FAILED'],
    ['failure', 'CI_FAILED'],
    ['skipped', 'VERIFIED'],
  ])
    assert.equal(
      resultOf('portal', {}, run, [...checks, { name: 'integration', conclusion: integration }]).status,
      expected,
    );
});
// Use real Git ancestry, not a mocked name-only diff. No network or node_modules.
test('two pushes, a failed sibling, docs, sparse checkout and a shared gate', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'cg-events-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  };
  delete env.GITHUB_SHA;
  for (const name of Object.keys(env))
    if (name.startsWith('GIT_') && !/^GIT_(AUTHOR|COMMITTER)_/.test(name)) delete env[name];
  const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: root, env, encoding: 'utf8' }).trim();
  const git = (...a) => run('git', ...a);
  const put = (name, content) => writeFileSync(join(root, name), content);
  const commit = () => {
    git('add', '-A');
    git('commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  for (const item of ['package.json', 'package-lock.json']) cpSync(item, join(root, item));
  for (const dir of ['scripts', 'packages'])
    cpSync(dir, join(root, dir), { recursive: true, filter: (p) => !p.includes('node_modules') });
  for (const { dir, pkg } of records.components) {
    mkdirSync(join(root, dir), { recursive: true });
    put(dir + '/package.json', JSON.stringify(pkg));
  }
  const initial = commit();
  const state = Object.fromEntries(
    records.components.map(({ id, pkg }) => {
      const active = {
        schema: 2,
        id,
        version: pkg.version,
        revision: initial,
        digest: 'a'.repeat(64),
        updated: '2026-12-20',
        base: (id === 'portal' ? '/' : '/' + id + '/') + 'releases/' + pkg.version + '/' + initial + '/',
      };
      return [
        id,
        {
          schema: 2,
          id,
          initial: false,
          generation: 1,
          handledVersion: pkg.version,
          handledRevision: initial,
          active,
          previous: null,
        },
      ];
    }),
  );
  const updated = structuredClone(lock);
  function bump(id) {
    const path = workspacePath(id),
      pkg = updated.packages[path];
    pkg.version = '90.0.1';
    put(path + '/package.json', JSON.stringify({ ...pkg, private: true }));
    put('package-lock.json', JSON.stringify(updated));
  }
  function plan(base, failId = '') {
    const job = {
      GITHUB_SHA: git('rev-parse', 'HEAD'),
      GITHUB_EVENT_NAME: 'push',
      GITHUB_REPOSITORY: 'Carrick-K7/carrick-games',
      GITHUB_REF: 'refs/heads/main',
      GITHUB_RUN_ID: '101',
      GITHUB_RUN_ATTEMPT: '1',
      CG_BASE: base,
    };
    const code = `import {eventPlan,forRun} from './scripts/ci-apps.mjs';
    const rows=${JSON.stringify(state)},env=${JSON.stringify(job)};
    const p=await eventPlan(env,async url=>{const id=url.split('/').pop().split('.')[0];
     return id===${JSON.stringify(failId)}?new Response(null,{status:503}):Response.json(rows[id]);});
    if(JSON.stringify(p)!==JSON.stringify(forRun(env,p.snapshot)))throw Error('Plan mismatch');
    console.log(JSON.stringify(p))`;
    return JSON.parse(run('node', '--input-type=module', '-e', code));
  }
  // Exercise real Git diffs against both the push base and the live snapshot.
  const portal = 'apps/portal';
  const source = records.components.find(x => x.id === 'portal').pkg;
  const publish = (version, game, before = lock) => {
    const dir = portal + '/public/media/' + game;
    mkdirSync(join(root, dir), { recursive: true });
    put(dir + '/media.json', JSON.stringify({ version }));
    put(portal + '/package.json', JSON.stringify({ ...source, version }));
    const next = structuredClone(before);
    next.packages[portal].version = version;
    put('package-lock.json', JSON.stringify(next));
    return commit();
  };
  // A check-only V4 migration must not widen the first later media update.
  put('scripts/release-intent.mjs', 'export const check = true;');
  put('AGENTS.md', 'Updated rollout instructions');
  const tools = commit();
  publish('81.0.1', 'villa');
  assert.deepEqual(plan(tools).media, ['villa']);
  assert.equal(plan(initial).media, undefined, 'same-push policy changes still need all checks');
  git('switch', '--detach', '-q', initial);
  const one = publish('81.0.1', 'fps');
  const fps = plan(initial);
  assert.deepEqual(fps.media, ['fps']);
  assert.deepEqual(portalMedia(fps, { ...state.portal, active: null }), []);
  assert.deepEqual(portalMedia(fps, { ...state.portal, handledRevision: one }), []);
  assert.equal(plan(initial, 'portal').media, undefined);
  const two = publish('81.0.2', 'villa');
  assert.deepEqual(plan(one).media, ['fps', 'villa']);
  run('node', 'scripts/ci-apps.mjs', '--scope', 'portal');
  assert.deepEqual(plan(one).media, ['fps', 'villa']);
  git('sparse-checkout', 'disable');
  put(portal + '/index.html', '<main>shared page</main>');
  const page = publish('81.0.3', 'poker');
  assert.equal(plan(two).media, undefined);
  publish('81.0.4', 'fortune');
  assert.equal(plan(page).media, undefined, 'outstanding player changes require full portal checks');
  git('switch', '--detach', '-q', initial);
  put(portal + '/public.js', 'export default 1');
  publish('81.0.1', 'reality');
  assert.equal(plan(initial).media, undefined);
  git('switch', '--detach', '-q', initial);
  bump('villa');
  put('games/villa/package.json', JSON.stringify(updated.packages['games/villa']));
  const versionOnly = commit();
  // The original fixture changes a second manifest field as well.
  bump('villa');
  const first = commit();
  // Real Git trees, including the workspace lock. A sibling change is irrelevant
  // to FPS, while the exact same diff invalidates Villa's browser preflight.
  const retry = (id, revision) => JSON.parse(run('node', '--input-type=module', '-e', `
    import { canReuseBrowserCheck } from './scripts/ship.mjs';
    const inputs = {id: '${id}', generation: 1, version: '1.0.0', runtime: true, baseline: '${initial}'};
    console.log(canReuseBrowserCheck({...inputs, revision: '${initial}'}, {...inputs, revision: '${revision}'}));
  `));
  assert.equal(retry('fps', versionOnly), true);
  assert.equal(retry('villa', versionOnly), false);
  assert.equal(retry('fps', first), false);
  assert.deepEqual(
    plan(initial).targets.map((x) => x.id),
    ['villa'],
  );
  publish('81.0.1', 'fortune', updated);
  assert.deepEqual(plan(first).media, ['fortune'], 'previous game releases do not force portal regression');
  assert.equal(plan(initial).media, undefined, 'a mixed push must keep the normal workflow');
  git('switch', '--detach', '-q', first);
  bump('portal');
  const second = commit();
  const p = plan(first, 'villa');
  assert.equal(p.schema, 3);
  assert.deepEqual(
    p.targets.map((x) => [x.id, x.runtime, !!x.error]),
    [['portal', true, false]],
  );
  assert.deepEqual(Object.keys(p.snapshot.apps), ['portal']);
  run('node', 'scripts/ci-apps.mjs', '--scope', 'portal');
  assert.deepEqual(plan(first), p);
  git('sparse-checkout', 'disable');
  put('README.md', 'docs');
  const doc = commit();
  assert.deepEqual(plan(second).targets, []);
  put('games/villa/package.json', '{');
  bump('fps');
  commit();
  const broken = plan(doc, 'villa');
  assert.equal(broken.full, false);
  assert.ok(broken.targets.find((x) => x.id === 'villa').error);
  assert.ok(!broken.targets.find((x) => x.id === 'fps').error);
  const prior = git('rev-parse', 'HEAD');
  put('games/fps/test-runtime.js', 'window.test = 1');
  updated.packages['games/villa'].version = 'broken';
  put('package-lock.json', JSON.stringify(updated));
  bump('poker');
  commit();
  const malformed = plan(prior);
  assert.ok(malformed.targets.find((t) => t.id === 'fps').error.includes('above'));
  assert.ok(malformed.targets.find((t) => t.id === 'villa').error);
  assert.ok(!malformed.targets.find((t) => t.id === 'poker').error);
  const damaged = git('rev-parse', 'HEAD');
  bump('villa');
  commit();
  assert.equal(plan(damaged).targets.find((t) => t.id === 'villa').error, undefined);
  const prev = git('rev-parse', 'HEAD');
  put('scripts/ci-apps.mjs', readFileSync('scripts/ci-apps.mjs', 'utf8') + '\n// global check\n');
  commit();
  assert.equal(plan(prev).full, true);
});

test('V4 status waits for the matching attestation and isolates a failed sibling', () => {
  const run = { status: 'completed', conclusion: 'failure', head_sha: 'a'.repeat(40) };
  const checks = [
    { name: 'integration', conclusion: 'skipped' },
    { name: 'verify-fps / check', conclusion: 'success' },
    { name: 'verify-villa / check', conclusion: 'failure' },
    { name: 'verify-villa / attest', conclusion: 'skipped' },
  ];
  assert.equal(resultOf('fps', {}, { ...run, status: 'in_progress' }, checks).status, 'VERIFYING');
  assert.equal(resultOf('fps', {}, run, checks).status, 'CI_FAILED');
  const proof = { name: 'verify-fps / attest', conclusion: 'success' };
  assert.equal(resultOf('fps', {}, run, [...checks, proof]).status, 'VERIFIED');
  assert.equal(resultOf('villa', {}, run, [...checks, proof]).status, 'CI_FAILED');
  assert.equal(resultOf('fps', {}, run, [...checks, { ...proof, conclusion: 'failure' }]).status, 'CI_FAILED');
});

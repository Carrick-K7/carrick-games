import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { isIntentionalDelist, validateProductionSnapshot } from '../../scripts/release-store.mjs';
import { assertPublicationVisible, isHiddenTarget, isInitialTarget, prepareStore, requireVersionBump,
  selectReleaseTargets, verifyPairing } from '../../scripts/ci.mjs';

const revision = number => number.toString(16).padStart(40, '0');
const tombstone = (handledRevision = revision(1), extra = {}) => ({ generation: 3, sequence: 900001, handledRevision, ...extra });
function fixture(ids = ['snake', 'villa', 'sudoku']) {
  const games = ids.map((id, index) => {
    const sha = revision(index + 1);
    const base = `/games/${id}/1.0.0/${sha}/`;
    return { id, name: id, nameZh: '游戏', desc: 'A game.', descZh: '游戏。', group: 'casual', order: 1,
      canvasSize: { width: 400, height: 400 }, controls: { keyboard: [{ keys: ['Space'], action: 'Play', actionZh: '玩' }] },
      version: '1.0.0', revision: sha, apiVersion: 1, entry: base + 'entry.js', assetBase: base, styles: [], icon: base + 'icon.svg',
      generation: 5 + index, sequence: 900001 + index, handledRevision: sha };
  });
  const manifest = { schemaVersion: 1, kind: 'shell', version: '0.4.1', revision: revision(40), apiVersions: [1], files: { 'index.html': 'a'.repeat(64) } };
  const catalog = { schemaVersion: 1, apiVersion: 1, generation: 90, games, tombstones: {}, shell: {
    version: manifest.version, revision: manifest.revision, apiVersions: [1], generation: 4, sequence: 800001, handledRevision: manifest.revision } };
  return validateProductionSnapshot(catalog, manifest);
}
function hide(snapshot, id = 'snake', state = tombstone()) {
  snapshot.catalog.games = snapshot.catalog.games.filter(game => game.id !== id);
  snapshot.catalog.tombstones[id] = state;
  return snapshot;
}
const components = ['shell', 'snake', 'villa', 'sudoku'].map(id => ({ id, dir: id === 'shell' ? 'apps/shell' : `games/${id}`,
  pkg: { name: id === 'shell' ? '@carrick/shell' : `@carrick/game-${id}`, version: '1.0.0', dependencies: { '@carrick/game-sdk': '*' } } }));
const records = { components, libraries: [{ id: 'sdk', dir: 'packages/game-sdk', pkg: { name: '@carrick/game-sdk' } }] };
function selection(snapshot, options = {}) {
  return selectReleaseTargets({ ...records, snapshot, mode: 'main', triggerPaths: ['README.md'], ...options });
}
function plan(snapshot, extra = {}) {
  return { schemaVersion: 1, mode: 'main', revision: revision(99), components, snapshot,
    targets: [{ id: 'snake', version: '1.0.0', publish: true, runtime: true, expectedGeneration: 5, ...extra }] };
}
for (const [name, state, hidden] of [
  ['absent tombstone', undefined, false],
  ['legacy successful history', tombstone(), true],
  ['failed first publish', tombstone(null), false],
  ['marked successful history', tombstone(revision(1), { delisted: true }), true],
  ['marked null history', tombstone(null, { delisted: true }), true],
]) test(`intentional delist semantic matrix: ${name}`, () => assert.equal(isIntentionalDelist(state), hidden));

test('every present marker other than literal true fails closed, including false and null', () => {
  for (const marker of [false, null, undefined, 0, 1, '', 'true', 'false', [], {}]) {
    for (const history of [null, revision(1)]) {
      const state = tombstone(history, { delisted: marker });
      assert.throws(() => isIntentionalDelist(state), /delisted marker/);
      const snapshot = hide(fixture(), 'snake', state);
      assert.throws(() => validateProductionSnapshot(snapshot.catalog, snapshot.manifest), /delisted marker/);
    }
  }
});
test('legacy history requires a valid non-null string SHA and valid safe-integer fences', () => {
  for (const value of ['', 'unknown', 'A'.repeat(40), revision(1).slice(1), [revision(1)], 1, undefined]) {
    assert.throws(() => isIntentionalDelist(tombstone(null, { handledRevision: value })));
  }
  for (const state of [null, [], {}, tombstone(null, { generation: -1 }), tombstone(null, { sequence: Number.MAX_SAFE_INTEGER + 1 })]) {
    assert.throws(() => isIntentionalDelist(state));
  }
});
test('marked-null targets are never initial; only absent and failed-first targets are initial', () => {
  const snapshot = fixture();
  assert.equal(isInitialTarget(snapshot, 'snake'), false);
  assert.equal(isInitialTarget(snapshot, 'new-game'), true);
  hide(snapshot, 'snake', tombstone(null));
  assert.equal(isInitialTarget(snapshot, 'snake'), true);
  snapshot.catalog.tombstones.snake.delisted = true;
  assert.equal(isInitialTarget(snapshot, 'snake'), false);
  assert.equal(isHiddenTarget(snapshot, 'snake'), true);
  delete snapshot.catalog.tombstones.snake.delisted;
  snapshot.catalog.tombstones.snake.handledRevision = revision(1);
  assert.equal(isInitialTarget(snapshot, 'snake'), false);
});
test('hidden pending runtime and unknown baselines do not fan out on later docs pushes', () => {
  const snapshot = hide(fixture());
  const selected = selection(snapshot, { pendingPathsById: { snake: ['packages/game-sdk/src/game.ts', 'tsconfig.json'] }, unknownBaseIds: ['snake'] });
  assert.deepEqual(selected, { targets: [], full: false });
});
test('current hidden source edits remain runtime facts but never require a bump or publish', () => {
  const selected = selection(hide(fixture()), { triggerPaths: ['games/snake/src/index.ts'], pendingPathsById: { snake: ['games/snake/src/index.ts'] } });
  assert.equal(selected.full, false);
  assert.equal(selected.targets.length, 1);
  const target = selected.targets[0];
  assert.equal(target.runtime, true);
  assert.equal(target.test, true);
  assert.equal(target.hidden, true);
  assert.equal(target.publish, false);
  assert.equal(requireVersionBump(target, components[1], { version: '1.0.0' }), null);
});
test('hidden test-only selection remains test-only with no old pending fanout', () => {
  const target = selection(hide(fixture()), { triggerPaths: ['games/snake/tests/game.test.ts'], pendingPathsById: { snake: ['tsconfig.json'] } }).targets[0];
  assert.equal(target.runtime, false);
  assert.equal(target.publish, false);
  assert.equal(target.test, true);
});
test('PR hidden runtime changes preserve coverage without forcing a hidden SemVer bump', () => {
  const selected = selection(hide(fixture()), { mode: 'pr', triggerPaths: ['games/snake/src/index.ts', 'games/villa/src/index.ts'] });
  assert.deepEqual(selected.targets.map(target => target.publish), [false, false]);
  assert.equal(requireVersionBump(selected.targets[0], components[1], { version: '1.0.0' }), null);
  assert.match(requireVersionBump(selected.targets[1], components[2], { version: '1.0.0' }), /version >/);
});
test('active targets retain pending publication and independent version gates beside hidden targets', () => {
  const selected = selection(hide(fixture()), { pendingPathsById: { snake: ['tsconfig.json'], villa: ['games/villa/src/index.ts'] } });
  assert.deepEqual(selected.targets.map(target => target.id), ['villa']);
  assert.equal(selected.targets[0].publish, true);
  assert.match(requireVersionBump(selected.targets[0], components[2], { version: '1.0.0' }), /version >/);
});
test('shared current edits still verify hidden source; failed-first targets remain publishable', () => {
  const snapshot = hide(fixture(), 'snake', tombstone(null));
  let selected = selection(snapshot, { pendingPathsById: { snake: ['games/snake/package.json'] } });
  assert.equal(selected.targets[0].publish, true);
  snapshot.catalog.tombstones.snake.delisted = true;
  selected = selection(snapshot, { triggerPaths: ['packages/game-sdk/src/game.ts'] });
  assert.equal(selected.targets.find(target => target.id === 'snake').runtime, true);
  assert.equal(selected.targets.find(target => target.id === 'snake').publish, false);
  assert.equal(selected.targets.length, components.length);
});
test('a shared toolchain ships the shell first and reselects every pending visible game on the next push', () => {
  const snapshot = hide(fixture());
  const pending = Object.fromEntries(components.map(c => [c.id, ['package-lock.json']]));
  const first = selection(snapshot, { triggerPaths: ['package-lock.json'], pendingPathsById: pending });
  assert.equal(first.full, true);
  assert.equal(first.targets.length, components.length);
  assert(first.targets.every(t => t.test && t.runtime));
  assert.deepEqual(first.targets.filter(t => t.publish).map(t => t.id), ['shell']);
  assert.deepEqual(first.targets.filter(t => t.deferredUntil === 'shell').map(t => t.id), ['villa', 'sudoku']);
  const villa = first.targets.find(t => t.id === 'villa');
  assert.match(requireVersionBump(villa, components[2], { version: '1.0.0' }), /version >/);
  // A new push before the promotion cannot release the games either.
  assert.deepEqual(selection(snapshot, { pendingPathsById: pending }).targets.filter(t => t.publish).map(t => t.id), ['shell']);
  const next = selection(snapshot, { pendingPathsById: { ...pending, shell: [] } });
  assert.equal(next.full, true);
  assert(next.targets.every(t => t.test && !t.deferredUntil));
  assert.deepEqual(next.targets.filter(t => t.publish).map(t => t.id), ['villa', 'sudoku']);
  const pr = selection(snapshot, { mode: 'pr', triggerPaths: ['package-lock.json'] });
  assert(pr.targets.every(t => t.test && !t.deferredUntil && !t.publish));
});
test('deferred games still reject changed pairing, generation and visibility', () => {
  const snapshot = fixture();
  const candidate = plan(snapshot, { publish: false, deferredUntil: 'shell' });
  verifyPairing(candidate, 'snake', snapshot);
  const changed = structuredClone(snapshot);
  changed.catalog.shell.generation++;
  assert.throws(() => verifyPairing(candidate, 'snake', changed), /counterpart/);
  const replaced = structuredClone(snapshot);
  replaced.catalog.games[0].generation++;
  assert.throws(() => verifyPairing(candidate, 'snake', replaced), /target changed/);
  assert.throws(() => verifyPairing(candidate, 'snake', hide(fixture())), /delist/);
});
test('main bootstrap with intentional delists fails at planning with an explicit recovery diagnostic', () => {
  for (const state of [tombstone(), tombstone(null, { delisted: true }), tombstone(revision(1), { delisted: true })]) {
    assert.throws(() => selection(hide(fixture(), 'snake', state), { bootstrap: true }),
      /Main bootstrap with intentional delists requires explicit recovery before builds/);
  }
  const snapshot = fixture();
  snapshot.catalog.tombstones['retired-source'] = tombstone();
  assert.throws(() => selection(snapshot, { bootstrap: true }), /explicit recovery before builds/);
});
test('main bootstrap with absent or unmarked-null failed-first targets still selects their publication', () => {
  for (const failedFirst of [false, true]) {
    const snapshot = fixture();
    snapshot.catalog.games = snapshot.catalog.games.filter(game => game.id !== 'snake');
    if (failedFirst) snapshot.catalog.tombstones.snake = tombstone(null);
    const target = selection(snapshot, { bootstrap: true }).targets.find(target => target.id === 'snake');
    assert.equal(target.publish, true);
    assert.equal(target.runtime, true);
    assert.equal(target.hidden, undefined);
  }
});
test('the unsupported main bootstrap diagnostic does not block PR verification or steady-state hidden tests', () => {
  const snapshot = hide(fixture());
  const selected = selection(snapshot, { mode: 'pr', bootstrap: true, triggerPaths: ['games/snake/src/index.ts'] });
  assert.equal(selected.targets.find(target => target.id === 'snake').publish, false);
  assert.equal(selection(snapshot, { triggerPaths: ['games/snake/tests/game.test.ts'] }).targets[0].test, true);
});
test('pre-test and pre-publish guards reject newly hidden targets before equal-generation shortcuts', () => {
  for (const generation of [5, 6]) {
    for (const state of [tombstone(), tombstone(null, { delisted: true })]) {
      const snapshot = fixture();
      const original = plan(snapshot);
      hide(snapshot, 'snake', { ...state, generation });
      assert.throws(() => verifyPairing(original, 'snake', snapshot), /intentional delist/);
      assert.throws(() => assertPublicationVisible(original, 'snake', snapshot), /intentional delist/);
    }
  }
});
test('hidden publication guard also precedes a matching identity shortcut', () => {
  const snapshot = hide(fixture(), 'snake', tombstone(revision(99), { revision: revision(99), version: '1.0.0', generation: 7 }));
  assert.throws(() => verifyPairing(plan(snapshot), 'snake', snapshot), /intentional delist/);
});
test('verification-only hidden targets remain testable after concurrent removal', () => {
  const snapshot = hide(fixture(), 'snake', tombstone(null, { delisted: true, generation: 8 }));
  const verification = plan(snapshot, { publish: false });
  assert.doesNotThrow(() => verifyPairing(verification, 'snake', snapshot));
  assert.equal(assertPublicationVisible(verification, 'snake', snapshot), true);
});
test('actual prepare entry rejects hidden publication before artifact/build access', async () => {
  const snapshot = hide(fixture(), 'snake', tombstone(revision(1), { generation: 5 }));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => Response.json(new URL(url).pathname === '/games/index.json' ? snapshot.catalog : snapshot.manifest);
  try { await assert.rejects(prepareStore(plan(snapshot), 'snake'), /intentional delist/); }
  finally { globalThis.fetch = originalFetch; }
});

for (const command of ['unlist', 'publish']) test(`retired ${command} command fails before reading a plan or contacting a publisher`, () => {
  const result = spawnSync(process.execPath, ['scripts/ci.mjs', command], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /verification-only/);
});

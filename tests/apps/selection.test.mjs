import test from 'node:test';
import assert from 'node:assert/strict';
import { graph, pathsForApps, selectApps } from '../../scripts/plan.mjs';
import { ids, canonicalId, target, closure, read, baseFor } from '../../scripts/targets.mjs';
import { classifyLockChanges } from '../../scripts/affected.mjs';

const records = graph();
const indexed = id => records.components.find(t => t.id === id);
const select = (...paths) => selectApps(records, { paths: pathsForApps(paths, records.components) });
const chosen = (...paths) => select(...paths).targets.map((t) => t.id);

test('eight separate workspaces, including the historical ids, with declared links', () => {
  const manifest = read('package.json');
  const lock = read('package-lock.json');
  assert.equal(new Set(ids).size, 8);
  assert.deepEqual(
    manifest.workspaces.filter((w) => !w.startsWith('packages/')),
    records.components.map((t) => t.dir),
  );
  for (const { dir, pkg } of [...records.components, ...records.libraries]) {
    // Version equality belongs to checkApp so a sibling can still run after a failed bump.
    assert.equal(lock.packages['node_modules/' + pkg.name].resolved, dir);
  }
  for (const [alias, key] of [
    ['texashold', 'poker'],
    ['gacha', 'fortune'],
  ])
    assert.equal(canonicalId(alias), key);
  for (const unknown of ['shell', 'snake', '../fps', null]) assert.throws(() => target(unknown));
  assert.throws(() => baseFor(indexed('fps'), '../../escape'));
  for (const id of ['fps', 'utopia', 'reality', 'portal'])
    assert.deepEqual(
      closure([indexed(id)]).map((t) => t.id),
      [id],
    );
});
test('ordinary runtime changes select their owner only, including raw distribution assets', () => {
  for (const [path, key] of [
    ['games/fps/dist/main.js', 'fps'],
    ['games/texashold/src/ui.ts', 'poker'],
    ['apps/portal/public/covers/fps.webp', 'portal'],
    ['games/reality/DATA.md', 'reality'],
    ['games/reality/dist/README.md', 'reality'],
    ['games/gacha/public/icon.svg', 'fortune'],
  ]) {
    assert.deepEqual(chosen(path), [key]);
    assert.equal(select(path).targets[0].runtime, true);
  }
  assert.deepEqual(chosen('games/snake/src/index.ts', 'apps/shell/src/main.ts', 'games/utopia/AGENTS.md'), []);
});
test('only actual reverse consumers use shared code and art', () => {
  for (const name of ['game-page', 'game-sdk'])
    assert.deepEqual(chosen('packages/' + name + '/src/logic.ts'), ['villa', 'snooker', 'poker', 'fortune']);
  assert.deepEqual(chosen('packages/weapon-art/src/index.ts'), ['fortune']);
  assert.deepEqual(chosen('packages/lifecycle/src/index.ts'), []);
  assert.deepEqual(chosen('games/fps/tests/play.spec.ts'), ['fps']);
  assert.equal(select('games/fps/tests/play.spec.ts').targets[0].runtime, false);
  for (const [path, id] of [['games/utopia/next/src/balance.ts', 'utopia'], ['games/reality/qa/acceptance.json', 'reality']]) {
    assert.deepEqual(chosen(path), [id]);
    assert.equal(select(path).targets[0].runtime, false);
  }
  for (const input of [
    'scripts/plan.mjs',
    'scripts/affected.mjs',
    'scripts/ci-apps.mjs',
    'scripts/ship.mjs',
    '.github/workflows/deploy.yml',
    'tests/apps/integration.spec.ts',
  ]) {
    const plan = select(input);
    assert(plan.full && plan.targets.length === 8 && plan.targets.every((t) => !t.runtime));
  }
  assert(select('scripts/application-build.mjs').targets.every((t) => t.runtime));
});
test('scoped locks and uncertain dependency inputs cannot be confused', () => {
  const lock = read('package-lock.json'),
    next = structuredClone(lock);
  next.packages['games/texashold'].version = '10.0.0';
  const scoped = classifyLockChanges(lock, next, records);
  assert.deepEqual(
    selectApps(records, { paths: ['package-lock.json'], lock: scoped }).targets.map((t) => t.id),
    ['poker'],
  );
  assert.deepEqual(chosen('package-lock.json'), ids);
  next.packages['node_modules/vite'].version = '300.0.0';
  assert(classifyLockChanges(lock, next, records).global);
});
test('the initial integration gate survives a docs push and a partially completed migration', () => {
  const docs = { paths: ['README.md'] };
  for (const seed of [ids, ['portal', 'utopia'], ['portal']]) {
    const pending = Object.fromEntries(ids.map((id) => [id, { paths: [], initial: seed.includes(id) }]));
    const plan = selectApps(records, docs, pending);
    assert.equal(plan.full, true);
    assert.deepEqual(plan.targets.map((t) => t.id), ids);
    assert.deepEqual(plan.targets.filter((t) => t.runtime).map((t) => t.id), seed);
    assert.ok(plan.targets.every((t) => !t.error && t.reasons.includes('initial:integration')));
  }
  assert.deepEqual(selectApps(records, docs, {}), { targets: [], full: false });
});

test('a docs push retries pending runtime independently and forgets past tests', () => {
  const plan = selectApps(
    records,
    { paths: ['README.md'] },
    {
      poker: { paths: ['games/texashold/src/main.ts'] },
      reality: { paths: ['games/reality/dist/index.html'] },
      fps: { paths: ['games/fps/tests/play.spec.ts'] },
    },
    { poker: { handledVersion: indexed('poker').pkg.version }, reality: { handledVersion: '0.0.1' } },
  );
  assert.deepEqual(
    plan.targets.map((t) => [t.id, t.runtime, !!t.error]),
    [
      ['reality', true, false],
      ['poker', true, true],
    ],
  );
  const uncertain = selectApps(records, { paths: [] }, { poker: { paths: [], blocked: true } });
  assert(uncertain.full && uncertain.targets.find((t) => t.id === 'poker').error);
  assert(uncertain.targets.every((t) => !t.runtime));
});

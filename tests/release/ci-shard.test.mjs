import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../scripts/workspaces.mjs';
import { browserCases, browserFiles, browserSchedule, DEFAULT_SHARD_WEIGHT, fingerprint, shardFiles, verifyParts } from '../../scripts/ci-browser.mjs';

const entry = (file, key = file, skip = false, engine = 'chromium') => ({ file, key, skip, engine });
const weights = JSON.parse(readFileSync(join(ROOT, 'tests/support/ci-shard-weights.json'), 'utf8')).seconds;

test('partitions whole files exactly once, deterministically, with fallback for new entries', () => {
  const times = { a: 100, b: 50, c: 50, d: 25, e: 25, f: 25 };
  const files = Object.keys(times);
  const bins = shardFiles(files, 3, times);
  assert.deepEqual(bins.flatMap(b => b.files).sort(), files);
  assert.deepEqual(shardFiles(files.toReversed(), 3, times), bins);
  const loads = bins.map(b => b.load);
  assert(Math.max(...loads) - Math.min(...loads) <= 25);
  assert.equal(shardFiles(['new'], 1)[0].load, DEFAULT_SHARD_WEIGHT);
  assert.throws(() => shardFiles(files, 7), /Cannot split/);
  assert.throws(() => shardFiles(files, 0), /positive integer/);
  assert.throws(() => shardFiles(['a', 'a'], 1), /Duplicate/);
});

test('timing data refers to actual, positive-duration spec entries', () => {
  for (const [file, seconds] of Object.entries(weights)) {
    assert.match(file, /\.spec\.ts$/);
    assert(readFileSync(join(ROOT, file)).length > 0);
    assert(Number.isFinite(seconds) && seconds > 0);
  }
  assert(Object.keys(weights).filter(f => f.startsWith('games/bus-sim/tests/')).length >= 30);
});

test('profiles really exercise the edited input; targeted and shared discovery are recursive and disjoint', async () => {
  const plan = { targets: [{ id: 'snake', reasons: ['trigger:profile:snake'] }], components: [{ id: 'snake', dir: 'games/snake' }] };
  const selected = await browserFiles(plan, 'snake');
  assert(selected.includes('tests/games.spec.ts'));
  assert(selected.includes('tests/contract.spec.ts'));
  assert(selected.some(f => f.startsWith('games/snake/tests/')));
  assert(!selected.some(f => f.includes('/villa/')));
  const shell = await browserFiles(plan, 'shell');
  assert(shell.every(f => f.startsWith('tests/')));
  assert.deepEqual(await browserFiles(plan, 'all'), [...new Set([...selected, ...shell])].sort());
});

test('full and targeted scopes can both split; light targets stay inline; zero work never gets a runner', () => {
  const files = ['a', 'b', 'c', 'games/bus-sim/tests/map-audit.spec.ts'];
  const cases = files.map((file, i) => entry(file, file, i === 3));
  for (const full of [true, false]) {
    const input = { id: 'bus-sim', files, cases, full };
    const bins = browserSchedule({ ...input, weights: { a: 600, b: 600, c: 500 } });
    assert.equal(bins.length, 3);
    assert(bins.every(b => b.cases.some(t => !t.skip)));
    assert.deepEqual(bins.flatMap(b => b.files).sort(), files.toSorted());
    assert.equal(browserSchedule({ ...input, weights: {} }).length, 1);
    assert.throws(() => browserSchedule({ ...input, weights, cases: cases.slice(1) }), /no cases/);
    assert.throws(() => browserSchedule({ ...input, weights, cases: [entry('a', 'a', true), ...cases.slice(1)] }), /Unexpected skip/);
  }
});

test('shared registration maps to the owning entry and actual engine, not the helper or project label', () => {
  const file = 'games/villa/tests/00-villa-ios.spec.ts';
  const result = { expectedStatus: 'passed', projectName: 'chromium', results: [{ status: 'passed' }] };
  const spec = { title: 'native tap', file: 'helper.ts', tags: ['webkit'], tests: [result] };
  const report = { errors: [], suites: [{ file, specs: [], suites: [{ title: 'phone', specs: [spec] }] }] };
  const cases = browserCases(report, { executed: true });
  const input = { id: 'villa', files: [file, 'games/villa/tests/villa-ios.spec.ts'], cases, weights };
  assert.equal(browserSchedule(input)[0].webkit, true);
  assert.throws(() => browserSchedule({ ...input, cases: [entry(file)] }), /WebKit/);
  result.results[0].status = 'skipped';
  assert.throws(() => browserCases(report, { executed: true }), /failed case/);
  result.results = [];
  assert.throws(() => browserCases(report, { executed: true }), /Missing/);
  spec.tests.push(result);
  assert.throws(() => browserCases(report), /Duplicate/);
  assert.throws(() => browserCases({ errors: [], suites: [] }), /No runnable/);
});

test('a receipt from a different plan, candidate, counterpart or partition never fills a missing shard', () => {
  const manifest = { plan: 'plan', store: 'store', counterpart: 'shell', parts: [1, 2].map(shard => ({ shard, cases: [entry(`spec${shard}`)] })) };
  const receipts = manifest.parts.map(p => ({ shard: p.shard, manifest: fingerprint(manifest), cases: fingerprint(p.cases) }));
  verifyParts(manifest, receipts.toReversed());
  assert.throws(() => verifyParts({ parts: [] }, []), /Empty/);
  for (const field of ['plan', 'store', 'counterpart']) assert.throws(() => verifyParts({ ...manifest, [field]: 'changed' }, receipts));
  assert.throws(() => verifyParts(manifest, receipts.slice(1)));
  assert.throws(() => verifyParts(manifest, [receipts[0], receipts[0]]));
  assert.throws(() => verifyParts(manifest, [receipts[0], { ...receipts[1], cases: 'bad' }]));
});

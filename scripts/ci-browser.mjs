// Pure, dependency-free planning and accounting. Playwright's JSON uses the
// top-level suite for the entry file; spec.file can instead name a shared helper.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { ROOT, filesUnder, posix } from './workspaces.mjs';
import { canonical } from './release-store.mjs';

export const CELL_SHARDS = 7;
export const DEFAULT_SHARD_WEIGHT = 15;
export const fingerprint = value => createHash('sha256').update(canonical(value)).digest('hex');
const fromRoot = file => posix(relative(ROOT, resolve(ROOT, file)));

export function exactTestPath(file) {
  // CLI filters are regular expressions over absolute paths, not globs.
  return `^${resolve(ROOT, file).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
}

export async function browserFiles(plan, id) {
  const dirs = id === 'all' ? ['tests', ...plan.components.filter(t => t.id !== 'shell').map(t => `${t.dir}/tests`)]
    : [id === 'shell' ? 'tests' : `games/${id}/tests`];
  const files = [];
  for (const dir of dirs) {
    const path = join(ROOT, dir);
    if (existsSync(path)) files.push(...(await filesUnder(path)).filter(file => file.endsWith('.spec.ts')).map(fromRoot));
  }
  if (id !== 'all' && id !== 'shell') {
    files.push('tests/contract.spec.ts');
    const target = plan.targets.find(t => t.id === id);
    if (target?.reasons?.includes(`trigger:profile:${id}`)) files.push('tests/games.spec.ts');
  }
  assert(files.length, `Missing browser tests for ${id}`);
  return files.sort();
}

export function browserCases(report, { executed = false } = {}) {
  assert.deepEqual(report.errors, [], 'Playwright reported a collection or runner error');
  const cases = [];
  function walk(entry, suite, titles) {
    for (const spec of suite.specs) for (const test of spec.tests) {
      const engine = spec.tags.includes('webkit') ? 'webkit' : test.projectName;
      const key = JSON.stringify([entry, test.projectName, engine, ...titles, spec.title]);
      const skip = test.expectedStatus === 'skipped';
      assert(skip || test.expectedStatus === 'passed', `Unexpected expected status: ${key}`);
      if (executed) {
        assert.deepEqual(test.results.map(result => result.status), [skip ? 'skipped' : 'passed'], `Missing, retried or failed case: ${key}`);
      }
      cases.push({ file: entry, key, skip, engine });
    }
    for (const child of suite.suites ?? []) walk(entry, child, [...titles, child.title]);
  }
  for (const suite of report.suites) walk(suite.file, suite, []);
  assert(cases.some(t => !t.skip), 'No runnable browser cases');
  assert.equal(new Set(cases.map(t => t.key)).size, cases.length, 'Duplicate browser case');
  return cases.sort((a, b) => a.key.localeCompare(b.key));
}

function weight(weights, file) {
  const seconds = weights[fromRoot(file)];
  return Number.isFinite(seconds) && seconds > 0 ? seconds : DEFAULT_SHARD_WEIGHT;
}

export function shardFiles(files, total, weights = {}) {
  assert(Number.isInteger(total) && total >= 1, 'Shard count must be a positive integer');
  assert(files.length >= total, `Cannot split ${files.length} spec files into ${total} shards`);
  assert.equal(new Set(files).size, files.length, 'Duplicate spec file');
  const buckets = Array.from({ length: total }, () => ({ load: 0, files: [] }));
  for (const file of files.toSorted((a, b) => weight(weights, b) - weight(weights, a) || a.localeCompare(b))) {
    const bucket = buckets.reduce((a, b) => a.load <= b.load ? a : b);
    bucket.files.push(file);
    bucket.load += weight(weights, file);
  }
  for (const bucket of buckets) bucket.files.sort();
  return buckets;
}

export function browserSchedule({ id, files, cases, weights, full, tier = 'full', serial = false }) {
  const grouped = Object.groupBy(cases, t => t.file);
  const active = Object.keys(grouped).filter(file => grouped[file].some(t => !t.skip));
  const ios = files.filter(file => /\/(?:00-)?villa-ios\.spec\.ts$/.test(file));
  if (ios.length) {
    assert.equal(ios.filter(file => grouped[file]?.some(t => !t.skip && t.engine === 'webkit')).length, 1,
      'Expected one active native WebKit entry');
  }
  for (const file of files) assert(grouped[file] || ios.includes(file), `Entry collected no cases: ${file}`);
  for (const { file, skip, key } of cases) {
    assert(files.includes(file), `Unselected entry: ${file}`);
    if (skip) assert(/^games\/bus-sim\/tests\/(?:map-audit|gap-evidence)\.spec\.ts$/.test(file)
      || (id === 'villa' && tier !== 'full' && file.startsWith('games/villa/tests/')), `Unexpected skip: ${key}`);
  }
  // A single-target release already has a fast 7-way path for expensive games.
  // Use a smaller budget there than for broad, potentially 32-target, verification.
  const seconds = active.reduce((sum, file) => sum + weight(weights, file), 0);
  const total = serial ? 1 : Math.min(CELL_SHARDS, active.length, Math.max(1, Math.ceil(seconds / (full ? 360 : 210))));
  const buckets = shardFiles(active, total, weights);
  // Keep planned skips in the report but never allocate them a machine of their own.
  buckets[0].files.push(...Object.keys(grouped).filter(file => !active.includes(file)));
  const parts = buckets.map(({ files: entries, load }, index) => {
    const selected = cases.filter(t => entries.includes(t.file));
    return { shard: index + 1, files: entries.sort(), cases: selected, seconds: Math.round(load),
      fallback: entries.filter(file => !weights[file]), webkit: selected.some(t => !t.skip && t.engine === 'webkit') };
  });
  assert.deepEqual(parts.flatMap(p => p.cases.map(t => t.key)).sort(), cases.map(t => t.key).sort(), 'Shard coverage mismatch');
  return parts;
}

export function verifyParts(manifest, receipts) {
  const hash = fingerprint(manifest);
  assert(manifest.parts.length > 0, 'Empty browser inventory');
  assert.deepEqual(manifest.parts.map(p => p.shard), manifest.parts.map((_, index) => index + 1), 'Invalid shard ordinals');
  assert.equal(receipts.length, manifest.parts.length, 'Missing or extra shard receipts');
  for (const part of manifest.parts) {
    const receipt = receipts.find(r => r.shard === part.shard);
    assert(receipt && receipt.manifest === hash && receipt.cases === fingerprint(part.cases), `Invalid receipt for shard ${part.shard}`);
  }
}

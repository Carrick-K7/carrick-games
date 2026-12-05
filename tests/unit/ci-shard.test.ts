import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CELL_SHARDS, DEFAULT_SHARD_WEIGHT, planOutputs, shardFiles } from '../../scripts/ci.mjs';

/**
 * 2026-12-05 CI speed-up (W108): the game cell is split over several machines, so the
 * shard partition itself is a gate. These checks are pure: they never start a browser
 * and never change which assertions the browser suite runs.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const fake = (name: string) => join(ROOT, 'games', 'bus-sim', 'tests', name);

describe('CI cell sharding', () => {
  it('partitions every spec file exactly once and balances measured weight', () => {
    const files = [fake('a.spec.ts'), fake('b.spec.ts'), fake('c.spec.ts'), fake('d.spec.ts'), fake('e.spec.ts'), fake('f.spec.ts')];
    const weights = {
      'games/bus-sim/tests/a.spec.ts': 100,
      'games/bus-sim/tests/b.spec.ts': 50,
      'games/bus-sim/tests/c.spec.ts': 50,
      'games/bus-sim/tests/d.spec.ts': 25,
      'games/bus-sim/tests/e.spec.ts': 25,
      'games/bus-sim/tests/f.spec.ts': 25,
    };
    const shards = shardFiles(files, 3, weights);
    expect(shards).toHaveLength(3);
    const assigned = shards.flatMap(shard => shard.files);
    expect(new Set(assigned).size, 'no spec runs twice').toBe(files.length);
    expect([...assigned].sort()).toEqual([...files].sort());
    expect(shards.every(shard => shard.files.length > 0)).toBe(true);
    const loads = shards.map(shard => shard.load);
    expect(Math.max(...loads) - Math.min(...loads), 'greedy balance').toBeLessThanOrEqual(25);
  });

  it('is deterministic and falls back to the default weight for unmeasured files', () => {
    const files = [fake('x.spec.ts'), fake('y.spec.ts'), fake('z.spec.ts')];
    const first = shardFiles(files, 3, {});
    const second = shardFiles([...files].reverse(), 3, {});
    expect(second).toEqual(first);
    expect(first.flatMap(shard => shard.files).sort()).toEqual([...files].sort());
    expect(first.every(shard => shard.load === DEFAULT_SHARD_WEIGHT)).toBe(true);
  });

  it('refuses a partition that would leave a machine with nothing to run', () => {
    expect(() => shardFiles([fake('a.spec.ts')], 2, {})).toThrow(/Cannot split/);
    expect(() => shardFiles([fake('a.spec.ts')], 0, {})).toThrow(/positive integer/);
  });

  it('keeps the shard weight data attached to real spec files', () => {
    const weights = JSON.parse(readFileSync(join(ROOT, 'tests/support/ci-shard-weights.json'), 'utf8')).seconds as Record<string, number>;
    const entries = Object.entries(weights);
    expect(entries.length).toBeGreaterThan(20);
    for (const [path, seconds] of entries) {
      expect(path, 'weights only name Playwright specs').toMatch(/\.spec\.ts$/);
      expect(() => readFileSync(join(ROOT, path)), `stale weight for ${path}`).not.toThrow();
      expect(seconds).toBeGreaterThan(0);
    }
    // The measured bus-sim cell must be fully covered by real measurements, not fallbacks.
    const bus = entries.filter(([path]) => path.startsWith('games/bus-sim/tests/'));
    expect(bus.length).toBeGreaterThanOrEqual(30);
  });

  it('expands the workflow matrix to every game times every shard', () => {
    const plan = { targets: [{ id: 'bus-sim', publish: false }, { id: 'villa', publish: false }, { id: 'shell', publish: false }] } as any;
    const outputs = planOutputs(plan);
    const matrix = JSON.parse(outputs.browser_matrix).include as { id: string; shard: number; total: number }[];
    expect(matrix).toHaveLength(2 * CELL_SHARDS);
    expect(matrix.filter(entry => entry.id === 'shell')).toEqual([]);
    for (const id of ['bus-sim', 'villa']) {
      const shards = matrix.filter(entry => entry.id === id).map(entry => entry.shard).sort((a, b) => a - b);
      expect(shards).toEqual(Array.from({ length: CELL_SHARDS }, (_, index) => index + 1));
      expect(matrix.filter(entry => entry.id === id).every(entry => entry.total === CELL_SHARDS)).toBe(true);
    }
  });
});

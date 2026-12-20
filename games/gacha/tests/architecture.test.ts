import { describe, expect, it } from 'vitest';
import {
  CASE_EXPECTED,
  GACHA_POOL,
  GACHA_TIERS,
  gachaOddsAreValid,
  rollGachaItem,
  rollGachaTier,
} from '../src/gachaData';
import { TICKETS } from '../src/fortuneLedger';
import { GACHA_HISTORY_LIMIT, parseGachaStats } from '../src/gachaStorage';

describe('safe persistence', () => {
  it('normalizes malformed Gacha stats saves', () => {
    const fallback = parseGachaStats('{bad');
    expect(fallback.totalPulls).toBe(0);
    expect(fallback.tierCounts.milspec).toBe(0);
    expect(fallback.history).toEqual([]);

    const normalized = parseGachaStats(JSON.stringify({
      totalPulls: -4,
      tierCounts: { milspec: 3, rarespecial: 2, unknown: 9 },
      itemCounts: { knife: 1, bad: -2 },
      history: [
        { itemId: 'knife', tierId: 'rarespecial', at: 1 },
        { itemId: '', tierId: 'rarespecial', at: 2 },
        { itemId: 'ghost', tierId: 'not-a-tier', at: 3 },
        'not-an-object',
      ],
    }));
    expect(normalized.totalPulls).toBe(0);
    expect(normalized.tierCounts.milspec).toBe(3);
    expect(normalized.tierCounts.rarespecial).toBe(2);
    expect(normalized.tierCounts).not.toHaveProperty('unknown');
    expect(normalized.itemCounts).toEqual({ knife: 1 });
    expect(normalized.history).toHaveLength(1);
  });

  it('caps Gacha history at the configured limit', () => {
    const raw = JSON.stringify({
      totalPulls: 200,
      tierCounts: { milspec: 200 },
      itemCounts: {},
      history: Array.from({ length: 200 }, (_, i) =>
        ({ itemId: `item-${i}`, tierId: 'milspec', at: i })),
    });
    const parsed = parseGachaStats(raw);
    expect(parsed.history).toHaveLength(GACHA_HISTORY_LIMIT);
  });
});

describe('Gem vault distribution', () => {
  const grades = [
    { id: 'milspec', basis: 5_500, size: 5 },
    { id: 'restricted', basis: 3_500, size: 4 },
    { id: 'classified', basis: 900, size: 3 },
    { id: 'covert', basis: 99, size: 2 },
    { id: 'rarespecial', basis: 1, size: 2 },
  ] as const;

  it('keeps the five save IDs, exact probabilities and unique gem prizes', () => {
    expect(gachaOddsAreValid()).toBe(true);
    expect(GACHA_TIERS.map(({ id, odds }) => [id, odds])).toEqual(grades.map(g => [g.id, g.basis / 10_000]));
    const ids = new Set<string>();
    for (const { id, size } of grades) {
      expect(GACHA_POOL[id]).toHaveLength(size);
      for (const gem of GACHA_POOL[id]) {
        expect(ids.has(gem.id)).toBe(false);
        ids.add(gem.id);
        expect(gem.name).toBeTruthy();
        expect(gem.nameZh).toBeTruthy();
        expect(['brilliant', 'octagon', 'pear', 'oval', 'kite']).toContain(gem.cut);
        expect(Number.isFinite(gem.hue)).toBe(true);
        expect(Number.isSafeInteger(gem.reward)).toBe(true);
        expect(gem.reward).toBeGreaterThan(0);
      }
    }
    expect(ids.size).toBe(16);
  });

  it('selects the higher grade exactly at each cumulative boundary', () => {
    let start = 0;
    for (const { id, basis } of grades) {
      expect(rollGachaTier(() => start / 10_000)).toBe(id);
      start += basis;
      expect(rollGachaTier(() => start / 10_000 - Number.EPSILON)).toBe(id);
    }
    expect(start).toBe(10_000);
    expect(rollGachaItem(() => 0).item.id).toBe('quartz');
    expect(rollGachaItem(() => 1 - Number.EPSILON).item.id).toBe('aurora');
  });

  it('exhausts the two independent draws and verifies the exact gross and net expectation', () => {
    // One midpoint per basis point and 60 equal subintervals (LCM of 5, 4, 3, 2).
    // Each pair carries identical weight. No Monte Carlo tolerance is needed.
    const subintervals = 60;
    const pairs = 10_000 * subintervals;
    const counts = new Map<string, number>();
    let payout = 0;
    for (let i = 0; i < 10_000; i++) {
      for (let j = 0; j < subintervals; j++) {
        let first = true;
        const { item } = rollGachaItem(() => {
          if (!first) return (j + .5) / subintervals;
          first = false;
          return (i + .5) / 10_000;
        });
        counts.set(item.id, (counts.get(item.id) ?? 0) + 1);
        payout += item.reward;
      }
    }
    for (const { id, basis, size } of grades) {
      for (const gem of GACHA_POOL[id]) {
        expect(counts.get(gem.id)).toBe(basis * subintervals / size);
      }
    }
    expect(payout / pairs).toBe(45.75);
    expect(CASE_EXPECTED).toBe(payout / pairs);
    expect((payout - TICKETS.case * pairs) / pairs).toBe(-4.25);
  });
});

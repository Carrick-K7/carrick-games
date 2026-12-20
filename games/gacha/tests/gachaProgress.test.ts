import { describe, it, expect } from 'vitest';
import { catalogue, equivalentValues, rank, snapshot, affordability } from '../src/fortuneValue';

describe('Fortune wealth comparisons', () => {
  it('starts empty and uses the same balance independently for every comparison', () => {
    expect(Object.values(equivalentValues(0)).every(n => n === 0)).toBe(true);
    const values = equivalentValues(1250);
    expect(values.grams).toBeCloseTo(1250 / 3287.45 * 31.1034768);
    expect(values.bitcoin).toBeCloseTo(1250 / 107135.33, 8);
    expect(values.barrels).toBeCloseTo(1250 / 66.30);
    expect(values.notes).toBe(12);
    expect(values.stackMm).toBeCloseTo(1.32);
    expect(values.days).toBe(.125);
    expect(values.carats).toBe(.125);
    expect(equivalentValues(snapshot.btc).bitcoin).toBe(1);
    expect(equivalentValues(1_000_000).bars).toBe(9);
  });

  it('buys only whole goods and does not round up across price thresholds', () => {
    expect(catalogue.length).toBeGreaterThanOrEqual(10);
    expect(new Set(catalogue.map(p => p.id)).size).toBe(catalogue.length);
    for (const { price } of catalogue) {
      expect(affordability(price - 1, price)).toBe(0);
      expect(affordability(price, price)).toBe(1);
      expect(affordability(price * 3 - 1, price)).toBe(2);
    }
  });

  it('selects the highest earned title in either locale', () => {
    expect(rank(1000, true)).toBe('小有积蓄');
    expect(rank(1199, false)).toBe('On the rise');
    expect(rank(999999, true)).toBe('蓝钻巨擘');
    expect(rank(1000000, false)).toBe('Millionaire');
    expect(rank(1e15, true)).toBe('星际财阀');
  });
});

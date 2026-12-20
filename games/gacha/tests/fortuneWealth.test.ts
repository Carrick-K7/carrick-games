import { describe, it, expect } from 'vitest';
import { checkIn, emptyLedger, grantHonors, maxLeverage, settle, TICKETS } from '../src/fortuneLedger';
import { series } from '../src/fortuneChart';
import { HONORS } from '../src/fortuneHonors';
import { defaultGachaStats, parseGachaStats } from '../src/gachaStorage';

const jan = (date: number) => new Date(2027, 0, date, 13).getTime();

describe('affordable leverage and one-time awards', () => {
  it.each(['case','dice','scratch'] as const)('scales both sides of the %s ticket and never uses credit', mode => {
    const stats = defaultGachaStats();
    const cost = TICKETS[mode];
    stats.wealth = emptyLedger(5 * cost);
    expect(maxLeverage(stats.wealth.total, mode)).toBe(5);
    const before = structuredClone(stats);
    for (const factor of [-1, 0, 1.5, 6, NaN, Infinity]) {
      expect(settle(stats, mode, 20_000, jan(1), undefined, factor)).toBe(false);
      expect(stats).toEqual(before);
    }
    expect(settle(stats, mode, cost, jan(1), undefined, 5)).toBe(true);
    expect(stats.wealth.earned[mode]).toBe(5 * cost);
    expect(stats.wealth.total).toBe(5 * cost);
    expect(settle(stats, mode, 0, jan(1), undefined, 5)).toBe(true);
    expect(stats.wealth.spent[mode]).toBe(10 * cost);
    expect(stats.wealth.total).toBe(0);
    expect(settle(stats, mode, 1_000, jan(1))).toBe(false);
    expect(parseGachaStats(JSON.stringify(stats))).toEqual(stats);
  });

  it('credits the seven target bonuses exactly once, all in the same round', () => {
    const stats = defaultGachaStats();
    stats.wealth = emptyLedger(250_000);
    const w = stats.wealth;
    expect(settle(stats, 'case', 20_000, jan(2), 'aurora', 5000)).toBe(true);
    expect(HONORS.map(h => h.bonus)).toEqual([500,2500,5000,25000,50000,500000,5000000]);
    expect(w.history.slice(0,7).map(e => e.amount).reverse()).toEqual(HONORS.map(h => h.bonus));
    expect(w).toMatchObject({ honors: 7, total: 105_583_000, bestNet: 99_750_000, streak: 1,
      bestStreakProfit: 99_750_000, curve: [250_000, 105_583_000], closes: { '2027-01-02': 105_583_000 } });
    expect(settle(stats, 'case', 20_000, jan(2), 'aurora', 10001)).toBe(false);
    for (let i = 0; i < 60; i++) settle(stats, 'case', 0, jan(2), 'quartz', 10_000);
    const saved = parseGachaStats(JSON.stringify(stats));
    expect(saved).toEqual(stats);
    expect(saved.wealth.history.every(e => e.mode === 'case')).toBe(true);
    expect(grantHonors(saved.wealth, jan(3))).toBe(0);
    expect(settle(saved, 'case', 20_000, jan(3), 'aurora', 5000)).toBe(true);
    expect(saved.wealth.total).toBe(175_333_000);
  });

  it('recognises old peaks and cascades through thresholds after claims, without advancing the round count', () => {
    const stats = defaultGachaStats();
    stats.wealth = emptyLedger(49_440);
    expect(checkIn(stats, jan(1))).toBe(true);
    expect(stats.wealth).toMatchObject({ honors: 2, total: 52_500, curve: [49_440], today: 3060, streak: 0 });
    const old = parseGachaStats(JSON.stringify({wealth: {total: 0, peak: 100_000}}));
    expect(grantHonors(old.wealth, jan(1))).toBe(8000);
    expect(old.wealth.peak).toBe(100_000);
    expect(grantHonors(parseGachaStats(JSON.stringify(old)).wealth, jan(2))).toBe(0);
  });
});

describe('net worth series', () => {
  it('uses the last local close in each day, Monday week and month, even past the activity limit', () => {
    const stats = defaultGachaStats();
    settle(stats, 'case', 60, jan(0));
    settle(stats, 'scratch', 10, jan(3)); // Sunday
    checkIn(stats, jan(3));
    settle(stats, 'dice', 0, jan(4)); // Monday
    for (let i = 0; i < 120; i++) settle(stats, 'case', 51, jan(32));
    const { wealth } = parseGachaStats(JSON.stringify(stats));
    expect(series(wealth, 'round')).toHaveLength(101);
    expect(series(wealth, 'round')[100]).toEqual({label: '#123', value: 1150});
    expect(series(wealth, 'day').map(p => p.value)).toEqual([1010,1060,1030,1150]);
    expect(series(wealth, 'week')).toEqual([
      {label:'2026-12-28', value:1060}, {label:'2027-01-04', value:1030}, {label:'2027-02-01', value:1150},
    ]);
    expect(series(wealth, 'month')).toEqual([
      {label:'2026-12', value:1010}, {label:'2027-01', value:1030}, {label:'2027-02', value:1150},
    ]);
  });

  it('recovers only known dates on an old save and omits dated claims from the round graph', () => {
    const {wealth} = parseGachaStats(JSON.stringify({wealth: {
      total: 1030, curve: [1000,970,1030], rounds: {dice: 1}, history: [
        {mode:'checkin',amount:60,at:jan(1)}, {mode:'dice',cost:30,amount:0,at:jan(0)},
      ],
    }}));
    expect(wealth.curve).toEqual([1000,970]);
    expect(wealth.closes).toEqual({'2026-12-31':970,'2027-01-01':1030});
    expect(parseGachaStats(JSON.stringify({wealth})).wealth).toEqual(wealth);
  });
});

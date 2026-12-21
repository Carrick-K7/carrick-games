import { describe, it, expect } from 'vitest';
import { checkIn, emptyLedger, grantHonors, maxLeverage, settle, TICKETS } from '../src/fortuneLedger';
import { series } from '../src/fortuneChart';
import { HONORS } from '../src/fortuneHonors';
import { defaultGachaStats, parseGachaStats } from '../src/gachaStorage';

const jan = (date: number) => new Date(2027, 0, date, 13).getTime();

describe('prize records per game', () => {
  it('keeps the best prize and payout independently past both history limits, without bonuses', () => {
    const stats = defaultGachaStats();
    checkIn(stats, jan(1));
    expect(stats.wealth.prizes).toEqual({});
    expect(settle(stats, 'case', 20_000, jan(1), 'aurora', 2)).toBe(true);
    expect(settle(stats, 'case', 340, jan(2), 'sapphire', 200)).toBe(true);
    expect(settle(stats, 'dice', 0, jan(3))).toBe(true);
    expect(stats.wealth.prizes.dice).toBeUndefined();
    const dice = { mode: 'dice', first: 1, second: 1, guess: 2 } as const;
    const scratch = { mode: 'scratch', ticket: [500, 5, 0] } as const;
    expect(settle(stats, 'dice', 990, jan(4), dice, 7)).toBe(true);
    expect(settle(stats, 'scratch', 505, jan(5), scratch, 3)).toBe(true);
    for (let i = 0; i < 120; i++) expect(settle(stats, 'scratch', 0, jan(6))).toBe(true);
    expect(stats.wealth.prizes).toMatchObject({
      case: {
        base: { itemId: 'aurora', at: jan(1), amount: 40_000, factor: 2 },
        payout: { itemId: 'sapphire', at: jan(2), amount: 68_000, factor: 200 },
      },
      dice: { base: { detail: dice, at: jan(4), amount: 6930, factor: 7 } },
      scratch: { payout: { detail: scratch, at: jan(5), amount: 1515, factor: 3 } },
    });
    expect(stats.wealth.history.every(row => row.amount === 0)).toBe(true);
    expect(parseGachaStats(JSON.stringify(stats))).toEqual(stats);
  });

  it('breaks ties on the other amount, then keeps the original win and ignores rejected rounds', () => {
    const stats = defaultGachaStats();
    settle(stats, 'scratch', 50, jan(1), undefined, 2);
    settle(stats, 'scratch', 50, jan(2), undefined, 4);
    settle(stats, 'scratch', 100, jan(3), undefined, 2);
    settle(stats, 'scratch', 100, jan(4), undefined, 2);
    expect(settle(stats, 'scratch', 1500, jan(5), undefined, 1000)).toBe(false);
    const win = { at: jan(3), factor: 2, amount: 200 };
    expect(stats.wealth.prizes.scratch).toEqual({ base: win, payout: win });
    expect(parseGachaStats(JSON.stringify(stats))).toEqual(stats);
  });

  it('recovers only supported old records and never invents missing outcomes', () => {
    const legacy = { wealth: { total: 1500, history: [
      { mode: 'checkin', at: jan(5), amount: 2000, cost: 0 },
      { mode: 'dice', at: jan(4), amount: 660, cost: 300 },
      { mode: 'scratch', at: jan(3), amount: 150, cost: 60 },
      { mode: 'scratch', at: jan(2), amount: 4444, cost: 33 },
      { mode: 'case', at: jan(1), amount: 160, itemId: 'ruby' },
    ] } };
    const { wealth } = parseGachaStats(JSON.stringify(legacy));
    expect(wealth.total).toBe(1500);
    expect(wealth.prizes.case?.base).toEqual({ amount: 160, at: jan(1), factor: 1, itemId: 'ruby' });
    expect(wealth.prizes.scratch?.base).toEqual({ amount: 150, at: jan(3), factor: 3 });
    expect(wealth.prizes.dice?.payout).toEqual({ amount: 660, at: jan(4), factor: 10 });
    expect(Object.keys(wealth.prizes)).toHaveLength(3);
  });

  it('discards invalid multipliers, injected labels and impossible roll or ticket details', () => {
    const win = { at: jan(1), factor: 2, amount: 132 };
    const { wealth } = parseGachaStats(JSON.stringify({ wealth: { total: 4321, prizes: {
      case: { base: { ...win, factor: 0 }, payout: { ...win, factor: 10001 } },
      dice: { base: { ...win, detail: { mode: 'dice', first: 1, second: 1, guess: 'high' } },
        payout: { ...win, detail: { mode: 'dice', first: 3, second: 6, guess: '<img>' } } },
      scratch: { base: { ...win, detail: { mode: 'scratch', ticket: [0, 0, '<img>'] } } },
    } } }));
    expect(wealth.total).toBe(4321);
    expect(wealth.prizes.case).toBeUndefined();
    expect(wealth.prizes.dice?.base).toEqual(win);
    expect(wealth.prizes.scratch?.base).toEqual(win);
  });
});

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
    stats.wealth = emptyLedger(47_500);
    expect(checkIn(stats, jan(1))).toBe(true);
    expect(stats.wealth).toMatchObject({ honors: 2, total: 52_500, curve: [47_500], today: 5000, streak: 0 });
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
    expect(series(wealth, 'round')[100]).toEqual({label: '#123', value: 3090});
    expect(series(wealth, 'day').map(p => p.value)).toEqual([1010,3000,2970,3090]);
    expect(series(wealth, 'week')).toEqual([
      {label:'2026-12-28', value:3000}, {label:'2027-01-04', value:2970}, {label:'2027-02-01', value:3090},
    ]);
    expect(series(wealth, 'month')).toEqual([
      {label:'2026-12', value:1010}, {label:'2027-01', value:2970}, {label:'2027-02', value:3090},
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

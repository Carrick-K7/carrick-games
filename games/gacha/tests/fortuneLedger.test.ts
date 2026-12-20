import { describe, expect, it, vi } from 'vitest';
import { GACHA_POOL, GACHA_TIER_ORDER } from '../src/gachaData';
import {
  canCheckIn, caseReward, checkIn, checkInCountdown, DAILY_BONUS, settle, balanceChange, START_BALANCE, TICKETS, todayEarned, usd,
} from '../src/fortuneLedger';
import {
  defaultGachaStats,
  GACHA_STATS_STORAGE_KEY,
  loadGachaStats,
  parseGachaStats,
  writeGachaStats,
} from '../src/gachaStorage';

const beforeMidnight = new Date(2026, 11, 31, 23, 59, 59).getTime();
const midnight = beforeMidnight + 1_000;

function store(initial: object) {
  let raw = JSON.stringify(initial);
  const setItem = vi.fn((_key: string, data: string) => { raw = data; });
  const storage = { getItem: () => raw, setItem } as unknown as Storage;
  return { storage, setItem, read: () => JSON.parse(raw) };
}

describe('Fortune simulated USD', () => {
  it('uses the game pool as the single source of gross rewards', () => {
    const all = new Set<number>();
    for (const tier of GACHA_TIER_ORDER) {
      const previous = Math.max(0, ...all);
      for (const { id, reward } of GACHA_POOL[tier]) {
        expect(caseReward(id)).toBe(reward);
        expect(Number.isSafeInteger(reward)).toBe(true);
        expect(reward).toBeGreaterThan(previous);
        expect(all.has(reward)).toBe(false);
        all.add(reward);
      }
    }
    expect(caseReward('constructor')).toBe(0);
    expect(caseReward('glock18')).toBe(0);
    expect(usd(1_234_500)).toBe('$1,234,500');
    expect([-50, 0, 50].map(n => balanceChange(n, false))).toEqual(['Down $50', '$0', '+$50']);
    expect(balanceChange(-45, true)).toBe('减少 $45');
  });

  it('starts new accounts once, with no check-in or prizes', () => {
    expect(TICKETS).toEqual({ case: 50, scratch: 20, dice: 30 });
    expect(START_BALANCE).toBe(1_000);
    expect(DAILY_BONUS).toBe(2_000);
    const stats = parseGachaStats(null);
    expect(stats.wealth).toMatchObject({
      total: 1_000, peak: 1_000, curve: [1_000], today: 0, best: 0, checkIns: 0,
      rounds: { case: 0, scratch: 0, dice: 0 }, history: [],
    });
    expect(canCheckIn(stats.wealth, midnight)).toBe(true);
    expect(parseGachaStats(JSON.stringify(stats))).toEqual(stats);
  });

  it('counts up to the local midnight after the last claim, even if the clock goes back', () => {
    const day = '2026-12-31';
    expect(checkInCountdown('', beforeMidnight)).toBe('');
    expect(checkInCountdown(day, midnight - 27 * 3600_000)).toBe('27:00:00');
    expect(checkInCountdown(day, midnight - 3_723_000)).toBe('01:02:03');
    expect(checkInCountdown(day, midnight - 1)).toBe('00:00:01');
    expect(checkInCountdown(day, midnight)).toBe('');
    expect(checkInCountdown(day, midnight + 1)).toBe('');
  });

  it('retains pre-dollar pulls without selling or repricing them', () => {
    const old = {
      totalPulls: 82,
      tierCounts: { milspec: 80, rarespecial: 2 },
      itemCounts: { glock18: 80, 'knife-karambit': 1, retired: 1 },
      history: [
        { itemId: 'retired', tierId: 'rarespecial', at: beforeMidnight },
        { itemId: 'glock18', tierId: 'milspec', at: beforeMidnight - 1 },
      ],
    };
    const { storage, read, setItem } = store(old);
    const stats = loadGachaStats(storage);
    expect(stats).toMatchObject(old);
    expect(stats.wealth).toMatchObject({
      total: 1_000, today: 0, peak: 1_000, best: 0, curve: [1_000],
      rounds: { case: 82, scratch: 0, dice: 0 },
      earned: { case: 0, scratch: 0, dice: 0 },
      spent: { case: 0, scratch: 0, dice: 0 }, history: [],
    });
    expect(read()).toMatchObject({ ...old, wealth: stats.wealth });
    expect(loadGachaStats(storage)).toEqual(stats);
    expect(setItem).toHaveBeenCalledExactlyOnceWith(GACHA_STATS_STORAGE_KEY, JSON.stringify(read()));
  });

  it('preserves a 1.2.0 balance, old zero-cost history and gross amounts across a paid round', () => {
    const legacy = {
      total: 1_100, best: 500, today: 100, day: '2026-12-31',
      earned: { case: 1_000, scratch: 100, dice: 0 },
      rounds: { case: 2, scratch: 1, dice: 1 },
      history: [
        { mode: 'scratch', amount: 100, at: beforeMidnight },
        { mode: 'case', amount: 500, itemId: 'usps', at: beforeMidnight - 1 },
      ],
    };
    const { storage, setItem } = store({ totalPulls: 2, itemCounts: { usps: 2 }, wealth: legacy });
    const stats = loadGachaStats(storage);
    expect(stats.wealth).toMatchObject({
      ...legacy, history: legacy.history.map(row => ({ ...row, cost: 0 })),
      peak: 1_100, curve: [1_100], spent: { case: 0, scratch: 0, dice: 0 },
      bestNet: 0, streak: 0, bestStreak: 0,
    });
    expect(loadGachaStats(storage)).toEqual(stats);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(settle(stats, 'dice', 0, beforeMidnight)).toBe(true);
    expect(stats.wealth).toMatchObject({ total: 1_070, today: 70, spent: { dice: 30 } });
    writeGachaStats(stats, storage);
    expect(loadGachaStats(storage)).toEqual(stats);
    expect(parseGachaStats('{"wealth":{"total":0}}').wealth.curve).toEqual([0]);
  });

  it.each(['case', 'scratch', 'dice'] as const)('requires the entire %s ticket up front', mode => {
    const cost = TICKETS[mode];
    const stats = parseGachaStats(JSON.stringify({ wealth: { total: cost - 1 } }));
    const before = structuredClone(stats);
    expect(settle(stats, mode, 2_000, midnight)).toBe(false);
    expect(stats).toEqual(before);
    const exact = parseGachaStats(JSON.stringify({ wealth: { total: cost } }));
    expect(settle(exact, mode, 0, midnight)).toBe(true);
    expect(exact.wealth).toMatchObject({
      total: 0, best: 0, today: -cost, curve: [cost, 0],
      history: [{ mode, amount: 0, cost, at: midnight }],
    });
    expect(exact.wealth.spent[mode]).toBe(cost);
    expect(exact.wealth.rounds[mode]).toBe(1);
    expect(parseGachaStats(JSON.stringify(exact))).toEqual(exact);
    expect(checkIn(exact, midnight)).toBe(true);
    expect(exact.wealth.total).toBe(2_000);
  });

  it('allows a manual grant once per local date, even after reload or clock rollback', () => {
    const { storage } = store(defaultGachaStats());
    const stats = loadGachaStats(storage);
    expect(settle(stats, 'dice', 0, beforeMidnight)).toBe(true);
    expect(todayEarned(stats.wealth, beforeMidnight)).toBe(-30);
    expect(checkIn(stats, beforeMidnight)).toBe(true);
    expect(stats.wealth).toMatchObject({
      total: 2_970, day: '2026-12-31', today: 1_970, checkIns: 1, lastCheckIn: '2026-12-31',
    });
    writeGachaStats(stats, storage);
    const restored = loadGachaStats(storage);
    expect(checkIn(restored, beforeMidnight)).toBe(false);
    expect(restored).toEqual(stats);
    expect(todayEarned(restored.wealth, midnight)).toBe(0);
    expect(canCheckIn(restored.wealth, midnight)).toBe(true);
    expect(checkIn(restored, midnight)).toBe(true);
    expect(checkIn(restored, beforeMidnight)).toBe(false);
    expect(restored.wealth).toMatchObject({
      total: 4_970, peak: 4_970, today: 2_000, best: 0, bestNet: 0, checkIns: 2,
      day: '2027-01-01', lastCheckIn: '2027-01-01', curve: [1_000, 970], closes: { '2026-12-31': 2_970, '2027-01-01': 4_970 },
      rounds: { case: 0, scratch: 0, dice: 1 }, earned: { case: 0, scratch: 0, dice: 0 },
    });
    expect(restored.wealth.history[0]).toEqual({ mode: 'checkin', amount: 2_000, cost: 0, at: midnight });
  });

  it('keeps a previous $60 check-in and grants $2,000 only from the next local date', () => {
    const legacy = { mode: 'checkin', amount: 60, cost: 0, at: beforeMidnight };
    const stats = parseGachaStats(JSON.stringify({ wealth: {
      total: 1_060, lastCheckIn: '2026-12-31', checkIns: 1, history: [legacy],
    } }));
    expect(checkIn(stats, beforeMidnight)).toBe(false);
    expect(stats.wealth.total).toBe(1_060);
    expect(checkIn(stats, midnight)).toBe(true);
    expect(stats.wealth).toMatchObject({
      total: 3_060, checkIns: 2, history: [{ amount: 2_000 }, legacy],
    });
  });

  it('tracks strictly profitable runs across modes with independent length and profit records', () => {
    const stats = defaultGachaStats();
    expect(settle(stats, 'scratch', 22, midnight)).toBe(true);
    expect(settle(stats, 'case', 55, midnight, 'tourmaline')).toBe(true);
    expect(checkIn(stats, midnight)).toBe(true);
    expect(settle(stats, 'dice', 31, midnight)).toBe(true);
    expect(stats.wealth).toMatchObject({ streak: 3, streakProfit: 8, bestNet: 5, best: 55 });
    expect(stats.wealth.history[2]).toEqual({
      mode: 'case', amount: 55, cost: 50, itemId: 'tourmaline', at: midnight,
    });
    expect(settle(stats, 'scratch', 20, midnight)).toBe(true);
    expect(stats.wealth).toMatchObject({ streak: 0, streakProfit: 0, bestStreak: 3, bestStreakProfit: 8 });
    expect(settle(stats, 'case', 160, midnight, 'ruby')).toBe(true);
    expect(settle(stats, 'dice', 0, midnight)).toBe(true);
    expect(stats.wealth).toMatchObject({
      total: 3_088, today: 2_088, best: 160, peak: 3_118, bestNet: 110,
      streak: 0, streakProfit: 0, bestStreak: 3, bestStreakProfit: 110,
      earned: { case: 215, scratch: 42, dice: 31 },
      spent: { case: 100, scratch: 40, dice: 60 },
      rounds: { case: 2, scratch: 2, dice: 2 },
      curve: [1_000, 1_002, 1_007, 3_008, 3_008, 3_118, 3_088],
    });
    expect(stats.totalPulls).toBe(0);
    expect(stats.itemCounts).toEqual({});
    expect(stats.history).toEqual([]);
    expect(parseGachaStats(JSON.stringify(stats))).toEqual(stats);
  });

  it('preserves the peak, daily lock and gross income after trimming history and curve', () => {
    const stats = defaultGachaStats();
    checkIn(stats, midnight);
    for (let i = 1; i <= 130; i++) expect(settle(stats, 'scratch', 19, midnight + i)).toBe(true);
    const restored = parseGachaStats(JSON.stringify(stats));
    expect(restored).toEqual(stats);
    expect(restored.wealth).toMatchObject({
      peak: 3_000, total: 2_870, earned: { scratch: 2_470 }, spent: { scratch: 2_600 },
    });
    expect(restored.wealth.history).toHaveLength(50);
    expect(restored.wealth.history[0].at).toBe(midnight + 130);
    expect(restored.wealth.history[49].at).toBe(midnight + 81);
    expect(restored.wealth.curve).toHaveLength(101);
    expect(restored.wealth.curve[0]).toBe(2_970);
    expect(restored.wealth.curve[100]).toBe(2_870);
    expect(checkIn(restored, midnight + 131)).toBe(false);
  });

  it('rejects malformed inputs and unsafe transactions without partial debits', () => {
    const stats = defaultGachaStats();
    const limit = Number.MAX_SAFE_INTEGER;
    for (const amount of [-1, 1.25, NaN, Infinity, limit, limit + 1]) {
      expect(settle(stats, 'dice', amount, midnight)).toBe(false);
    }
    expect(settle(stats, 'dice', 20, NaN)).toBe(false);
    expect(checkIn(stats, NaN)).toBe(false);
    expect(stats).toEqual(defaultGachaStats());
    const full = parseGachaStats(JSON.stringify({ wealth: { total: limit, earned: { case: limit } } }));
    expect(checkIn(full, midnight)).toBe(false);
    expect(settle(full, 'case', 1, midnight)).toBe(false);
    expect(full.wealth.curve).toEqual([limit]);
    expect(full.wealth.spent.case).toBe(0);
  });

  it('sanitizes malformed ledger fields without minting funds or undoing check-in', () => {
    const { wealth } = parseGachaStats(JSON.stringify({
      itemCounts: { awp: 1 },
      wealth: {
        total: -7, today: 55, day: '2027-02-30', best: -1, peak: -100,
        curve: ['bad', -90, 130, 120, 1.1], lastCheckIn: 'broken',
        earned: { dice: 120, scratch: 0.7, case: -80 }, spent: { dice: -150 },
        history: [
          { mode: 'unknown', amount: 20, at: midnight },
          { mode: 'scratch', amount: -9, at: midnight },
          { mode: 'case', amount: 20, cost: -5, at: midnight },
          { mode: 'dice', amount: 100, at: Number.MAX_SAFE_INTEGER },
          { mode: 'checkin', amount: 60, cost: 0, at: midnight },
        ],
      },
    }));
    expect(wealth).toMatchObject({
      total: 120, peak: 130, curve: [130, 120], best: 0, today: 0, day: '',
      spent: { dice: 0 }, earned: { dice: 120, scratch: 0, case: 0 },
    });
    expect(wealth.history).toHaveLength(1);
    expect(canCheckIn(wealth, midnight)).toBe(false);
  });

  it('keeps play usable when storage is unavailable or migration cannot write', () => {
    const denied = () => { throw new Error('Storage unavailable'); };
    const storage = { getItem: denied, setItem: denied } as unknown as Storage;
    expect(loadGachaStats(storage)).toEqual(defaultGachaStats());
    storage.getItem = () => JSON.stringify({ totalPulls: 2, itemCounts: { usps: 2 } });
    const stats = loadGachaStats(storage);
    expect(stats.wealth.total).toBe(1_000);
    expect(settle(stats, 'dice', 0, midnight)).toBe(true);
    expect(() => writeGachaStats(stats, storage)).not.toThrow();
    expect(stats.wealth.total).toBe(970);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { calculateOdds, showdownScore } from '../src/texasholdOdds';
import { compareHands, evaluateBestHand } from '../src/texasholdHands';
import { freshPack, type PokerCard } from '../src/texasholdRules';

const cards = (s: string) => s ? s.split(' ').map(c => ({
  rank: '23456789TJQKA'.indexOf(c[0]) + 2, suit: 'hdcs'.indexOf(c[1]),
})) : [];

function solve(hole: string, board: string, opponents = 1) {
  const job = calculateOdds({ hole: Object.freeze(cards(hole)), board: Object.freeze(cards(board)), opponents });
  let step = job.next();
  while (!step.done) step = job.next();
  return step.value;
}

describe('Public showdown odds', () => {
  it('compares the same best five as settlement including the wheel, double trips and three pairs', () => {
    const pack = freshPack();
    let seed = 54;
    const check = (holding: PokerCard[]) => {
      const board = holding.slice(0, 5);
      const mine = showdownScore(board, holding[5], holding[6]);
      const other = showdownScore(board, holding[7], holding[8]);
      const a = evaluateBestHand(holding.slice(0, 7));
      const b = evaluateBestHand([...board, ...holding.slice(7, 9)]);
      expect(mine >>> 26).toEqual(a.category);
      expect(Math.sign(mine - other)).toBe(Math.sign(compareHands(a, b)));
    };
    for (const s of [
      'Ah 2h 4h 5h 6d 3h 9d 7h 8h', 'Ah Ad 2c 2s As 2d 8h Qd Qh',
      '2d 2s 5c 5d 8h 8d 6h 8c 7d', 'As 2c 3d 4h 7s 5s 9h 5d 6s',
      'Ah Ad Ac As Qs 8c 5s Kc 7h', '9d Td Jd Qd Kd 2s 4s Ad 4c',
    ]) check(cards(s));
    for (let n = 0; n < 5000; n++) {
      for (let i = 0; i < 9; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = i + Math.floor(seed / 4294967296 * (52 - i));
        [pack[i], pack[j]] = [pack[j], pack[i]];
      }
      check(pack);
    }
  });

  it('counts every heads-up river pair and distinguishes losing to a kicker from splitting', () => {
    const r = solve('2c 3d', 'Ah Ac As Ad Qc');
    expect(r).toMatchObject({ exact: true, deals: 990, wins: 0, losses: 170, ties: 820 });
    expect(r.beatingHands[7]).toBe(170);
    expect(r.equity).toBeCloseTo(410 / 990, 10);
    expect(r.finalHands[7]).toBe(1);
    expect(solve('Ah Kh', 'Th Jh Qh 5s 6s')).toMatchObject({ wins: 990, equity: 1 });
  });

  it('enumerates all heads-up turn outcomes and counts each draw exactly once', () => {
    const r = solve('9h 8h', '7h 6h 2s Kc');
    expect(r).toMatchObject({ exact: true, deals: 46 * 990, unseen: 46 });
    expect(r.wins + r.ties + r.losses).toBe(46 * 990);
    expect(r.improvements[8]).toEqual(cards('5h Th'));
    expect(r.improvements[5]).toHaveLength(7);
    expect(r.improvements[4]).toHaveLength(6);
    expect(r.finalHands.reduce((a,b) => a + b)).toBe(46);
    expect(new Set(r.improvements.flat()).size).toBe(r.improvements.flat().length);
    expect(solve('Ah Kh', 'Th Jh Qh 5s')).toMatchObject({ wins: 45540, equity: 1 });
  });

  it('counts all 1,081 possible runouts independently of the simulated opponents', () => {
    const r = solve('Ah Kh', 'Qh Jh 2c', 4);
    expect(r.unseen).toBe(47);
    expect(r.improvements[8]).toEqual(cards('Th'));
    expect(r.finalHands[8]).toBe(46);
    expect(r.finalHands.reduce((a, b) => a + b)).toBe(1081);
    expect(r.finalHands).toEqual(solve('Kh Ah', '2c Jh Qh', 1).finalHands);
  });

  it('splits only among co-winners, including a ten-way forced tie', () => {
    for (const opponents of [1, 3, 9]) {
      const r = solve('5c 2d', 'Th Jh Qh Kh Ah', opponents);
      expect(r).toMatchObject({ wins: 0, ties: r.deals, losses: 0 });
      expect(r.equity).toBeCloseTo(1 / (1 + opponents), 10);
    }
  });

  it('is reproducible and consumes neither dealer nor decision randomness', () => {
    const deny = () => { throw Error('shared randomness'); };
    const rng = vi.spyOn(Math, 'random').mockImplementation(deny);
    const dealer = vi.spyOn(crypto, 'getRandomValues').mockImplementation(deny);
    try {
      const headsUp = solve('As Ah', '');
      const full = solve('Ah As', '', 9);
      expect(headsUp).toEqual(solve('Ah As', ''));
      expect(headsUp.exact).toBe(false);
      expect(headsUp.equity).toBeGreaterThan(0.83);
      expect(headsUp.equity).toBeLessThan(0.88);
      expect(full.equity).toBeLessThan(headsUp.equity);
      expect(full.finalHands).toEqual(headsUp.finalHands);
      expect(full.wins + full.ties + full.losses).toBe(full.deals);
      expect(full.finalHands.reduce((a, b) => a + b)).toBe(full.deals);
    } finally { rng.mockRestore(); dealer.mockRestore(); }
  });

  it('rejects a partial reveal, duplicate cards and impossible seat counts', () => {
    expect(() => solve('Ad 7s', 'Ac Kh')).toThrow();
    expect(() => solve('Ad 7s', 'Ad 2d 4c')).toThrow();
    expect(() => solve('Ad 7s', '', 0)).toThrow();
    expect(() => solve('Ad 7s', '', 10)).toThrow();
  });
});

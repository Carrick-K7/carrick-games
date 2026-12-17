import { describe, expect, it, vi } from 'vitest';
import { chooseAiDecision, estimateEquity, AI_PERSONAS, type AiDecisionContext } from '../src/texasholdAi';
import { dealPack, freshPack } from '../src/texasholdRules';
import { DEFAULT_TABLE, TABLE_OPTIONS, tableSettings } from '../src/texasholdTable';

describe('Tournament settings', () => {
  it('accepts each offered value and discards invalid/stale settings independently', () => {
    for (const [key, values] of Object.entries(TABLE_OPTIONS)) {
      for (const value of values) {
        expect(tableSettings({ [key]: value })).toEqual({ ...DEFAULT_TABLE, [key]: value });
      }
    }
    expect(tableSettings({ seats: 0, stack: Infinity, hands: '100', difficulty: 'omniscient' })).toEqual(DEFAULT_TABLE);
    expect(tableSettings({ seats: 10, stack: -1, hands: 50 })).toEqual({ ...DEFAULT_TABLE, seats: 10, hands: 50 });
    expect(tableSettings(null)).toEqual(DEFAULT_TABLE);
  });
});

describe('Independent dealer and limited information strategies', () => {
  it('deals each card once, independently of all AI random rolls and difficulty', () => {
    const source = vi.spyOn(crypto, 'getRandomValues').mockImplementation(words => {
      const output = words as Uint32Array;
      output.fill(0);
      output[0] = 0xffffffff; // rejected at n=52
      output[1] = 27;
      return words;
    });
    const rolls = vi.spyOn(Math, 'random').mockImplementation(() => { throw Error('Shared random source'); });
    try {
      const pack = dealPack();
      expect(pack[51]).toEqual(freshPack()[27]);
      expect(pack).toHaveLength(52);
      expect(new Set(pack.map(c => c.suit * 13 + c.rank)).size).toBe(52);
      expect(rolls).not.toHaveBeenCalled();
      expect(source).toHaveBeenCalledOnce();
    } finally {
      rolls.mockRestore();
      source.mockRestore();
    }
  });

  const deck = freshPack();
  const context: AiDecisionContext = {
    seat: 1, persona: AI_PERSONAS[0], stage: 'river', hole: [deck[0], deck[14]],
    community: deck.slice(8, 13), activeContenders: 2, chips: 200, bet: 0, currentBet: 50,
    minRaiseTo: 100, canRaise: true, bigBlind: 20, pot: 70, positionRatio: 0, hasInitiative: false,
    rng: () => 0.43,
  };

  it('samples only unseen cards and counts forced split pots as a fraction', () => {
    const visible = { hole: Object.freeze(context.hole), community: Object.freeze(context.community) };
    for (const n of [2, 4, 10]) {
      expect(estimateEquity({ ...visible, activeContenders: n }, Math.random)).toBeCloseTo(1 / n, 8);
    }
    expect(estimateEquity({ ...context, community: deck.slice(8, 12), hole: [deck[12], deck[13]] }, Math.random)).toBe(1);
  });

  it('changes decision policy, not just the thinking time', () => {
    const play = (difficulty: AiDecisionContext['difficulty']) => chooseAiDecision({ ...context, difficulty });
    // The whole table plays a royal flush. The expert recognises a forced split.
    expect(play('expert').action).toBe('call');
    expect(play('casual')).toMatchObject({ action: 'raise', raiseTo: 100 });
    expect(play('standard')).toMatchObject({ action: 'raise', raiseTo: 105 });
  });

  for (const difficulty of TABLE_OPTIONS.difficulty) {
    it(`${difficulty} cannot raise or shove with closed action`, () => {
      for (const persona of AI_PERSONAS) {
        const move = chooseAiDecision({ ...context, persona, difficulty, canRaise: false, canAllIn: false });
        expect(move.action).toBe('call');
      }
    });
  }
});

import { describe, expect, it } from 'vitest';
import { AI_PERSONAS, chooseAiDecision, evaluatePostflopStrength } from '../src/texasholdAi';
import type { PokerCard } from '../src/texasholdRules';

function cards(text: string): PokerCard[] {
  return text.trim().split(/\s+/).map((token) => ({
    rank: '23456789TJQKA'.indexOf(token[0]) + 2,
    suit: 'hdcs'.indexOf(token[1]),
  }));
}

describe('Texas Hold’em multi-personality AI', () => {
  it('defines nine distinct bilingual personas with varied tightness and aggression', () => {
    expect(AI_PERSONAS.map(p => p.seat)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(new Set(AI_PERSONAS.map(p => p.archetype)).size).toBe(3);
    expect(new Set(AI_PERSONAS.map(p => p.name)).size).toBe(9);
    expect(new Set(AI_PERSONAS.map(p => p.nameZh)).size).toBe(9);
    const tag = AI_PERSONAS.find(p => p.archetype === 'tag')!;
    const lag = AI_PERSONAS.find(p => p.archetype === 'lag')!;
    expect(tag.tightness).toBeGreaterThan(lag.tightness);
    expect(lag.aggression).toBeGreaterThan(tag.aggression);
    expect(lag.bluffRate).toBeGreaterThan(tag.bluffRate);
  });

  it('distinguishes sets, top pair, board-only pairs, and real flop draws', () => {
    const setStrength = evaluatePostflopStrength(cards('8h 8d'), cards('8c 5s 2h'));
    const topPairStrength = evaluatePostflopStrength(cards('Ah Ks'), cards('Ad 7c 2s'));
    const boardPairStrength = evaluatePostflopStrength(cards('9h 4d'), cards('Ac As 7h'));
    expect(setStrength).toBeGreaterThan(topPairStrength);
    expect(topPairStrength).toBeGreaterThan(boardPairStrength);

    const flushDrawFlop = evaluatePostflopStrength(cards('Ah 9h'), cards('Kh 6h 2c'));
    const missedRiver = evaluatePostflopStrength(cards('Ah 9h'), cards('Kh 6h 2c 5d Js'));
    expect(flushDrawFlop).toBeGreaterThan(missedRiver + 12);
  });

  it('respects pot odds, never outputs illegal raise amounts, and pushes monsters', () => {
    const tag = AI_PERSONAS[0];
    // Trash hand facing a huge pot-sized river bet must fold.
    const foldDecision = chooseAiDecision({
      seat: 1,
      persona: tag,
      stage: 'river',
      hole: cards('7h 2d'),
      community: cards('As Kc Qd 9s 4c'),
      chips: 180,
      bet: 0,
      currentBet: 120,
      minRaiseTo: 240,
      canRaise: false,
      pot: 140,
      bigBlind: 20,
      activeContenders: 2,
      positionRatio: 0.2,
      hasInitiative: false,
      rng: () => 0.5,
    });
    expect(foldDecision.action).toBe('fold');

    // Quads on the river must never fold and should bet/shove within legal bounds.
    const monsterDecision = chooseAiDecision({
      seat: 1,
      persona: tag,
      stage: 'river',
      hole: cards('Ah Ad'),
      community: cards('Ac As Kd 7h 2c'),
      chips: 160,
      bet: 0,
      currentBet: 40,
      minRaiseTo: 80,
      canRaise: true,
      pot: 120,
      bigBlind: 20,
      activeContenders: 2,
      positionRatio: 0.9,
      hasInitiative: true,
      rng: () => 0.3,
    });
    expect(['raise', 'all-in']).toContain(monsterDecision.action);
    if (monsterDecision.action === 'raise') {
      expect(monsterDecision.raiseTo).toBeGreaterThanOrEqual(80);
      expect(monsterDecision.raiseTo).toBeLessThanOrEqual(160);
    }
  });

  it('produces consistently legal raise targets across randomized street scenarios', () => {
    let seed = 0x1234567;
    const rng = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const deck: PokerCard[] = [];
    for (let s = 0; s < 4; s += 1) for (let r = 2; r <= 14; r += 1) deck.push({ rank: r, suit: s });

    for (let i = 0; i < 80; i += 1) {
      const shuffled = [...deck].sort(() => rng() - 0.5);
      const persona = AI_PERSONAS[i % AI_PERSONAS.length];
      const stage = (['preflop', 'flop', 'turn', 'river'] as const)[i % 4];
      const boardLen = stage === 'preflop' ? 0 : stage === 'flop' ? 3 : stage === 'turn' ? 4 : 5;
      const bet = 20;
      const chips = 40 + Math.floor(rng() * 180);
      const currentBet = i % 3 === 0 ? bet : bet + 20;
      const minRaiseTo = currentBet === 0 ? 20 : currentBet + 20;
      const canRaise = bet + chips >= minRaiseTo;
      const decision = chooseAiDecision({
        seat: persona.seat,
        persona,
        stage,
        hole: shuffled.slice(0, 2),
        community: shuffled.slice(2, 2 + boardLen),
        chips,
        bet,
        currentBet,
        minRaiseTo,
        canRaise,
        pot: 60 + Math.floor(rng() * 120),
        bigBlind: 20,
        activeContenders: 2 + (i % 3),
        positionRatio: rng(),
        hasInitiative: i % 2 === 0,
        rng,
      });
      expect(['fold', 'call', 'raise', 'all-in']).toContain(decision.action);
      expect(decision.thinkSeconds).toBeGreaterThanOrEqual(2);
      expect(decision.thinkSeconds).toBeLessThanOrEqual(3);
      if (decision.action === 'raise') {
        expect(canRaise).toBe(true);
        expect(decision.raiseTo).toBeGreaterThanOrEqual(minRaiseTo);
        expect(decision.raiseTo).toBeLessThanOrEqual(bet + chips);
      }
    }
  });
});

import { compareHands, evaluateBestHand } from './texasholdHands.js';
import { analyzeDraws, evaluatePreflopStrength, freshPack, type PokerCard } from './texasholdRules.js';
import type { TableSettings } from './texasholdTable.js';

export type AiArchetype = 'tag' | 'lag' | 'balanced';

export interface AiPersona {
  seat: number;
  name: string;
  nameZh: string;
  title: string;
  titleZh: string;
  monogram: string;
  accent: string;
  archetype: AiArchetype;
  /** Higher = tighter preflop/calling range. */
  tightness: number;
  /** Higher = prefers betting/raising over calling. */
  aggression: number;
  /** Frequency of semi-bluffs and occasional river pressure. */
  bluffRate: number;
  /** Frequency of trapping/slow-playing monster hands on dry boards. */
  slowPlayRate: number;
}

export const AI_PERSONAS: readonly AiPersona[] = [
  {
    seat: 1,
    name: 'Elena',
    nameZh: '艾琳',
    title: 'Tight-Aggro',
    titleZh: '紧凶型',
    monogram: 'E',
    accent: '#d8b46c',
    archetype: 'tag',
    tightness: 0.62,
    aggression: 0.68,
    bluffRate: 0.14,
    slowPlayRate: 0.12,
  },
  {
    seat: 2,
    name: 'Marcus',
    nameZh: '马库斯',
    title: 'Loose-Aggro',
    titleZh: '松凶型',
    monogram: 'M',
    accent: '#d97a63',
    archetype: 'lag',
    tightness: 0.34,
    aggression: 0.82,
    bluffRate: 0.28,
    slowPlayRate: 0.08,
  },
  {
    seat: 3,
    name: 'Victor',
    nameZh: '维克托',
    title: 'Calculated',
    titleZh: '稳健派',
    monogram: 'V',
    accent: '#76adc9',
    archetype: 'balanced',
    tightness: 0.5,
    aggression: 0.55,
    bluffRate: 0.16,
    slowPlayRate: 0.22,
  },
  {
    seat: 4, name: 'Yuki', nameZh: '雪乃', title: 'Patient', titleZh: '耐心派',
    monogram: 'Y', accent: '#71daca', archetype: 'tag',
    tightness: 0.7, aggression: 0.55, bluffRate: 0.08, slowPlayRate: 0.24,
  },
  {
    seat: 5, name: 'Dante', nameZh: '但丁', title: 'Bluffer', titleZh: '诈唬派',
    monogram: 'D', accent: '#f19278', archetype: 'lag',
    tightness: 0.3, aggression: 0.75, bluffRate: 0.36, slowPlayRate: 0.07,
  },
  {
    seat: 6, name: 'Noor', nameZh: '诺尔', title: 'Trapper', titleZh: '埋伏派',
    monogram: 'N', accent: '#c7a1fc', archetype: 'balanced',
    tightness: 0.55, aggression: 0.5, bluffRate: 0.14, slowPlayRate: 0.32,
  },
  {
    seat: 7, name: 'Leo', nameZh: '里奥', title: 'Pressure', titleZh: '施压派',
    monogram: 'L', accent: '#efbe65', archetype: 'lag',
    tightness: 0.42, aggression: 0.9, bluffRate: 0.22, slowPlayRate: 0.05,
  },
  {
    seat: 8, name: 'Iris', nameZh: '伊蕾', title: 'Selective', titleZh: '精选派',
    monogram: 'I', accent: '#ed9bb5', archetype: 'tag',
    tightness: 0.65, aggression: 0.77, bluffRate: 0.12, slowPlayRate: 0.14,
  },
  {
    seat: 9, name: 'Mei', nameZh: '小梅', title: 'Flexible', titleZh: '灵活派',
    monogram: 'M', accent: '#95cb88', archetype: 'balanced',
    tightness: 0.45, aggression: 0.6, bluffRate: 0.19, slowPlayRate: 0.16,
  },
];

export interface AiDecisionContext {
  seat: number;
  persona: AiPersona;
  stage: 'preflop' | 'flop' | 'turn' | 'river';
  hole: readonly PokerCard[];
  community: readonly PokerCard[];
  chips: number;
  bet: number;
  currentBet: number;
  minRaiseTo: number;
  canRaise: boolean;
  canAllIn?: boolean;
  difficulty?: TableSettings['difficulty'];
  pot: number;
  bigBlind: number;
  activeContenders: number;
  /** 0 = earliest to act postflop, 1 = on the button / latest. */
  positionRatio: number;
  /** Whether this player was the last aggressor on the previous or current street. */
  hasInitiative: boolean;
  /** Random source in [0, 1) for deterministic testing when injected. */
  rng?: () => number;
}

export const MIN_AI_THINK_SECONDS = 2;

export interface AiDecision {
  action: 'fold' | 'call' | 'raise' | 'all-in';
  raiseTo?: number;
  thinkSeconds: number;
}

/**
 * Evaluates relative postflop hand strength on a 0..100 scale, accounting for
 * board texture (whether the pair beats the board, uses hole cards, or sits on a paired/wet board)
 * plus genuine draw equity.
 */
export function evaluatePostflopStrength(hole: readonly PokerCard[], community: readonly PokerCard[]): number {
  if (hole.length < 2 || community.length < 3) return evaluatePreflopStrength(hole);
  const all = [...hole, ...community];
  const hand = evaluateBestHand(all);
  const boardHand = evaluateBestHand(community);
  const draws = analyzeDraws(hole, community);
  const boardRanks = community.map(c => c.rank).sort((a, b) => b - a);
  const topBoard = boardRanks[0] ?? 0;
  const secondBoard = boardRanks[1] ?? 0;
  const pocketPair = hole[0].rank === hole[1].rank;

  // Check if the board is dangerous (3+ same suit or 4-to-a-straight).
  const suitCounts = [0, 0, 0, 0];
  for (const c of community) suitCounts[c.suit] += 1;
  const scaryFlushBoard = suitCounts.some(n => n >= 3);
  const pairedBoard = boardHand.category >= 1;

  let score = 20;
  if (hand.category >= 7) {
    score = 99;
  } else if (hand.category === 6) {
    score = 95;
  } else if (hand.category === 5) {
    // Flush: Ace/King high flush is near-nut; lower flush slightly guarded.
    const highFlush = hand.tiebreakers[0] ?? 10;
    score = 86 + Math.min(8, Math.max(0, highFlush - 6));
  } else if (hand.category === 4) {
    score = scaryFlushBoard ? 80 : 87;
  } else if (hand.category === 3) {
    // Pocket set is much stronger and better disguised than board trips.
    const isSet = pocketPair && hole[0].rank === hand.tiebreakers[0];
    score = isSet ? 84 : 76;
    if (scaryFlushBoard) score -= 5;
  } else if (hand.category === 2) {
    // Two pair: discount if the board itself contains a pair and player only pairs one hole card or none.
    if (boardHand.category === 2) {
      score = 40 + Math.max(hole[0].rank, hole[1].rank);
    } else if (pairedBoard) {
      const myPair = hole.find(c => community.some(b => b.rank === c.rank))?.rank ?? (pocketPair ? hole[0].rank : 0);
      score = myPair >= topBoard ? 72 : 62;
    } else {
      score = 78 + (hand.tiebreakers[0] >= topBoard ? 4 : 0);
    }
    if (scaryFlushBoard) score -= 5;
  } else if (hand.category === 1) {
    const pairRank = hand.tiebreakers[0];
    if (boardHand.category === 1 && boardHand.tiebreakers[0] === pairRank) {
      // Only playing the board pair — essentially Ace/King high!
      score = 22 + Math.max(hole[0].rank, hole[1].rank) * 1.1;
    } else if (pocketPair && pairRank > topBoard) {
      // Overpair!
      score = 68 + Math.min(8, pairRank - 8);
    } else if (pairRank >= topBoard) {
      // Top pair — kicker matters a lot.
      const kicker = hole[0].rank === pairRank ? hole[1].rank : hole[0].rank;
      score = 58 + Math.round((kicker - 2) * 0.9);
    } else if (pairRank >= secondBoard) {
      // Second pair.
      score = 46 + Math.round((pairRank - 2) * 0.45);
    } else {
      // Bottom/under pair.
      score = 35 + Math.round((pairRank - 2) * 0.4);
    }
    if (scaryFlushBoard) score -= 4;
  } else {
    // High card: overcards to the board hold slight equity on flop.
    const overcards = hole.filter(c => c.rank > topBoard).length;
    score = 14 + Math.max(hole[0].rank, hole[1].rank) * 0.9 + (community.length === 3 ? overcards * 4 : 0);
  }

  // Add real draw equity on flop (2 cards to come) and turn (1 card to come).
  if (draws.outs > 0 && community.length < 5) {
    const multiplier = community.length === 3 ? 2.2 : 1.3;
    score += Math.min(26, Math.round(draws.outs * multiplier));
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

function snapBetSize(target: number, minRaiseTo: number, maxTotal: number, bigBlind: number): number {
  const step = Math.max(5, Math.floor(bigBlind / 4));
  const rounded = Math.round(target / step) * step;
  return Math.max(minRaiseTo, Math.min(maxTotal, rounded));
}

/** Estimate the share of the pot against anonymous hands, including split pots.
 * The unseen pool includes every possible folded card. It is rebuilt solely
 * from this seat's two cards and the board, never from the dealer's pack. */
export function estimateEquity(ctx: Pick<AiDecisionContext, 'hole' | 'community' | 'activeContenders'>,
  rng: () => number, trials = 96): number {
  const known = [...ctx.hole, ...ctx.community];
  const unseen = freshPack().filter(c => !known.some(k => k.rank === c.rank && k.suit === c.suit));
  let share = 0;
  for (let t = 0; t < trials; t++) {
    let remaining = unseen.length;
    const sample = () => {
      const index = Math.floor(rng() * remaining--);
      [unseen[index], unseen[remaining]] = [unseen[remaining], unseen[index]];
      return unseen[remaining];
    };
    const board = [...ctx.community];
    while (board.length < 5) board.push(sample());
    const mine = evaluateBestHand([...ctx.hole, ...board]);
    let tied = 1;
    for (let i = 1; i < ctx.activeContenders; i++) {
      const result = compareHands(mine, evaluateBestHand([sample(), sample(), ...board]));
      if (result < 0) { tied = 0; break; }
      if (result === 0) tied++;
    }
    if (tied) share += 1 / tied;
  }
  return share / trials;
}

export function chooseAiDecision(ctx: AiDecisionContext): AiDecision {
  const rng = ctx.rng ?? Math.random;
  const roll = rng();
  const toCall = Math.min(ctx.chips, Math.max(0, ctx.currentBet - ctx.bet));
  const maxTotal = ctx.bet + ctx.chips;
  const potAfterCall = Math.max(1, ctx.pot + toCall);
  const potOdds = toCall / potAfterCall; // 0..0.5+
  const spr = ctx.chips / Math.max(1, ctx.pot);

  const rawStrength = ctx.stage === 'preflop'
    ? evaluatePreflopStrength(ctx.hole)
    : evaluatePostflopStrength(ctx.hole, ctx.community);

  const draws = ctx.stage === 'preflop'
    ? { flushDraw: false, openEndedStraight: false, gutshotStraight: false, comboDraw: false, outs: 0 }
    : analyzeDraws(ctx.hole, ctx.community);

  // Subtle persona & position adjustments (+4 late position, -3 early, slight variance).
  const posBonus = (ctx.positionRatio - 0.45) * 9;
  const tightnessShift = (0.5 - ctx.persona.tightness) * 16; // LAG +2.6, TAG -1.9
  const multiwayPenalty = Math.min(13, Math.max(0, ctx.activeContenders - 2) * 3.5);
  const noise = (rng() - 0.5) * 6;
  const effectiveStrength = Math.max(0, Math.min(100, rawStrength + posBonus + tightnessShift - multiwayPenalty + noise));

  const chooseRaiseAmount = (fractionOfPot: number): { action: 'raise' | 'all-in'; raiseTo?: number } => {
    if (!ctx.canRaise || maxTotal <= ctx.minRaiseTo) {
      if (maxTotal > ctx.currentBet && effectiveStrength >= 72) return { action: 'all-in' };
      return { action: 'raise', raiseTo: ctx.minRaiseTo };
    }
    let desired: number;
    if (ctx.stage === 'preflop') {
      const openMult = ctx.currentBet <= ctx.bigBlind
        ? (2.2 + ctx.persona.aggression * 0.8)
        : 2.3;
      desired = ctx.currentBet <= ctx.bigBlind
        ? Math.round(ctx.bigBlind * openMult)
        : Math.round(ctx.currentBet * openMult);
    } else {
      desired = ctx.currentBet + Math.round(Math.max(ctx.bigBlind, ctx.pot * fractionOfPot));
    }
    const snapped = snapBetSize(desired, ctx.minRaiseTo, maxTotal, ctx.bigBlind);
    // Commit remaining stack when a raise would leave less than 25% of stack behind.
    if (snapped >= maxTotal || maxTotal - snapped <= Math.max(ctx.bigBlind, Math.floor(ctx.chips * 0.22))) {
      return { action: 'all-in' };
    }
    return { action: 'raise', raiseTo: snapped };
  };

  // Leave a little room below three seconds for the next animation frame.
  const baseThink = (complexity: number) =>
    Number((MIN_AI_THINK_SECONDS + complexity * 0.4 + rng() * 0.5).toFixed(2));

  if (ctx.difficulty === 'casual') {
    // A loose, straightforward opponent: less selective, seldom raises or bluffs.
    const estimate = rawStrength + tightnessShift + (rng() - 0.5) * 26;
    if (ctx.canRaise && estimate >= 70 && roll < ctx.persona.aggression * 0.65) {
      return { action: 'raise', raiseTo: ctx.minRaiseTo, thinkSeconds: baseThink(0.4) };
    }
    const call = !toCall || estimate >= 20 + potOdds * 65 || roll < 0.2;
    return { action: call ? 'call' : 'fold', thinkSeconds: baseThink(0.25) };
  }

  if (ctx.difficulty === 'expert') {
    const equity = estimateEquity(ctx, rng);
    const pressure = toCall / Math.max(1, ctx.chips);
    const edge = equity - potOdds;
    const margin = 0.035 + pressure * 0.13 - (posBonus + tightnessShift) / 180;
    const value = equity > Math.max(0.46, 0.71 - ctx.activeContenders * 0.06) && edge > margin + 0.09;
    const bluff = ctx.activeContenders <= 3 && !toCall && spr > 1 &&
      (draws.outs >= 8 || (ctx.hasInitiative && ctx.positionRatio > 0.5)) && roll < ctx.persona.bluffRate;
    if (ctx.canRaise && (bluff || (value && roll > ctx.persona.slowPlayRate * 0.55))) {
      return { ...chooseRaiseAmount(equity > 0.8 ? 0.85 : 0.55), thinkSeconds: baseThink(0.8) };
    }
    // A board that forces a split must never be folded to a big bet.
    const sharedBoard = ctx.community.length === 5 && compareHands(
      evaluateBestHand(ctx.community), evaluateBestHand([...ctx.hole, ...ctx.community])) === 0;
    const call = !toCall || edge >= (sharedBoard ? 0 : margin) || (equity >= 0.5 && edge >= 0);
    return { action: call ? 'call' : 'fold', thinkSeconds: baseThink(0.6) };
  }

  // 1. Facing no bet (toCall === 0): check, value bet, c-bet, or semi-bluff.
  if (toCall === 0) {
    // Monster slow-play trap occasionally on flop/turn.
    if (ctx.stage !== 'river' && rawStrength >= 84 && roll < ctx.persona.slowPlayRate && ctx.chips > ctx.bigBlind * 2) {
      return { action: 'call', thinkSeconds: baseThink(0.5) };
    }
    // Strong value bet / shove when low SPR.
    if (effectiveStrength >= 82 && ctx.chips > 0) {
      if (spr <= 1.15 && rawStrength >= 84 && (ctx.canAllIn ?? ctx.canRaise)) {
        return { action: 'all-in', thinkSeconds: baseThink(0.9) };
      }
      if (ctx.canRaise) {
        const sized = chooseRaiseAmount(ctx.stage === 'river' ? 0.72 : 0.62);
        return { ...sized, thinkSeconds: baseThink(0.7) };
      }
    }
    // Medium-strong value bet / preflop open.
    if (effectiveStrength >= 62 - ctx.persona.aggression * 8 && ctx.canRaise) {
      const sized = chooseRaiseAmount(0.5);
      return { ...sized, thinkSeconds: baseThink(0.55) };
    }
    // Continuation bet or semi-bluff with strong draw.
    const wantsSemiBluff = (draws.outs >= 8 || (ctx.hasInitiative && ctx.stage === 'flop'))
      && roll < ctx.persona.bluffRate + ctx.persona.aggression * 0.22;
    if (wantsSemiBluff && ctx.canRaise && spr > 0.75) {
      const sized = chooseRaiseAmount(0.45);
      return { ...sized, thinkSeconds: baseThink(0.75) };
    }
    // Occasional polarized river bluff on missed draws when checked to in position.
    if (ctx.stage === 'river' && ctx.positionRatio >= 0.6 && rawStrength < 32 && roll < ctx.persona.bluffRate * 0.75 && ctx.canRaise && spr > 0.7) {
      const sized = chooseRaiseAmount(0.65);
      return { ...sized, thinkSeconds: baseThink(0.95) };
    }
    return { action: 'call', thinkSeconds: baseThink(0.25) };
  }

  // 2. Facing a bet (toCall > 0): evaluate pot odds, stack commitment, raises & folds.
  // Monster hand: shove or value raise.
  if (rawStrength >= 88 && ctx.chips > 0) {
    if ((ctx.canAllIn ?? ctx.canRaise) && (toCall >= ctx.chips || spr <= 1.4 || roll < 0.42)) {
      return { action: 'all-in', thinkSeconds: baseThink(0.95) };
    }
    if (ctx.canRaise && roll < 0.85) {
      const sized = chooseRaiseAmount(0.75);
      return { ...sized, thinkSeconds: baseThink(0.85) };
    }
    return { action: 'call', thinkSeconds: baseThink(0.6) };
  }

  // Strong hand: raise for value or call big pressure.
  if (effectiveStrength >= 74) {
    if (ctx.canRaise && roll < ctx.persona.aggression * 0.72 && toCall < ctx.chips * 0.55) {
      const sized = chooseRaiseAmount(0.65);
      return { ...sized, thinkSeconds: baseThink(0.8) };
    }
    return { action: 'call', thinkSeconds: baseThink(0.65) };
  }

  // Semi-bluff check-raise / raise with big combo draw.
  if (draws.comboDraw && ctx.canRaise && roll < ctx.persona.aggression * 0.45 && ctx.stage !== 'river') {
    const sized = chooseRaiseAmount(0.65);
    return { ...sized, thinkSeconds: baseThink(0.85) };
  }

  // Pot-odds calling threshold: calling a tiny bet needs far less strength than calling a pot shove.
  const requiredStrength = 34 + potOdds * 88 - (draws.outs >= 8 ? 10 : 0);
  const cheapBlindDefend = ctx.stage === 'preflop' && toCall <= ctx.bigBlind && effectiveStrength >= 36 - ctx.persona.aggression * 6;
  const potCommitted = toCall <= Math.max(ctx.bigBlind * 0.5, ctx.pot * 0.14) && effectiveStrength >= 30;

  if (effectiveStrength >= requiredStrength || cheapBlindDefend || potCommitted) {
    return { action: 'call', thinkSeconds: baseThink(0.55) };
  }

  // Rare aggressive bluff re-raise by LAG against small bets.
  if (ctx.persona.archetype === 'lag' && ctx.canRaise && toCall <= ctx.bigBlind * 2 && roll < ctx.persona.bluffRate * 0.35 && spr > 1.2) {
    const sized = chooseRaiseAmount(0.55);
    return { ...sized, thinkSeconds: baseThink(0.9) };
  }

  return { action: 'fold', thinkSeconds: baseThink(0.3) };
}

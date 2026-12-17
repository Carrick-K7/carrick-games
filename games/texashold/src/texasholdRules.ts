import { evaluateBestHand } from './texasholdHands.js';

export interface PokerCard {
  suit: number;
  rank: number;
}

export function freshPack() {
  return Array.from({ length: 52 }, (_, i) => ({
    suit: Math.floor(i / 13) as 0 | 1 | 2 | 3, rank: 2 + i % 13,
  }));
}

/** One uniformly shuffled pack per hand. Decision rolls and effects never
 * consume the dealer's random stream. Reject the uneven tail before modulo. */
export function dealPack() {
  const cards = freshPack();
  const words = new Uint32Array(64);
  let cursor = words.length;
  for (let n = cards.length; n > 1; n--) {
    const limit = Math.floor(0x100000000 / n) * n;
    let word: number;
    do {
      if (cursor === words.length) {
        crypto.getRandomValues(words);
        cursor = 0;
      }
      word = words[cursor++];
    } while (word >= limit);
    const j = word % n;
    [cards[n - 1], cards[j]] = [cards[j], cards[n - 1]];
  }
  return cards;
}

export interface DrawAnalysis {
  flushDraw: boolean;
  openEndedStraight: boolean;
  gutshotStraight: boolean;
  comboDraw: boolean;
  outs: number;
}

export function evaluatePreflopStrength(hole: readonly PokerCard[]): number {
  if (hole.length < 2) return 0;
  const ranks = hole.slice(0, 2).map((card) => card.rank).sort((a, b) => b - a);
  const suited = hole[0].suit === hole[1].suit;
  const pair = ranks[0] === ranks[1];
  const gap = ranks[0] - ranks[1];
  const bothBroadway = ranks[0] >= 10 && ranks[1] >= 10;

  let score = ranks[0] * 2 + ranks[1];
  if (pair) score = 38 + ranks[0] * 4;
  if (suited) score += 8;
  if (gap === 1) score += 7;
  else if (gap === 2) score += 4;
  if (bothBroadway) score += 10;
  if (ranks[0] === 14) score += 8;
  if (ranks[0] + ranks[1] >= 24) score += 8;
  return Math.max(0, Math.min(100, score));
}

export function hasFlushDraw(cards: readonly PokerCard[]): boolean {
  const suits = [0, 0, 0, 0];
  for (const card of cards) suits[card.suit] += 1;
  return suits.some((count) => count === 4);
}

export function hasStraightDraw(cards: readonly PokerCard[]): boolean {
  const values = new Set<number>();
  for (const card of cards) {
    values.add(card.rank);
    if (card.rank === 14) values.add(1);
  }
  for (let start = 1; start <= 10; start += 1) {
    let count = 0;
    for (let value = start; value < start + 5; value += 1) {
      if (values.has(value)) count += 1;
    }
    if (count === 4) return true;
  }
  return false;
}

/** Detailed flop/turn draw detection (only meaningful when fewer than 5 community cards are out). */
export function analyzeDraws(hole: readonly PokerCard[], community: readonly PokerCard[]): DrawAnalysis {
  if (hole.length < 2 || community.length < 3 || community.length >= 5) {
    return { flushDraw: false, openEndedStraight: false, gutshotStraight: false, comboDraw: false, outs: 0 };
  }
  const cards = [...hole, ...community];
  const made = evaluateBestHand(cards);

  // Flush draw requires holding at least one card of the 4-card suit and not already having a flush.
  let flushDraw = false;
  if (made.category < 5) {
    for (let suit = 0; suit < 4; suit += 1) {
      const total = cards.filter(c => c.suit === suit).length;
      const inHole = hole.some(c => c.suit === suit);
      if (total === 4 && inHole) { flushDraw = true; break; }
    }
  }

  let openEndedStraight = false;
  let gutshotStraight = false;
  if (made.category < 4) {
    const values = new Set<number>();
    for (const c of cards) {
      values.add(c.rank);
      if (c.rank === 14) values.add(1);
    }
    // Count how many distinct ranks complete a 5-card straight.
    const completingRanks = new Set<number>();
    for (let candidate = 2; candidate <= 14; candidate += 1) {
      if (values.has(candidate)) continue;
      const test = new Set(values);
      test.add(candidate);
      if (candidate === 14) test.add(1);
      for (let start = 1; start <= 10; start += 1) {
        if ([0, 1, 2, 3, 4].every(off => test.has(start + off))) {
          completingRanks.add(candidate);
          break;
        }
      }
    }
    if (completingRanks.size >= 2) openEndedStraight = true;
    else if (completingRanks.size === 1) gutshotStraight = true;
  }

  const straightOuts = openEndedStraight ? 8 : gutshotStraight ? 4 : 0;
  const flushOuts = flushDraw ? 9 : 0;
  const comboDraw = flushDraw && (openEndedStraight || gutshotStraight);
  const outs = comboDraw ? Math.max(12, flushOuts + straightOuts - 2) : flushOuts + straightOuts;
  return { flushDraw, openEndedStraight, gutshotStraight, comboDraw, outs };
}

function rankName(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

/** Concise truthful live hand readout for the hero's own visible cards + public board. */
export function describeLiveHand(hole: readonly PokerCard[], community: readonly PokerCard[], zh: boolean): string {
  if (hole.length < 2) return '';
  if (community.length === 0) {
    const [hi, lo] = hole[0].rank >= hole[1].rank ? [hole[0], hole[1]] : [hole[1], hole[0]];
    if (hi.rank === lo.rank) {
      return zh ? `口袋对子 ${rankName(hi.rank)}${rankName(lo.rank)}` : `Pocket ${rankName(hi.rank)}s`;
    }
    const suited = hi.suit === lo.suit;
    const connected = hi.rank - lo.rank === 1 || (hi.rank === 14 && lo.rank === 2);
    const label = `${rankName(hi.rank)}${rankName(lo.rank)}`;
    if (suited && connected) return zh ? `${label} 同花连张` : `${label} Suited Conn.`;
    if (suited) return zh ? `${label} 同花` : `${label} Suited`;
    return zh ? `${label} 高牌` : `${label} High`;
  }

  const all = [...hole, ...community];
  const hand = evaluateBestHand(all);
  const draws = analyzeDraws(hole, community);

  let base: string;
  if (hand.category === 8 && hand.tiebreakers[0] === 14) {
    base = zh ? '皇家同花顺' : 'Royal Flush';
  } else if (hand.category === 1) {
    const pairRank = hand.tiebreakers[0];
    const boardHigh = Math.max(...community.map(c => c.rank));
    const pocket = hole[0].rank === hole[1].rank && hole[0].rank === pairRank;
    if (pocket && pairRank > boardHigh) {
      base = zh ? `超对 ${rankName(pairRank)}` : `Overpair ${rankName(pairRank)}s`;
    } else if (pairRank === boardHigh && hole.some(c => c.rank === pairRank)) {
      base = zh ? `顶对 ${rankName(pairRank)}` : `Top Pair · ${rankName(pairRank)}`;
    } else {
      base = zh ? `一对 ${rankName(pairRank)}` : `Pair of ${rankName(pairRank)}s`;
    }
  } else if (hand.category === 2) {
    base = zh
      ? `两对 ${rankName(hand.tiebreakers[0])}&${rankName(hand.tiebreakers[1])}`
      : `Two Pair · ${rankName(hand.tiebreakers[0])}&${rankName(hand.tiebreakers[1])}`;
  } else if (hand.category === 3) {
    const set = hole[0].rank === hole[1].rank && hole[0].rank === hand.tiebreakers[0];
    base = set
      ? (zh ? `暗三条 ${rankName(hand.tiebreakers[0])}` : `Set of ${rankName(hand.tiebreakers[0])}s`)
      : (zh ? `三条 ${rankName(hand.tiebreakers[0])}` : `Trips · ${rankName(hand.tiebreakers[0])}`);
  } else if (hand.category === 4) {
    base = zh ? `${rankName(hand.tiebreakers[0])}高顺子` : `${rankName(hand.tiebreakers[0])}-High Straight`;
  } else if (hand.category === 5) {
    base = zh ? `${rankName(hand.tiebreakers[0])}高同花` : `${rankName(hand.tiebreakers[0])}-High Flush`;
  } else if (hand.category === 6) {
    base = zh ? `葫芦 ${rankName(hand.tiebreakers[0])}带${rankName(hand.tiebreakers[1])}` : `Full House`;
  } else if (hand.category === 7) {
    base = zh ? `四条 ${rankName(hand.tiebreakers[0])}` : `Quads · ${rankName(hand.tiebreakers[0])}`;
  } else if (hand.category === 8) {
    base = zh ? '同花顺' : 'Straight Flush';
  } else {
    base = zh ? `高牌 ${rankName(hand.tiebreakers[0])}` : `${rankName(hand.tiebreakers[0])} High`;
  }

  if (hand.category <= 1) {
    if (draws.comboDraw) return `${base} · ${zh ? '双听牌' : 'Combo Draw'}`;
    if (draws.flushDraw) return `${base} · ${zh ? '听同花' : 'Flush Draw'}`;
    if (draws.openEndedStraight) return `${base} · ${zh ? '两头顺' : 'OESD'}`;
  }
  return base;
}

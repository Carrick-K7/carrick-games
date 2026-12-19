import { HAND_LABELS, evaluateBestHand } from './texasholdHands.js';
import { freshPack, type PokerCard } from './texasholdRules.js';

/** This is the entire input. A folded hand is unknown, as are any burn cards. */
export interface OddsInput {
  hole: readonly PokerCard[];
  board: readonly PokerCard[];
  opponents: number;
}

export interface OddsResult {
  exact: boolean;
  deals: number;
  wins: number;
  ties: number;
  losses: number;
  equity: number;
  finalHands: number[];
  improvements: PokerCard[][];
  unseen: number;
  /** River only, for one random opponent, regardless of table size. */
  beatingHands: number[];
}

const SAMPLES = 20_000;
const cardId = (c: PokerCard) => c.suit * 13 + c.rank - 2;
const counts = () => HAND_LABELS.map(() => 0);

// A comparison-only variant of evaluateBestHand for the simulation hot loop.
// Each rank occupies one bit, from deuce to ace. Within a hand category the
// major ranks come first, followed by kickers, each in their own 13-bit field.
const CATEGORY = 1 << 26;
const highest = (mask: number) => 1 << (31 - Math.clz32(mask));
function top(mask: number, n: number) {
  let keep = 0;
  for (let i = 0; i < n; i++) {
    const bit = highest(mask);
    keep |= bit;
    mask ^= bit;
  }
  return keep;
}

function straight(mask: number) {
  const starts = mask & (mask >> 1) & (mask >> 2) & (mask >> 3) & (mask >> 4);
  if (starts) return highest(starts) << 4;
  return (mask & 0x100f) === 0x100f ? 8 : 0; // A2345
}

/** Seven distinct legal cards. No suit is used as a tiebreaker. */
export function showdownScore(board: readonly PokerCard[], a: PokerCard, b: PokerCard): number {
  let ranks = 0, pairs = 0, trips = 0, quads = 0;
  const suits = [0, 0, 0, 0];
  for (let i = 0; i < 7; i++) {
    const c = i === 5 ? a : i === 6 ? b : board[i];
    const bit = 1 << (c.rank - 2);
    quads |= trips & bit;
    trips |= pairs & bit;
    pairs |= ranks & bit;
    ranks |= bit;
    suits[c.suit] |= bit;
  }
  // A flush cannot coexist with a full house or quads in seven cards.
  for (const mask of suits) {
    let remaining = mask;
    for (let i = 0; i < 4 && remaining; i++) remaining &= remaining - 1;
    if (remaining) {
      const high = straight(mask);
      return high ? 8 * CATEGORY + high : 5 * CATEGORY + top(mask, 5);
    }
  }
  if (quads) return 7 * CATEGORY + (quads << 13) + highest(ranks ^ quads);
  const set = trips && highest(trips);
  if (set && (pairs ^ set)) return 6 * CATEGORY + (set << 13) + highest(pairs ^ set);
  const high = straight(ranks);
  if (high) return 4 * CATEGORY + high;
  if (set) return 3 * CATEGORY + (set << 13) + top(ranks ^ set, 2);
  if (pairs & (pairs - 1)) {
    const two = top(pairs, 2);
    return 2 * CATEGORY + (two << 13) + highest(ranks ^ two);
  }
  if (pairs) return CATEGORY + (pairs << 13) + top(ranks ^ pairs, 3);
  return top(ranks, 5);
}

// Local Mulberry32 stream, separate from the dealer and AI. A fixed stream
// also makes two equivalent positions comparable after a resize or a fold.
function simulationRandom() {
  let seed = 0x719efa21;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

/** Yield in small batches so the view can budget work per frame or discard
 * a stale job. Only complete results are displayed. */
export function* calculateOdds({ hole, board, opponents }: OddsInput): Generator<void, OddsResult> {
  const known = [...hole, ...board];
  const ids = new Set(known.map(cardId));
  if (hole.length !== 2 || ![0, 3, 4, 5].includes(board.length) ||
      !Number.isInteger(opponents) || opponents < 1 || opponents > 9 || ids.size !== known.length ||
      known.some(c => !Number.isInteger(c.rank) || !Number.isInteger(c.suit) ||
        c.rank < 2 || c.rank > 14 || c.suit < 0 || c.suit > 3)) throw Error('Invalid public poker position');
  const unseen = freshPack().filter(c => !ids.has(cardId(c)));
  const runout = [...board];
  const hero = () => showdownScore(runout, hole[0], hole[1]);
  const finalHands = counts();
  const improvements = HAND_LABELS.map((): PokerCard[] => []);
  const beatingHands = counts();
  let wins = 0, ties = 0, losses = 0, splitShares = 0;
  const record = (coWinners: number) => {
    if (coWinners < 0) losses++;
    else if (!coWinners) wins++;
    else {
      ties++;
      splitShares += 1 / (coWinners + 1);
    }
  };
  const result = (exact: boolean): OddsResult => ({
    exact, wins, ties, losses, deals: wins + ties + losses, equity: (wins + splitShares) / (wins + ties + losses),
    finalHands, improvements, unseen: unseen.length, beatingHands,
  });

  // Exact, mutually exclusive best-five categories. A single card making
  // both a straight and a flush counts once, in its strongest category.
  if (board.length === 3 || board.length === 4) {
    const current = evaluateBestHand(known).category;
    for (let i = 0; i < unseen.length; i++) {
      runout[board.length] = unseen[i];
      const next = board.length === 3 ? evaluateBestHand([...known, unseen[i]]).category : hero() >>> 26;
      if (next > current) improvements[next].push(unseen[i]);
      if (board.length === 4) finalHands[next]++;
      else for (let j = i + 1; j < unseen.length; j++) {
        runout[4] = unseen[j];
        finalHands[hero() >>> 26]++;
      }
    }
    yield;
  }

  // River: 990 opposing holdings. Heads-up turn: 46 possible rivers,
  // each with 990 holdings. Count them all without replacement.
  if (board.length === 5 || (board.length === 4 && opponents === 1)) {
    const rivers = board.length === 5 ? [board[4]] : unseen;
    for (const river of rivers) {
      runout[4] = river;
      const mine = hero();
      if (board.length === 5) finalHands[mine >>> 26]++;
      for (let i = 0; i < unseen.length; i++) {
        if (unseen[i] === river) continue;
        for (let j = i + 1; j < unseen.length; j++) {
          if (unseen[j] === river) continue;
          const theirs = showdownScore(runout, unseen[i], unseen[j]);
          if (board.length === 5 && theirs > mine) beatingHands[theirs >>> 26]++;
          if (opponents === 1) record(mine === theirs ? 1 : mine > theirs ? 0 : -1);
        }
      }
      yield;
    }
    if (opponents === 1) return result(true);
  }

  const random = simulationRandom();
  const missing = 5 - board.length;
  for (let sample = 0; sample < SAMPLES; sample++) {
    // Draw the same prefix for every seat count so folding removes just
    // one opponent and cannot perturb the predicted community cards.
    for (let i = 0; i < missing + 18; i++) {
      const j = i + Math.floor(random() * (unseen.length - i));
      const card = unseen[j];
      unseen[j] = unseen[i];
      unseen[i] = card;
      if (i < missing) runout[board.length + i] = card;
    }
    const mine = hero();
    if (!board.length) finalHands[mine >>> 26]++;
    let coWinners = 0;
    for (let i = 0; i < opponents; i++) {
      const offset = missing + i * 2;
      const other = showdownScore(runout, unseen[offset], unseen[offset + 1]);
      if (other > mine) { coWinners = -1; break; }
      if (other === mine) coWinners++;
    }
    record(coWinners);
    if ((sample + 1) % 256 === 0) yield;
  }
  return result(false);
}

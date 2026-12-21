import { randomIndex, type DrawIndex } from './fortuneRandom.js';

export type FortunePlay = 'scratch' | 'dice';

export const DICE_REWARDS = { low: 66, seven: 165, high: 66, odd: 55, pair: 165, even: 55 } as const;
export const EXACT_SUMS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type ExactSum = typeof EXACT_SUMS[number];
export type Guess = keyof typeof DICE_REWARDS | ExactSum;
export type RoundDetail =
  | { mode: 'scratch'; ticket: readonly number[] }
  | { mode: 'dice'; guess: Guess; first: number; second: number };
export type AcceptRound = (gross: number, detail: RoundDetail) => boolean;

// Spread the same $990 over the winning pairs among 36 equally likely rolls.
// Whole-dollar prizes round down only for 5 and 9 (four ways each).
export const DICE_EXPECTED = 15 * DICE_REWARDS.low / 36;
export const sumWays = (sum: ExactSum) => 6 - Math.abs(7 - sum);
export function dicePrize(guess: Guess) {
  return typeof guess === 'number' ? Math.floor(36 * DICE_EXPECTED / sumWays(guess)) : DICE_REWARDS[guess];
}

function hits(guess: Guess, first: number, second: number) {
  const sum = first + second;
  switch (guess) {
    case 'low': return sum < 7;
    case 'seven': return sum === 7;
    case 'high': return sum > 7;
    case 'odd': return sum % 2 === 1;
    case 'even': return sum % 2 === 0;
    case 'pair': return first === second;
    default: return sum === guess;
  }
}

export const SCRATCH_PRIZES = [
  { amount: 0, weight: 495 },
  { amount: 5, weight: 240 },
  { amount: 10, weight: 180 },
  { amount: 20, weight: 60 },
  { amount: 50, weight: 20 },
  { amount: 100, weight: 4 },
  { amount: 500, weight: 1 },
] as const;

const CELLS = 3;
const totalWeight = SCRATCH_PRIZES.reduce((sum, row) => sum + row.weight, 0);
export const SCRATCH_EXPECTED =
  CELLS * SCRATCH_PRIZES.reduce((sum, row) => sum + row.weight * row.amount, 0) / totalWeight;

// Only known winning choices and real ticket faces can appear in a saved record.
export function restoreDetail(detail: RoundDetail | undefined, base: number): RoundDetail | undefined {
  if (detail?.mode === 'scratch') {
    const { ticket } = detail;
    if (Array.isArray(ticket) && ticket.length === CELLS
      && ticket.every(value => SCRATCH_PRIZES.some(p => value === p.amount))
      && ticket.reduce((sum, n) => sum + n, 0) === base) return { mode: 'scratch', ticket };
  }
  if (detail?.mode === 'dice') {
    const { guess, first, second } = detail;
    const valid = typeof guess === 'number' ? EXACT_SUMS.includes(guess)
      : typeof guess === 'string' && Object.prototype.hasOwnProperty.call(DICE_REWARDS, guess);
    if (valid && [first, second].every(n => Number.isInteger(n) && n >= 1 && n <= 6)
      && hits(guess, first, second) && dicePrize(guess) === base) return { mode: 'dice', guess, first, second };
  }
}

function scratchAmount(draw: DrawIndex): number {
  let sample = draw(totalWeight);
  for (const { amount, weight } of SCRATCH_PRIZES) {
    if (sample < weight) return amount;
    sample -= weight;
  }
  throw new RangeError('Invalid scratch draw');
}

function rollDice(draw: DrawIndex) {
  return [draw(6) + 1, draw(6) + 1] as const;
}

/** Only an accepted transaction can expose any part of the result. */
export class FortuneRound {
  ticket: readonly number[] = [];
  first?: number;
  second?: number;
  guess?: Guess;
  dollars?: number;
  private busy = false;

  constructor(readonly mode: FortunePlay, private readonly draw: DrawIndex = randomIndex) {}

  /** The first stroke, reveal button or dice choice settles exactly once, even on a miss. */
  settle(accept: AcceptRound, guess?: Guess): boolean {
    if (this.busy || this.dollars !== undefined || (this.mode === 'dice') !== !!guess) return false;
    this.busy = true;
    try {
      if (guess) {
        const [first, second] = rollDice(this.draw);
        const gross = hits(guess, first, second) ? dicePrize(guess) : 0;
        if (!accept(gross, { mode: 'dice', guess, first, second })) return false;
        this.first = first;
        this.second = second;
        this.guess = guess;
        this.dollars = gross;
      } else {
        const ticket = Array.from({ length: CELLS }, () => scratchAmount(this.draw));
        const gross = ticket.reduce((sum, amount) => sum + amount, 0);
        if (!accept(gross, { mode: 'scratch', ticket })) return false;
        this.ticket = ticket;
        this.dollars = gross;
      }
      return true;
    } finally {
      this.busy = false;
    }
  }
}

// A small CPU-side mask tracks the same round brush as the foil. This avoids
// reading hundreds of thousands of pixels back from the GPU on every move.
export const FOIL_WIDTH = 640;
export const FOIL_HEIGHT = 160;
export const BRUSH_RADIUS = 42;
const CELL = 4;
const COLUMNS = FOIL_WIDTH / CELL;
const ROWS = FOIL_HEIGHT / CELL;

export interface Point { x: number; y: number }

export class ScratchMask {
  private readonly erased = new Uint8Array(COLUMNS * ROWS);
  private count = 0;

  stroke(from: Point, to: Point) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSquared = dx * dx + dy * dy;
    const start = (a: number, b: number) => Math.max(0, Math.floor((Math.min(a, b) - BRUSH_RADIUS) / CELL));
    const end = (a: number, b: number) => Math.ceil((Math.max(a, b) + BRUSH_RADIUS) / CELL);
    const left = start(from.x, to.x);
    const right = Math.min(COLUMNS, end(from.x, to.x));
    const bottom = Math.min(ROWS, end(from.y, to.y));
    for (let y = start(from.y, to.y); y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const i = y * COLUMNS + x;
        if (this.erased[i]) continue;
        // Distance from the sample cell's centre to the closest point on the stroke.
        const sx = (x + .5) * CELL - from.x;
        const sy = (y + .5) * CELL - from.y;
        const t = lengthSquared ? Math.max(0, Math.min(1, (sx * dx + sy * dy) / lengthSquared)) : 0;
        if ((sx - t * dx) ** 2 + (sy - t * dy) ** 2 <= BRUSH_RADIUS ** 2) {
          this.erased[i] = 1;
          this.count++;
        }
      }
    }
    return this.count >= this.erased.length * .45;
  }
}

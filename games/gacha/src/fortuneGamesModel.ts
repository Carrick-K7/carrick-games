export type FortunePlay = 'scratch' | 'dice';
export type Guess = 'low' | 'seven' | 'high';

export const DICE_REWARDS = { low: 66, seven: 165, high: 66 } as const;
// Of 36 equally likely pairs, 15 are low, 6 equal seven and 15 are high.
export const DICE_EXPECTED = 15 * DICE_REWARDS.low / 36;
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

function scratchAmount(random: () => number): number {
  let sample = Math.floor(random() * totalWeight);
  for (const { amount, weight } of SCRATCH_PRIZES) {
    if (sample < weight) return amount;
    sample -= weight;
  }
  return SCRATCH_PRIZES[SCRATCH_PRIZES.length - 1].amount;
}

function die(random: () => number) {
  return 1 + Math.min(5, Math.floor(random() * 6));
}

/** Only an accepted transaction can expose any part of the result. */
export class FortuneRound {
  ticket: readonly number[] = [];
  first?: number;
  second?: number;
  guess?: Guess;
  dollars?: number;
  private busy = false;

  constructor(readonly mode: FortunePlay, private readonly random: () => number) {}

  /** The first stroke, reveal button or dice choice settles exactly once, even on a miss. */
  settle(accept: (gross: number) => boolean, guess?: Guess): boolean {
    if (this.busy || this.dollars !== undefined || (this.mode === 'dice') !== !!guess) return false;
    this.busy = true;
    try {
      if (guess) {
        const first = die(this.random);
        const second = die(this.random);
        const sum = first + second;
        const answer = sum < 7 ? 'low' : sum > 7 ? 'high' : 'seven';
        const gross = guess === answer ? DICE_REWARDS[answer] : 0;
        if (!accept(gross)) return false;
        this.first = first;
        this.second = second;
        this.guess = guess;
        this.dollars = gross;
      } else {
        const ticket = Array.from({ length: CELLS }, () => scratchAmount(this.random));
        const gross = ticket.reduce((sum, amount) => sum + amount, 0);
        if (!accept(gross)) return false;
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

import { describe, expect, it, vi } from 'vitest';
import {
  DICE_EXPECTED, EXACT_SUMS, FortuneRound, SCRATCH_EXPECTED, SCRATCH_PRIZES, ScratchMask, type Guess,
} from '../src/fortuneGamesModel';
import { TICKETS } from '../src/fortuneLedger';

describe('scratch tickets', () => {
  it('charges once on the first stroke, without drawing or charging on entry', () => {
    const random = vi.fn().mockReturnValueOnce(120).mockReturnValueOnce(890).mockReturnValueOnce(999);
    const ticket = new FortuneRound('scratch', random);
    const accept = vi.fn(() => true);
    expect(ticket.ticket).toEqual([]);
    expect(ticket.dollars).toBeUndefined();
    expect(ticket.settle(accept, 'high')).toBe(false);
    expect(random).not.toHaveBeenCalled();
    expect(ticket.settle(accept)).toBe(true);
    expect(ticket.ticket).toEqual([0, 10, 500]);
    expect(ticket.settle(accept)).toBe(false);
    expect(ticket.dollars).toBe(510);
    expect(accept).toHaveBeenCalledExactlyOnceWith(510, { mode: 'scratch', ticket: [0, 10, 500] });
    expect(random.mock.calls).toEqual([[1000], [1000], [1000]]);
  });

  it('keeps the ticket and both dice hidden when the ledger declines payment', () => {
    const reject = () => false;
    const scratch = new FortuneRound('scratch', () => 999);
    expect(scratch.settle(reject)).toBe(false);
    expect(scratch.ticket).toEqual([]);
    expect(scratch.dollars).toBeUndefined();
    const dice = new FortuneRound('dice', () => 5);
    expect(dice.settle(reject, 'high')).toBe(false);
    expect(dice.first).toBeUndefined();
    expect(dice.second).toBeUndefined();
    expect(dice.dollars).toBeUndefined();
  });

  it('charges the ticket even with three zeros and blocks reentrant or later settlements', () => {
    const ticket = new FortuneRound('scratch', () => 0);
    const accept = vi.fn((): boolean => {
      expect(ticket.settle(accept)).toBe(false);
      return true;
    });
    expect(ticket.settle(accept)).toBe(true);
    expect(ticket.settle(accept)).toBe(false);
    expect(accept).toHaveBeenCalledExactlyOnceWith(0, { mode: 'scratch', ticket: [0, 0, 0] });
  });

  it('checks every one of the 1,000 draw slots, then the weighted totals of all 343 prize triples', () => {
    const histogram = new Map<number, number>();
    for (let i = 0; i < 1000; i++) {
      const round = new FortuneRound('scratch', () => i);
      round.settle(() => true);
      histogram.set(round.ticket[0], (histogram.get(round.ticket[0]) ?? 0) + 1);
    }
    expect([...histogram]).toEqual(SCRATCH_PRIZES.map(({ amount, weight }) => [amount, weight]));
    let cursor = 0;
    const samples = SCRATCH_PRIZES.map(({ amount, weight }) => {
      const random = cursor;
      cursor += weight;
      return { random, amount, weight };
    });
    let total = 0;
    for (const a of samples) for (const b of samples) for (const c of samples) {
      const values = [a.random, b.random, c.random];
      const ticket = new FortuneRound('scratch', () => values.shift()!);
      ticket.settle(() => true);
      expect(ticket.dollars).toBe(a.amount + b.amount + c.amount);
      total += ticket.dollars! * a.weight * b.weight * c.weight;
    }
    expect(total / (1000 ** 3)).toBe(SCRATCH_EXPECTED);
    expect(SCRATCH_EXPECTED).toBe(18.30);
    expect(SCRATCH_EXPECTED - TICKETS.scratch).toBeCloseTo(-1.70);
  });

  it('counts only newly exposed foil, including fast swipes and drags off the ticket', () => {
    const mask = new ScratchMask();
    const left = { x: 20, y: 80 };
    const right = { x: 620, y: 80 };
    expect(mask.stroke(left, left)).toBe(false);
    for (let i = 0; i < 20; i++) {
      expect(mask.stroke({ x: -100, y: 80 }, { x: 160, y: 80 })).toBe(false);
    }
    expect(mask.stroke(right, left)).toBe(true);
    const fresh = new ScratchMask();
    expect(fresh.stroke({ x: 0, y: -60 }, { x: 640, y: -60 })).toBe(false);
    expect(fresh.stroke({ x: 320, y: -20 }, { x: 320, y: 180 })).toBe(false);
    expect(fresh.stroke(left, right)).toBe(true);
  });
});

describe('all wagers on two fair dice', () => {
  it('reveals two dice after the choice, with one payment and the displayed payout for all 36 outcomes', () => {
    const choices: Guess[] = ['low', 'seven', 'high', 'odd', 'even', 'pair', ...EXACT_SUMS];
    const prizes = [990, 495, 330, 247, 198, 165, 198, 247, 330, 495, 990];
    for (const choice of choices) {
      let total = 0;
      for (let first = 1; first <= 6; first++) {
        for (let second = 1; second <= 6; second++) {
          const random = vi.fn().mockReturnValueOnce(first - 1).mockReturnValueOnce(second - 1);
          const dice = new FortuneRound('dice', random);
          const accept = vi.fn(() => true);
          expect(dice.first).toBeUndefined();
          expect(dice.second).toBeUndefined();
          expect(dice.settle(accept)).toBe(false);
          expect(random).not.toHaveBeenCalled();
          const sum = first + second;
          const hit = choice === 'low' && sum <= 6 || choice === 'high' && sum >= 8;
          const expected = hit ? 66
            : choice === 'seven' && sum === 7 || choice === 'pair' && first === second ? 165
            : choice === 'odd' && sum % 2 === 1 || choice === 'even' && sum % 2 === 0 ? 55
            : choice === sum ? prizes[sum - 2] : 0;
          expect(dice.settle(accept, choice)).toBe(true);
          expect(dice.first).toBe(first);
          expect(dice.second).toBe(second);
          expect(dice.settle(accept, 'seven')).toBe(false);
          expect(dice.dollars).toBe(expected);
          expect(accept).toHaveBeenCalledExactlyOnceWith(expected, { mode: 'dice', guess: choice, first, second });
          expect(random.mock.calls).toEqual([[6], [6]]);
          total += dice.dollars!;
        }
      }
      expect(total / 36).toBe(choice === 5 || choice === 9 ? 988 / 36 : DICE_EXPECTED);
      expect(DICE_EXPECTED).toBe(27.50);
      expect(DICE_EXPECTED - TICKETS.dice).toBe(-2.50);
    }
  });
});

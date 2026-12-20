import { afterEach, describe, expect, it, vi } from 'vitest';
import { FortuneRound } from '../src/fortuneGamesModel';
import { DrawUnavailable, randomIndex } from '../src/fortuneRandom';
import { rollGachaItem } from '../src/gachaData';

function source(...words: number[]) {
  const getRandomValues = vi.fn((word: Uint32Array) => {
    if (!words.length) throw new Error('No entropy');
    word[0] = words.shift()!;
    return word;
  });
  vi.stubGlobal('crypto', { getRandomValues });
  return getRandomValues;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('uniform prize slots', () => {
  it.each([10_000, 1_000, 6, 5, 4, 3, 2])('accepts only complete blocks of %i slots', size => {
    const end = Math.floor(2 ** 32 / size) * size;
    const tail = end < 2 ** 32 ? [end, 0xffffffff] : [];
    const read = source(end - 1, ...tail, size);
    expect(randomIndex(size)).toBe(size - 1);
    expect(randomIndex(size)).toBe(0);
    expect(read).toHaveBeenCalledTimes(2 + tail.length);
  });

  it('does not draw for an invalid range', () => {
    const read = source();
    for (const n of [0, -1, 1.5, Infinity, NaN, 2 ** 32 + 1]) {
      expect(() => randomIndex(n)).toThrow(RangeError);
    }
    expect(read).not.toHaveBeenCalled();
  });

  it('keeps all prize draws independent of visual and audio randomness', () => {
    const effects = vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('Effects only'); });
    const read = source(9999, 1, 494, 495, 999, 0xffffffff, 2, 5);
    expect(rollGachaItem().item.id).toBe('aurora');
    const scratch = new FortuneRound('scratch');
    expect(scratch.settle(() => true)).toBe(true);
    expect(scratch.ticket).toEqual([0, 5, 500]);
    const dice = new FortuneRound('dice');
    expect(dice.settle(() => true, 9)).toBe(true);
    expect(dice).toMatchObject({ first: 3, second: 6, dollars: 247 });
    expect(read).toHaveBeenCalledTimes(8);
    expect(effects).not.toHaveBeenCalled();
  });

  it('stops on missing, failing or persistently rejected input without a substitute prize', () => {
    const effects = vi.spyOn(Math, 'random');
    vi.stubGlobal('crypto', undefined);
    expect(() => rollGachaItem()).toThrow(DrawUnavailable);
    source(9_999);
    expect(() => rollGachaItem()).toThrow(DrawUnavailable);
    const read = source(...Array(20).fill(0xffffffff));
    expect(() => randomIndex(6)).toThrow(DrawUnavailable);
    expect(read).toHaveBeenCalledTimes(16);
    expect(effects).not.toHaveBeenCalled();
  });
});

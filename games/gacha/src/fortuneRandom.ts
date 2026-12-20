/** Only the number of equally likely slots enters a draw. */
export type DrawIndex = (size: number) => number;

const WORD_RANGE = 2 ** 32;

export class DrawUnavailable extends Error {
  messageFor(zh: boolean) {
    return zh ? '暂时不能开奖，未扣费' : 'Draw unavailable. No charge.';
  }
}

export function randomIndex(size: number): number {
  if (!Number.isInteger(size) || size < 1 || size > WORD_RANGE) throw new RangeError('Invalid draw size');

  // Discard the incomplete final block before taking a remainder. Each slot
  // then has exactly floor(2^32 / size) possible input words.
  const limit = WORD_RANGE - WORD_RANGE % size;
  const word = new Uint32Array(1);
  // A broken source must never hang the UI or substitute a default prize.
  for (let attempt = 0; attempt < 16; attempt++) {
    try {
      globalThis.crypto.getRandomValues(word);
    } catch {
      throw new DrawUnavailable();
    }
    if (word[0] < limit) return word[0] % size;
  }
  throw new DrawUnavailable();
}

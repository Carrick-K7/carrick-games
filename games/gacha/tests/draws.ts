import type { Page } from '@playwright/test';

// Supply raw words at the browser boundary, leaving decoration, audio and
// gameplay code untouched. An exhausted script simulates a source failure.
export async function scriptDraws(page: Page, words: number[]) {
  await page.addInitScript(values => {
    const native = crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto, 'getRandomValues', {
      configurable: true,
      value(buffer: ArrayBufferView) {
        if (!(buffer instanceof Uint32Array) || buffer.length !== 1) return native(buffer);
        const word = values.shift();
        if (word === undefined) throw new Error('Draw source unavailable');
        buffer[0] = word;
        return buffer;
      },
    });
  }, words);
}

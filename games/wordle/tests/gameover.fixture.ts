import { expect } from '@playwright/test';
import { frameLabels, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'wordle', timeout: 15_000, expectScore: true, tone: 'danger', score: 100,
  async suicide(page) {
    // Keep the synthetic same-frame burst; none of these guesses is a target.
    await page.evaluate(() => {
      for (const word of ['eagle', 'grace', 'leapt', 'adore', 'quill', 'brave']) {
        for (const key of [...word, 'Enter']) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        }
      }
    });
  },
  async afterRestart(page) {
    // The fresh first row must accept actual keyboard input after the canvas click.
    await page.keyboard.type('crane');
    const row = (await frameLabels(page)).filter(label => label.y === 41);
    expect(row.map(label => label.text).join('')).toBe('CRANE');
  },
};

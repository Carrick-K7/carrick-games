import { expect } from '@playwright/test';
import { nextResult, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'connectfour', timeout: 20_000, expectScore: true, tone: 'danger', score: 0,
  async suicide(page) {
    const box = await page.locator('#gameCanvas').boundingBox();
    if (!box) throw new Error('Missing Connect Four board');
    // Split our discs between the edges. The AI can play the centre four times.
    for (const [turn, column] of [0, 6, 0, 6].entries()) {
      await page.mouse.click(box.x + box.width * (40 + column * 60) / 440, box.y + box.height * 0.2);
      expect(await nextResult(page)).toBe(turn === 3 ? 'danger' : null);
    }
  },
};

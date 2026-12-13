import { expect } from '@playwright/test';
import { frameLabels, nextResult, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'sudoku', timeout: 15_000, expectScore: true, tone: 'danger', score: 0,
  async suicide(page) {
    await page.keyboard.press('1'); // Easy
    const labels = await frameLabels(page);
    const box = await page.locator('#gameCanvas').boundingBox();
    if (!box) throw new Error('Missing Sudoku board');
    // Read the painted clues, not the solution. Four distinct entries on an empty
    // cell guarantee three mistakes; avoid sending another key after the result.
    for (let i = 0; i < 81; i++) {
      const x = 48 + i % 9 * 48, y = 72 + Math.floor(i / 9) * 48;
      if (labels.some(label => label.x === x && label.y === y + 1)) continue;
      await page.mouse.click(box.x + box.width * x / 480, box.y + box.height * y / 560);
      await page.keyboard.press('Space'); // An in-play Space must not reset the puzzle.
      for (const key of ['1', '2', '3', '4']) {
        await page.keyboard.press(key);
        if (await nextResult(page)) return;
      }
      break;
    }
  },
  async afterRestart(page) {
    expect((await frameLabels(page)).map(label => label.text)).toContain('SUDOKU');
  },
};

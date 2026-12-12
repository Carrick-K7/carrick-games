import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'chess', timeout: 25_000,
  async exercise(page) {
    const box = await page.locator('#gameCanvas').boundingBox();
    if (!box) throw new Error('Missing chess board');
    // A click on the same square deselects. Drag each pawn and wait for the reply.
    for (const [col, row] of [[4, 4], [7, 5]]) {
      const x = 30 + col * 60;
      const at = (r: number) => box.y + (36 + 30 + r * 60) * box.height / 560;
      const clientX = box.x + box.width * x / 480;
      await page.mouse.click(clientX, at(6));
      await page.mouse.move(clientX, at(6));
      await page.mouse.down();
      await page.mouse.move(clientX, at(row));
      await page.mouse.up();
      await expect.poll(async () => {
        const labels = await frameLabels(page);
        return {
          moved: !labels.some(label => label.text === '♙' && label.x === x && label.y === 428),
          replied: labels.some(label => /^(White to move|白方回合)/.test(label.text)),
        };
      }).toEqual({ moved: true, replied: true });
    }
  },
};

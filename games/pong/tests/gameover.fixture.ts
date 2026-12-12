import { expect } from '@playwright/test';
import type { InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'pong', timeout: 20_000,
  async exercise(page) {
    const paddle = () => page.locator('#gameCanvas').evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!;
      return [40, 200, 360].map(y => Array.from(ctx.getImageData(26 * canvas.width / 600, y * canvas.height / 400, 1, 1).data).join(','));
    });
    const initial = await paddle();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.down('ArrowUp');
    try {
      // The paddle must leave the middle and enter the top, not just move either way.
      await expect.poll(async () => (await paddle()).map((pixel, i) => pixel !== initial[i])).toEqual([true, true, false]);
    } finally {
      await page.keyboard.up('ArrowUp');
    }
  },
};

import { expect } from '@playwright/test';
import { type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'pong', timeout: 20_000,
  async exercise(page) {
    const paddlePixel = () => page.locator('#gameCanvas').evaluate((canvas: HTMLCanvasElement) =>
      Array.from(canvas.getContext('2d')!.getImageData(26 * canvas.width / 600, canvas.height / 2, 1, 1).data));
    const initial = await paddlePixel();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.down('ArrowUp');
    try {
      await expect.poll(paddlePixel).not.toEqual(initial);
    } finally {
      await page.keyboard.up('ArrowUp');
    }
  },
};

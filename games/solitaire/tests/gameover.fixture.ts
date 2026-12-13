import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'solitaire', timeout: 20_000,
  async exercise(page) {
    const box = await page.locator('#gameCanvas').boundingBox();
    if (!box) throw new Error('Missing Solitaire board');
    const labels = async () => (await frameLabels(page)).map(label => label.text);
    expect(await labels()).toContain('24');
    await page.mouse.click(box.x + box.width * 442 / 480, box.y + box.height * 51 / 640);
    expect(await labels()).toContain('23');
    // Follow the draw with the original mix of tableau and empty-area clicks.
    for (let i = 0; i < 15; i++) {
      await page.mouse.click(box.x + box.width * (0.1 + i % 7 * 0.12), box.y + box.height * (0.15 + i % 3 * 0.2));
    }
  },
};

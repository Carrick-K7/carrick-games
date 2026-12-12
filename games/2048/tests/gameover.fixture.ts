import { expect, type Page } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

async function paintedTiles(page: Page) {
  return (await frameLabels(page)).filter(label => /^\d+$/.test(label.text)).map(label => Number(label.text));
}

export const inputProfile: InputProfile = {
  id: '2048', timeout: 20_000,
  async exercise(page) {
    const start = await paintedTiles(page);
    expect(start).toHaveLength(2);
    const directions = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
    for (let i = 0; i < 40; i++) await page.keyboard.press(directions[i % directions.length]);
    // Merges preserve total value; only accepted moves spawn more tiles.
    const total = (tiles: number[]) => tiles.reduce((sum, value) => sum + value, 0);
    expect(total(await paintedTiles(page))).toBeGreaterThan(total(start));
  },
};

import { expect, type Page } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

// Read the centres of the two human squares and all four front-row AI pieces.
async function squares(page: Page) {
  return page.locator('#gameCanvas').evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!;
    const centre = (col: number, row: number) => Array.from(ctx.getImageData(
      (40 + 60 * col) * canvas.width / 500, (40 + 60 * row) * canvas.height / 540, 1, 1,
    ).data);
    return { from: centre(2, 5), to: centre(3, 4), ai: [1, 3, 5, 7].map(col => centre(col, 2)) };
  });
}

export const inputProfile: InputProfile = {
  id: 'checkers', timeout: 20_000,
  async exercise(page) {
    const box = await page.locator('#gameCanvas').boundingBox();
    if (!box) throw new Error('Missing Checkers board');
    const before = await squares(page);
    // Retain the two former smoke sequences. Neither moves a piece: the first
    // selects an obstructed man, the second hits empty squares.
    for (const [x, y] of [[0.25, 0.75], [0.35, 0.65], [0.3, 0.75], [0.4, 0.65]]) {
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    }
    await frameLabels(page);
    expect(await squares(page)).toEqual(before);
    await page.mouse.click(box.x + box.width * 160 / 500, box.y + box.height * 340 / 540);
    await page.mouse.click(box.x + box.width * 220 / 500, box.y + box.height * 280 / 540);
    const labels = await frameLabels(page);
    expect(labels.map(label => label.text)).toContainEqual(expect.stringMatching(/^(Your Turn|你的回合)$/));
    const after = await squares(page);
    expect(after.from).not.toEqual(before.from);
    expect(after.to).not.toEqual(before.to);
    expect(after.ai).not.toEqual(before.ai);
  },
};

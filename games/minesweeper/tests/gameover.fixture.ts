import { nextResult, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'minesweeper', timeout: 15_000, expectScore: true,
  async suicide(page) {
    const box = await page.locator('#gameCanvas').boundingBox();
    if (!box) throw new Error('Missing Minesweeper board');
    // A full sweep must uncover a mine or all safe cells, whichever comes first.
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        await page.mouse.click(box.x + box.width * (20 + col * 36) / 328, box.y + box.height * (68 + row * 36) / 376);
        if (await nextResult(page)) return;
      }
    }
  },
};

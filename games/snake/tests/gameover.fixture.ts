import { nextResult, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'snake', timeout: 15_000, expectScore: true, tone: 'danger',
  async suicide(page) {
    // Reversals are ignored. The snake continues right into the wall.
    await page.keyboard.press('ArrowRight');
    await nextResult(page);
    await page.keyboard.press('ArrowLeft');
  },
};

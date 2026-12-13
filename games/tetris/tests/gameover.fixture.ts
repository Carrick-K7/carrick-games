import { nextResult, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'tetris', timeout: 20_000, expectScore: true, tone: 'danger',
  async suicide(page) {
    // All unrotated pieces overlap the middle columns. No full line can form.
    for (let drop = 0; drop < 20; drop++) {
      await page.keyboard.press('Space');
      if (await nextResult(page)) return; // Space on the result would restart.
    }
  },
};

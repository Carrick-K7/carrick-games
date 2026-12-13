import { expect } from '@playwright/test';
import { frameLabels, nextResult, type GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'stacker', timeout: 15_000, expectScore: true,
  async suicide(page) {
    // Every lock either ends the round or advances one of the sixteen rows.
    for (let row = 0; row < 16; row++) {
      await page.keyboard.press('Space');
      if (await nextResult(page)) return;
    }
  },
  async afterRestart(page) {
    expect((await frameLabels(page)).map(label => label.text)).toContainEqual(expect.stringMatching(/^(SCORE|得分) 0$/));
  },
};

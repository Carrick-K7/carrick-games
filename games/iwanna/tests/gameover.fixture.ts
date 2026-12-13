import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'iwanna', timeout: 15_000,
  async exercise(page) {
    // A death in the opening pit respawns the player; it is not a level clear.
    await page.keyboard.down('ArrowRight');
    try {
      await expect.poll(async () => (await frameLabels(page)).map(label => label.text))
        .toContainEqual(expect.stringMatching(/^(DEATH|死亡) [1-9]\d*$/));
    } finally {
      await page.keyboard.up('ArrowRight');
    }
    await expect(page.locator('#gameCanvas')).not.toHaveAttribute('data-game-result');
  },
};

import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'asteroids', timeout: 15_000,
  async exercise(page) {
    // Preserve the idle-play observation window; collisions depend on the random field.
    await page.waitForTimeout(6000);
    expect((await frameLabels(page)).map(label => label.text)).toContainEqual(expect.stringMatching(/^LVL [1-9]\d*$/));
  },
};

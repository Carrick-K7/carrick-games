import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'spaceshooter', timeout: 15_000,
  async exercise(page) {
    // Keep the idle-play window without assuming a particular collision time.
    await page.waitForTimeout(5000);
    expect((await frameLabels(page)).map(label => label.text)).toContainEqual(expect.stringMatching(/^(SCORE|得分)\s+\d+$/));
  },
};

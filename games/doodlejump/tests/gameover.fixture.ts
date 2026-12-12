import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'doodlejump', timeout: 15_000,
  async exercise(page) {
    // The idle player can land on another platform; falling is not guaranteed.
    await page.waitForTimeout(4000);
    expect((await frameLabels(page)).map(label => label.text)).toContainEqual(expect.stringMatching(/^(SCORE|得分) \d+$/));
  },
};

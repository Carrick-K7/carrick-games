import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'galaga', timeout: 15_000,
  async exercise(page) {
    // Keep the idle-play window without assuming that all lives are gone.
    await page.waitForTimeout(5000);
    expect((await frameLabels(page)).map(label => label.text)).toContainEqual(expect.stringMatching(/^WAVE:[1-9]\d*$/));
  },
};

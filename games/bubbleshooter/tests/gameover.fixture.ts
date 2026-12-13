import { expect } from '@playwright/test';
import { frameLabels, type InputProfile } from '../../../tests/support/gameover';

export const inputProfile: InputProfile = {
  id: 'bubbleshooter', timeout: 20_000,
  async exercise(page) {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await frameLabels(page)).map(label => label.text))
      .toContainEqual(expect.stringMatching(/^(ROW|下行) 4$/));
    // Continue the original rapid-input exercise, including presses during flight.
    for (let i = 1; i < 20; i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(200);
    }
  },
};

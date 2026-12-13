import { expect, type Page } from '@playwright/test';
import { frameLabels, nextResult, type GameProfile } from '../../../tests/support/gameover';

async function waitForTurn(page: Page) {
  await expect.poll(async () => (await frameLabels(page)).map(label => label.text))
    .toContainEqual(expect.stringMatching(/^(REPEAT FOR 10 \+ BONUS|重复顺序 10分加速奖励)$/));
}

export const gameoverProfile: GameProfile = {
  id: 'simon', timeout: 15_000, expectScore: true, tone: 'danger',
  async suicide(page) {
    await waitForTurn(page);
    await page.keyboard.press('1');
    if (await nextResult(page)) return;
    // A correct first choice is also the first cue of the next sequence.
    await waitForTurn(page);
    await page.keyboard.press('2');
  },
};

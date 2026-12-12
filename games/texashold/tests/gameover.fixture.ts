import { expect, type Page } from '@playwright/test';
import type { InputProfile } from '../../../tests/support/gameover';

const table = (page: Page) => page.evaluate(() => (window as any).__GAME_VIEWPORT_DEBUG__.info());

// The first hand is random. The fixed tournament end, single score and restart
// are exercised separately by the built-module presentation fixture.
export const inputProfile: InputProfile = {
  id: 'texashold', timeout: 25_000,
  async exercise(page) {
    const actions = page.locator('[data-texashold-actions]');
    await expect(actions.locator('[data-action="all-in"]')).toBeEnabled();
    await page.locator('#gameCanvas').focus();
    await page.keyboard.press('a');
    const armed = await table(page);
    expect(armed.allInConfirmation).toBe(true);
    expect(armed.chips[0]).toBe(200);
    await page.keyboard.press('Enter');
    const confirmed = await table(page);
    expect(confirmed.allInConfirmation).toBe(false);
    expect(confirmed.chips[0]).toBe(0);
    expect(confirmed.pot).toBeGreaterThanOrEqual(armed.pot + 200);

    // Wait only for actual settlement, bounded by the old observation window.
    await expect(actions.locator('[data-action="next"]')).toBeVisible({ timeout: 15_000 });
    const settled = await table(page);
    expect(settled.completedHands).toBe(1);
    expect(settled.stage).toBe('showdown');
    expect(settled.chips.reduce((sum: number, chips: number) => sum + chips, 0)).toBe(800);
    const terminal = settled.chips[0] === 0 || settled.chips[0] === 800;
    expect(settled.state).toBe(terminal ? 'gameOver' : 'betweenHands');
    expect(await page.locator('#gameCanvas').getAttribute('data-game-result'))
      .toBe(terminal ? (settled.chips[0] ? 'success' : 'danger') : null);
  },
};

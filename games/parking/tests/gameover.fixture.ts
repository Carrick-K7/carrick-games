import { expect } from '@playwright/test';
import type { GameProfile } from '../../../tests/support/gameover';

export const gameoverProfile: GameProfile = {
  id: 'parking', timeout: 15_000, expectScore: true, tone: 'danger', score: 0,
  async suicide(page) {
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toHaveAttribute('data-parking-state', 'playing');
    await page.keyboard.down('ArrowUp');
    try {
      await expect(canvas).toHaveAttribute('data-parking-state', 'crash');
    } finally {
      await page.keyboard.up('ArrowUp');
    }
  },
  async afterRestart(page) {
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-parking-state', 'playing');
  },
};

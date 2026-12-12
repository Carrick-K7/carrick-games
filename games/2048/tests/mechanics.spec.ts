import { test, expect } from '@playwright/test';
import { frameLabels } from '../../../tests/support/gameover';
import { gameModuleUrl } from '../../../tests/support/releases';

if (!process.env.GAME_ID || process.env.GAME_ID === '2048') {
  test('2048: the released module paints the winning merge and Space continues the same board', async ({ page }) => {
    // Give the exported class its own canvas rather than overwriting the live shell instance.
    await page.route('**/2048-board', route => route.fulfill({ contentType: 'text/html', body: '<canvas id="gameCanvas"></canvas>' }));
    await page.goto('/2048-board');
    const game = await page.evaluateHandle(async url => {
      const { Game2048 } = await import(url);
      const game = new Game2048();
      game.prepare();
      game.grid = Array.from({ length: 4 }, () => Array(4).fill(null));
      for (const col of [0, 1]) game.grid[0][col] = { value: 1024, row: 0, col, merged: false, isNew: false };
      game.start();
      return game;
    }, gameModuleUrl('2048'));
    try {
      const canvas = page.locator('#gameCanvas');
      await page.keyboard.press('ArrowLeft');
      await expect(canvas).toHaveAttribute('data-game-result', 'success');
      await page.keyboard.press('Space');
      await expect(canvas).not.toHaveAttribute('data-game-result');
      expect((await frameLabels(page)).map(label => label.text)).toContain('2048');
      expect(await game.evaluate(game => game.getShellSnapshot())).toEqual({ score: 2048 });
    } finally {
      await game.evaluate(game => game.destroy());
    }
  });
}

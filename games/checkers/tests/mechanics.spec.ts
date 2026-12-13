import { expect, test } from '@playwright/test';
import { frameLabels, nextResult } from '../../../tests/support/gameover';
import { gameModuleUrl } from '../../../tests/support/releases';

if (!process.env.GAME_ID || process.env.GAME_ID === 'checkers') {
  test('checkers: the released module binds multi-jump clicks and restarts from a win', async ({ page }) => {
    await page.route('**/checkers-board', route => route.fulfill({ contentType: 'text/html', body: '<canvas id="gameCanvas"></canvas>' }));
    await page.goto('/checkers-board');
    const game = await page.evaluateHandle(async url => {
      const { CheckersGame } = await import(url);
      const game = new CheckersGame();
      game.prepare();
      game.board = Array.from({ length: 8 }, () => Array(8).fill(0));
      game.board[1][5] = game.board[7][7] = 1;
      game.board[2][4] = game.board[4][2] = 2;
      game.start();
      return game;
    }, gameModuleUrl('checkers'));
    try {
      const canvas = page.locator('#gameCanvas');
      const click = (c: number, r: number) => canvas.click({ position: { x: 40 + c * 60, y: 40 + r * 60 } });
      await click(1, 5);
      await click(3, 3);
      expect(await nextResult(page)).toBeNull();
      await click(7, 7); // A different piece cannot interrupt the forced continuation.
      await click(5, 1);
      await expect(canvas).toHaveAttribute('data-game-result', 'success');
      await page.keyboard.press('Space');
      await expect(canvas).not.toHaveAttribute('data-game-result');
      expect((await frameLabels(page)).map(label => label.text)).toContain('Your Turn');
    } finally {
      await game.evaluate(game => game.destroy());
    }
  });
}

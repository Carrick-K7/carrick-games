import { expect, test } from '@playwright/test';

test('original simulation and live city controls are usable', async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/utopia/?qa=1');
  await page.waitForFunction(() => (window as any).game?.first, null, { timeout: 60000 });
  expect(await page.evaluate(() => (window as any).game.world.lots.length)).toBeGreaterThan(100);
  await expect(page.locator('#ui button:visible').first()).toBeEnabled();
  expect(errors).toEqual([]);
});

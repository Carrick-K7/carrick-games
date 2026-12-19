import { expect, test } from '@playwright/test';

test('enter a real AI round from the loadout lobby', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/fps/');
  await page.locator('#formats button').first().click();
  await page.locator('[data-do=play]').click();
  await expect(page.locator('#field')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#loading')).toBeHidden({ timeout: 45000 });
  await expect(page.locator('#view')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector<HTMLCanvasElement>('#view')!.width)).toBeGreaterThan(100);
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

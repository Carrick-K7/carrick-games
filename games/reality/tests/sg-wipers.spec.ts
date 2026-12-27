import { expect, test } from '@playwright/test';

test('Singapore wipers can be switched by keyboard or in the driving panel', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/reality/?city=sg&bus=179&ride=0&cpu=1&view=cab');
  await expect(page.locator('#door0')).toBeVisible({ timeout: 65000 });
  const mode = page.locator('#wiperMode');
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!).car.wipers);
  await page.keyboard.press('u');
  await expect.poll(state).toBe(1);
  await page.keyboard.press('g');
  await page.locator('#tabControl').click();
  await expect(mode).toHaveText('连续');
  await page.keyboard.press('u');
  await expect(mode).toHaveText('连续');
  await page.setViewportSize({ width: 390, height: 720 });
  await mode.click();
  await expect(mode).toHaveText('高速');
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).toBeHidden();
  await expect.poll(state).toBe(2);
  await page.keyboard.press('u');
  await expect.poll(state).toBe(3);
  await page.keyboard.press('u');
  await expect.poll(state).toBe(0);
  expect(errors).toEqual([]);
});

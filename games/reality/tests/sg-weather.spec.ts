import { expect, test } from '@playwright/test';

test('Singapore weather follows the save and leaves the service clock and controls alone', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto('/reality/?city=sg&bus=179&ride=0&stop=14&cpu=1&view=cab&time=night');
  const ready = () => expect(page.locator('#door0')).toBeVisible({ timeout: 65000 });
  const state = () => page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('carrick.reality.sg.1')!);
    return [save.rain, save.hour, save.b.no, save.viewMode];
  });
  const settings = async () => {
    await page.keyboard.press('g');
    await page.locator('#tabWorld').click();
  };
  const heavy = page.locator('[data-rain="heavy"]');
  const clear = page.locator('[data-rain="clear"]');
  await ready();
  await settings();
  await expect(clear).toHaveAttribute('aria-pressed', 'true');
  await heavy.click();
  await expect(heavy).toHaveAttribute('aria-pressed', 'true');
  await expect(heavy).toBeInViewport();
  await expect(page.locator('[data-hour="22"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect.poll(state).toEqual([.9, 22, '179', 1]);
  await page.reload();
  await ready();
  await settings();
  await expect(heavy).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-rain="light"]').click();
  await expect.poll(state).toEqual([.33, 22, '179', 1]);
  await clear.click();
  await expect.poll(state).toEqual([0, 22, '179', 1]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).toBeHidden();
  expect(errors).toEqual([]);
});

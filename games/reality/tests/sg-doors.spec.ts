import { expect, test } from '@playwright/test';

test('Singapore 900 individual doors retain the interlock and fit phone controls', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/reality/?city=sg&cpu=1&bus=900&ride=0&time=day');
  const door = (i: number) => page.locator('#door' + i);
  await expect(door(2)).toBeVisible({ timeout: 65000 });
  await expect(door(0)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('t');
  for (let i = 0; i < 3; i++) await expect(door(i)).toHaveAttribute('aria-pressed', 'false');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press(String(6 + i));
    for (let j = 0; j < 3; j++) await expect(door(j)).toHaveAttribute('aria-pressed', String(i === j));
    await door(i).click();
    await expect(door(i)).toHaveAttribute('aria-pressed', 'false');
  }
  await door(2).click();
  await expect(door(2)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.down('w');
  await expect(page.locator('#speed')).toHaveText('0');
  for (const [width, height] of [[320, 600], [390, 844], [510, 336], [552, 336], [640, 360], [1024, 650]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#speed')).toHaveText('0');
    await expect(door(0)).toBeInViewport({ ratio: 1 });
    const hits = await page.evaluate(() => {
      const rect = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      const a = rect('doorControls');
      return ['signals', 'counter', 'mini', 'actions', 'task', 'touch'].filter(id => {
        const b = rect(id);
        return b.height && a.left < b.right && a.top < b.bottom && a.bottom > b.top && a.right > b.left;
      });
    });
    expect(hits, 'door controls overlap at ' + width).toEqual([]);
  }
  await page.keyboard.up('w');
  await page.keyboard.press('g');
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));
  expect(state.car).toMatchObject({ open: true, doorMask: 4, v: 0 });
  expect(errors).toEqual([]);
});

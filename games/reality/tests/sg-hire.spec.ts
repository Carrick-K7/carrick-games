import { expect, test, type Page } from '@playwright/test';

const state = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

test('Singapore Prius holds the fare while boarding and alighting at the left kerb', async ({ page }) => {
  test.setTimeout(165000);
  const errors: string[] = [];
  page.on('pageerror', e => {
    errors.push(e.message);
    console.error(e.stack || e.message);
  });
  await page.goto('/reality/?city=sg&place=gb&time=day&view=cab&cpu=1');
  const task = page.locator('#task');
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#pickup')).toContainText('接客');
  await page.keyboard.press('t');
  await expect(task).toContainText('乘客上车中');
  expect((await state(page)).car).toMatchObject({ open: true, hired: true, meter: 4.4, stage: 'boarding' });
  expect((await state(page)).j.walkSeconds).toBeGreaterThan(0);
  expect((await state(page)).j.walk).toBeUndefined();
  await page.keyboard.down('w');
  await expect(page.locator('#speed')).toHaveText('0');
  await page.keyboard.press('f');
  await expect(page.locator('#toast')).toContainText('请等乘客上下车');
  await page.keyboard.up('w');
  await expect(task).toContainText('距目的地', { timeout: 25000 });
  await page.keyboard.press('g');
  const active = await state(page);
  expect(active.car).toMatchObject({ open: false, door: 0, ride: 1, v: 0, stage: 'occupied', hired: true });
  expect(active.car.meter).toBe(active.j.cash);
  // Restore the exact game-generated destination. The driving and distance
  // samples in check-sg-hire.mjs cover the route between these two checks.
  const atEnd = { ...active, car: { ...active.car, ...active.j.end, travel: active.j.total } };
  await page.addInitScript(snapshot => {
    localStorage.setItem('carrick.reality.sg.1', JSON.stringify(snapshot));
  }, atEnd);
  await page.goto('/reality/?city=sg&cpu=1');
  await expect(page.locator('#pickup')).toContainText('下客', { timeout: 65000 });
  await page.locator('#pickup').click();
  await expect(task).toContainText('乘客下车中');
  const alighting = await state(page);
  expect(alighting.car).toMatchObject({ hired: true, open: true, stage: 'alighting', v: 0 });
  expect(alighting.car.meter).toBe(alighting.j.cash);
  await expect(page.locator('#pickup')).toContainText('接客', { timeout: 25000 });
  await expect(task).toBeHidden();
  const empty = await state(page);
  expect(empty.car).toMatchObject({ hired: false, open: false, meter: 0, ride: 0, door: 0, stage: 'vacant' });
  expect(empty.j).toBeNull();
  expect(errors).toEqual([]);
});

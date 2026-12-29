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

test('Singapore platform handover opens the aligned door after an individual door choice', async ({ page }) => {
  test.setTimeout(170000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));
  for (const [route, dir, stop, id, entry] of [
    ['179', 0, 3, '22521', 0],
    ['157', 1, 0, '22009', 1],
    ['925A', 0, 0, '47009', 0],
  ] as const) {
    await page.goto('/reality/?city=sg&cpu=1&ride=0&bus=' + route + '&dir=' + dir + '&stop=' + stop);
    await expect(page.locator('#door0')).toBeVisible({ timeout: 65000 });
    expect((await state()).b.stopId).toBe(id);
    if ((await state()).car.open) await page.keyboard.press('t');
    // Force a full closure at Pioneer. The route has advanced, but the
    // bus is still at the same platform. Keep both immediate cases too.
    if (route === '179') {
      await expect.poll(async () => {
        const { car, b } = await state();
        return [car.v, car.door, b.index, b.served];
      }, { timeout: 18000 }).toEqual([0, 0, stop + 1, stop]);
    }
    await page.keyboard.press(String(6 + entry));
    await expect(page.locator('#door' + entry)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#door' + (1 - entry))).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('f');
    await expect.poll(async () => !!(await state()).foot).toBe(true);
    const saved = await state();
    expect(saved.car).toMatchObject({ v: 0, door: 1, doorMask: 3, open: true });
    expect(saved.car.doorPanels.slice(0, 2)).toEqual([1, 1]);
    expect(saved.b).toMatchObject({ no: route, dir, index: stop, stopId: id, auto: false });
    if (route === '179') expect(saved.b.served).toBe(stop);
    await page.goto('/reality/?city=sg&cpu=1');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
    await expect(page.locator('#drive')).toContainText('上车');
    expect((await state()).car.doorPanels).toEqual(saved.car.doorPanels);
    await page.keyboard.press('f');
    await expect(page.locator('#door0')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#door1')).toHaveAttribute('aria-pressed', 'true');
    expect((await state()).foot).toBeNull();
    expect((await state()).b).toMatchObject({ no: route, dir, stopId: id, auto: false });
    if (route === '179') {
      await page.keyboard.press('t');
      await expect.poll(async () => (await state()).b.index, { timeout: 18000 }).toBe(stop + 1);
    }
  }
  expect(errors).toEqual([]);
});

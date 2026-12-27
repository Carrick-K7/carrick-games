import { expect, test } from '@playwright/test';

for (const [search, expected] of [
  ['237 Jalan Kayu', 'Thasevi Food'],
  ['Marina Coastal Expressway', '道路'],
] as const) {
  test('SG map arrival retains the selected street and level · ' + search, async ({ page }) => {
    test.setTimeout(150000);
    await page.clock.setFixedTime(new Date('2026-12-28T00:00:00Z'));
    await page.goto('/reality/?city=sg&cpu=1&place=jurong&map=places');
    await page.waitForURL('**/singapore.html*');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 75000 });
    await page.locator('#search').fill(search);
    const row = page.locator('#rows .row').filter({ hasText: expected }).first();
    await expect(row).toContainText(search);
    if (expected === '道路') {
      await row.locator('button').last().click();
    } else {
      await expect(row).toContainText('店面外');
      await row.locator('button').first().click();
      await page.locator('#pin button').filter({ hasText: '前往' }).click();
    }
    await expect(page.locator('#panel')).toBeHidden();
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));
    const before = await read();
    if (expected === '道路') {
      expect(before.foot).toBeFalsy();
      expect(before.car.elev).toBeLessThan(-5);
    } else {
      expect(before.foot.name).toContain('Thasevi');
      expect(before.foot.y).toBeCloseTo(1.67, 1);
      expect(before.foot.scenic).toBe(false);
    }
    await page.reload();
    await expect(page.locator('#loader')).toBeHidden({ timeout: 75000 });
    const after = await read();
    const a = after.foot || after.car, b = before.foot || before.car;
    expect(a.x).toBeCloseTo(b.x, 1);
    expect(a.z).toBeCloseTo(b.z, 1);
    expect(a.y ?? a.elev).toBeCloseTo(b.y ?? b.elev, 1);
  });
}

test('SG map distinguishes a recessed walkway, a shared address and a pin only', async ({ page }) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-28T00:00:00Z'));
  await page.goto('/reality/?city=sg&cpu=1&place=jurong&map=places');
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 75000 });
  const search = page.locator('#search');
  const pin = page.locator('#pin');
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));
  const row = (title: string) => page.locator('#rows .row').filter({ hasText: title }).first();
  const before = await read();
  await search.fill('Dome Bakery');
  const marker = row('Dome Bakery');
  await expect(marker).toContainText('227 South Bridge Road');
  await expect(marker).toContainText('仅定位');
  await marker.getByRole('button', { name: '查看', exact: true }).click();
  await expect(pin).toContainText('暂无安全步行入口');
  await expect(pin.locator('button')).toHaveText(['收起']);
  await pin.locator('button').click();
  await expect(pin).toBeHidden();
  expect((await read())?.foot).toEqual(before?.foot);

  await search.fill('Shi Mei Hainanese');
  const podium = row('Shi Mei Hainanese');
  await expect(podium).toContainText('371 Bukit Batok Street 31');
  await expect(podium).toContainText('同址楼外');
  await search.fill('78 Tanjong Pagar Road');
  const arcade = row('Select Fashions');
  await expect(arcade).toContainText('沿街骑楼');
  await arcade.locator('button').first().click();
  await pin.getByRole('button', { name: '前往', exact: true }).click();
  await expect(page.locator('#panel')).toBeHidden();
  const { foot } = await read();
  expect(foot.name).toContain('Select Fashions');
  expect(foot.scenic).toBe(false);
  expect(foot.y).toBeCloseTo(1.67, 1);
  // Ground-floor shopfront on the same side of the named street.
  expect(foot.x).toBeGreaterThan(2648);
  expect(foot.x).toBeLessThan(2651);
  expect(foot.z).toBeGreaterThan(7899);
  expect(foot.z).toBeLessThan(7904);
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 75000 });
  const loaded = (await read()).foot;
  expect(loaded.x).toBeCloseTo(foot.x, 1);
  expect(loaded.z).toBeCloseTo(foot.z, 1);
  expect(loaded.h).toBeCloseTo(foot.h, 4);
  // Forward from this saved position follows the arcade. Pointing at
  // the shop window instead leaves less than 1.2 m before the wall.
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => (await read()).foot.z - foot.z, { timeout: 25000 }).toBeGreaterThan(1.8);
  } finally {
    await page.keyboard.up('w');
  }
});

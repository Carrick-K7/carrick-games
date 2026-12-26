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

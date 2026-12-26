import { expect, test, type Page } from '@playwright/test';

async function enter(page: Page, city = 'sg') {
  await page.goto('/reality/?city=' + city + '&cpu=1');
  await page.waitForURL(city === 'sg' ? '**/singapore.html*' : '**/bantian.html*');
  await expect(page.locator(city === 'sg' ? '#loader' : '#boot')).toBeHidden({ timeout: 65000 });
}

test('parking references keep simulated bays, old height signs and private sites distinct', async ({ page }) => {
  test.setTimeout(175000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [city, sites] of [
    ['sg', [['SIN', '2021'], ['WDL', 'Woodlands Square'], ['PGL', 'Punggol Central']]],
    ['sz', [['HUA', '未核实访客权限'], ['VAN', '免费时长'], ['CLD', '经营方']]],
  ] as const) {
    await enter(page, city);
    await page.keyboard.press('k');
    await expect(page.locator('#lotSummary')).toBeVisible();
    await page.locator('#lotSummary').click();
    for (const [id, label] of sites) {
      await page.locator('#lotList').selectOption(id);
      await expect(page.locator('#lotInfo')).toContainText(label);
      await expect(page.locator('#lotSummary')).toContainText('现实净高待核');
      expect(await page.locator('#lots').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.locator('#lotsClose').click();
    await expect(page.locator('#lots')).toBeHidden();
  }
});

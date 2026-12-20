import { expect, test, type Page } from '@playwright/test';

const friday = new Date('2026-12-18T02:13:00Z');
async function ready(page: Page, city: 'singapore' | 'bantian') {
  await page.waitForURL('**/' + city + '.html*');
  await expect(page).toHaveTitle('Carrick Reality');
  await expect(page.locator(city === 'singapore' ? '#loader' : '#boot')).toBeHidden({ timeout: 70000 });
  await expect(page.locator(city === 'singapore' ? '#mapBtn' : '#openAtlas')).toBeVisible();
}

test.describe('city selection and local clocks', () => {
  test.use({ hasTouch: true, viewport: { width: 920, height: 540 }, timezoneId: 'America/New_York' });
  test('choose both cities with arrows and touch, switch from both maps and settings', async ({ page }) => {
    test.setTimeout(300000);
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.clock.setFixedTime(friday);
    await page.goto('/reality/');
    for (const touch of [false, true]) {
      for (const city of ['bantian', 'singapore'] as const) {
        const sg = city === 'singapore';
        await expect(page).toHaveTitle('Carrick Reality');
        const pick = page.locator('.choice').nth(sg ? 1 : 0);
        if (touch) await pick.tap();
        else await page.keyboard.press(sg ? 'ArrowRight' : 'ArrowLeft');
        await expect(pick).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('h1')).toHaveText(sg ? '新加坡' : '深圳');
        if (touch) await page.locator('.start').tap();
        else await page.keyboard.press('Enter');
        await ready(page, city);
        await expect(page.locator(sg ? '#clock' : '#gameTime')).toHaveText('10:13');
        if (!touch) {
          await page.keyboard.press('m');
          await page.locator('#mapSwitch').click();
        } else {
          await page.locator(sg ? '#settings' : '#help').tap();
          await page.locator(sg ? '#tabGarage' : '#garageTab').tap();
          await expect(page.locator(sg ? '#showroom' : '#spinCar')).toBeVisible();
          await page.locator(sg ? '#tabKeys' : '#keysTab').tap();
          await expect(page.locator(sg ? '#keyPage' : '#bindings')).toContainText('地图');
          await page.locator(sg ? '#tabWorld' : '#timeTab').tap();
          await page.locator('[data-hour="6"]').tap();
          await expect(page.locator(sg ? '#localTime' : '#wallClock')).toHaveText('06:00');
          await page.locator(sg ? '[data-hour="-1"]' : '#realSwitch').tap();
          await expect(page.locator(sg ? '#localTime' : '#wallClock')).toHaveText('10:13');
          if (sg) await page.locator('#tabAbout').tap();
          await page.locator(sg ? '#home' : '#switchCity').tap();
        }
        await expect(page.locator('.choice')).toHaveCount(2);
        await expect(pick).toHaveAttribute('aria-pressed', 'true');
      }
    }
    expect(errors).toEqual([]);
  });

  test('choose a departure and restore Singapore time without restarting the service', async ({ page }) => {
    test.setTimeout(120000);
    await page.clock.setFixedTime(friday);
    await page.goto('/reality/?city=sg&cpu=1&map=bus');
    await ready(page, 'singapore');
    await page.locator('#search').fill('647');
    await page.locator('#rows .row em').filter({ hasText: /^647$/ }).first().click();
    await page.locator('.times [data-time="455"]').click();
    await expect(page.locator('.when')).toContainText('07:35');
    await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
    await expect(page.locator('#clock')).toHaveAttribute('title', /恢复时间同步/);
    await expect(page.locator('#clock')).toHaveText(/^07:3[45]$/);
    await page.locator('#clock').click();
    await expect(page.locator('#clock')).toHaveText('10:13');
    await expect(page.locator('#task strong')).toHaveText('647');
    await page.keyboard.press('g');
    await page.locator('#tabWorld').click();
    await expect(page.locator('[data-hour="-1"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('map marks the actual district and can highlight all parts of a planning subzone', async ({ page }) => {
    test.setTimeout(110000);
    await page.goto('/reality/?city=sg&cpu=1&map=places');
    await ready(page, 'singapore');
    await page.locator('#search').fill('The Hive');
    await page.locator('#rows .row button').first().click();
    await expect(page.locator('#pin small')).toHaveText('MURAI · WESTERN WATER CATCHMENT');
    await page.locator('#search').fill('WCSZ03');
    await page.locator('#rows .row .loc').filter({ hasText: '查看' }).click();
    await expect(page.locator('#pin')).toContainText('BAHAR');
    await expect(page.locator('#pin small')).toContainText('URA 2019');
    await expect(page.locator('#pin button')).toHaveText('收起');
    await page.locator('#pin button').click();
    await expect(page.locator('#pin')).toBeHidden();
  });
});

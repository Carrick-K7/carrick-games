import { expect, test } from '@playwright/test';

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

test('unnamed road name stays full and untruncated at 1280 and 390', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  // m288 @7500 m 是一段无名路（road-names 包里没有名字）。
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(7500));
  await page.waitForFunction(() => (document.querySelector('[data-bus="road"]')?.textContent ?? '').trim() === '无名路段', undefined, { timeout: 20_000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  // 0.7.0：路名进「情境一行」，390 也显示完整的「无名路段」四字，不截断、不省略。
  const phone = await page.evaluate(() => {
    const road = document.querySelector('[data-bus="road"]') as HTMLElement;
    const row = road.closest('.plate-context') as HTMLElement;
    return { visible: !row.hidden && getComputedStyle(row).display !== 'none', text: (road.textContent ?? '').trim(), truncated: road.scrollWidth > road.clientWidth + 1 };
  });
  expect(phone.text).toBe('无名路段');
  expect(phone.visible, 'phone must show the road fallback, not hide it').toBe(true);
  expect(phone.truncated, 'phone shows the full text without ellipsis').toBe(false);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(600);
  const desktop = await page.evaluate(() => {
    const road = document.querySelector('[data-bus="road"]') as HTMLElement;
    const row = road.closest('.plate-context') as HTMLElement;
    return { visible: !row.hidden && getComputedStyle(row).display !== 'none', text: (road.textContent ?? '').trim(), truncated: road.scrollWidth > road.clientWidth + 1 };
  });
  expect(desktop.visible, 'desktop must show the full fallback name').toBe(true);
  expect(desktop.text).toBe('无名路段');
  expect(desktop.truncated, 'desktop shows the full text without ellipsis').toBe(false);
});

test('a manual quality choice is remembered across reloads', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await page.selectOption('[data-bus-quality]', 'ultra');
  await page.waitForTimeout(600);
  const stored = await page.evaluate(() => ({
    value: localStorage.getItem('ds-bus-quality'),
    user: localStorage.getItem('ds-bus-quality-user'),
    select: (document.querySelector('[data-bus-quality]') as HTMLSelectElement).value,
  }));
  expect(stored.select).toBe('ultra');
  expect(stored.user, 'a manual choice is marked as user-selected').toBe('1');

  await page.reload();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForTimeout(1500);
  const afterReload = await page.evaluate(() => (document.querySelector('[data-bus-quality]') as HTMLSelectElement).value);
  expect(afterReload, 'the remembered choice survives a reload').toBe('ultra');
});

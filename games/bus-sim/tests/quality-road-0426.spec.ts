import { expect, test } from '@playwright/test';

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

async function drive(page: import('@playwright/test').Page) {
  const start = page.locator('[data-bus="line-start"]');
  if (await start.isVisible()) {
    await start.click();
    await page.waitForTimeout(450);
  }
}

test('road-name data keeps the unnamed fallback at 1280 and 390', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await drive(page);
  // m288 @7500 m 是一段无名路（road-names 包里没有名字）。
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(7500));
  await page.waitForFunction(() => (document.querySelector('[data-bus="road"]')?.textContent ?? '').trim() === '无名路段', undefined, { timeout: 20_000 });
  for (const [width, height, name] of [[390, 844, '390'], [1280, 800, '1280']] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const road = await page.evaluate(() => {
      const element = document.querySelector<HTMLElement>('[data-bus="road"]')!;
      return { text: (element.textContent ?? '').trim(), title: element.title, wayId: element.dataset.wayId ?? '' };
    });
    expect(road.text, `${name} unnamed fallback`).toBe('无名路段');
    expect(road.title, `${name} road title`).toContain('当前道路');
  }
});

test('a manual quality choice is remembered across reloads', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await page.locator('[data-bus="line-settings"]').click();
  await expect(page.locator('[data-bus="settings-page"]')).toBeVisible();
  await page.locator('[data-bus-quality-option="ultra"]').click();
  await page.waitForTimeout(500);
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

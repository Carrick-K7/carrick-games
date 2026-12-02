import { expect, test } from '@playwright/test';

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

test('unnamed road cell hides on phone instead of showing "无…"', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  // m288 @7500 m 是一段无名路（road-names 包里没有名字）。
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(7500));
  await page.waitForFunction(() => (document.querySelector('[data-bus="road"]')?.textContent ?? '').trim() === '无名路段', undefined, { timeout: 20_000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  const phone = await page.evaluate(() => {
    const cell = document.querySelector('[data-bus="road"]')!.closest('.hud-road') as HTMLElement;
    return { hidden: cell.hidden, display: getComputedStyle(cell).display, text: (document.querySelector('[data-bus="road"]')!.textContent ?? '').trim() };
  });
  expect(phone.text).toBe('无名路段');
  expect(phone.hidden || phone.display === 'none', 'phone unnamed road cell must hide, not truncate').toBe(true);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(600);
  const desktop = await page.evaluate(() => {
    const cell = document.querySelector('[data-bus="road"]')!.closest('.hud-road') as HTMLElement;
    const road = document.querySelector('[data-bus="road"]') as HTMLElement;
    return { hidden: cell.hidden, text: (road.textContent ?? '').trim(), truncated: road.scrollWidth > road.clientWidth + 1 };
  });
  expect(desktop.hidden, 'desktop must show the full fallback name').toBe(false);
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

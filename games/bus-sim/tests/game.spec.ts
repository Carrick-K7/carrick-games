import { expect, test } from '@playwright/test';
import { builtCatalog } from '../../../tests/support/releases';

test('Carrick Bus Sim release loads frozen packs and usable native controls', async ({ page }) => {
  test.setTimeout(90_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const errors: string[] = [], wrongPaths: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/bus') || path.includes('restapi.amap') || path.includes('geofabrik')) wrongPaths.push(request.url());
    if (path.includes('/packs/') && !path.startsWith(release.assetBase)) wrongPaths.push(request.url());
  });
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  await expect(page.locator('[data-bus="next"]')).toContainText('五园小学');
  await page.locator('[data-bus="toggle"]').click();
  await page.waitForFunction(() => document.querySelector('[data-bus="speed"]')?.textContent !== '0 km/h');
  await page.locator('[data-bus="toggle"]').click();
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('开始');
  for (const view of ['street', 'overview', 'follow']) {
    await page.locator(`[data-bus-view="${view}"]`).click();
    await expect(page.locator(`[data-bus-view="${view}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('[data-bus="reset"]').click();
  await expect(page.locator('[data-bus="current"]')).toContainText('1. 坂田旭景佳园总站');
  await expect(page.locator('[data-bus="distance"]')).toHaveText('0.000 km');
  await page.locator('#gameCanvas').focus();
  for (const [key, view] of [['2', 'street'], ['3', 'overview'], ['1', 'follow']] as const) {
    await page.keyboard.press(key);
    await expect(page.locator(`[data-bus-view="${view}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.press('Space');
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('暂停');
  await page.keyboard.press('Space');
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('开始');
  expect(errors).toEqual([]); expect(wrongPaths).toEqual([]);
});

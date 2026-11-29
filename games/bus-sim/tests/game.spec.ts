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
  await page.waitForFunction(() => document.querySelector('[data-bus="speed"]')?.textContent !== '0');
  await page.locator('[data-bus="toggle"]').click();
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('开始');
  for (const view of ['street', 'overview', 'follow']) {
    await page.locator(`[data-bus-view="${view}"]`).click();
    await expect(page.locator(`[data-bus-view="${view}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('[data-bus="reset"]').click();
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站');
  await expect(page.locator('[data-bus="speed"]')).toHaveText('0');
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

test('Carrick Bus Sim keeps a drawn carriageway along the whole route', async ({ page }) => {
  test.setTimeout(120_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  const surfaces = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { surfaceAudit: () => unknown } }).__CARRICK_BUS_SIM_AUDIT__?.surfaceAudit());
  expect(surfaces).toBeTruthy();
  const audit = surfaces as { groundBackground: boolean; ground: { depthTest: boolean; depthWrite: boolean } };
  // Structural guarantee: the ground is a depth-inert background layer, not a 38 km plane
  // competing with the carriageway 10 cm above it.
  expect(audit.groundBackground).toBe(true);
  expect(audit.ground.depthTest).toBe(false);
  expect(audit.ground.depthWrite).toBe(false);
  // Every 50 m on the real follow camera: carriageway mesh exists and the depth-tested
  // render shows road/paint, never ground/background. 0.3.0 failed 263 of 317 samples.
  const coverage = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { roadCoverageAudit: (o: unknown) => Promise<unknown> } }).__CARRICK_BUS_SIM_AUDIT__!.roadCoverageAudit({ spacing: 50 }));
  const result = coverage as { checked: number; total: number; failures: unknown[]; runs: unknown[]; occluded: unknown[] };
  expect(result.checked).toBeGreaterThanOrEqual(Math.floor(result.total / 50));
  expect(result.failures).toEqual([]);
  expect(result.runs).toEqual([]);
});

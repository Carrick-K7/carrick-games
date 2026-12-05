import { expect, test } from '@playwright/test';

/**
 * W99 batch ② acceptance: the driving layer is usable while moving.
 * - the operation bar switches auto/manual in motion (the 0.8.1 defect);
 * - the front door opens separately from the middle leaf;
 * - Q lights the left turn arrow; Esc → settings → 返回开始界面 → M198 → 发车;
 * - the shell's three white capsules leave the driving view and return in menus;
 * - H hides the HUD but the pause notification remains.
 */
interface AuditApi {
  getState(): { dwelling: boolean; mode: 'auto' | 'manual'; distance: number; remainingStops: number; doors: { front: number; middle: number; frontTarget: number; middleTarget: number; interlock: boolean; state: string }; turnSignal: 'none' | 'left' | 'right'; nextStop?: { routeDistance: number } | null };
  setDistance(distance: number): unknown;
  setMode(mode: 'auto' | 'manual'): unknown;
  setRunning(running: boolean): unknown;
  setManualInput(input: { throttle?: boolean; brake?: boolean }): unknown;
  lineId(): string;
}
declare global { interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi } }

test('W99 driving-layer interaction at 1280', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 45_000 });
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('[data-im="hud"]')).toBeVisible({ timeout: 15_000 });

  // 0.8.8 draws the frozen route, not the old schematic curve; 0.8.9 aligns the label.
  await expect(page.locator('.im-map-kind')).toHaveText('实际线路');

  // 0.8.1 defect: auto/manual could only be chosen before departure. Switch in motion.
  await page.locator('[data-ops="mode"]').click();
  await expect(page.locator('[data-im="ops-mode"]')).toHaveText('手动');
  await expect(page.locator('[data-bus="dock"]')).toContainText('已切换为手动');
  expect(await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().mode)).toBe('manual');

  // Creep into the first stop in manual mode, then open only the front leaf.
  const target = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().nextStop!.routeDistance - 1);
  await page.evaluate(distance => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    // The prior auto-drive may be past 五园小学; reset to the start of the route, then
    // creep into the first stop so the door station is the one the prompt names.
    api.setDistance(0);
    api.setDistance(distance);
    api.setMode('manual');
    api.setManualInput({ throttle: true });
    api.setRunning(true);
  }, target);
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().dwelling), { timeout: 30_000 }).toBe(true);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setManualInput({ throttle: false }));
  await page.waitForTimeout(1200);
  await page.locator('[data-ops="front"]').click();
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().doors.frontTarget), { timeout: 10_000 }).toBe(1);
  await expect(page.locator('[data-im="ops-front"]')).toContainText('前门 开');
  expect(await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().doors.middleTarget)).toBe(0);

  // Q lights the steady left arrow; no flashing class.
  await page.keyboard.press('q');
  await expect(page.locator('[data-im="ops-turn"]')).toHaveText('转向 左');
  await expect(page.locator('[data-im="turn-left"]')).toHaveClass(/is-on/);
  expect(await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().turnSignal)).toBe('left');

  // The three shell capsules are out of the driving view; they return in the pause.
  await expect(page.locator('.site-brand')).toHaveCSS('visibility', 'hidden');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible();
  await expect(page.locator('.site-brand')).toHaveCSS('visibility', 'visible');
  await page.locator('[data-bus="settings-open"]').click();
  await expect(page.locator('[data-bus="settings-page"]')).toBeVisible();
  await expect(page.locator('.settings-heading')).toHaveText(['画面', '声音', '操作', '游戏']);
  await page.locator('[data-bus="settings-back"]').click();
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible();

  // 返回开始界面 is the only line switch; depart on M198.
  await page.locator('[data-bus="lines-open"]').click();
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible();
  await page.locator('[data-bus-line-row="m198"]').click();
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('[data-bus="current"]')).toContainText('平湖任屋村总站', { timeout: 90_000 });
  expect(await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.lineId())).toBe('m198');
  await expect(page.locator('[data-im="hud"]')).toBeVisible();

  // H hides the three items and the operation layers; the pause notification stays.
  await page.keyboard.press('h');
  await expect(page.locator('[data-im="hud"]')).toBeHidden();
  await expect(page.locator('[data-bus="dock"]')).toContainText('HUD 已隐藏');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible();
  await expect(page.locator('[data-im="hud"]')).toBeHidden();
  await expect(page.locator('[data-bus="dock"]')).toContainText('已暂停');
  expect(errors).toEqual([]);
});

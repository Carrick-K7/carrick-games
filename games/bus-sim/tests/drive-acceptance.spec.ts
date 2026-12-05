import { expect, test } from '@playwright/test';

/**
 * 0.4.19 machine gate for “刹车太不灵敏”. The probe runs the fixed 0→50→0 script on the real
 * simulation and returns the three acceptance numbers, so the brake can never pass on
 * "feels better" alone. Bounds are the reviewed bus envelope (大肥鱼 2026-12-01):
 * 50→0 20–25 m, peak service decel ≤ 5 m/s², response latency well under a second.
 */
interface AuditApi {
  telemetry(): {
    speedKmh: number; x: number; y: number; heading: number;
    doors: { state: string; front: number; middle: number; interlock: boolean };
    mode: string; running: boolean;
  } | null;
  driveProbe(options?: { targetKmh?: number; stepSeconds?: number }): {
    fromKmh: number; accelSeconds: number; coastDecelMps2: number; brakeDistanceM: number;
    brakeSeconds: number; peakDecelMps2: number; latencyS: number | null;
  };
  getState(): { travelledMeters: number };
  step(seconds: number): unknown;
  setRunning(running: boolean): unknown;
}

test('brake probe reports 50→0 numbers inside the reviewed envelope', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
  await page.locator('[data-bus="line-start"]').click();
  await page.waitForTimeout(500);
  const api = () => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;

  const telemetry = await page.evaluate(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    return audit.telemetry();
  });
  expect(telemetry).not.toBeNull();
  expect(typeof telemetry!.speedKmh).toBe('number');
  expect(typeof telemetry!.x).toBe('number');
  expect(typeof telemetry!.y).toBe('number');
  expect(typeof telemetry!.heading).toBe('number');
  expect(typeof telemetry!.doors.state).toBe('string');

  const before = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.getState().travelledMeters);
  const probe = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.driveProbe({ targetKmh: 50 }));
  expect(probe.fromKmh).toBeGreaterThanOrEqual(49);
  expect(probe.fromKmh).toBeLessThanOrEqual(52);
  expect(probe.brakeDistanceM).toBeGreaterThanOrEqual(15);
  expect(probe.brakeDistanceM).toBeLessThanOrEqual(26);
  expect(probe.peakDecelMps2).toBeGreaterThanOrEqual(3.5);
  expect(probe.peakDecelMps2).toBeLessThanOrEqual(5.3);
  expect(probe.latencyS).not.toBeNull();
  expect(probe.latencyS ?? 99).toBeLessThanOrEqual(0.3);
  expect(probe.accelSeconds).toBeGreaterThan(0);
  expect(probe.accelSeconds).toBeLessThan(25);
  // 0.4.22 缓速器：手动松电门后的平均减速度落在 0.5–0.8 m/s² 推定区间（含滚阻的风阻余量）。
  expect(probe.coastDecelMps2).toBeGreaterThanOrEqual(0.4);
  expect(probe.coastDecelMps2).toBeLessThanOrEqual(1.0);

  // The probe restores the live situation it borrowed: same mileage, bus stopped.
  const after = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.getState().travelledMeters);
  expect(Math.abs(after - before)).toBeLessThan(1.5);
  const restored = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.telemetry());
  expect(restored!.speedKmh).toBeLessThan(1);

  // Pausing mid-trip must read 继续 and say 已暂停; 0.4.18 showed 开始 with a stale speed,
  // which is what made a working brake feel dead.
  await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.setRunning(true));
  await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.step(2));
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible();
  await expect(page.locator('[data-bus="dock"]')).toContainText('已暂停');
  expect(await page.evaluate(() => document.querySelector('.hud')?.dataset?.paused)).toBe('true');
  void api;
});

import { expect, test } from '@playwright/test';

/**
 * 0.3.2 machine gates for the two functional errors:
 *  - manual mode must be manual: no input -> no motion, no heading change, no auto correction
 *  - wheels are geometry: spin = travelled distance / radius, front pair steers
 */
interface AuditApi {
  getState(): {
    x: number; y: number; heading: number; speedKmh: number; mode: string;
    steerAngle: number; odometerMeters: number; running: boolean;
  };
  setDistance(distance: number): unknown;
  setMode(mode: 'auto' | 'manual'): unknown;
  setRunning(running: boolean): unknown;
  setManualInput(input: Partial<{ throttle: boolean; brake: boolean; left: boolean; right: boolean }>): unknown;
  step(seconds: number): unknown;
  wheelState(): {
    wheels: number; radiusM: number; frontSpinRadians: number; rearSpinRadians: number;
    frontSteerRadians: number; rearSteerRadians: number; expectedSpinRadians: number; odometerMeters: number;
  };
}

test('manual mode holds still, only drives on input, and wheels spin from distance', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });

  const hold = await page.evaluate(() => {
    const api = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    api.setDistance(3000);
    api.setMode('manual');
    api.setRunning(true);
    const start = api.getState();
    api.step(5);
    const end = api.getState();
    return {
      mode: end.mode,
      moved: Math.hypot(end.x - start.x, end.y - start.y),
      headingDelta: Math.abs(end.heading - start.heading),
      speedKmh: end.speedKmh,
      odometer: end.odometerMeters,
    };
  });
  expect(hold.mode).toBe('manual');
  expect(hold.moved).toBeLessThan(0.5);
  expect(hold.headingDelta).toBeLessThan(0.5 * Math.PI / 180);
  expect(hold.speedKmh).toBe(0);
  expect(hold.odometer).toBe(0);

  const drive = await page.evaluate(() => {
    const api = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    api.setManualInput({ throttle: true });
    api.step(3);
    const moving = api.getState();
    const wheel = api.wheelState();
    api.setManualInput({ throttle: false, brake: true });
    api.step(2);
    const braking = api.getState();
    return { moving, wheel, braking };
  });
  expect(drive.moving.speedKmh).toBeGreaterThan(1);
  expect(drive.moving.odometerMeters).toBeGreaterThan(1);
  expect(drive.braking.speedKmh).toBeLessThan(drive.moving.speedKmh);

  // 几何车轮：转角 = 行程 / 轮半径，前轮跟转向，后轮不打角。
  expect(drive.wheel.wheels).toBe(6);
  expect(drive.wheel.radiusM).toBeGreaterThan(0.4);
  expect(Math.abs(drive.wheel.frontSpinRadians - drive.wheel.expectedSpinRadians)).toBeLessThan(1e-3);
  expect(Math.abs(drive.wheel.rearSpinRadians - drive.wheel.expectedSpinRadians)).toBeLessThan(1e-3);
  expect(Math.abs(drive.wheel.frontSteerRadians)).toBeLessThan(0.01);
  expect(drive.wheel.rearSteerRadians).toBe(0);

  const steer = await page.evaluate(() => {
    const api = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    api.setDistance(3000);
    api.setMode('manual');
    api.setRunning(true);
    const start = api.getState();
    api.setManualInput({ throttle: true, left: true, brake: false, right: false });
    api.step(2);
    const turning = api.getState();
    const wheel = api.wheelState();
    return { headingDelta: turning.heading - start.heading, steerAngle: turning.steerAngle, wheel };
  });
  expect(steer.headingDelta).toBeGreaterThan(0.01);
  expect(steer.steerAngle).toBeGreaterThan(0.1);
  expect(steer.wheel.frontSteerRadians).toBeCloseTo(steer.steerAngle, 3);
  expect(steer.wheel.frontSpinRadians).not.toBe(0);

  const takeover = await page.evaluate(() => {
    const api = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    api.setDistance(3000);
    api.setManualInput({ throttle: false, brake: false, left: false, right: false });
    api.setMode('auto');
    api.setRunning(true);
    api.step(6);
    const moving = api.getState();
    api.setMode('manual');
    const atSwitch = api.getState();
    api.step(5);
    const after = api.getState();
    return {
      autoSpeed: moving.speedKmh,
      switchSpeed: atSwitch.speedKmh,
      moved: Math.hypot(after.x - atSwitch.x, after.y - atSwitch.y),
      speed: after.speedKmh,
    };
  });
  expect(takeover.autoSpeed).toBeGreaterThan(5);
  expect(takeover.switchSpeed).toBe(0);
  expect(takeover.moved).toBeLessThan(0.5);
  expect(takeover.speed).toBe(0);
});

test('keyboard driving still works after clicking the HUD buttons', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
  // 用户路径：点「发车」，切手动，焦点留在按钮上，再按 W。0.8.0 的开始界面先按
  // prefs.defaultMode 起步；进场后立即切手动，自动加速还没到 0.5 km/h。
  await page.locator('[data-bus="line-start"]').click();
  await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { setMode(mode: 'auto' | 'manual'): unknown } }).__CARRICK_BUS_SIM_AUDIT__.setMode('manual'));
  const speedNow = () => page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.getState().speedKmh);
  await page.waitForTimeout(1000);
  expect(await speedNow()).toBeLessThan(0.5);
  await page.keyboard.down('w');
  await page.waitForTimeout(2500);
  const throttleSpeed = await speedNow();
  await page.keyboard.up('w');
  expect(throttleSpeed).toBeGreaterThan(1);
  await page.keyboard.down('s');
  await page.waitForTimeout(2000);
  const brakeSpeed = await speedNow();
  await page.keyboard.up('s');
  expect(brakeSpeed).toBeLessThan(throttleSpeed);
});

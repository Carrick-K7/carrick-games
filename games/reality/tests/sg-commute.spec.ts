import { expect, test, type Page } from '@playwright/test';

const snapshot = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

test('parked Jazz survives boarding a visible 179, reloading and alighting at the actual kerb', async ({ page }) => {
  test.setTimeout(160000);
  await page.setViewportSize({ width: 920, height: 580 });
  await page.addInitScript(() => {
    const key = 'carrick.reality.sg.1';
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      car: { spec: 'jazz', x: -15290.735, z: 970.115, h: 3.028512, pitch: 0, elev: 0.073,
        travel: 37.19, parked: 'NTU-02', v: 0, door: 0, open: false, steer: 0 },
      foot: { x: -15172.3634, z: 978.0072, h: -0.506, y: 1.82, base: 0, ok: true },
      hour: -1, virtualTime: 1798444972129, roadRev: 29, sound: false,
    }));
  });
  await page.goto('/reality/?city=sg&cpu=1');
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#parkHint')).toContainText('NTU-02');
  await expect(page.locator('#drive')).toContainText('搭乘 179', { timeout: 25000 });
  await page.keyboard.press('f');
  const passenger = await snapshot(page);
  expect(passenger.b.live).toBe(true);
  expect(passenger.b.stopId).toBe('27251');
  expect(passenger.car.runKey).toBe('179/0/1798443360000');
  expect(passenger.b.parkedCar.parked).toBe('NTU-02');
  expect(passenger.virtualTime).toBeGreaterThanOrEqual(1798444972129);
  expect(passenger.virtualTime).toBeLessThan(1798444984129);
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#task')).toContainText('179');
  await expect(page.locator('#task')).toContainText('继续搭乘');
  const held = await snapshot(page);
  expect(held.b).toMatchObject({ live: true, paused: true, auto: true, stopId: '27251' });
  expect(held.car).toMatchObject({ open: true, v: 0, runKey: passenger.car.runKey });
  expect(held.b.parkedCar.parked).toBe('NTU-02');
  await page.locator('#drive').click();
  await expect(page.locator('#parkHint')).toContainText('NTU-02');
  const returned = await snapshot(page);
  expect(returned.car.spec).toBe('jazz');
  expect(returned.car.travel).toBe(37.19);
  expect(returned.car.parked).toBe('NTU-02');
  expect(returned.foot.x).toBeCloseTo(-15173.969, 2);
  expect(returned.foot.z).toBeCloseTo(979.731, 2);
  expect(returned.b).toBeNull();
});

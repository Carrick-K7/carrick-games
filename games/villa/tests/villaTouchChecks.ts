import { writeFile } from 'node:fs/promises';
import { expect, test, type CDPSession, type Page } from '@playwright/test';

export const touchTitle = 'villa coarse-pointer map and real multi-touch use usable targets and independent fingers';

async function profile(page: Page) {
  return page.evaluate(() => ({
    width: innerWidth, height: innerHeight, deviceScaleFactor: devicePixelRatio, maxTouchPoints: navigator.maxTouchPoints,
    screenWidth: screen.width, screenHeight: screen.height, coarse: matchMedia('(pointer: coarse)').matches,
    prepared: document.getElementById('gameCanvas')!.dataset.gamePrepareCount,
  }));
}

// Only the Chromium phone visit can use CDP for independent fingers.
// Exercise the original 390 × 844, DPR 1 layout, then restore the high-DPI
// shell before the native portal tap. All three stages share one real world.
export async function checkTouch(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const original = await profile(page);
  expect(original).toMatchObject({width: 390, height: 664, deviceScaleFactor: 3, coarse: true});
  expect(original.maxTouchPoints).toBeGreaterThan(0);
  expect(original.prepared).toBeTruthy();
  const shape = { width: 390, height: 844, screenWidth: 390, screenHeight: 844, deviceScaleFactor: 1 };
  const setTouch = () => cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: original.maxTouchPoints });
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...shape, mobile: true });
    await setTouch();
    await expect.poll(() => profile(page)).toEqual({ ...original, ...shape });
    await checkMapAndMovement(page, cdp);
    expect(await profile(page)).toEqual({ ...original, ...shape });
  } finally {
    const { width, height, screenWidth, screenHeight, deviceScaleFactor } = original;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, screenWidth, screenHeight, deviceScaleFactor, mobile: true });
    await setTouch();
    // The fixture closes this session with the page. Detaching while the shell
    // is alive resets Chromium's emulation (including pointer and DPR).
  }
  await expect.poll(() => profile(page)).toEqual(original);
}

async function checkMapAndMovement(page: Page, cdp: CDPSession) {
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toHaveAttribute('data-villa-renderer', 'webgl');
  await expect(canvas).toHaveAttribute('data-game-running', 'true');
  const geometry = await canvas.evaluate((c: HTMLCanvasElement) => {
    const r = c.getBoundingClientRect();
    const w = Number(c.dataset.logicalWidth), h = Number(c.dataset.logicalHeight);
    const p = { x: 12, y: 68, w: w - 24, h: h - 80 };
    // Four tabs now: floor 0/1/2 plus the South estate tab (id -1). The
    // compact row uses (panel - 64) / 4 with 8px insets, matching villa.ts.
    const tabW = (p.w - 64) / 4 - 4;
    const client = (x: number, y: number) => ({ x: r.x + x * r.width / w, y: r.y + y * r.height / h });
    const map = (JSON.parse(c.dataset.villaUtilities || '[]') as Array<{ id: string; x: number; y: number; w: number; h: number }>)
      .find(button => button.id === 'map');
    if (!map) throw new Error('Villa location/map target is unavailable');
    return {
      // The location badge is the game's direct map target.
      width: r.width, height: r.height,
      map: client(map.x + map.w / 2, map.y + map.h / 2),
      thirdFloor: client(p.x + 8 + 2 * (tabW + 4) + tabW / 2, p.y + 28),
      estate: client(p.x + 8 + 3 * (tabW + 4) + tabW / 2, p.y + 28),
      close: client(p.x + p.w - 28, p.y + 28),
      tabHeight: 44 * r.height / h,
      closeWidth: 44 * r.width / w,
      left: client(w * .22, h * .70), right: client(w * .68, h * .70),
    };
  });
  expect(geometry).toMatchObject({ width: 390, height: 844 });
  expect(geometry.tabHeight).toBeGreaterThanOrEqual(44);
  expect(geometry.closeWidth).toBeGreaterThanOrEqual(44);
  const beforeMap = await canvas.getAttribute('data-villa-position');
  await page.touchscreen.tap(geometry.map.x, geometry.map.y);
  await expect(canvas).toHaveAttribute('data-villa-map', 'true');
  await page.touchscreen.tap(geometry.thirdFloor.x, geometry.thirdFloor.y);
  await expect(canvas).toHaveAttribute('data-villa-map-floor', '3');
  // The new South estate tab is a real, hittable target in the same compact row.
  await page.touchscreen.tap(geometry.estate.x, geometry.estate.y);
  await expect(canvas).toHaveAttribute('data-villa-map-floor', '0');
  expect(await canvas.getAttribute('data-villa-position')).toBe(beforeMap);
  // Input publishes the selected tab before the next paint. Check the fill
  // above the labels against another idle tab, independent of language/theme.
  await page.waitForFunction(({ thirdFloor, estate }) => {
    const c = document.querySelector<HTMLCanvasElement>('#gameCanvas')!;
    const r = c.getBoundingClientRect();
    const row = c.getContext('2d')!.getImageData(0, (estate.y - 14 - r.y) * c.height / r.height, c.width, 1).data;
    const red = (x: number) => row[4 * Math.floor((x - r.x) * c.width / r.width)];
    const idle = red(2 * thirdFloor.x - estate.x);
    return red(thirdFloor.x) === idle && Math.abs(red(estate.x) - idle) > 40;
  }, { thirdFloor: geometry.thirdFloor, estate: geometry.estate }, { timeout: 5_000 });
  // The locator screenshot uses Playwright's initial DPR, which would switch
  // the page back to DPR 3 before the two-finger phase. Capture the current
  // Chromium surface directly and verify its actual pixel dimensions.
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const png = Buffer.from(data, 'base64');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([390, 844]);
  await writeFile(test.info().outputPath('villa-mobile-map.png'), png);
  await page.touchscreen.tap(geometry.close.x, geometry.close.y);
  await expect(canvas).toHaveAttribute('data-villa-map', 'false');
  await page.locator('#helpBtn').tap();
  await page.locator('#currentGameActions [data-action-id="villa-home"]').tap();
  await expect(canvas).toHaveAttribute('data-villa-position', '{"x":0,"y":0,"z":11.5}');

  const left = { ...geometry.left, id: 1 }, right = { ...geometry.right, id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left, right] });
  const moving = { ...left, y: left.y - 28 }, looking = { ...right, x: right.x + 25 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [moving, looking] });
  // Responsive logical units are CSS pixels: 25px × .0036 rad/px.
  await expect.poll(async () => JSON.parse((await canvas.getAttribute('data-villa-look'))!).yaw).toBeCloseTo(-25 * .0036, 2);
  await expect.poll(async () => JSON.parse((await canvas.getAttribute('data-villa-position'))!).z).toBeLessThan(11.4);
  // CDP touchEnd lists the released points, not the points that remain down.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [looking] });
  const z = JSON.parse((await canvas.getAttribute('data-villa-position'))!).z;
  await expect.poll(async () => JSON.parse((await canvas.getAttribute('data-villa-position'))!).z).toBeLessThan(z - 0.03);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  const stopped = await canvas.getAttribute('data-villa-position');
  await page.waitForTimeout(150);
  expect(await canvas.getAttribute('data-villa-position')).toBe(stopped);
}

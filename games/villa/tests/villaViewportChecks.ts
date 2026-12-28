import { expect, type Page, type TestInfo } from '@playwright/test';
import { observeVillaColdShell } from './villaColdShellWitness';
import { VILLA_COLD_BOOT_MS } from './villaBrowserHost';

export const highDensityTitle = 'real 3D renderer keeps its pixel budget at 4K / DPR 2';
export const highDensitySize = { width: 3840, height: 2160 };

export async function checkHighDensity(page: Page, testInfo: TestInfo) {
  // Observe the real cold WebGL frame and retain diagnostics instead of
  // assuming the first 4K software-GL frame arrives within a fixed 45 s.
  await observeVillaColdShell(page, testInfo, async (mark, waitForReady) => {
    await page.goto('/villa/'); mark('navigation returned; renderer assertion begins');
    await waitForReady(VILLA_COLD_BOOT_MS); mark('usable frame delivered within deadline');
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'villa');
    mark('running observed');
  });
  await expect.poll(async () => {
    const m = await metrics(page);
    return m.info.width === highDensitySize.width && m.info.height === highDensitySize.height && m.info.renderWidth > 0;
  }, { timeout: 30_000 }).toBe(true);
  const m = await metrics(page);
  expect(await page.evaluate(() => window.devicePixelRatio)).toBe(2);
  expect(m.canvas).toEqual({ x: 0, y: 0, ...highDensitySize });
  expect(m.info.cameraAspect).toBeCloseTo(16 / 9, 3);
  expect(m.pixels).toBeLessThanOrEqual(8_294_400);
  expect(typeof m.info.softwareRenderer).toBe('boolean');
  expect([m.info.renderWidth, m.info.renderHeight]).toEqual(m.info.softwareRenderer ? [640, 360] : [3840, 2160]);
  expect(m.overflow).toBe(false);
}

/** Use one Chromium session for both displays. Restore the original device
 * directly so the app never sees the headless browser's default 800 × 600. */
export async function enterFromHighDensity(page: Page, testInfo: TestInfo) {
  const desktop = await page.evaluate(() => ({
    width: innerWidth, height: innerHeight, deviceScaleFactor: window.devicePixelRatio,
    screenWidth: screen.width, screenHeight: screen.height,
  }));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    ...highDensitySize, screenWidth: highDensitySize.width, screenHeight: highDensitySize.height,
    deviceScaleFactor: 2, mobile: false,
  });
  await checkHighDensity(page, testInfo);
  const canvas = await page.locator('#gameCanvas').elementHandle();
  const prepared = await canvas.getAttribute('data-game-prepare-count');
  expect(prepared).toBe('1');
  // The fixture closes this session with the page. Detaching it here would
  // clear emulation before Playwright takes over for the window resizes.
  await cdp.send('Emulation.setDeviceMetricsOverride', { ...desktop, mobile: false });
  await waitForSize(page, desktop, testInfo);
  expect(await canvas.evaluate(el => ({
    same: el === document.getElementById('gameCanvas'),
    prepared: el.getAttribute('data-game-prepare-count'),
    running: el.getAttribute('data-game-running'),
    deviceScaleFactor: window.devicePixelRatio, width: innerWidth, height: innerHeight,
    screenWidth: screen.width, screenHeight: screen.height,
  }))).toEqual({ same: true, prepared, running: 'true', ...desktop });
}

export const viewportTitle = 'Villa: real viewport aspect, all screen shapes, and resize without reinitializing';
const sizes = [
  { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1080 },
  { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 320, height: 568 },
];
async function metrics(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#gameCanvas')!;
    const c = canvas.getBoundingClientRect();
    return { canvas: { x: c.x, y: c.y, width: c.width, height: c.height },
      pixels: canvas.width * canvas.height, info: (window as any).__GAME_VIEWPORT_DEBUG__?.info(),
      overflow: document.documentElement.scrollHeight > document.documentElement.clientHeight || document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
}

async function resize(page: Page, size: { width: number; height: number }, testInfo: TestInfo) {
  await page.setViewportSize(size);
  await waitForSize(page, size, testInfo);
}

async function waitForSize(page: Page, size: { width: number; height: number }, testInfo: TestInfo) {
  try {
    await page.waitForFunction(({ width, height }) => {
      const c = document.querySelector<HTMLCanvasElement>('#gameCanvas')!.getBoundingClientRect();
      const info = (window as any).__GAME_VIEWPORT_DEBUG__.info();
      return Math.abs(c.width - width) < 1 && Math.abs(c.height - height) < 1 && Math.abs(c.x) < 1 && Math.abs(c.y) < 1
        && info.width === width && info.height === height && Math.abs(info.cameraAspect - width / height) < .002;
    }, size, { timeout: 5_000 });
  } catch (error) {
    await testInfo.attach('viewport-observation', { contentType: 'application/json', body: JSON.stringify({ expected: size, observed: await metrics(page) }) });
    throw error;
  }
}

/** Keep CDP recenter deltas out of geometry measurements. Only shadow this
 * canvas's method, and keep the original descriptor in the page's closure. */
export async function checkViewportShapes(page: Page, testInfo: TestInfo) {
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toHaveAttribute('data-viewport-mode', 'responsive', { timeout: VILLA_COLD_BOOT_MS });
  await expect(canvas).toHaveAttribute('data-game-id', 'villa');
  await expect(canvas).toHaveAttribute('data-game-running', 'true');
  const prepared = await canvas.getAttribute('data-game-prepare-count');
  expect(prepared).toBeTruthy();
  const original = page.viewportSize()!;
  const restore = await canvas.evaluateHandle(el => {
    const own = Object.getOwnPropertyDescriptor(el, 'requestPointerLock');
    const original = el.requestPointerLock;
    Object.defineProperty(el, 'requestPointerLock', {
      configurable: true, value: () => { throw new DOMException('Measuring viewport', 'NotAllowedError'); },
    });
    return () => {
      if (own) Object.defineProperty(el, 'requestPointerLock', own);
      else Reflect.deleteProperty(el, 'requestPointerLock');
      return el === document.getElementById('gameCanvas') && el.requestPointerLock === original;
    };
  });
  try {
    if (original.width !== sizes[0].width || original.height !== sizes[0].height)
      await resize(page, sizes[0], testInfo);
    await page.keyboard.press('Escape');
    await expect(page.locator('#overflowMenu')).toBeVisible();
    await page.locator('#menuCloseBtn').click();
    await expect(page.locator('#overflowMenu')).toBeHidden();
    const state = () => canvas.evaluate(c => ({ position: c.dataset.villaPosition, look: c.dataset.villaLook }));
    const initial = await state();
    for (const size of sizes) {
      await resize(page, size, testInfo);
      const [m, observed] = await Promise.all([
        metrics(page), state(),
        expect(canvas).toHaveAttribute('data-game-prepare-count', prepared!),
        expect(page.locator('.app-header')).toBeHidden(),
        expect(page.locator('#keyboardPanel')).toBeHidden(),
      ]);
      expect(m.overflow).toBe(false);
      expect(m.pixels).toBeLessThanOrEqual(8_294_400);
      expect(m.info.width / m.info.height).toBeCloseTo(size.width / size.height, 3);
      expect(observed).toEqual(initial);
      await page.screenshot({ path: testInfo.outputPath(`villa-${size.width}x${size.height}.png`) });
    }
  } finally {
    try {
      await resize(page, original, testInfo);
    } finally {
      const restored = await restore.evaluate(undo => undo());
      await restore.dispose();
      expect(restored).toBe(true);
    }
  }
  await expect(canvas).toHaveAttribute('data-game-prepare-count', prepared!);
}

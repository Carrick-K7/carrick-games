import { expect, type Page, type TestInfo } from '@playwright/test';
import { VILLA_COLD_BOOT_MS } from './villaBrowserHost';

export const viewportTitle = 'Villa: real viewport aspect, all screen shapes, and resize without reinitializing';
const sizes = [
  { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1080 },
  { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 320, height: 568 },
];
export async function metrics(page: Page) {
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
  try {
    await page.waitForFunction(({ width, height }) => {
      const c = document.querySelector<HTMLCanvasElement>('#gameCanvas')!.getBoundingClientRect();
      const info = (window as any).__GAME_VIEWPORT_DEBUG__.info();
      return Math.abs(c.width - width) < 1 && Math.abs(c.height - height) < 1 && Math.abs(c.x) < 1 && Math.abs(c.y) < 1
        && Math.abs(info.cameraAspect - width / height) < .002;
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
      const m = await metrics(page);
      expect(m.overflow).toBe(false);
      expect(m.pixels).toBeLessThanOrEqual(8_294_400);
      expect(m.info.width / m.info.height).toBeCloseTo(size.width / size.height, 3);
      expect(await state()).toEqual(initial);
      await expect(canvas).toHaveAttribute('data-game-prepare-count', prepared!);
      await expect(page.locator('.app-header')).toBeHidden();
      await expect(page.locator('#keyboardPanel')).toBeHidden();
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

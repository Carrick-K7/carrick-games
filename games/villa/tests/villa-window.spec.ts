import { villaRegression } from './villaBrowserCases';
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { waitForPointerLock } from '../../../tests/support/gameplay';
import { installVillaSwitchTarget, leaveVillaByKeyboard, VILLA_SWITCH_ID, VILLA_COLD_BOOT_MS } from './villaBrowserHost';
import { checkViewportShapes, viewportTitle } from './villaViewportChecks';

const CANVAS = '#gameCanvas';
async function captureVilla(page: Page) {
  const canvas = page.locator(CANVAS);
  await expect(canvas).toHaveAttribute('data-villa-renderer', 'webgl', { timeout: VILLA_COLD_BOOT_MS });
  await expect(canvas).toHaveAttribute('data-game-running', 'true');
  // Both interactions require a new trusted gesture on the live canvas.
  await canvas.click();
  await waitForPointerLock(page, 'gameCanvas', 30_000);
  return canvas;
}
async function assertWindow(page: Page) {
  await expect(page.locator('[data-villa-fullscreen], #fullscreenBtn, #resumeBtn, #helpReturnBtn')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#gameCanvas')!;
    const rect = canvas.getBoundingClientRect(), root = document.getElementById('gameApp')!.getBoundingClientRect();
    const style = getComputedStyle(canvas);
    return canvas.parentElement?.id === 'canvasWrapper'
      && Math.abs(rect.width - root.width) < 1 && Math.abs(rect.height - root.height) < 1
      && Math.abs(rect.x - root.x) < 1 && Math.abs(rect.y - root.y) < 1
      && style.borderLeftWidth === '0px' && style.borderTopWidth === '0px' && style.borderRadius === '0px';
  })).toBe(true);
}
async function assertRenderedCamera(page: Page) {
  const colors = await page.locator(CANVAS).evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas, data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    const values = new Set<number>();
    for (let row = 0; row < 26; row++) for (let column = 0; column < 38; column++) {
      const x = Math.floor(width * (.12 + column / 38 * .76)), y = Math.floor(height * (.22 + row / 26 * .57));
      const at = (y * width + x) * 4;
      if (data[at + 3] > 240) values.add((data[at] << 16) | (data[at + 1] << 8) | data[at + 2]);
    }
    return values.size;
  });
  expect(colors).toBeGreaterThan(100);
}
function captureErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  return errors;
}

test.describe('Villa’s direct help and browser-owned game window', () => {
  test.use({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const phaseBudget = 180_000;
  test.setTimeout(3 * phaseBudget);

  async function checkHelp(page: Page, testInfo: TestInfo) {
    await page.addInitScript(() => {
      (window as any).__nativeCalls = 0;
      Element.prototype.requestFullscreen = async () => {
        (window as any).__nativeCalls++;
        throw new DOMException('The app must not request fullscreen', 'NotAllowedError');
      };
    });
    await page.goto('/villa/');
    const canvas = await captureVilla(page);
    await assertWindow(page);
    const prepared = await canvas.getAttribute('data-game-prepare-count');
    await test.step('Close clears held movement and continues without a separate Resume', async () => {
      await page.keyboard.down('w');
      await page.keyboard.press('Shift+Slash');
      await expect(page.locator('#helpOverlay')).toBeVisible();
      await expect(page.locator('#helpCloseBtn')).toBeFocused();
      await expect(canvas).toHaveAttribute('data-game-presentation', 'paused');
      await waitForPointerLock(page, null);
      const position = await canvas.getAttribute('data-villa-position');
      const look = await canvas.getAttribute('data-villa-look');
      await page.keyboard.up('w');
      await page.waitForTimeout(400);
      await expect(canvas).toHaveAttribute('data-villa-position', position!);
      await assertRenderedCamera(page);
      await page.screenshot({ path: testInfo.outputPath('villa-direct-help.png') });
      await page.locator('#helpCloseBtn').click();
      await Promise.all([
        expect(canvas).toBeFocused(),
        expect(canvas).toHaveAttribute('data-game-presentation', 'active'),
        // Software rasterisation can hold the page's main thread past the helper's
        // default budget while the native lock is already changing; the owner check
        // is unchanged, only the wall-clock budget fits a slow shard.
        waitForPointerLock(page, 'gameCanvas', 30_000),
      ]);
      await page.waitForTimeout(250);
      await Promise.all([
        expect(canvas).toHaveAttribute('data-villa-position', position!),
        expect(canvas).toHaveAttribute('data-game-prepare-count', prepared!),
        expect(canvas).toHaveAttribute('data-villa-look', look!),
      ]);
    });
    await test.step('Question mark restores capture while Escape leaves the cursor free', async () => {
      await page.keyboard.press('Shift+Slash');
      await expect(page.locator('#helpOverlay')).toBeVisible();
      await waitForPointerLock(page, null);
      await page.keyboard.press('Shift+Slash');
      await Promise.all([
        expect(page.locator('#helpOverlay')).toBeHidden(),
        waitForPointerLock(page, 'gameCanvas', 30_000),
      ]);
      await page.keyboard.press('/'); // The retained Villa alias uses the same capture ownership.
      await expect(page.locator('#helpOverlay')).toBeVisible();
      await waitForPointerLock(page, null);
      await page.keyboard.press('Escape');
      await expect(page.locator('#helpOverlay')).toBeHidden();
      await waitForPointerLock(page, null);
    });
    await test.step('Switching tabs pauses until an explicit dismissal and drops held input', async () => {
      const pause = page.locator('#overflowMenu');
      await page.keyboard.down('w');
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Reflect.deleteProperty(document, 'hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await expect(pause).toBeVisible();
      await expect(pause).toHaveAccessibleName(/已暂停|Paused/);
      await expect(page.locator('#menuCloseBtn')).toHaveAccessibleName(/继续游玩|Resume/);
      await expect(canvas).toHaveAttribute('data-game-presentation', 'paused');
      await expect(page.locator('#menuCloseBtn')).toBeFocused();
      const position = await canvas.getAttribute('data-villa-position');
      await page.keyboard.up('w');
      await page.waitForTimeout(300);
      await expect(canvas).toHaveAttribute('data-villa-position', position!);
      await waitForPointerLock(page, null);
      await page.keyboard.press('Escape');
      await expect(pause).toBeHidden();
      await expect(page.locator('#helpBtn')).toHaveAccessibleName(/庄园菜单|Villa menu/);
      await expect(canvas).toHaveAttribute('data-game-presentation', 'active');
      await waitForPointerLock(page, null);
    });
    await test.step('F never requests fullscreen and the guide offers no such action', async () => {
      await page.keyboard.press('f');
      await assertWindow(page); await assertRenderedCamera(page);
      await expect(canvas).not.toHaveAttribute('aria-label', /fullscreen|全屏/i);
      await page.keyboard.press('Escape');
      await expect(page.locator('#menuCloseBtn')).toBeFocused();
      await page.locator('[data-action-id="villa-guide"]').click();
      // Browser-owned F11 may be explained in notes, never offered as a game action.
      const actionRows = page.locator('#keyboardPanel .input-map-row');
      await expect(actionRows).not.toHaveCount(0);
      await expect(actionRows.filter({ hasText: /fullscreen|全屏/i })).toHaveCount(0);
      await page.locator('#helpCloseBtn').click();
      await expect(canvas).toBeFocused();
      expect(await page.evaluate(() => (window as any).__nativeCalls)).toBe(0);
    });
    await expect(canvas).toHaveAttribute('data-game-prepare-count', prepared!);
    return prepared!;
  }

  async function checkNavigation(page: Page, prepared: string) {
    await installVillaSwitchTarget(page);
    try {
      await waitForPointerLock(page, null);
      const canvas = await captureVilla(page);
      await page.keyboard.press('Escape');
      await waitForPointerLock(page, null);
      await expect(canvas).toHaveAttribute('data-game-prepare-count', prepared);
      for (const size of [{ width: 1440, height: 800 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(size); await assertWindow(page); await assertRenderedCamera(page);
        await expect(canvas).toHaveAttribute('data-game-prepare-count', prepared);
      }
      await leaveVillaByKeyboard(page);
      await expect(page.locator('#' + VILLA_SWITCH_ID)).toBeFocused();
      await expect(page.locator('#gameCanvas, [data-villa-use]')).toHaveCount(0);
      expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    } finally {
      await page.unrouteAll({ behavior: 'wait' });
    }
  }

  const navigationTitle = 'trusted help, browser-owned fullscreen, window resizing and portal navigation';
  villaRegression(`${navigationTitle} · ${viewportTitle}`, async ({ page }, testInfo) => {
    // One cold visit. Keep the original deadline for each phase, and check the
    // same prepare count across the help, capture and resize transitions.
    const errors = captureErrors(page);
    const prepared = await test.step('help restores captured play only on trusted close and leaves fullscreen to the browser', async () => {
      const count = await checkHelp(page, testInfo);
      expect(errors).toEqual([]);
      return count;
    }, { timeout: phaseBudget });
    await test.step(viewportTitle, async () => {
      await waitForPointerLock(page, null);
      await checkViewportShapes(page, testInfo);
      await expect(page.locator(CANVAS)).toHaveAttribute('data-game-prepare-count', prepared);
      expect(await page.evaluate(() => (window as any).__nativeCalls)).toBe(0);
      expect(errors).toEqual([]);
    }, { timeout: phaseBudget });
    await test.step('window resizing, portal focus and navigation and clear old game state', async () => {
      await checkNavigation(page, prepared);
      expect(errors).toEqual([]);
    }, { timeout: phaseBudget });
  });
});

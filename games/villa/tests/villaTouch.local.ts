import { villaRegression } from './villaBrowserCases';
import { test, expect } from '@playwright/test';
import { waitForPointerLock } from '../../../tests/support/gameplay';
import { installVillaSwitchTarget, leaveVillaByKeyboard, VILLA_SWITCH_ID } from './villaBrowserHost';

villaRegression('villa captures the mouse on the first canvas click and releases it on document navigation', async ({ page }) => {
  test.setTimeout(60_000);
  await installVillaSwitchTarget(page);
  try {
    await page.goto('/villa/');
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toHaveAttribute('data-villa-renderer', 'webgl', { timeout: 45_000 });
    await expect(canvas).toHaveAttribute('data-game-running', 'true');
    // A starved software-GL renderer can take many seconds to grant capture after
    // the click; the contract is that the click DOES grant it, not how fast.
    await page.evaluate(() => document.addEventListener('pointerlockerror', () => { (window as any).__lockError = true; }, true));
    await canvas.click();
    await waitForPointerLock(page, 'gameCanvas', 30_000);
    expect(await page.evaluate(() => (window as any).__lockError ?? false), 'the browser refused pointer capture').toBe(false);
    const before = await canvas.getAttribute('data-villa-look');
    // CDP absolute moves under pointer lock emit equal-and-opposite recenter
    // events. Supply raw relative MouseEvent deltas to the real document listener.
    await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 70, movementY: 12, bubbles: true })));
    await expect.poll(() => canvas.getAttribute('data-villa-look')).not.toBe(before);
    await leaveVillaByKeyboard(page);
    await expect(page.locator('#' + VILLA_SWITCH_ID)).toBeFocused();
    await expect(page.locator('#gameCanvas, [data-villa-use]')).toHaveCount(0);
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  } finally {
    await page.unrouteAll({ behavior: 'wait' });
  }
});

villaRegression('villa hover-look works without dragging when capture is denied, and Escape frees the cursor', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Capture disabled by this test', 'NotAllowedError'));
  });
  await page.goto('/villa/');
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toHaveAttribute('data-villa-renderer', 'webgl', { timeout: 45_000 });
  await expect(canvas).toHaveAttribute('data-game-running', 'true');
  await expect(canvas).toHaveAttribute('data-villa-mouse-look', 'active');
  const box = (await canvas.boundingBox())!;
  const y = box.y + box.height * 0.48;
  await page.mouse.move(box.x + box.width * 0.4, y);
  const before = await canvas.getAttribute('data-villa-look');
  await page.mouse.move(box.x + box.width * 0.58, y + 15, { steps: 3 });
  await expect.poll(() => canvas.getAttribute('data-villa-look')).not.toBe(before);
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-villa-mouse-look', 'cursor');
  const pause = page.locator('#overflowMenu');
  await expect(pause).toBeVisible();
  await expect(canvas).toHaveAttribute('data-game-presentation', 'paused');
  await expect(canvas).toHaveJSProperty('inert', true);
  const freed = await canvas.getAttribute('data-villa-look');
  await page.mouse.move(box.x + box.width * 0.7, y + 5, { steps: 3 });
  expect(await canvas.getAttribute('data-villa-look')).toBe(freed);
  // The pause menu owns the page until dismissed. Escape must leave the
  // pointer free. A new trusted click can then re-enable hover look.
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();
  await expect(canvas).toHaveAttribute('data-game-presentation', 'active');
  await expect(canvas).toHaveJSProperty('inert', false);
  await waitForPointerLock(page, null);
  expect(await canvas.getAttribute('data-villa-look')).toBe(freed);
  await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
  await expect(canvas).toHaveAttribute('data-villa-mouse-look', 'active');
  await page.mouse.move(box.x + box.width * 0.55, y);
  await page.mouse.move(box.x + box.width * 0.65, y - 10);
  await expect.poll(() => canvas.getAttribute('data-villa-look')).not.toBe(freed);
});

import { villaCore, villaOutdoor, villaRegression } from './villaBrowserCases';
import { expect, test } from '@playwright/test';
import { VILLA_COLD_BOOT_MS } from './villaBrowserHost';
import { observeVillaColdShell } from './villaColdShellWitness';
import { checkViewportShapes, metrics, viewportTitle } from './villaViewportChecks';

// Core and outdoor feedback omit the navigation regression. Keep their
// standalone visit. The full suite measures these sizes in villa-window.
if (villaRegression !== villaCore) {
  villaCore(viewportTitle, async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/villa/');
    await checkViewportShapes(page, testInfo);
    expect(errors).toEqual([]);
  });
}

test.describe('Villa bounded high-density renderer', () => {
  test.use({ viewport: { width: 3840, height: 2160 }, deviceScaleFactor: 2 });
  villaOutdoor('real 3D renderer keeps its pixel budget at 4K / DPR 2', async ({ page }) => {
    test.skip(!process.env.CI && process.env.CG_FULL_RENDER !== '1', '4K DPR=2 software-GL budget check runs in CI (or with CG_FULL_RENDER=1)');
    test.setTimeout(180_000);
    // Observe the real cold WebGL frame and retain diagnostics instead of
    // assuming the first 4K software-GL frame arrives within a fixed 45 s.
    await observeVillaColdShell(page, test.info(), async (mark, waitForReady) => {
      await page.goto('/villa/'); mark('navigation returned; renderer assertion begins');
      await waitForReady(VILLA_COLD_BOOT_MS); mark('usable frame delivered within deadline');
      await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
      await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'villa');
      mark('running observed');
    });
    await expect.poll(async () => {
      const m = await metrics(page);
      return m.info.width === 3840 && m.info.renderWidth > 0;
    }, { timeout: 30_000 }).toBe(true);
    const m = await metrics(page);
    expect(m.canvas).toEqual({ x: 0, y: 0, width: 3840, height: 2160 });
    expect(m.info.cameraAspect).toBeCloseTo(16 / 9, 3);
    expect(m.pixels).toBeLessThanOrEqual(8_294_400);
    expect(m.info.renderWidth * m.info.renderHeight).toBeLessThanOrEqual(4_200_000);
    expect(m.overflow).toBe(false);
  });
});

import { villaCore, villaOutdoor, villaRegression } from './villaBrowserCases';
import { expect, test } from '@playwright/test';
import { checkHighDensity, checkViewportShapes, highDensitySize, highDensityTitle, viewportTitle } from './villaViewportChecks';

// Core and outdoor feedback omit the navigation regression. Keep their
// standalone visit. The full suite measures these sizes during the walk in villa.spec.ts.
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

  test.describe('Villa bounded high-density renderer', () => {
    test.use({ viewport: highDensitySize, deviceScaleFactor: 2 });
    villaOutdoor(highDensityTitle, async ({ page }, testInfo) => {
      test.setTimeout(180_000);
      await checkHighDensity(page, testInfo);
    });
  });
}

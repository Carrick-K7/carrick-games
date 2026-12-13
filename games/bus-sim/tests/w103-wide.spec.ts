import { expect, test } from '@playwright/test';

/**
 * 0.9.0 wide-screen acceptance. The start screen used to be a fixed 1280 px row with a
 * static preview image; at 2560 px it sat in the left corner, repeated the selected line
 * three times and showed an old green bus. This gate keeps the replacement: one centred
 * container, no preview, one drivable K8 for every route, and a HUD that scales.
 */
test.describe('2560 wide start screen', () => {
  test.use({ viewport: { width: 2560, height: 1440 } });

  test('centred preview-free shell shows the drivable K8 in all six directions', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/#/bus-sim');
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
    await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 60_000 });

    const shell = await page.locator('.start-shell').boundingBox();
    expect(shell, 'start shell').not.toBeNull();
    expect(Math.round(shell!.width), 'max-width container').toBe(1280);
    const left = shell!.x;
    const right = 2560 - (shell!.x + shell!.width);
    expect(Math.abs(left - right), 'container is centred').toBeLessThanOrEqual(2);
    expect(await page.locator('.start-preview').count(), 'static preview removed').toBe(0);

    const start = page.locator('[data-bus="line-page"]');
    await expect(start).not.toContainText('混编');
    await expect(start.getByRole('radio')).toHaveCount(0);
    await expect(start.locator('.start-go')).toHaveCSS('background-color', 'rgb(15, 118, 110)');

    for (const line of ['m288', 'm198', 'm584']) {
      for (const inbound of [false, true]) {
        const id = line + (inbound ? '-inbound' : '');
        const row = start.locator(`[data-bus-line-row="${id}"]`);
        await row.click();
        await expect(row).toHaveAttribute('aria-pressed', 'true');
        await expect(start.locator('[data-bus="start-selected"]')).toHaveText(`${line.toUpperCase()} ${inbound ? '回程' : '去程'}`);
        await expect(start.locator('.start-vehicle b')).toHaveText('K8 纯电动公交');
        await expect(start.locator('.start-vehicle span')).toHaveText('CK6100LGEV2 · 10.49 × 2.50 × 3.15 m');
      }
    }
  });
});

test.describe('2560 wide driving HUD', () => {
  test.use({ viewport: { width: 2560, height: 1440 } });

  test('minimap and readouts scale instead of staying 1280-sized', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/#/bus-sim');
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
    await page.locator('[data-bus="line-start"]').click();
    await expect(page.locator('[data-im="hud"]')).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => Boolean(document.querySelector('[data-im="map-route"]')?.getAttribute('points')), undefined, { timeout: 120_000 });

    const map = await page.locator('[data-im="map"]').boundingBox();
    expect(map!.width, 'minimap grows on a wide screen').toBeGreaterThanOrEqual(270);
    await expect(page.locator('.im-next')).toHaveCSS('background-color', 'rgba(17, 19, 21, 0.34)');
    await expect(page.locator('.im-readout')).toHaveCSS('background-color', 'rgba(17, 19, 21, 0.34)');
    await expect(page.locator('.im-speed-value')).toHaveCSS('font-size', '48px');
    await expect(page.locator('[data-im="map"]')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

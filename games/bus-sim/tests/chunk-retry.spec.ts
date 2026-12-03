import { expect, test } from '@playwright/test';

/**
 * 0.5.1: one dropped pack request used to become a permanent missing 500 m block while
 * the player stood still. This case drops a distant 500 m chunk file once, then confirms the loader
 * retries it and never shows the player an error for a single failure. (0.5.1 is the
 * pre-bundle loader, so the injected failure targets a per-chunk file.)
 */
async function load(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 60_000 });
}

test('a single failed pack request is retried and never shown as an error', async ({ page }) => {
  test.setTimeout(240_000);
  let failures = 0;
  let target: string | null = null;
  let attemptsOnTarget = 0;
  await page.route(/\/packs\/.*\.json$/, async route => {
    const url = route.request().url();
    const isChunk = /\/packs\/chunk-.*\.json$/.test(url);
    // Fail the first chunk request of the run; the loader must retry that exact file.
    if (isChunk && (target === null || url === target)) {
      if (target === null) target = url;
      attemptsOnTarget += 1;
      if (failures === 0) { failures += 1; await route.fulfill({ status: 500, body: 'injected failure' }); return; }
    }
    await route.continue();
  });
  await load(page);
  await page.waitForFunction(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { loadingAudit?: () => { scene?: { dataLoaded: number; dataTotal: number } } } }).__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return Boolean(audit?.scene && audit.scene.dataTotal > 0 && audit.scene.dataLoaded === audit.scene.dataTotal);
  }, undefined, { timeout: 180_000 });
  expect(failures).toBe(1);
  // Retried at least once after the injected failure (the loader must not give up).
  expect(attemptsOnTarget).toBeGreaterThanOrEqual(2);
  // A single dropped request must not surface as a player-facing error.
  await expect(page.locator('[data-bus="error"]')).toBeHidden();
});

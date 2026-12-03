import { expect, test, type Page } from '@playwright/test';

/**
 * M2 first slice (2026-12-03): immutable packs + the QA-only cold-start probe.
 *
 * - Versioned pack paths are served immutable in production; the release preview mirrors
 *   that contract, and the app must not force per-request revalidation on the player path.
 * - `readRenderTargetPixels` and the reveal PNG are QA-only: `?audit=1` keeps the full
 *   identity gate; without it the opaque mask lifts on the full-detail chunk under the bus.
 */

async function load(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(
    () => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { loadingAudit?: () => unknown } }).__CARRICK_BUS_SIM_AUDIT__?.loadingAudit),
    { timeout: 60_000 },
  );
  await page.waitForFunction(() => {
    const audit = (window as unknown as {
      __CARRICK_BUS_SIM_AUDIT__?: { loadingAudit?: () => { scene?: { masked: boolean }; metrics: { drivableAt: number | null } } }
    }).__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return Boolean(audit && audit.scene?.masked === false && audit.metrics.drivableAt !== null);
  }, { timeout: 90_000 });
  await expect(page.locator('[data-bus="loading-mask"]')).toBeHidden({ timeout: 30_000 });
}

test('the published pack responses are immutable', async () => {
  // The serving contract belongs to the deployment host (Caddy), not to this checkout:
  // read the live catalog and one of its immutable pack responses directly. CI already
  // downloads pinned published artifacts from the same origin, so this is not a new
  // network dependency.
  const catalog = await (await fetch('https://games.carrick7.com/games/index.json')).json() as {
    games: Array<{ id: string; entry: string }>
  };
  const bus = catalog.games.find(game => game.id === 'bus-sim');
  if (!bus) throw new Error('bus-sim is not in the published catalog');
  const packUrl = `https://games.carrick7.com${bus.entry.replace(/entry\.js$/, 'packs/chunk--1--1.json')}`;
  const response = await fetch(packUrl);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toContain('immutable');
});

test('the player cold start lifts the mask without readPixels or a reveal PNG', async ({ page }) => {
  test.setTimeout(180_000);
  await load(page, '/#/bus-sim');
  const audit = await page.evaluate(() => (window as unknown as {
    __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene: { auditMode: boolean; probeReads: number; firstFrameDataUrl: string | null; revealedAt: number | null }; metrics: { firstRoadFrameAt: number | null; drivableAt: number | null } } }
  }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit());
  expect(audit.scene.auditMode).toBe(false);
  expect(audit.scene.probeReads).toBe(0);
  expect(audit.scene.firstFrameDataUrl).toBeNull();
  expect(audit.scene.revealedAt).not.toBeNull();
  expect(audit.metrics.firstRoadFrameAt).not.toBeNull();
  expect(audit.metrics.drivableAt).not.toBeNull();
});

test('?audit=1 keeps the identity probe and the reveal PNG', async ({ page }) => {
  test.setTimeout(180_000);
  await load(page, '/?audit=1#/bus-sim');
  const audit = await page.evaluate(() => (window as unknown as {
    __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene: { auditMode: boolean; probeReads: number; firstFrameDataUrl: string | null } } }
  }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit());
  expect(audit.scene.auditMode).toBe(true);
  expect(audit.scene.probeReads).toBeGreaterThan(0);
  expect(audit.scene.firstFrameDataUrl).toMatch(/^data:image\/png;base64,/);
});

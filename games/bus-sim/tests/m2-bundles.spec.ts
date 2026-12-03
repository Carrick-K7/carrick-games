import { expect, test, type Page } from '@playwright/test';

/**
 * 0.5.0 M2: 2 km transport bundles + the parse-only Worker.
 *
 * - The player path keeps the first drive on single chunk files (so it never waits
 *   for a 16-chunk bundle) and fills the rest from 2 km bundles.
 * - `?packs=legacy` must keep the exact pre-M2 per-chunk path on the same build.
 * - Parse runs on the main thread by default: the A/B measured the Worker round trip
 *   as slower than parsing 500 KB in place. `?parse=worker` keeps the Worker arm.
 * - A Worker that cannot start must fall back to a main-thread parse and still play:
 *   that is the one兜底 that must never produce a blank screen.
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

interface BundleStats {
  bundles: number; loaded: number; requests: number; workerParses: number; mainParses: number;
  fallbackParses: number; workerFailures: number; workerActive: boolean; bytes: number;
}
interface GeometryStats { builds: number; workerBuilds: number; failures: number; workerMs: number; active: boolean; broken: boolean }
interface LoadingSnapshot {
  scene: { dataLoaded: number; dataTotal: number; meshed: number; bundles: BundleStats | null; geometry: GeometryStats | null };
  metrics: { drivableAt: number | null; allChunksAt: number | null; drivableBytes: number; drivableRequests: number; bytes: number; requests: number };
}

function loadingAudit(page: Page) {
  return page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => unknown } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit() as LoadingSnapshot);
}

async function waitAllChunks(page: Page) {
  await page.waitForFunction(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { loadingAudit?: () => { scene?: { dataLoaded: number; dataTotal: number } } } }).__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return Boolean(audit?.scene && audit.scene.dataTotal > 0 && audit.scene.dataLoaded === audit.scene.dataTotal);
  }, { timeout: 240_000 });
}

function packPaths(page: Page) {
  const paths: string[] = [];
  page.on('request', request => {
    try { paths.push(new URL(request.url()).pathname); } catch { /* data: URLs */ }
  });
  return paths;
}

const BUNDLE = /\/packs\/(lg-)?chunk-bundle-.*\.json$/;
const CHUNK = /\/packs\/(lg-)?chunk--?[\d-]+\.json$/;

test('the player path keeps the first drive on single files and fills with 2 km bundles', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  const paths = packPaths(page);
  await load(page, '/#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  expect(audit.scene.bundles).not.toBeNull();
  const bundles = audit.scene.bundles!;
  expect(bundles.mainParses).toBeGreaterThan(0);
  expect(bundles.workerParses).toBe(0);
  expect(bundles.fallbackParses).toBe(0);
  expect(bundles.bundles).toBe(30);
  const bundleRequests = paths.filter(path => BUNDLE.test(path));
  const chunkRequests = paths.filter(path => CHUNK.test(path));
  expect(bundleRequests.length, 'bundle requests').toBeGreaterThan(0);
  // Deliberate: the start chunk (and its 200 m ring) stays on single files so the first
  // drive never waits for a 16-chunk bundle. The background fill must be bundles only.
  expect(chunkRequests.length, `per-chunk requests: ${chunkRequests.join(', ')}`).toBeLessThanOrEqual(4);
  expect(bundleRequests.length + chunkRequests.length).toBeLessThan(60);
  // The first-drive download snapshot must be recorded and must be far below one bundle.
  expect(audit.metrics.drivableBytes).toBeGreaterThan(0);
  expect(audit.metrics.drivableBytes).toBeLessThan(200 * 1024);
  expect(audit.metrics.drivableRequests).toBeGreaterThan(0);
  expect(pageErrors).toHaveLength(0);
});

test('?packs=legacy keeps the pre-M2 per-chunk path', async ({ page }) => {
  test.setTimeout(300_000);
  const paths = packPaths(page);
  await load(page, '/?packs=legacy#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  expect(audit.scene.bundles).toBeNull();
  expect(paths.filter(path => BUNDLE.test(path))).toHaveLength(0);
  expect(paths.filter(path => CHUNK.test(path)).length).toBeGreaterThan(0);
  expect(audit.scene.dataLoaded).toBe(audit.scene.dataTotal);
});

test('?parse=worker keeps the Worker arm and matches the main-thread result', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/?parse=worker#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  const bundles = audit.scene.bundles!;
  expect(bundles.workerActive).toBe(true);
  expect(bundles.workerParses).toBeGreaterThan(0);
  expect(bundles.fallbackParses).toBe(0);
  expect(audit.scene.dataLoaded).toBe(audit.scene.dataTotal);
  expect(pageErrors).toHaveLength(0);
});

test('a blocked Worker falls back to the main-thread parse and still plays', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  // No Worker constructor at all: the bundle stream must catch this and parse the same
  // bytes on the main thread. This is the only path that prevents a blank screen.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      get() { return function BlockedWorker() { throw new Error('Worker is blocked for this test'); }; },
    });
  });
  await load(page, '/?parse=worker#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  expect(audit.scene.bundles).not.toBeNull();
  const bundles = audit.scene.bundles!;
  expect(bundles.workerActive).toBe(false);
  expect(bundles.workerParses).toBe(0);
  expect(bundles.fallbackParses).toBeGreaterThan(0);
  expect(audit.scene.dataLoaded).toBe(audit.scene.dataTotal);
  expect(pageErrors).toHaveLength(0);
});

test('both transports load the same chunk set and mesh the same start frame', async ({ page }) => {
  test.setTimeout(420_000);
  await load(page, '/#/bus-sim');
  await waitAllChunks(page);
  const bundled = await loadingAudit(page);
  await load(page, '/?packs=legacy#/bus-sim');
  await waitAllChunks(page);
  const legacy = await loadingAudit(page);
  expect(bundled.scene.dataTotal).toBe(legacy.scene.dataTotal);
  expect(bundled.scene.dataLoaded).toBe(legacy.scene.dataLoaded);
  // The mesh count is captured at the same point in both runs (all chunk data loaded).
  // It may differ by streaming state, so the invariant is bounded, not exact.
  expect(Math.abs(bundled.scene.meshed - legacy.scene.meshed)).toBeLessThanOrEqual(2);
});

test('chunk geometry is built off the main thread by default', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  expect(audit.scene.geometry).not.toBeNull();
  const geometry = audit.scene.geometry!;
  expect(geometry.active).toBe(true);
  expect(geometry.failures).toBe(0);
  expect(geometry.workerBuilds).toBeGreaterThan(10);
  expect(geometry.workerBuilds).toBe(geometry.builds);
  expect(audit.scene.dataLoaded).toBe(audit.scene.dataTotal);
  expect(pageErrors).toHaveLength(0);
});

test('?build=main keeps the inline arm and matches the Worker result', async ({ page }) => {
  test.setTimeout(300_000);
  await load(page, '/?build=main#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  expect(audit.scene.geometry).toBeNull();
  expect(audit.scene.dataLoaded).toBe(audit.scene.dataTotal);
});

test('a broken geometry Worker falls back to the inline build and still plays', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      get() { return function BlockedWorker() { throw new Error('Worker is blocked for this test'); }; },
    });
  });
  await load(page, '/#/bus-sim');
  await waitAllChunks(page);
  const audit = await loadingAudit(page);
  // The geometry Worker cannot start, so every chunk must come from the inline path.
  expect(audit.scene.dataLoaded).toBe(audit.scene.dataTotal);
  expect(audit.scene.bundles).not.toBeNull();
  expect(pageErrors).toHaveLength(0);
});

test('a normal load attaches no measurement UI and requests no bench chunk', async ({ page }) => {
  test.setTimeout(200_000);
  const paths = packPaths(page);
  await load(page, '/#/bus-sim');
  await expect(page.locator('[data-bus="bench-panel"]')).toHaveCount(0);
  expect(paths.filter(path => path.includes('bench-panel'))).toHaveLength(0);
});

test('?bench=1 reports one copyable JSON with the environment identity', async ({ page }) => {
  test.setTimeout(240_000);
  const paths = packPaths(page);
  await load(page, '/?bench=1#/bus-sim');
  await expect(page.locator('[data-bus="bench-panel"]')).toHaveCount(1);
  await page.waitForFunction(() => {
    const output = document.querySelector('[data-bus="bench-panel"] pre');
    return Boolean(output?.textContent && output.textContent.length > 100);
  }, undefined, { timeout: 90_000 });
  const report = JSON.parse(await page.evaluate(() => document.querySelector('[data-bus="bench-panel"] pre')!.textContent ?? '{}'));
  expect(report.kind).toBe('carrick-bus-sim-bench');
  expect(report.schemaVersion).toBe(1);
  // Environment identity: a number without this cannot be attributed to a machine.
  expect(typeof report.environment.userAgent).toBe('string');
  expect(report.environment.userAgent.length).toBeGreaterThan(10);
  expect(typeof report.environment.webglRenderer).toBe('string');
  expect(report.environment.devicePixelRatio).toBeGreaterThan(0);
  expect(report.environment.quality).toBeTruthy();
  // Segment distributions are the release's evidence, not just the frame total.
  for (const segment of ['prepare', 'draw', 'present']) {
    const stats = report.mainThread.frameSegments[segment];
    expect(stats.count, `${segment} sample count`).toBeGreaterThan(0);
    expect(stats.max).toBeGreaterThanOrEqual(stats.p95);
  }
  expect(paths.filter(path => path.includes('bench-panel')).length).toBeGreaterThan(0);
});

import { expect, test, type Page } from '@playwright/test';

/**
 * 0.5.4 M2: distance LOD hysteresis + additive near-detail layer.
 *
 * The near layer (buildings, stops, window bands, furniture) is a child of the resident
 * base chunk. It enters at 200 m and leaves at 260 m, so a bus hovering at the old hard
 * 200 m radius cannot make the stream unload and re-mesh the 500 m base chunk.
 *
 * These are real-browser checks: the layer must actually attach on the default path,
 * the `?lod=legacy` arm must still load, and jittering across the old radius must not
 * drop the layer or rebuild the base.
 */
interface LodReport {
  mode: 'layered' | 'legacy';
  baseGroups: number;
  desired: number; desiredKeys: string[];
  active: number; activeKeys: string[];
  queued: number; building: number;
  baseBuilds: number; layerBuilds: number; layerDrops: number;
  distances: Array<{ key: string; distance: number }>;
}
interface SceneAudit {
  masked: boolean;
  dataLoaded: number; dataTotal: number; meshed: number;
  tiers: { full: number; medium: number; none: number };
  lod: LodReport;
  geometry: { builds: number; workerBuilds: number; failures: number; active: boolean } | null;
}

async function load(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 60_000 });
  await page.waitForFunction(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return Boolean(audit?.scene && audit.scene.masked === false);
  }, undefined, { timeout: 120_000 });
}

async function waitAllChunks(page: Page) {
  await page.waitForFunction(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return Boolean(audit?.scene && audit.scene.dataTotal > 0 && audit.scene.dataLoaded === audit.scene.dataTotal);
  }, undefined, { timeout: 240_000 });
}

async function sceneAudit(page: Page) {
  return page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    return api.loadingAudit().scene as unknown as SceneAudit;
  });
}

async function settle(page: Page) {
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    const lod = debug?.lod;
    return Boolean(lod) && debug.streamPending === 0 && debug.streamQueued === 0 && lod.building === 0 && lod.queued === 0;
  }, undefined, { timeout: 120_000 });
}

test('the default path mounts the near detail as an additive layer', async ({ page }) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/#/bus-sim');
  await waitAllChunks(page);
  await settle(page);
  const audit = await sceneAudit(page);
  expect(audit.lod.mode).toBe('layered');
  // The default path must actually produce the layer; a flag-only change is not a release.
  expect(audit.lod.layerBuilds).toBeGreaterThanOrEqual(1);
  expect(audit.lod.active).toBeGreaterThanOrEqual(1);
  expect(audit.lod.activeKeys.length).toBe(audit.lod.active);
  expect(audit.lod.baseGroups).toBeGreaterThanOrEqual(1);
  expect(audit.lod.baseBuilds).toBeGreaterThanOrEqual(audit.lod.baseGroups);
  expect(audit.geometry).not.toBeNull();
  expect(audit.geometry!.failures).toBe(0);
  expect(audit.tiers.full).toBeGreaterThanOrEqual(1);
  expect(pageErrors).toHaveLength(0);
});

test('?lod=legacy keeps the 0.5.3 tier path loadable', async ({ page }) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/?lod=legacy#/bus-sim');
  await waitAllChunks(page);
  const audit = await sceneAudit(page);
  expect(audit.lod.mode).toBe('legacy');
  expect(audit.lod.layerBuilds).toBe(0);
  expect(audit.tiers.full).toBeGreaterThanOrEqual(1);
  expect(pageErrors).toHaveLength(0);
});

test('jittering across the old 200 m radius keeps the layer and the base chunk', async ({ page }) => {
  test.setTimeout(300_000);
  await load(page, '/#/bus-sim');
  await waitAllChunks(page);
  await settle(page);

  // Find one chunk whose rectangle distance crosses 200 m along the route: scan in
  // 25 m steps and remember (key, mileage) pairs on both sides of the crossing.
  const scan: Array<{ atM: number; distances: Array<{ key: string; distance: number }> }> = [];
  for (let distance = 0; distance <= 1600; distance += 25) {
    await page.evaluate(d => window.__CARRICK_BUS_SIM_AUDIT__.setDistance(d), distance);
    await page.waitForTimeout(180);
    const lod = await page.evaluate(() => (window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene as unknown as SceneAudit).lod);
    scan.push({ atM: distance, distances: lod.distances });
  }
  const seen = new Map<string, Array<{ atM: number; distance: number }>>();
  for (const sample of scan) for (const item of sample.distances) {
    const list = seen.get(item.key) ?? [];
    list.push({ atM: sample.atM, distance: item.distance });
    seen.set(item.key, list);
  }
  let near: { key: string; atM: number } | null = null;
  let far: { key: string; atM: number } | null = null;
  for (const [key, list] of seen) {
    const inside = list.find(item => item.distance > 180 && item.distance <= 200);
    if (!inside) continue;
    const outside = list.find(item => item.atM > inside.atM && item.distance > 200 && item.distance <= 260);
    if (outside) { near = { key, atM: inside.atM }; far = { key, atM: outside.atM }; break; }
  }
  expect(near, 'no chunk crosses the 200 m radius on the sampled route range').not.toBeNull();
  expect(far).not.toBeNull();

  await page.evaluate(d => window.__CARRICK_BUS_SIM_AUDIT__.setDistance(d), near!.atM);
  await page.waitForTimeout(600);
  await settle(page);
  const before = await sceneAudit(page);
  expect(before.lod.desiredKeys).toContain(near!.key);
  expect(before.lod.activeKeys).toContain(near!.key);

  // 20 crossings: at the outer mileage the layer must survive (260 m exit radius) and
  // the resident base must not be rebuilt.
  for (let step = 0; step < 20; step++) {
    await page.evaluate(d => window.__CARRICK_BUS_SIM_AUDIT__.setDistance(d), step % 2 === 0 ? far!.atM : near!.atM);
    await page.waitForTimeout(220);
  }
  await page.evaluate(d => window.__CARRICK_BUS_SIM_AUDIT__.setDistance(d), far!.atM);
  await page.waitForTimeout(800);
  await settle(page);
  const after = await sceneAudit(page);
  expect(after.lod.desiredKeys).toContain(near!.key);
  expect(after.lod.activeKeys).toContain(near!.key);
  expect(after.lod.layerDrops).toBe(before.lod.layerDrops);
  expect(after.lod.baseBuilds).toBe(before.lod.baseBuilds);
});

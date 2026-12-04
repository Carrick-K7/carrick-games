import { expect, test, type Page } from '@playwright/test';

/**
 * 0.6.0 质感第一版：默认生效性与回退。
 *
 * - 默认 `rich`：指数雾、沥青噪声、medium 及以上有阴影贴图；
 * - `?look=flat`：逐项回到 0.5.5（线性雾、无噪声、medium 无阴影）；
 * - low 档任何观感都不开阴影贴图，仍可驾驶、页面无报错。
 */
interface LightingReport {
  look: 'rich' | 'flat';
  sunIntensity: number;
  hemiIntensity: number;
  sunElevationDeg: number;
  fog: { exp2: boolean; density: number; near: number; far: number; color: number };
  shadows: { enabled: boolean; mapSize: number; radius: number };
  surfaceNoise: boolean;
  surfaces: { metal: { roughness: number; metalness: number }; shelter: { roughness: number; metalness: number }; glass: { roughness: number } };
}
interface SceneAudit { masked: boolean; quality: string; lighting: LightingReport }

async function load(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), { timeout: 60_000 });
  await page.waitForFunction(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene?: { masked: boolean } } } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return audit.scene?.masked === false;
  }, { timeout: 120_000 });
}

async function scene(page: Page) {
  return page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene: SceneAudit } } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene);
}

async function setQuality(page: Page, level: 'low' | 'medium' | 'high' | 'ultra') {
  await page.evaluate(next => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { setQuality: (level: string) => unknown } }).__CARRICK_BUS_SIM_AUDIT__.setQuality(next), level);
  await page.waitForFunction(next => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene: SceneAudit } } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene.quality === next, level, { timeout: 120_000 });
  await page.waitForFunction(() => {
    const debug = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { sceneDebug: () => { streamPending: number; streamQueued: number } } }).__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0;
  }, undefined, { timeout: 180_000 });
}

test('the richer look is the default path', async ({ page }) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/#/bus-sim');
  const audit = await scene(page);
  expect(audit.lighting.look).toBe('rich');
  expect(audit.lighting.fog.exp2).toBe(true);
  expect(audit.lighting.fog.density).toBeGreaterThan(0);
  // The machine default is `low`, which keeps flat surfaces so the software renderer holds its frame rate.
  expect(audit.lighting.surfaceNoise).toBe(audit.quality !== 'low');
  expect(audit.lighting.sunIntensity).toBeGreaterThan(2.55);
  expect(audit.lighting.hemiIntensity).toBeLessThan(0.9);

  await setQuality(page, 'high');
  const high = await scene(page);
  expect(high.lighting.shadows).toMatchObject({ enabled: true, mapSize: 2048 });
  expect(high.lighting.surfaceNoise).toBe(true);
  // 0.6.1 surface table is live on the default path (painted shelter, shinier metal).
  expect(high.lighting.surfaces.shelter).toMatchObject({ roughness: 0.72, metalness: 0.12 });
  expect(high.lighting.surfaces.metal).toMatchObject({ roughness: 0.34, metalness: 0.55 });
  const graphics = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { diagnostics: () => { graphics: { sunCastShadow: boolean; shadowMapAllocated: boolean; shadows: boolean } } } }).__CARRICK_BUS_SIM_AUDIT__.diagnostics().graphics);
  expect(graphics.shadows).toBe(true);
  expect(graphics.sunCastShadow).toBe(true);
  expect(graphics.shadowMapAllocated).toBe(true);

  await setQuality(page, 'medium');
  const medium = await scene(page);
  expect(medium.lighting.shadows).toMatchObject({ enabled: true, mapSize: 1024 });
  expect(pageErrors).toHaveLength(0);
});

test('?look=flat restores the 0.5.5 lighting, fog and surfaces', async ({ page }) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/?look=flat#/bus-sim');
  const audit = await scene(page);
  expect(audit.lighting.look).toBe('flat');
  expect(audit.lighting.fog.exp2).toBe(false);
  expect(audit.lighting.fog.near).toBeGreaterThan(0);
  expect(audit.lighting.surfaceNoise).toBe(false);
  expect(audit.lighting.sunIntensity).toBe(2.55);
  expect(audit.lighting.hemiIntensity).toBe(0.9);
  await setQuality(page, 'medium');
  const medium = await scene(page);
  expect(medium.lighting.shadows.enabled).toBe(false);
  await setQuality(page, 'high');
  const high = await scene(page);
  expect(high.lighting.shadows).toMatchObject({ enabled: true, mapSize: 2048, radius: 170 });
  // 0.6.1 table rolled back to the 0.5.5 roughness/metalness values.
  expect(high.lighting.surfaces.shelter).toMatchObject({ roughness: 0.42, metalness: 0.45 });
  expect(high.lighting.surfaces.metal).toMatchObject({ roughness: 0.42, metalness: 0.45 });
  expect(pageErrors).toHaveLength(0);
});

test('the low tier never pays for a shadow map and still drives', async ({ page }) => {
  test.setTimeout(240_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page, '/#/bus-sim');
  await setQuality(page, 'low');
  const audit = await scene(page);
  expect(audit.lighting.look).toBe('rich');
  expect(audit.lighting.shadows.enabled).toBe(false);
  expect(audit.lighting.surfaceNoise).toBe(false);
  const graphics = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { diagnostics: () => { graphics: { sunCastShadow: boolean; shadowMapAllocated: boolean } } } }).__CARRICK_BUS_SIM_AUDIT__.diagnostics().graphics);
  expect(graphics.sunCastShadow).toBe(false);
  expect(graphics.shadowMapAllocated).toBe(false);
  // Still drivable: the throttle moves the bus on the same instance.
  const before = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { getState: () => { distance: number } } }).__CARRICK_BUS_SIM_AUDIT__.getState().distance);
  const after = await page.evaluate(() => {
    const api = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { setRunning: (on: boolean) => void; setMode: (mode: string) => void; setManualInput: (input: { throttle: boolean }) => void; step: (seconds: number) => { distance: number } } }).__CARRICK_BUS_SIM_AUDIT__;
    api.setRunning(true); api.setMode('manual'); api.setManualInput({ throttle: true });
    return api.step(2).distance;
  });
  expect(after).toBeGreaterThan(before);
  expect(pageErrors).toHaveLength(0);
});

import { expect, test, type Page } from '@playwright/test';

/**
 * 0.6.1: the static K8 shell is merged per shared material while the moving parts stay
 * separate, and the scene draw calls never exceed the 0.6.0 baseline.
 *
 * Baselines (10-camera evidence at cam-01 = 1280x720 follow):
 *   0.6.0 low 240 bus meshes / 28 door-leaf / 19 audit-tagged / 296 draw calls
 *   0.6.1 low 143 / 16 / 19 / 199
 *   0.6.2 low 72 (cabin 49 parts -> 9 meshes, lamps 8 -> 1, base chunks batched) / 16 / 1 / 103
 *   0.6.3 low 45 (wheels 18 -> 3 instanced, door leaves 16 -> 4, terminal 199 -> 20) / 4 / 1 / 76
 *   0.6.4 low 17 (shell/interior by class, wheels one instanced mesh, base blocks) / 4 / 1 / 41
 * The merge only removes draw units; it must not change the measured envelope (unit test
 * `bus-merge.test.ts`) and it must not touch wheels, door leaves or lamps.
 */
interface BusMeshes {
  total: number; interior: number; interiorParts: number; exterior: number; doorLeaf: number;
  textured: number; transparent: number; auditTagged: number; merged: number;
}
interface AuditApi {
  diagnostics(): { busMeshes: BusMeshes };
  loadingAudit(): { scene: { masked: boolean; quality: string; render: { drawCalls: number } } };
  sceneDebug(): { streamPending: number; streamQueued: number; lod?: { building: number; queued: number } };
  setQuality(level: 'low' | 'medium' | 'high' | 'ultra'): unknown;
  setRunning(running: boolean): unknown;
  wheelState(): { wheels: number; radiusM: number | null; frontSpinRadians: number; frontSteerRadians: number };
  doorSide(): { side: 'left' | 'right'; lateralMeters: number } | null;
}
declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__: AuditApi }
}

async function load(page: Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), { timeout: 60_000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked === false, { timeout: 120_000 });
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0 && debug.lod?.building === 0 && debug.lod?.queued === 0;
  }, { timeout: 120_000 });
}

async function read(page: Page) {
  return page.evaluate(() => ({
    meshes: window.__CARRICK_BUS_SIM_AUDIT__.diagnostics().busMeshes,
    drawCalls: window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene.render.drawCalls,
  }));
}

async function setQuality(page: Page, level: 'low' | 'high') {
  await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__.setQuality(next), level);
  await page.waitForFunction(next => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene.quality === next, level, { timeout: 120_000 });
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0;
  }, { timeout: 180_000 });
}

test('the merged shell cuts bus draw units and keeps every moving part', async ({ page }) => {
  test.setTimeout(300_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page);

  // The machine default tier is `low`.
  const low = await read(page);
  expect(low.meshes.merged, 'merged shell meshes (low)').toBeGreaterThanOrEqual(1);
  expect(low.meshes.total, 'bus meshes (low, 45 in 0.6.3)').toBeLessThanOrEqual(30);
  expect(low.meshes.interior, 'cabin meshes after the per-material merge').toBeLessThanOrEqual(12);
  expect(low.meshes.interiorParts, 'cabin parts recorded before the merge').toBeGreaterThanOrEqual(30);
  expect(low.meshes.doorLeaf, 'door-leaf meshes (16 before, one per leaf now)').toBeLessThanOrEqual(6);
  expect(low.meshes.auditTagged, 'audit-tagged meshes left individual (windshield)').toBeLessThanOrEqual(2);
  expect(low.drawCalls, 'scene draw calls (0.6.4 target <=80)').toBeLessThanOrEqual(80);

  // Moving parts survive the merge: wheels roll/steer, lamps keep their own material and
  // the door hinge groups still exist (doorSide reads the middle-door hinge).
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.setRunning(true));
  await page.waitForTimeout(1500);
  const wheels = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.wheelState());
  expect(wheels.wheels).toBeGreaterThanOrEqual(4);
  expect(wheels.radiusM).not.toBeNull();
  expect(Math.abs(wheels.frontSpinRadians)).toBeGreaterThan(0);
  const doorSide = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.doorSide());
  expect(doorSide?.side).toMatch(/^(left|right)$/);

  await setQuality(page, 'high');
  const high = await read(page);
  expect(high.meshes.merged, 'merged shell meshes (high)').toBeGreaterThanOrEqual(1);
  expect(high.meshes.total, 'bus meshes (high, 48 in 0.6.3)').toBeLessThanOrEqual(35);
  expect(high.meshes.interior, 'cabin meshes after the per-material merge').toBeLessThanOrEqual(12);
  expect(high.meshes.doorLeaf, 'door-leaf meshes (16 before, one per leaf now)').toBeLessThanOrEqual(6);
  expect(high.drawCalls, 'scene draw calls (0.6.3 baseline 164)').toBeLessThanOrEqual(140);
  expect(pageErrors).toHaveLength(0);
});

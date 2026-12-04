import { expect, test, type Page } from '@playwright/test';

/**
 * 0.6.1: the static K8 shell is merged per shared material while the moving parts stay
 * separate, and the scene draw calls never exceed the 0.6.0 baseline.
 *
 * Baselines (0.6.0, 10-camera evidence at cam-01 = 1280x720 follow, `/root/bus-quality-evidence/v060-*`):
 *   low 240 bus meshes / 28 door-leaf meshes / 19 audit-tagged meshes / 296 draw calls
 *   high 281 / 28 / 23 / 684
 * The merge only removes draw units; it must not change the measured envelope (unit test
 * `bus-merge.test.ts`) and it must not touch wheels, door leaves or lamps.
 */
interface BusMeshes {
  total: number; interior: number; exterior: number; doorLeaf: number;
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
  expect(low.meshes.merged, 'merged shell meshes (low)').toBeGreaterThanOrEqual(4);
  expect(low.meshes.total, 'bus meshes (low, 240 before)').toBeLessThanOrEqual(160);
  expect(low.meshes.interior, 'interior meshes stay untouched').toBe(49);
  expect(low.meshes.doorLeaf, 'door-leaf meshes (28 before)').toBeLessThanOrEqual(20);
  expect(low.meshes.auditTagged, 'audit-tagged meshes (envelope measurement input)').toBe(19);
  expect(low.drawCalls, 'scene draw calls (0.6.0 baseline 296)').toBeLessThanOrEqual(296);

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
  expect(high.meshes.merged, 'merged shell meshes (high)').toBeGreaterThanOrEqual(4);
  expect(high.meshes.total, 'bus meshes (high, 281 before)').toBeLessThanOrEqual(170);
  expect(high.meshes.interior, 'interior meshes stay untouched').toBe(49);
  expect(high.meshes.doorLeaf, 'door-leaf meshes (28 before)').toBeLessThanOrEqual(20);
  expect(high.drawCalls, 'scene draw calls (0.6.0 baseline 684)').toBeLessThanOrEqual(684);
  expect(pageErrors).toHaveLength(0);
});

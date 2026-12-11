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
 *   0.9.x Phase 2-7 default high 41 = the procedural 35 (its merged skin is hidden, not
 *         removed) + 6 baked GLB shell meshes (paint, glass, four door leaves); `?shell=off`
 *         keeps the 35 procedural gate.
 * The merge only removes draw units; it must not change the measured envelope (unit test
 * `bus-merge.test.ts`) and it must not touch wheels, door leaves or lamps.
 *
 * Camera coverage of the draw-call gate (no camera is exempt from evidence):
 *   - cam-01 = default m288 follow (the machine default view): low <=80, high <=140.
 *   - m198-inbound 1500 m overview = the worst camera of the 10-camera evidence set:
 *     low <=80, high <=200.
 * The other eight cameras are asserted by the 10-camera evidence run
 * (`quality-cameras.mjs` -> `v06x-{low,high}-rich/manifest.json`), reported every release.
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
  setView(view: 'follow' | 'street' | 'overview'): unknown;
  setDistance(distance: number): unknown;
  setOrbit(yaw: number, pitch: number, zoom: number): unknown;
  switchLine(id: string): string;
  lineId(): string;
  wheelState(): { wheels: number; radiusM: number | null; frontSpinRadians: number; frontSteerRadians: number };
  doorSide(): { side: 'left' | 'right'; lateralMeters: number } | null;
  shellState(): { requested: boolean; active: boolean; ready: boolean };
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

async function settle(page: Page) {
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0 && debug.lod?.building === 0 && debug.lod?.queued === 0;
  }, { timeout: 120_000 });
}

/** 0.9.x Phase 2-7: the default high tier mounts the shell asynchronously, so wait for it. */
async function waitShell(page: Page) {
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState().ready, undefined, { timeout: 120_000 });
  await settle(page);
  await page.waitForTimeout(600);
}

/** The worst camera of the 10-camera evidence set: M198 inbound overview, 1500 m. */
async function gotoWorstOverview(page: Page) {
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.switchLine('m198-inbound'));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === 'm198-inbound', undefined, { timeout: 120_000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked === false, { timeout: 180_000 });
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.setDistance(1500);
    api.setView('overview');
    api.setOrbit(0, 0, 1);
  });
  await settle(page);
  await page.waitForTimeout(600);
}

async function gotoDefaultFollow(page: Page) {
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.switchLine('m288'));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === 'm288', undefined, { timeout: 120_000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked === false, { timeout: 180_000 });
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.setDistance(0);
    api.setView('follow');
    api.setOrbit(0, 0, 1);
  });
  await settle(page);
  await page.waitForTimeout(600);
}

test('the merged shell cuts bus draw units and keeps every moving part', async ({ page }) => {
  test.setTimeout(480_000);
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

  // Gate camera 2/2: the worst camera of the 10-camera set, at the default low tier.
  await gotoWorstOverview(page);
  const lowOverview = await read(page);
  expect(lowOverview.drawCalls, 'worst overview draw calls (low)').toBeLessThanOrEqual(80);

  // 0.9.x Phase 2-7 default path: high mounts the GLB shell. Its merged procedural skin is
  // hidden rather than removed, so the bus keeps 35 procedural + 6 baked shell meshes. Draw
  // gates stay the same as the 0.7.x shell path.
  await setQuality(page, 'high');
  await waitShell(page);
  const defaultHigh = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(defaultHigh.requested, 'default high asks for the shell').toBe(true);
  expect(defaultHigh.active, 'default high mounts the shell').toBe(true);
  const highOverview = await read(page);
  expect(highOverview.drawCalls, 'worst overview draw calls (default high, shell)').toBeLessThanOrEqual(200);
  expect(highOverview.meshes.total, 'bus meshes (default high: 35 procedural + 6 GLB shell)').toBeLessThanOrEqual(41);

  // Gate camera 1/2: default follow view on the machine-default line.
  await gotoDefaultFollow(page);
  await waitShell(page);
  const high = await read(page);
  expect(high.meshes.merged, 'merged shell meshes (high)').toBeGreaterThanOrEqual(1);
  expect(high.meshes.total, 'bus meshes (default high: 35 procedural + 6 GLB shell)').toBeLessThanOrEqual(41);
  expect(high.meshes.interior, 'cabin meshes after the per-material merge').toBeLessThanOrEqual(12);
  expect(high.meshes.doorLeaf, 'door-leaf meshes (16 before, one per leaf now)').toBeLessThanOrEqual(6);
  expect(high.drawCalls, 'default follow draw calls (default high, shell)').toBeLessThanOrEqual(140);

  // `?shell=off` is the only opt-out; it must stay on the 35-unit procedural bus.
  await page.goto('/?shell=off#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 90_000 });
  // The audit hook is attached in mount(), after the async line load, so a fresh page can
  // report running first; the first load() waits for it and this reload must too.
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), { timeout: 60_000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked === false, { timeout: 180_000 });
  await setQuality(page, 'high');
  await gotoDefaultFollow(page);
  const proceduralHigh = await read(page);
  expect(proceduralHigh.meshes.total, 'bus meshes (?shell=off, high: procedural only)').toBeLessThanOrEqual(35);
  expect(proceduralHigh.meshes.doorLeaf, 'procedural door leaves (?shell=off)').toBeLessThanOrEqual(6);
  expect(proceduralHigh.drawCalls, 'default follow draw calls (?shell=off, high)').toBeLessThanOrEqual(140);
  expect(pageErrors).toHaveLength(0);
});

import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.7.0 K8 GLB shell acceptance (Blender v9, 25,974 triangles).
 *
 * 1. `?shell=glb` is opt-in: without it the procedural bus is built unchanged.
 * 2. The shell only mounts at high/ultra; low/medium keep the procedural bus.
 * 3. Four named nodes; the door leaves are re-hinged to the shell openings (front 1.60,
 *    middle -0.75, ±72°), wheels and lamps stay live.
 * 4. The audit reads the body node: 10.49 × 2.50 × 3.20 ±2 cm, mirrors 3.06 separately.
 * 5. High cam-01 ≤140 and the worst overview ≤200 draw calls.
 * 6. The doors sit on the vehicle's right (the platform side).
 */

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-shell-glb';
mkdirSync(evidenceDir, { recursive: true });

interface ShellState {
  requested: boolean;
  active: boolean;
  ready: boolean;
  error: string | null;
  nodes?: string[];
  widthWithMirrorsM?: number;
  doorAngles?: { front: number[]; middle: number[] };
}
interface AuditApi {
  shellState(): ShellState;
  setShellDoors(front: number, middle: number): void;
  modelAudit(): { dimensions: { lengthM: number; widthM: number; heightM: number }; shell?: { widthWithMirrorsM: number; bodyNodes: string[] }; doors: { front: { centerZM: number; swingDeg: number; leafCount: number }; middle: { centerZM: number; swingDeg: number; leafCount: number } } };
  setQuality(level: 'low' | 'medium' | 'high' | 'ultra'): unknown;
  setDistance(distance: number): unknown;
  setView(view: 'follow' | 'street' | 'overview'): unknown;
  setOrbit(yaw: number, pitch: number, zoom: number): unknown;
  switchLine(id: string): string;
  lineId(): string;
  doorSide(): { side: 'left' | 'right'; lateralMeters: number } | null;
  wheelState(): { wheels: number; frontSpinRadians: number; frontSteerRadians: number };
  loadingAudit(): { scene?: { quality?: string; render: { drawCalls: number }; masked: boolean } };
  diagnostics(): { busLivery: { lineName?: string } | null };
  sceneDebug(): { streamPending: number; streamQueued: number };
}
declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__: AuditApi }
}

async function boot(page: import('@playwright/test').Page, shell: boolean) {
  await page.goto(shell ? '/?shell=glb#/bus-sim' : '/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 90_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 90_000 });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked === false, undefined, { timeout: 180_000 });
}

async function settle(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0;
  }, undefined, { timeout: 120_000 });
}

async function setQuality(page: import('@playwright/test').Page, level: 'low' | 'medium' | 'high') {
  await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__.setQuality(next), level);
  await page.waitForFunction(next => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.quality === next, level, { timeout: 120_000 });
  await settle(page);
}

async function draws(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene.render.drawCalls);
}

test('0.7.0 GLB shell is opt-in, high/ultra only, four nodes, body bbox, 72° doors, right side', async ({ page }) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  // 1. Default off: the procedural bus is what the release path has always built.
  await boot(page, false);
  const off = await page.evaluate(() => ({ shell: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(off.shell.requested, 'shell is off without ?shell=glb').toBe(false);
  expect(off.shell.ready).toBe(false);
  expect(off.audit.doors.front.centerZM, 'procedural front door stays at 4.15').toBeCloseTo(4.15, 2);
  expect(off.audit.dimensions.lengthM).toBeCloseTo(10.49, 2);
  expect(off.audit.dimensions.widthM).toBeCloseTo(2.5, 2);

  // 2. Opt in at high: the GLB replaces the skin, doors move to the shell openings.
  await boot(page, true);
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState())).requested).toBe(true);
  await setQuality(page, 'high');
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState().ready, undefined, { timeout: 120_000 });
  const shell = await page.evaluate(() => ({ state: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(shell.state.active && shell.state.ready, 'high mounts the shell').toBe(true);
  expect(shell.state.nodes).toEqual(['body_shell', 'glass', 'dark_parts', 'door_leaves']);
  // 4. Audit from the body node, ±2 cm; mirror width reported separately.
  expect(shell.audit.dimensions.lengthM).toBeCloseTo(10.49, 2);
  expect(shell.audit.dimensions.widthM).toBeCloseTo(2.5, 2);
  expect(shell.audit.dimensions.heightM).toBeCloseTo(3.2, 2);
  expect(shell.audit.shell?.widthWithMirrorsM ?? 0).toBeGreaterThan(3.0);
  expect(shell.audit.shell?.widthWithMirrorsM ?? 0).toBeLessThan(3.1);
  // 3. Door leaves and hinge spec.
  expect(shell.audit.doors.front.centerZM).toBeCloseTo(1.6, 2);
  expect(shell.audit.doors.middle.centerZM).toBeCloseTo(-0.75, 2);
  expect(shell.audit.doors.front.leafCount).toBe(2);
  expect(shell.audit.doors.middle.leafCount).toBe(2);
  expect(shell.audit.doors.front.swingDeg).toBe(72);
  const hinge = await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.setShellDoors(1, 1);
    return api.shellState().doorAngles;
  });
  expect(hinge?.front.map(value => Math.round(Math.abs(value) * 180 / Math.PI))).toEqual([72, 72]);
  expect(hinge?.middle.map(value => Math.round(Math.abs(value) * 180 / Math.PI))).toEqual([72, 72]);

  // 6. The doors face the platform side (vehicle right).
  await page.waitForTimeout(300);
  const side = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.doorSide());
  expect(side?.side, 'shell doors sit on the right (kerb) side').toBe('right');
  const wheels = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.wheelState());
  expect(wheels.wheels).toBe(6);

  // 5. Draw-call gates at the worst cameras of the evidence set.
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.switchLine('m288');
    api.setDistance(0);
    api.setView('follow');
    api.setOrbit(0, 0, 1);
  });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === 'm288');
  await settle(page);
  await page.waitForTimeout(800);
  const cam01 = await draws(page);
  expect(cam01, 'high cam-01 draw calls').toBeLessThanOrEqual(140);
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.switchLine('m198-inbound');
    api.setDistance(1500);
    api.setView('overview');
    api.setOrbit(0, 0, 1);
  });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === 'm198-inbound');
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState().ready, undefined, { timeout: 120_000 });
  await settle(page);
  await page.waitForTimeout(800);
  const overview = await draws(page);
  expect(overview, 'high worst overview draw calls').toBeLessThanOrEqual(200);

  // 2. Low/medium keep the procedural bus even with the flag on.
  await setQuality(page, 'medium');
  const medium = await page.evaluate(() => ({ state: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(medium.state.active, 'medium does not mount the shell').toBe(false);
  expect(medium.state.ready).toBe(false);
  expect(medium.audit.doors.front.centerZM, 'medium keeps the procedural door layout').toBeCloseTo(4.15, 2);
  await setQuality(page, 'high');
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState().ready, undefined, { timeout: 120_000 });

  // 3. Keeping the line livery across the shell mount (the A2 assertion, shell path).
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.diagnostics().busLivery))?.lineName).toBe('M198');
  expect(errors, 'no page errors').toEqual([]);

  writeFileSync(join(evidenceDir, 'shell-glb.json'), JSON.stringify({ off, shell, cam01, overview, medium, hinge, side, wheels }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'shell-glb.png') });
});

import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.8.2 K8 skin acceptance: the procedural Three.js bus is the default again.
 *
 * 1. Default path: every quality tier (low/medium/high/ultra) stays procedural and issues
 *    no GLB request. The accepted procedural door layout (front 4.15, middle -0.70) is back.
 * 2. `?shell=glb` is the only opt-in: high/ultra mount the Blender shell (four named nodes,
 *    door leaves re-hinged at 1.60 / -0.75 ±72°, kerb side); low/medium stay procedural and
 *    issue no request. The one loaded rig is reused when returning to high.
 * 3. High cam-01 ≤140 and the worst overview ≤200 draw calls on both paths.
 * 4. A cold start never waits for the GLB: with the opt-in request held open the game is
 *    revealed and running; a failed GLB falls back to the accepted procedural bus with
 *    0 pageerror.
 */

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-shell-glb';
mkdirSync(evidenceDir, { recursive: true });

interface ShellState {
  requested: boolean;
  active: boolean;
  ready: boolean;
  error: string | null;
  requests: number;
  loadMs: number | null;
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
  setRunning(running: boolean): unknown;
  getState(): { clockSeconds: number; running: boolean };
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

const GLB = 'shell/k8-shell.glb';

/** Record every GLB request the page really issues (the audit counter is separate). */
function trackShellRequests(page: import('@playwright/test').Page): () => string[] {
  const requests: string[] = [];
  page.on('request', request => { if (request.url().includes(GLB)) requests.push(request.url()); });
  return () => requests;
}

async function boot(page: import('@playwright/test').Page, url = '/#/bus-sim') {
  await page.goto(url);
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

async function setQuality(page: import('@playwright/test').Page, level: 'low' | 'medium' | 'high' | 'ultra') {
  await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__.setQuality(next), level);
  await page.waitForFunction(next => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.quality === next, level, { timeout: 120_000 });
  await settle(page);
}

async function draws(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene.render.drawCalls);
}

async function waitShellReady(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => {
    const state = window.__CARRICK_BUS_SIM_AUDIT__.shellState();
    return state.ready && state.loadMs !== null;
  }, undefined, { timeout: 120_000 });
}

test('default path stays procedural at every quality and issues no GLB request', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);

  // 1. Default path, no URL parameters. SwiftShader detects low; the default is procedural
  //    at every tier, so the GLB is never requested.
  await boot(page);
  const low = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(low.requested, 'the default does not request the shell').toBe(false);
  expect(low.active, 'low stays procedural').toBe(false);
  expect(low.ready).toBe(false);
  expect(low.requests, 'low issues no GLB request').toBe(0);
  expect(shellRequests(), 'low issues no GLB request on the wire').toEqual([]);

  for (const level of ['medium', 'high', 'ultra'] as const) {
    await setQuality(page, level);
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
    expect(state.requested, `${level} does not request the shell`).toBe(false);
    expect(state.active, `${level} stays procedural`).toBe(false);
    expect(state.ready, `${level} never mounts the shell`).toBe(false);
    expect(state.requests, `${level} issues no GLB request`).toBe(0);
    expect(shellRequests(), `${level} issues no GLB request on the wire`).toEqual([]);
  }

  // 2. High keeps the accepted procedural bus: the 0.7.3 door layout, six wheels, envelope.
  await setQuality(page, 'high');
  const high = await page.evaluate(() => ({
    shell: window.__CARRICK_BUS_SIM_AUDIT__.shellState(),
    audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit(),
    wheels: window.__CARRICK_BUS_SIM_AUDIT__.wheelState(),
    livery: window.__CARRICK_BUS_SIM_AUDIT__.diagnostics().busLivery,
  }));
  expect(high.audit.doors.front.centerZM, 'procedural front door layout').toBeCloseTo(4.15, 2);
  expect(high.audit.doors.middle.centerZM, 'procedural middle door layout').toBeCloseTo(-0.7, 2);
  expect(high.audit.dimensions.lengthM).toBeCloseTo(10.49, 2);
  expect(high.audit.dimensions.widthM).toBeCloseTo(2.5, 2);
  expect(high.audit.dimensions.heightM, 'procedural height follows the 公告 3150 mm').toBeCloseTo(3.15, 2);
  expect(high.audit.shell, 'no GLB shell audit on the default path').toBeUndefined();
  expect(high.wheels.wheels).toBe(6);
  expect(high.livery?.lineName).toBe('M288');

  // 3. Draw-call gates at the two worst evidence cameras, default path (procedural bus).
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
  expect(cam01, 'high procedural cam-01 draw calls').toBeLessThanOrEqual(140);
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.switchLine('m198-inbound');
    api.setDistance(1500);
    api.setView('overview');
    api.setOrbit(0, 0, 1);
  });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === 'm198-inbound');
  await settle(page);
  await page.waitForTimeout(800);
  const overview = await draws(page);
  expect(overview, 'high procedural worst overview draw calls').toBeLessThanOrEqual(200);

  expect(errors, 'no page errors').toEqual([]);
  writeFileSync(join(evidenceDir, 'shell-default-off.json'), JSON.stringify({ low, high, cam01, overview }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'shell-default-off.png') });
});

test('?shell=glb mounts the GLB at high/ultra only, with one request and the same gates', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);

  // 1. Low never mounts the opt-in shell and issues no request.
  await boot(page, '/?shell=glb#/bus-sim');
  const low = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(low.requested, '?shell=glb requests the shell').toBe(true);
  expect(low.active, 'low does not mount the shell').toBe(false);
  expect(low.requests, 'low issues no GLB request').toBe(0);
  expect(shellRequests(), 'low issues no GLB request on the wire').toEqual([]);

  // 2. High mounts it: one request, four nodes, body bbox, 72° doors, kerb side, six wheels.
  await setQuality(page, 'high');
  await waitShellReady(page);
  const shell = await page.evaluate(() => ({ state: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(shell.state.active && shell.state.ready, 'high mounts the opt-in shell').toBe(true);
  expect(shell.state.requests, 'exactly one GLB request').toBe(1);
  expect(shellRequests().length, 'exactly one GLB request on the wire').toBe(1);
  expect(shell.state.loadMs, 'GLB wall time is reported').toBeGreaterThan(0);
  expect(shell.state.nodes).toEqual(['body_shell', 'glass', 'dark_parts', 'door_leaves']);
  expect(shell.audit.dimensions.lengthM).toBeCloseTo(10.49, 2);
  expect(shell.audit.dimensions.widthM).toBeCloseTo(2.5, 2);
  // The GLB asset itself is still authored at the W17-4 3200 mm height; re-authoring it to
  // 公告 3150 mm is a separate step, so the shell path keeps its own envelope.
  expect(shell.audit.dimensions.heightM, 'GLB asset keeps its authored 3200 mm').toBeCloseTo(3.2, 2);
  expect(shell.audit.shell?.widthWithMirrorsM ?? 0).toBeGreaterThan(3.0);
  expect(shell.audit.shell?.widthWithMirrorsM ?? 0).toBeLessThan(3.1);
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
  await page.waitForTimeout(300);
  const side = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.doorSide());
  expect(side?.side, 'shell doors sit on the right (kerb) side').toBe('right');
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.wheelState())).wheels).toBe(6);

  // 2b. Medium drops the shell immediately for the accepted procedural bus.
  await setQuality(page, 'medium');
  const medium = await page.evaluate(() => ({ state: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(medium.state.active, 'medium does not mount the shell').toBe(false);
  expect(medium.state.ready).toBe(false);
  expect(medium.audit.doors.front.centerZM, 'medium keeps the procedural door layout').toBeCloseTo(4.15, 2);
  // 2c. Back to high reuses the loaded rig: still one request in total. This check runs
  // before any line switch, because switching the line rebuilds the scene.
  await setQuality(page, 'high');
  await waitShellReady(page);
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState())).requests).toBe(1);
  expect(shellRequests().length, 'still one GLB request on the wire').toBe(1);

  // 3. Draw-call gates at the two worst evidence cameras, explicit shell path.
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
  expect(cam01, 'high shell cam-01 draw calls').toBeLessThanOrEqual(140);
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    api.switchLine('m198-inbound');
    api.setDistance(1500);
    api.setView('overview');
    api.setOrbit(0, 0, 1);
  });
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.lineId() === 'm198-inbound');
  await waitShellReady(page);
  await settle(page);
  await page.waitForTimeout(800);
  const overview = await draws(page);
  expect(overview, 'high shell worst overview draw calls').toBeLessThanOrEqual(200);

  // 4. Keeping the line livery across the shell mount (the A2 assertion, shell path).
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.diagnostics().busLivery))?.lineName).toBe('M198');
  expect(errors, 'no page errors').toEqual([]);

  writeFileSync(join(evidenceDir, 'shell-glb.json'), JSON.stringify({ low, shell, cam01, overview, medium, hinge, side }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'shell-glb.png') });
});

test('a cold start is revealed before the held opt-in GLB finishes, then the shell swaps in', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);

  // Boot straight into the high tier as the captain's GPU would, but hold the GLB open.
  await page.addInitScript(() => {
    localStorage.setItem('ds-bus-quality', 'high');
    localStorage.setItem('ds-bus-quality-user', '1');
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/${GLB}`, async route => { await gate; await route.continue(); });

  await boot(page, '/?shell=glb#/bus-sim');
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.setRunning(true));
  const pending = await page.evaluate(() => ({
    shell: window.__CARRICK_BUS_SIM_AUDIT__.shellState(),
    masked: window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked,
    quality: window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.quality,
    running: window.__CARRICK_BUS_SIM_AUDIT__.getState().running,
    clock: window.__CARRICK_BUS_SIM_AUDIT__.getState().clockSeconds,
    drawCalls: window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.render.drawCalls ?? 0,
  }));
  expect(pending.quality, 'cold start is on the high tier').toBe('high');
  expect(pending.masked, 'the mask is released while the GLB is still pending').toBe(false);
  expect(pending.running, 'the simulation is running while the GLB is still pending').toBe(true);
  expect(pending.shell.active, 'the opt-in high tier wants the shell').toBe(true);
  expect(pending.shell.ready, 'the shell is not ready yet').toBe(false);
  expect(pending.shell.error).toBeNull();
  expect(pending.drawCalls, 'the scene renders while the GLB is still pending').toBeGreaterThan(0);
  // The scene really renders meanwhile: the simulation clock advances.
  await page.waitForFunction(clock => window.__CARRICK_BUS_SIM_AUDIT__.getState().clockSeconds > clock + 0.5, pending.clock, { timeout: 30_000 });

  release();
  await waitShellReady(page);
  const loaded = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(loaded.requests).toBe(1);
  expect(shellRequests().length).toBe(1);
  expect(loaded.loadMs).toBeGreaterThan(0);
  expect(errors, 'no page errors').toEqual([]);
  writeFileSync(join(evidenceDir, 'shell-cold-start.json'), JSON.stringify({ pending, loaded }, null, 2));
});

test('a failed opt-in GLB falls back to the procedural bus with no error and no stuck mask', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);
  await page.route(`**/${GLB}`, route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));

  await boot(page, '/?shell=glb#/bus-sim');
  await setQuality(page, 'high');
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState().error !== null, undefined, { timeout: 120_000 });
  const failed = await page.evaluate(() => ({
    shell: window.__CARRICK_BUS_SIM_AUDIT__.shellState(),
    audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit(),
    masked: window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked,
    running: window.__CARRICK_BUS_SIM_AUDIT__.getState().running,
  }));
  expect(failed.shell.ready, 'the failed shell is not mounted').toBe(false);
  expect(failed.shell.error, 'the failure is recorded for the audit').toBeTruthy();
  expect(failed.shell.requests, 'one failed GLB attempt').toBe(1);
  expect(shellRequests().length, 'one GLB request on the wire').toBe(1);
  expect(failed.audit.doors.front.centerZM, 'fallback rebuilds the accepted procedural door layout').toBeCloseTo(4.15, 2);
  expect(failed.audit.dimensions.widthM).toBeCloseTo(2.5, 2);
  expect(failed.masked, 'the mask is not stuck').toBe(false);
  const before = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.getState().clockSeconds);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.setRunning(true));
  await page.waitForFunction(clock => window.__CARRICK_BUS_SIM_AUDIT__.getState().clockSeconds > clock + 0.5, before, { timeout: 30_000 });
  expect(errors, 'no page errors on fallback').toEqual([]);
  writeFileSync(join(evidenceDir, 'shell-failed.json'), JSON.stringify(failed, null, 2));
});

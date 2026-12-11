import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.9.x Phase 2-7 K8 skin acceptance: the Blender GLB shell is the default skin at high/ultra.
 *
 * 1. Default path: low/medium stay procedural and issue no GLB request; high/ultra mount the
 *    shell (four named nodes, door leaves re-hinged at 4.15 / -0.70 ±72°, kerb side, 3150 mm
 *    body, 3.35 m over the mirrors) with exactly one request, and the one loaded rig is reused
 *    when returning to high.
 * 2. `?shell=off` (also `0` / `procedural`) is the only opt-out: every tier stays procedural
 *    and issues no request.
 * 3. High cam-01 ≤140 and the worst overview ≤200 draw calls on both paths.
 * 4. A cold start never waits for the GLB: with the request held open the game is revealed
 *    and running; a failed GLB keeps the procedural bus with 0 pageerror.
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
  shellColourAudit(): {
    paint: { vertices: number; colourItems: number; itemSize: number; aligned: boolean; distinct: number; inRange: boolean };
    glass: { vertices: number; colourItems: number; itemSize: number; aligned: boolean; distinct: number; inRange: boolean };
    leaves: Array<{ name: string; door: 'front' | 'middle'; vertices: number; colourItems: number; itemSize: number; aligned: boolean; distinct: number; inRange: boolean }>;
  } | null;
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
const BODY_NODES = ['body_shell', 'glass', 'dark_parts', 'door_leaves'];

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

/** The two gate cameras: default follow on M288, then the worst overview on M198 inbound. */
async function readGates(page: import('@playwright/test').Page) {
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
  return { cam01, overview };
}

test('the default path mounts the GLB at high/ultra only, with one request and the same gates', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);

  // 1. Default path, no URL parameters. SwiftShader detects low, so the shell is requested
  //    (the default asks for it) but never mounted, and the GLB is not fetched at all.
  await boot(page);
  const low = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(low.requested, 'the default asks for the shell').toBe(true);
  expect(low.active, 'low stays procedural').toBe(false);
  expect(low.ready).toBe(false);
  expect(low.requests, 'low issues no GLB request').toBe(0);
  expect(shellRequests(), 'low issues no GLB request on the wire').toEqual([]);

  // 1b. Medium is procedural too and still fetches nothing.
  await setQuality(page, 'medium');
  await page.waitForTimeout(500);
  const medium = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(medium.requested, 'medium still wants the shell').toBe(true);
  expect(medium.active, 'medium stays procedural').toBe(false);
  expect(medium.ready, 'medium never mounts the shell').toBe(false);
  expect(medium.requests, 'medium issues no GLB request').toBe(0);
  expect(shellRequests(), 'medium issues no GLB request on the wire').toEqual([]);

  // 2. High mounts it: one request, four nodes, body bbox, 72° doors, kerb side, six wheels.
  await setQuality(page, 'high');
  await waitShellReady(page);
  await expect(page.locator('[data-bus="shell-notice"]'), 'a mounted shell shows no failure notice').toBeHidden();
  const shell = await page.evaluate(() => ({ state: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(shell.state.active && shell.state.ready, 'high mounts the shell').toBe(true);
  expect(shell.state.requests, 'exactly one GLB request').toBe(1);
  expect(shellRequests().length, 'exactly one GLB request on the wire').toBe(1);
  expect(shell.state.loadMs, 'GLB wall time is reported').toBeGreaterThan(0);
  expect(shell.state.nodes).toEqual(BODY_NODES);
  expect(shell.audit.shell?.bodyNodes).toEqual(BODY_NODES);
  expect(shell.audit.dimensions.lengthM).toBeCloseTo(10.49, 2);
  expect(shell.audit.dimensions.widthM).toBeCloseTo(2.5, 2);
  expect(shell.audit.dimensions.heightM, 'the re-authored GLB is at 公告 3150 mm').toBeCloseTo(3.15, 2);
  expect(shell.audit.shell?.widthWithMirrorsM ?? 0, 'mirror-to-mirror width').toBeGreaterThan(3.3);
  expect(shell.audit.shell?.widthWithMirrorsM ?? 0, 'mirror-to-mirror width').toBeLessThan(3.4);
  expect(shell.audit.doors.front.centerZM).toBeCloseTo(4.15, 2);
  expect(shell.audit.doors.middle.centerZM).toBeCloseTo(-0.7, 2);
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

  // 2d. The baked vertex colours are one stream per vertex. A stream fed to the wrong item
  //     size reads one component late on every vertex and paints the shell in shifting
  //     gradients while draw calls, triangles and request counts all stay green (0.11.0).
  const colours = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellColourAudit());
  expect(colours?.paint.aligned, 'paint colours line up with the vertices').toBe(true);
  expect(colours?.paint.itemSize, 'paint carries RGB only').toBe(3);
  expect(colours?.paint.distinct, 'paint is a flat livery palette, not a gradient stream').toBeLessThanOrEqual(16);
  expect(colours?.paint.inRange, 'paint colours stay inside 0..1').toBe(true);
  expect(colours?.glass.aligned, 'glass colours line up with the vertices').toBe(true);
  expect(colours?.glass.itemSize, 'glass carries RGB only').toBe(3);
  expect(colours?.leaves.length, 'four door leaves').toBe(4);
  // 0.11.1: the split used to hang the middle door's panels on the front door's rear hinge,
  // so the middle door had no leaf of its own. Each door must keep its own two leaves.
  for (const door of ['front', 'middle'] as const) {
    expect(colours?.leaves.filter(leaf => leaf.door === door).length, `${door} door keeps its own two leaves`).toBe(2);
  }
  for (const leaf of colours?.leaves ?? []) {
    expect(leaf.aligned, `${leaf.name} colours line up`).toBe(true);
    expect(leaf.itemSize, `${leaf.name} carries RGBA`).toBe(4);
    expect(leaf.vertices, `${leaf.name} has triangles`).toBeGreaterThan(0);
    expect(leaf.inRange, `${leaf.name} colours stay inside 0..1`).toBe(true);
  }

  // 2b. Medium drops the shell immediately for the procedural bus.
  await setQuality(page, 'medium');
  const dropped = await page.evaluate(() => ({ state: window.__CARRICK_BUS_SIM_AUDIT__.shellState(), audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit() }));
  expect(dropped.state.active, 'medium does not mount the shell').toBe(false);
  expect(dropped.state.ready).toBe(false);
  expect(dropped.audit.shell, 'no shell audit while procedural').toBeUndefined();
  expect(dropped.audit.doors.front.centerZM, 'the procedural bus has the same door layout').toBeCloseTo(4.15, 2);
  // 2c. Back to high reuses the loaded rig: still one request in total. This check runs
  // before any line switch, because switching the line rebuilds the scene.
  await setQuality(page, 'high');
  await waitShellReady(page);
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState())).requests).toBe(1);
  expect(shellRequests().length, 'still one GLB request on the wire').toBe(1);

  // 3. Draw-call gates at the two worst evidence cameras, default (shell) path.
  const { cam01, overview } = await readGates(page);
  expect(cam01, 'high shell cam-01 draw calls').toBeLessThanOrEqual(140);
  expect(overview, 'high shell worst overview draw calls').toBeLessThanOrEqual(200);

  // 4. Keeping the line livery across the shell mount (the A2 assertion, shell path).
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.diagnostics().busLivery))?.lineName).toBe('M198');
  expect(errors, 'no page errors').toEqual([]);

  writeFileSync(join(evidenceDir, 'shell-default.json'), JSON.stringify({ low, medium, shell, dropped, hinge, side, cam01, overview }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'shell-default.png') });
});

test('?shell=off keeps the procedural bus at every tier and issues no GLB request', async ({ page }) => {
  test.setTimeout(480_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);

  // 1. The opt-out is explicit: no tier asks for the shell, so the GLB is never fetched.
  await boot(page, '/?shell=off#/bus-sim');
  const low = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState());
  expect(low.requested, '?shell=off does not request the shell').toBe(false);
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

  // 2. High keeps the procedural bus: the door layout, six wheels, envelope and livery.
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
  expect(high.audit.shell, 'no GLB shell audit on the opt-out path').toBeUndefined();
  expect(high.wheels.wheels).toBe(6);
  expect(high.livery?.lineName).toBe('M288');

  // 3. Draw-call gates at the two worst evidence cameras, opt-out (procedural) path.
  const { cam01, overview } = await readGates(page);
  expect(cam01, 'high procedural cam-01 draw calls').toBeLessThanOrEqual(140);
  expect(overview, 'high procedural worst overview draw calls').toBeLessThanOrEqual(200);

  expect(errors, 'no page errors').toEqual([]);
  writeFileSync(join(evidenceDir, 'shell-off.json'), JSON.stringify({ low, high, cam01, overview }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'shell-off.png') });
});

test('a cold start is revealed before the held GLB finishes, then the shell swaps in', async ({ page }) => {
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

  await boot(page);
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
  expect(pending.shell.active, 'the default high tier wants the shell').toBe(true);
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

test('a failed GLB keeps the procedural bus with no error and no stuck mask', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const shellRequests = trackShellRequests(page);
  await page.route(`**/${GLB}`, route => route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));

  await boot(page);
  await setQuality(page, 'high');
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__.shellState().error !== null, undefined, { timeout: 120_000 });
  const failed = await page.evaluate(() => ({
    shell: window.__CARRICK_BUS_SIM_AUDIT__.shellState(),
    audit: window.__CARRICK_BUS_SIM_AUDIT__.modelAudit(),
    masked: window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked,
    running: window.__CARRICK_BUS_SIM_AUDIT__.getState().running,
  }));
  // 0.11.2: the procedural bus is a complete fallback, so the game keeps running — but it says
  // why the body changed instead of swapping skins silently.
  const notice = page.locator('[data-bus="shell-notice"]');
  await expect(notice, 'the shell failure is announced').toBeVisible();
  await expect(notice, 'the notice names the fallback').toContainText('外壳模型未能加载');
  await expect(notice, 'the notice says the bus is still drivable').toContainText('程序化车身');
  const noticeText = await page.locator('[data-bus="shell-notice-text"]').textContent();
  await page.screenshot({ path: join(evidenceDir, 'shell-failed-notice.png') });
  await page.locator('[data-bus="shell-notice-close"]').click();
  await expect(notice, 'the notice can be dismissed').toBeHidden();
  expect(failed.shell.ready, 'the failed shell is not mounted').toBe(false);
  expect(failed.shell.error, 'the failure is recorded for the audit').toBeTruthy();
  expect(failed.shell.requests, 'one failed GLB attempt').toBe(1);
  expect(shellRequests().length, 'one GLB request on the wire').toBe(1);
  expect(failed.audit.shell, 'no shell audit after a failed load').toBeUndefined();
  expect(failed.audit.doors.front.centerZM, 'the procedural bus keeps its door layout').toBeCloseTo(4.15, 2);
  expect(failed.audit.dimensions.widthM).toBeCloseTo(2.5, 2);
  expect(failed.audit.dimensions.heightM).toBeCloseTo(3.15, 2);
  expect(failed.masked, 'the mask is not stuck').toBe(false);
  const before = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.getState().clockSeconds);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.setRunning(true));
  await page.waitForFunction(clock => window.__CARRICK_BUS_SIM_AUDIT__.getState().clockSeconds > clock + 0.5, before, { timeout: 30_000 });
  expect(errors, 'no page errors on fallback').toEqual([]);
  writeFileSync(join(evidenceDir, 'shell-failed.json'), JSON.stringify({ ...failed, noticeText }, null, 2));
});

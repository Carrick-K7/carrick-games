import { expect, type Page } from '@playwright/test';

// Only the localhost hook used by these waits. Keep this declaration local to the
// module: individual specs probe different parts of the same diagnostic interface.
declare const window: { __CARRICK_BUS_SIM_AUDIT__?: {
  loadingAudit(): {
    scene: { masked: boolean; dataLoaded: number; dataTotal: number } | null;
    metrics: { drivableAt: number | null; firstRoadFrameAt: number | null };
  };
  sceneDebug(): { lastDistance: number; streamPending: number; streamQueued: number; lod?: { building: number; queued: number } };
  diagnostics(): { camera: { distanceToBusMeters: number; frameDeltaSeconds: number } };
  getState(): { distance: number } | null;
  frames(): number;
  lineId(): string;
  switchLine(id: string): string;
  setDistance(distance: number): { distance: number };
  stopAudit(): { stops: { sequence: number }[] } | null;
} };

// The Shell can report running before the asynchronous line load attaches the hook.
export async function waitForBusAudit(page: Page, timeout: number) {
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout });
}

export async function waitForUnmaskedScene(page: Page, timeout: number) {
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit().scene?.masked === false, undefined, { timeout });
}

export async function waitForFirstRoadFrame(page: Page) {
  await page.waitForFunction(() => Number.isFinite(window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.().metrics.firstRoadFrameAt), undefined, { timeout: 120_000 });
  await expect(page.locator('[data-bus="loading-mask"]')).toBeHidden();
}

export async function waitForDrivable(page: Page, timeout: number) {
  await page.waitForFunction(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return audit?.scene?.masked === false && Number.isFinite(audit.metrics.drivableAt);
  }, undefined, { timeout });
}

export async function loadDrivable(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit), undefined, { timeout: 60_000 });
  await waitForDrivable(page, 90_000);
  await expect(page.locator('[data-bus="loading-mask"]')).toBeHidden({ timeout: 30_000 });
}

export async function waitForAllChunks(page: Page, timeout: number) {
  await page.waitForFunction(() => {
    const scene = window.__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.().scene;
    return Boolean(scene && scene.dataTotal > 0 && scene.dataLoaded === scene.dataTotal);
  }, undefined, { timeout });
}

// The quality switch waits for base chunks only. Draw budgets and the stop
// inventory additionally require the near-detail queue to have drained.
export async function waitForStream(page: Page, scope: 'base' | 'base+lod', timeout: number) {
  await page.waitForFunction(layer => {
    const debug = window.__CARRICK_BUS_SIM_AUDIT__!.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0
      && (layer === 'base' || (debug.lod?.building === 0 && debug.lod?.queued === 0));
  }, scope, { timeout });
}

export async function bootBus(page: Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await waitForBusAudit(page, 45_000);
}

export async function enterDrive(page: Page) {
  const start = page.locator('[data-bus="line-start"]');
  if (await start.isVisible()) await start.click();
  await expect(page.locator('[data-bus="line-page"]')).toBeHidden({ timeout: 15_000 });
  await expect(page.locator('[data-im="hud"]')).toBeVisible({ timeout: 15_000 });
}

export async function bootDriving(page: Page) {
  await bootBus(page);
  await enterDrive(page);
}

export async function switchBusLine(page: Page, id: string, timeout: number) {
  await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(next), id);
  await page.waitForFunction(target => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__;
    return api?.lineId() === target && Boolean(api.getState());
  }, id, { timeout });
}

export async function switchStopLine(page: Page, id: string) {
  await switchBusLine(page, id, 60_000);
  await waitForUnmaskedScene(page, 60_000);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
}

export async function jumpToStop(page: Page, distance: number, sequence: number, retryOffset = 0) {
  const deadline = Date.now() + 60_000;
  for (let attempt = 0; Date.now() < deadline; attempt++) {
    const target = Math.max(0, distance + (attempt % 2) * retryOffset);
    await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), target);
    try {
      await page.waitForFunction(seq => {
        const audit = window.__CARRICK_BUS_SIM_AUDIT__?.stopAudit();
        return Boolean(audit?.stops.some(stop => stop.sequence === seq));
      }, sequence, { timeout: 4_000 });
      return;
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'TimeoutError') throw error;
    }
  }
  throw new Error(`stop ${sequence} at ${distance} m was never streamed in`);
}

export async function switchDrivingLine(page: Page, id: string) {
  await switchBusLine(page, id, 90_000);
  await enterDrive(page);
}

// jumpTo pauses the simulation and can clamp the requested distance to a stop.
// Wait for a *new* draw at that mileage, not a ready camera left over from the old pose.
export async function placeBus(page: Page, distance: number, view: 'hud' | 'follow' = 'hud') {
  const pose = await page.evaluate(value => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    return { frame: api.frames(), from: api.getState()!.distance, distance: api.setDistance(value).distance };
  }, distance);
  // waitForFunction polls the truthiness of the predicate *before* awaiting it.
  // Keep it synchronous: Promise<false> would accept a jump before its first draw.
  // The same per-call argument retains the residual across animation frames.
  await page.waitForFunction(sample => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    const frame = api.frames();
    if (frame <= sample.frame || api.sceneDebug().lastDistance !== sample.distance) return false;
    if (sample.view === 'hud') return true;
    // Position can snap while aim still interpolates. Bound residual with the
    // camera's actual dt (aimSmoothing), including both 30 m look-ahead offsets.
    sample.frame = frame;
    const camera = api.diagnostics().camera;
    sample.error *= 1 - Math.min(1, Math.max(0.05, camera.frameDeltaSeconds * 8));
    return sample.error <= 0.25 && camera.distanceToBusMeters < 30;
  }, { ...pose, view, error: Math.abs(pose.distance - pose.from) + 61 }, { timeout: 20_000 });
}

// Pixel, identity-render and golden assertions never go through this opt-in.
export const captureEvidence = process.env.CG_EVIDENCE === '1';

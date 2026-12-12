import { expect, test } from '@playwright/test';
import { builtCatalog } from '../../../tests/support/releases';
import { placeBus, waitForBusAudit, waitForDrivable } from './bus-browser';

/**
 * W16 gate: the cold start must never show bare ground. From game boot until the game
 * is drivable the page is sampled every rendered frame (100 ms timer as fallback for
 * idle windows); each sample must be either masked (the opaque loading gate or a
 * not-yet-created canvas) or show road/paint under the bus in the identity render.
 * This runs on the real built shell, not only after loading.
 */

interface LoadingSample {
  t: number
  masked: boolean
  category: string | null
  distanceMeters: number | null
}

interface LoadingMetrics {
  startedAt: number
  firstRoadFrameAt: number | null
  drivableAt: number | null
  allChunksAt: number | null
  chunksTotal: number
  chunksDataLoaded: number
  chunksMeshed: number
  requests: number
  bytes: number
  fetchMs: number
  parseMs: number
  meshBuildMs: number
  maxFrameGapMs: number
  blockedMs: number
  tiers: { full: number; medium: number; none: number }
}

interface LoadingAudit {
  samples: LoadingSample[]
  metrics: LoadingMetrics
  scene: {
    masked: boolean
    revealedAt: number | null
    dataLoaded: number
    dataTotal: number
    meshed: number
    tiers: { full: number; medium: number; none: number }
  } | null
}

interface BusAuditHandle {
  lineId: () => string
  loadingAudit: () => LoadingAudit
  getState: () => { distance: number; mode: string }
  setRunning: (running: boolean) => unknown
  setMode: (mode: 'auto' | 'manual') => unknown
  setManualInput: (input: { throttle?: boolean; brake?: boolean }) => unknown
  step: (seconds: number) => { distance: number }
}

test('the shared drivable wait rejects a revealed scene without the drivable signal at its own deadline', async ({ page }) => {
  // A misplaced { timeout } in the page argument slot would use this much longer default.
  page.setDefaultTimeout(5_000);
  const signal = (drivableAt: number | null) => page.evaluate(value => {
    Object.assign(window, { __CARRICK_BUS_SIM_AUDIT__: {
      loadingAudit: () => ({ scene: { masked: false }, metrics: { drivableAt: value } }),
    } });
  }, drivableAt);
  await signal(null);
  await expect(waitForDrivable(page, 100)).rejects.toMatchObject({ name: 'TimeoutError', message: expect.stringContaining('100ms') });
  await signal(0);
  await waitForDrivable(page, 5_000);
});

test('a snapped camera position does not settle a long jump while the look target is still travelling', async ({ page }) => {
  await page.evaluate(() => {
    let frames = 0, distance = 0;
    const tick = () => { frames++; requestAnimationFrame(tick); };
    Object.assign(window, { __CARRICK_BUS_SIM_AUDIT__: {
      getState: () => ({ distance }), frames: () => frames,
      // Make the zero-frame race deterministic even on a fast machine.
      setDistance: (value: number) => { distance = value; setTimeout(() => requestAnimationFrame(tick), 200); return { distance }; },
      sceneDebug: () => ({ lastDistance: distance }),
      diagnostics: () => ({ camera: { distanceToBusMeters: 15, frameDeltaSeconds: 1 / 60 } }),
    } });
  });
  await placeBus(page, 1000, 'follow');
  expect(await page.evaluate(() => (window as any).__CARRICK_BUS_SIM_AUDIT__.frames())).toBeGreaterThan(50);
});

const COLD_START_LINES = [
  { id: 'm288', label: 'M288', url: '/?audit=1#/bus-sim' },
  { id: 'm198', label: 'M198', url: '/?line=m198&audit=1#/bus-sim' },
  { id: 'm584', label: 'M584', url: '/?line=m584&audit=1#/bus-sim' },
  // 0.4.2: the reverse directions are separate frozen packs, not mirrored geometry, so the
  // per-frame gate must cover new combinations too, not only the three outbound ones.
  { id: 'm288-inbound', label: 'M288 回程', url: '/?line=m288-inbound&audit=1#/bus-sim' },
  { id: 'm198-inbound', label: 'M198 回程', url: '/?line=m198-inbound&audit=1#/bus-sim' },
] as const;

for (const line of COLD_START_LINES) test(`cold start never shows bare ground before the bus is drivable (${line.label})`, async ({ page }) => {
  test.setTimeout(240_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(line.url);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  // The shell flips data-game-running before the game's async load attaches its QA hook.
  await waitForBusAudit(page, 60_000);
  expect(await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__.lineId())).toBe(line.id);
  await waitForDrivable(page, 60_000);

  const audit = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit());
  const failures = audit.samples
    .map((sample, index) => ({ index, ...sample }))
    .filter(sample => !sample.masked && sample.category !== 'road' && sample.category !== 'paint');
  expect(failures, failures.length ? `first bare sample: ${JSON.stringify(failures[0])}` : 'no bare-ground samples').toEqual([]);
  // Per-frame sampling (100 ms fallback): a busy main thread renders few frames, and a
  // frame that is not rendered cannot show bare ground. At least the boot sample must exist.
  expect(audit.samples.length).toBeGreaterThan(0);
  expect(audit.samples.every(sample => sample.masked || sample.category !== null)).toBe(true);
  expect(audit.metrics.firstRoadFrameAt).not.toBeNull();
  expect(audit.metrics.drivableAt).not.toBeNull();
  expect(audit.metrics.firstRoadFrameAt!).toBeGreaterThan(0);
  expect(audit.metrics.drivableAt!).toBeGreaterThanOrEqual(audit.metrics.firstRoadFrameAt!);
  expect(audit.scene!.tiers.full).toBeGreaterThanOrEqual(1);

  // Drivable has to mean "press the throttle and the bus moves", measured on the same
  // instance the gate sampled.
  const before = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__.getState());
  const after = await page.evaluate(() => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__;
    handle.setRunning(true);
    handle.setMode('manual');
    handle.setManualInput({ throttle: true });
    return handle.step(2);
  });
  expect(after.distance).toBeGreaterThan(before.distance);

  // All 266 chunks are fetched+parsed in the background; the metric only appears once
  // every chunk is in the data cache.
  await page.waitForFunction(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { loadingAudit?: () => LoadingAudit } }).__CARRICK_BUS_SIM_AUDIT__?.loadingAudit?.();
    return Number.isFinite(audit?.metrics.allChunksAt) && audit?.scene != null && audit.scene.dataLoaded >= audit.scene.dataTotal;
  }, undefined, { timeout: 60_000 });
  const final = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit());
  expect(final.metrics.allChunksAt).not.toBeNull();
  expect(final.scene!.dataLoaded).toBe(final.scene!.dataTotal);
  expect(errors).toEqual([]);

  console.log('[loading] ' + JSON.stringify({
    metrics: final.metrics,
    samples: final.samples.length,
    scene: { masked: final.scene!.masked, dataLoaded: final.scene!.dataLoaded, dataTotal: final.scene!.dataTotal, meshed: final.scene!.meshed, tiers: final.scene!.tiers },
  }));
});

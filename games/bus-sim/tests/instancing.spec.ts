import { expect, test, type Page } from '@playwright/test';

/**
 * 0.5.5 M2: signals and stops are drawn as merged/instanced geometry.
 *
 * - every signal is one of nine InstancedMesh draw units (6 structural parts + 3 lens
 *   colours) instead of ~11 meshes per signal;
 * - a stop is one mesh per material kind, and a detail layer merges several stops by
 *   material; the stop audit still reports every stop's platform/posts from the part
 *   buffers, so the merge cannot silently drop a canopy or float a platform.
 *
 * Draw calls themselves are reported, not thresholded: the environment (SwiftShader) is
 * not a player GPU and M2's <=80 gate is targeted by the later batching step.
 */
interface RenderInventory {
  drawCalls: number;
  triangles: number;
  inventory: Record<string, number>;
}
interface SceneAudit {
  masked: boolean;
  dataLoaded: number;
  dataTotal: number;
  render: RenderInventory;
  signals: { count: number; instancedMeshes: number; lampCounts: number[] } | null;
}
interface StopRecord {
  sequence: number; name: string; terminal: boolean; parts: Record<string, number>;
  platformBottomY: number | null; platformTopY: number | null; posts: number; postsGrounded: number;
}
interface StopAudit { roadY: number; stopCount: number; stops: StopRecord[] }

const LINES = ['m288', 'm288-inbound', 'm198', 'm198-inbound', 'm584', 'm584-inbound'];

async function load(page: Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), { timeout: 60_000 });
  await page.waitForFunction(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene?: { masked: boolean } } } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit();
    return audit.scene?.masked === false;
  }, { timeout: 120_000 });
}

async function settle(page: Page) {
  await page.waitForFunction(() => {
    const debug = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { sceneDebug: () => { streamPending: number; streamQueued: number; lod?: { building: number; queued: number } } } }).__CARRICK_BUS_SIM_AUDIT__.sceneDebug();
    return debug.streamPending === 0 && debug.streamQueued === 0 && debug.lod?.building === 0 && debug.lod?.queued === 0;
  }, { timeout: 120_000 });
}

test('signals are instanced and stops stay auditable on all six combinations', async ({ page }) => {
  test.setTimeout(360_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(String(error)));
  await load(page);
  const summary: Array<{ line: string; signals: number; instanced: number; lamps: number[]; drawCalls: number; stops: number }> = [];
  for (const line of LINES) {
    await page.evaluate(id => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { switchLine: (id: string) => void } }).__CARRICK_BUS_SIM_AUDIT__.switchLine(id), line);
    await page.waitForFunction((id: string) => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { lineId: () => string } }).__CARRICK_BUS_SIM_AUDIT__.lineId() === id, line, { timeout: 90_000 });
    await page.waitForFunction(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene?: { masked: boolean } } } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene?.masked === false, undefined, { timeout: 120_000 });
    await settle(page);
    const scene = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { loadingAudit: () => { scene: SceneAudit } } }).__CARRICK_BUS_SIM_AUDIT__.loadingAudit().scene);
    expect(scene.signals, `${line} signal inventory`).not.toBeNull();
    // six repeated parts + three lens colours; one merged markings mesh is a plain Mesh.
    expect(scene.signals!.instancedMeshes, `${line} instanced signal parts`).toBe(9);
    expect(scene.signals!.count, `${line} signal count`).toBeGreaterThan(0);
    expect(scene.signals!.lampCounts).toEqual([scene.signals!.count, scene.signals!.count, scene.signals!.count]);
    expect(scene.render.inventory.signals, `${line} signal draw units`).toBe(10);
    expect(scene.render.drawCalls, `${line} draw calls`).toBeGreaterThan(0);
    const audit = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { stopAudit: () => StopAudit } }).__CARRICK_BUS_SIM_AUDIT__.stopAudit());
    // The route start does not necessarily have a stop in the loaded detail ring
    // (m198-inbound starts at the terminal, whose platform is a separate layout), so
    // only the stops that are resident are audited here; stops-0410.spec is the
    // dedicated all-stop acceptance.
    for (const stop of audit.stops) {
      expect(stop.parts['站台面'], `${line} stop ${stop.sequence} platform`).toBeGreaterThanOrEqual(1);
      expect(stop.parts['站台顶棚'], `${line} stop ${stop.sequence} canopy`).toBeGreaterThanOrEqual(1);
      expect(stop.parts['站牌'], `${line} stop ${stop.sequence} sign`).toBeGreaterThanOrEqual(1);
      expect(stop.posts, `${line} stop ${stop.sequence} posts`).toBeGreaterThanOrEqual(2);
      expect(stop.postsGrounded, `${line} stop ${stop.sequence} grounded posts`).toBe(stop.posts);
      expect(stop.platformBottomY!, `${line} stop ${stop.sequence} platform sits on the road`).toBeCloseTo(audit.roadY, 2);
    }
    summary.push({ line, signals: scene.signals!.count, instanced: scene.signals!.instancedMeshes, lamps: scene.signals!.lampCounts, drawCalls: scene.render.drawCalls, stops: audit.stopCount });
  }
  console.log('instancing summary', JSON.stringify(summary));
  expect(pageErrors).toHaveLength(0);
});

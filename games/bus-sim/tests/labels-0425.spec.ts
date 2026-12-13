import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { overlaps, sampleBuildings, type BuildingSample, type Landmark } from './building-samples';
import { join } from 'node:path';
import { bootDriving as boot, captureEvidence, placeBus, switchDrivingLine as switchLine, waitForAllChunks } from './bus-browser';

/**
 * 0.4.25 acceptance:
 * - the label budget is six plates: at most 4 buildings, 3 current/main roads and 1
 *   cross road; cross > road > building priority; unreadable text never painted;
 * - building labels are real chunk `name` values (never an invented name);
 * - the cross-road plate appears only inside the 80 m approach window at a real
 *   named junction;
 * - the 390 px reset key is not covered by the shell's top-right buttons and works.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-0425-labels';
const uiEvidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-048-ui';
const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

interface LabelAudit {
  count: number;
  kinds: Record<string, number>;
  visible: { text: string; kind: string; x: number; y: number; width: number; height: number }[];
  tooShort: string[];
  ellipsisOnly: string[];
  overlaps: [string, string][];
}

interface AuditApi {
  lineId(): string;
  switchLine(id: string): string;
  setDistance(distance: number): unknown;
  getState(): { distance: number };
  diagnostics(): { landmarkList?: Landmark[] };
  frames(): number;
  buildingLabels(): Array<{ id: string; name: string; areaM2: number; u: number; v: number; distanceM: number }> | null;
  crossLabels(): Array<{ wayId: string; name: string; alongM: number; u: number; v: number }> | null;
  labelAudit(): LabelAudit;
}
declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi }
}

// Read the projection, text, style and blockers synchronously within a single frame.
// Never wait *for the assertion to pass*: a stable but wrong plate must fail.
async function visibleLabels(page: import('@playwright/test').Page, kind: 'cross' | 'building') {
  return page.evaluate(async kind => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    const labels = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter(element => !element.hidden)
      .map(element => ({ text: (element.textContent ?? '').trim(), font: parseFloat(getComputedStyle(element).fontSize), rect: element.getBoundingClientRect().toJSON() }));
    const read = () => ({
      frame: api.frames(), distance: api.getState().distance,
      candidates: (api.buildingLabels() ?? []).map(item => item.name),
      buildings: labels('.landmark-label'),
      roads: labels('.road-label'),
      crossRoads: labels('.cross-label'),
      projected: api.crossLabels() ?? [],
      audit: api.labelAudit(),
      hud: Array.from(document.querySelectorAll<HTMLElement>('[data-hud-item], [data-im="map"], [data-im="ops"], [data-im="capsule"], [data-bus="dock"], .manual-pad'))
        .filter(element => !element.hidden && element.getClientRects().length > 0)
        .map(element => element.getBoundingClientRect().toJSON()),
    });
    // A8: three initial frames, then identical candidate names and DOM texts two
    // rendered frames + a 20 Hz label-write interval apart (up to 12 windows).
    for (let i = 0; i < 3; i++) await frame();
    const key = (sample: ReturnType<typeof read>) => JSON.stringify(kind === 'building'
      ? [sample.candidates, sample.buildings.map(item => item.text)]
      : [sample.projected.map(item => item.name), sample.crossRoads.map(item => item.text)]);
    let previous = read();
    for (let attempt = 0; attempt < 12; attempt++) {
      await frame();
      await frame();
      await new Promise(resolve => setTimeout(resolve, 70));
      const current = read();
      if (current.frame >= previous.frame + 2 && key(previous) === key(current)) return { ...current, stable: true };
      previous = current;
    }
    return { ...previous, stable: false };
  }, kind);
}

const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };

test('0.4.25 cross-road label appears at a named junction inside 80 m and respects all caps', async ({ page }) => {
  test.setTimeout(420_000);
  await boot(page);
  const seen: Record<string, string> = {};
  for (const line of registry.lines.map(item => item.id)) {
    await switchLine(page, line);
    const pack = read(`public/packs/${line}-road-names.json`) as { crossings?: Array<{ wayId: string; name: string; atM: number }> };
    const crossings = (pack.crossings ?? []).filter(item => item.name.trim().length > 0);
    const manifest = read(`public/${registry.lines.find(item => item.id === line)!.manifestUrl}`) as { routeUrl: string };
    const route = read(`public/${manifest.routeUrl}`) as { stops: { routeDistance: number }[] };
    const first = route.stops[0].routeDistance, last = route.stops[route.stops.length - 1].routeDistance;
    const candidates = crossings.filter(item => item.atM > first + 120 && item.atM < last - 120);
    expect(candidates.length, `${line} needs named cross roads on the playable route`).toBeGreaterThan(0);
    let captured = false;
    // Try spread-out junctions; a junction behind a sharp bend can legitimately fall
    // outside the camera frustum for one placement.
    const stride = Math.max(1, Math.floor(candidates.length / 8));
    for (let index = 0; index < candidates.length && !captured; index += stride) {
      const target = candidates[index];
      const distance = target.atM - 50;
      await placeBus(page, distance, 'follow');
      const labels = await visibleLabels(page, 'cross');
      expect(labels.stable, `${line} @${distance} m unstable cross-road window: ${JSON.stringify(labels)}`).toBe(true);
      const { projected, audit } = labels;
      if (!projected.length) continue;
      const expected = crossings
        .filter(item => item.atM >= distance && item.atM <= distance + 80)
        .sort((a, b) => a.atM - b.atM)[0];
      expect(expected, `${line} projected a cross road with no pack crossing in the window`).toBeTruthy();
      expect(projected.length, `${line} at most one cross-road label`).toBeLessThanOrEqual(1);
      expect(projected[0].name, `${line} projected cross road`).toBe(expected!.name);
      expect(projected[0].alongM, `${line} cross road inside 80 m`).toBeGreaterThanOrEqual(0);
      expect(projected[0].alongM, `${line} cross road inside 80 m`).toBeLessThanOrEqual(80);

      expect(audit.tooShort, `${line} unreadable plates`).toEqual([]);
      expect(audit.ellipsisOnly, `${line} ellipsis-only plates`).toEqual([]);
      expect(audit.overlaps, `${line} overlapping plates`).toEqual([]);
      expect(audit.count, `${line} label budget`).toBeLessThanOrEqual(6);
      expect(audit.kinds.building ?? 0, `${line} building cap`).toBeLessThanOrEqual(4);
      expect(audit.kinds.road ?? 0, `${line} road cap`).toBeLessThanOrEqual(3);
      expect(audit.kinds.cross ?? 0, `${line} cross cap`).toBeLessThanOrEqual(1);
      expect(labels.buildings.length, `${line} building DOM cap`).toBeLessThanOrEqual(4);
      expect(labels.roads.length, `${line} road DOM cap`).toBeLessThanOrEqual(3);
      expect(labels.crossRoads.length, `${line} cross DOM cap`).toBeLessThanOrEqual(1);
      for (const cross of labels.crossRoads) {
        expect(cross.text, `${line} cross plate text`).toBe(expected!.name);
        for (const block of labels.hud) expect(overlaps(cross.rect, block), `${line} cross plate must not cover the HUD`).toBe(false);
      }
      // The cross plate must be the one painted, not merely planned.
      expect(labels.crossRoads.length, `${line} cross plate is visible`).toBe(1);
      seen[line] = expected!.name;
      captured = true;
      if (captureEvidence) await page.screenshot({ path: join(evidenceDir, `cross-${line}.png`) });
    }
    expect(captured, `${line} must show one cross-road plate at a named junction`).toBe(true);
  }
  console.log('visible cross-road labels', JSON.stringify(seen));
});

test('0.4.25 building plates come only from chunk names and stay within the four-plate cap', async ({ page }) => {
  test.setTimeout(420_000);
  await boot(page);
  const sampled: Record<string, string[]> = {};
  const landmarks: Record<string, string[]> = {};
  expect(registry.lines.map(item => item.id).sort()).toEqual(['m198', 'm198-inbound', 'm288', 'm288-inbound', 'm584', 'm584-inbound']);
  for (const { id: line, manifestUrl } of registry.lines) {
    await switchLine(page, line);
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
    // Building names are registered from chunk data, not meshes. Finish the 2 km
    // bundle fill once per line instead of swallowing an 8 s timeout per empty pose.
    await waitForAllChunks(page, 60_000);
    const list = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.diagnostics().landmarkList ?? []);
    const manifest = read(`public/${manifestUrl}`) as { routeUrl: string };
    const route = read(`public/${manifest.routeUrl}`) as { stops: { routeDistance: number }[] };
    const first = route.stops[0].routeDistance, last = route.stops[route.stops.length - 1].routeDistance;
    const result = await sampleBuildings(line, list, first, last, async (distance, gap): Promise<BuildingSample> => {
      await placeBus(page, distance, 'follow');
      const frame = await visibleLabels(page, 'building');
      expect(frame.distance, `${line} @${distance} m rendered mileage`).toBe(Math.max(first, Math.min(last, distance)));
      if (captureEvidence && gap && frame.stable && frame.buildings.length) {
        await page.screenshot({ path: join(uiEvidenceDir, `landmarks-${gap}m-at-${frame.distance.toFixed(2)}.png`) });
      }
      return { stable: frame.stable, candidates: frame.candidates, labels: frame.buildings, hud: frame.hud };
    });
    sampled[line] = result.route;
    landmarks[line] = result.near;
    console.log(`[A8] ${line} ${result.positions} positions, 12px labels: ${JSON.stringify(result.sized)}`);
  }
  console.log('landmark samples', JSON.stringify(landmarks));
  console.log('visible building labels', JSON.stringify(sampled));
  if (captureEvidence) {
    await page.screenshot({ path: join(evidenceDir, 'building-labels.png') });
    await page.screenshot({ path: join(uiEvidenceDir, 'landmarks-0425.png') });
  }
});

test('R resets the drive at 1280 and 390 with the immersive HUD', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  for (const [width, height, name] of [[1280, 800, '1280'], [390, 844, '390']] as const) {
    await page.setViewportSize({ width, height });
    if (await page.locator('[data-bus="line-page"]').isVisible()) await page.locator('[data-bus="line-start"]').click();
    await placeBus(page, 3000);
    expect(await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().distance), `${name} R starts away from the first stop`).toBe(3000);
    await page.keyboard.press('r');
    const distance = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().distance);
    expect(distance, `${name} R reset ran`).toBeLessThan(300);
    await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站');
    if (captureEvidence) await page.screenshot({ path: join(evidenceDir, `reset-${name}.png`) });
  }
});

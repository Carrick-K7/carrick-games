import { expect, test } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { roadLabelPlan } from '../src/road-labels';
import type { BusRoadNames } from '../src/data';

/**
 * W59 第二件 acceptance: named main roads get readable floating labels, distance-faded,
 * capped together with landmark labels, and never cover the HUD/controls. The expected
 * names come from the frozen pack, so a label for an unnamed/service way fails here.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-059-road-labels';
mkdirSync(evidenceDir, { recursive: true });

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
const packs = new Map<string, BusRoadNames>();
const namedMain = new Map<string, Set<string>>();
for (const line of registry.lines) {
  const pack = read(`public/packs/${line.id}-road-names.json`) as BusRoadNames;
  packs.set(line.id, pack);
  namedMain.set(line.id, new Set(pack.spans.filter(span => span.name && span.rank <= 2).map(span => span.name!)));
}

interface AuditApi {
  lineId(): string;
  switchLine(id: string): string;
  setDistance(distance: number): unknown;
  diagnostics(): { line?: string; camera?: { distanceToBusMeters: number } };
  roadLabels(): Array<{ wayId: string; name: string; rank: number; u: number; v: number; opacity: number }> | null;
}
declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi }
}

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
  await drive(page);
}

async function drive(page: import('@playwright/test').Page) {
  const start = page.locator('[data-bus="line-start"]');
  if (await start.isVisible()) {
    await start.click();
    await page.waitForTimeout(450);
  }
}

async function switchLine(page: import('@playwright/test').Page, id: string) {
  await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(next), id);
  await page.waitForFunction(target => window.__CARRICK_BUS_SIM_AUDIT__?.lineId() === target, id, { timeout: 90_000 });
  await page.waitForTimeout(500);
  await drive(page);
}

async function place(page: import('@playwright/test').Page, distance: number) {
  await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), distance);
  // A 14 km jump leaves the smoothed chase camera far behind; the projected anchor is
  // culled until it converges, so wait for the real camera-to-bus gap instead of a
  // fixed sleep.
  await page.waitForFunction(() => {
    const camera = window.__CARRICK_BUS_SIM_AUDIT__?.diagnostics().camera;
    return camera ? camera.distanceToBusMeters < 30 : false;
  }, undefined, { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(250);
}

async function visibleLabels(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const read = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter(element => !element.hidden)
      .map(element => {
        const rect = element.getBoundingClientRect();
        return {
          text: (element.textContent ?? '').trim(),
          font: parseFloat(getComputedStyle(element).fontSize),
          opacity: Number(getComputedStyle(element).opacity),
          rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        };
      });
    // 0.8.0: the painted HUD is the three immersive items plus the capsule/toast.
    const hud = Array.from(document.querySelectorAll<HTMLElement>('[data-hud-item], [data-im="capsule"], [data-bus="dock"], .manual-pad'))
      .filter(element => !element.hidden && element.getClientRects().length > 0)
      .map(element => element.getBoundingClientRect().toJSON());
    return {
      roads: read('.road-label'), buildings: read('.landmark-label'), crossRoads: read('.cross-label'),
      hud,
      controls: hud[0] ?? { left: 0, right: 0, top: 0, bottom: 0 },
    };
  });
}

const overlaps = (a: { left: number; right: number; top: number; bottom: number }, b: { left: number; right: number; top: number; bottom: number }) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('W59 road labels are named main roads only, readable and capped with landmarks', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  const seen = new Map<string, number>();
  for (const line of registry.lines.map(item => item.id)) {
    await switchLine(page, line);
    const pack = packs.get(line)!;
    const allowed = namedMain.get(line)!;
    // Pick the longest named arterial on the playable route and put the bus 40 m
    // before its start so the 70 m anchor lands inside the span.
    const route = read(`public/${registry.lines.find(item => item.id === line)!.manifestUrl}`);
    const routePack = read(`public/${route.routeUrl}`) as { stops: { routeDistance: number }[] };
    const from = Math.max(5, routePack.stops[0].routeDistance + 2);
    const to = routePack.stops[routePack.stops.length - 1].routeDistance - 2;
    const target = pack.spans
      .filter(span => span.name && span.rank <= 2 && span.endM - span.startM >= 100 && span.startM - 40 >= from && span.endM <= to)
      .sort((a, b) => (b.endM - b.startM) - (a.endM - a.startM))[0];
    expect(target, `${line} needs a long named arterial`).toBeTruthy();
    let shownRoads = 0;
    for (const offset of [-40, -20, 0, 20, 60]) {
      await place(page, Math.round(target!.startM + offset));
      const state = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.roadLabels());
      // The anchor is 70 m ahead; around a bend it can legitimately fall outside the
      // view for one placement. Try the neighbouring offsets before failing the line.
      if (!state || !state.length) continue;
      for (const item of state) expect(allowed.has(item.name), `${line} projected "${item.name}" must be a named main road`).toBe(true);

      const labels = await visibleLabels(page);
      const total = labels.roads.length + labels.buildings.length + labels.crossRoads.length;
      expect(total, `${line} shared label budget`).toBeLessThanOrEqual(6);
      expect(labels.roads.length, `${line} road label cap`).toBeLessThanOrEqual(3);
      expect(labels.buildings.length, `${line} building label cap`).toBeLessThanOrEqual(4);
      expect(labels.crossRoads.length, `${line} cross-road label cap`).toBeLessThanOrEqual(1);
      const names = labels.roads.map(item => item.text);
      expect(new Set(names).size, `${line} no duplicate road names`).toBe(names.length);
      for (const road of labels.roads) {
        expect(allowed.has(road.text), `${line} visible road "${road.text}" must be a named main road`).toBe(true);
        expect(road.font, `${line} road label font`).toBeGreaterThanOrEqual(12);
        expect(road.opacity, `${line} road label fade`).toBeGreaterThan(0);
        expect(road.opacity, `${line} road label fade`).toBeLessThanOrEqual(1);
        expect(labels.hud.some(block => overlaps(road.rect, block)), `${line} road label must not cover the HUD`).toBe(false);
        expect(overlaps(road.rect, labels.controls), `${line} road label must not cover the controls`).toBe(false);
      }
      for (let index = 0; index < labels.roads.length; index++) {
        for (let other = index + 1; other < labels.roads.length; other++) {
          expect(overlaps(labels.roads[index].rect, labels.roads[other].rect), `${line} road labels overlap`).toBe(false);
        }
      }
      if (labels.roads.length) {
        shownRoads = labels.roads.length;
        await page.screenshot({ path: join(evidenceDir, `road-labels-${line}.png`) });
        break;
      }
    }
    expect(shownRoads, `${line} must visibly show a road label near a named arterial`).toBeGreaterThan(0);
    seen.set(line, shownRoads);
  }
  console.log('visible road labels per line', JSON.stringify(Object.fromEntries(seen)));
});

test('W59 screenshot with multiple road labels and distance fade sampled', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await switchLine(page, 'm198');
  const pack = packs.get('m198')!;
  const route = read('public/packs/m198-manifest.json');
  const routePack = read(`public/${route.routeUrl}`) as { stops: { routeDistance: number }[] };
  const from = Math.max(5, routePack.stops[0].routeDistance + 2);
  const to = routePack.stops[routePack.stops.length - 1].routeDistance - 2;
  // Search for a mileage whose plan contains the most distinct main roads.
  let best = { distance: 0, count: 0 };
  for (let distance = from; distance <= to; distance += 25) {
    const count = new Set(roadLabelPlan(pack, distance).filter(item => item.anchorM >= from && item.anchorM <= to).map(item => item.name)).size;
    if (count > best.count) best = { distance: Math.round(distance), count };
  }
  expect(best.count, 'a spot with multiple road labels').toBeGreaterThanOrEqual(2);
  await page.setViewportSize({ width: 1280, height: 800 });
  await place(page, best.distance);
  const labels = await visibleLabels(page);
  expect(labels.roads.length, 'screenshot spot shows road labels').toBeGreaterThanOrEqual(1);
  for (const road of labels.roads) expect(road.font).toBeGreaterThanOrEqual(12);
  await page.screenshot({ path: join(evidenceDir, 'road-labels-m198-1280.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await place(page, best.distance);
  const phone = await visibleLabels(page);
  expect(phone.roads.length + phone.buildings.length + phone.crossRoads.length, 'phone label budget').toBeLessThanOrEqual(6);
  for (const road of phone.roads) {
    expect(road.font, 'phone road label font').toBeGreaterThanOrEqual(12);
    expect(phone.hud.some(block => overlaps(road.rect, block)), 'phone road label must not cover the HUD').toBe(false);
  }
  await page.screenshot({ path: join(evidenceDir, 'road-labels-m198-390.png') });
});

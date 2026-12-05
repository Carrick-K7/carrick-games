import { expect, test } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * W59 第一件 acceptance: the HUD shows the OSM road name at the bus's real mileage,
 * on every line and both directions, after switching and while driving manually.
 * The expectation is read from the same frozen pack the runtime loads, so a data or
 * lookup regression fails without a golden list of names.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-059-road-name';
mkdirSync(evidenceDir, { recursive: true });

interface RoadSpan { wayId: string; name: string | null; highway: string; rank: number; startM: number; endM: number }
interface NamePack { schemaVersion: number; id: string; totalM: number; spans: RoadSpan[] }
interface RoutePack { stops: { routeDistance: number }[]; points: { x: number; y: number }[] }
const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
const packs = new Map<string, NamePack>();
const routes = new Map<string, RoutePack>();
for (const line of registry.lines) {
  packs.set(line.id, read(`public/packs/${line.id}-road-names.json`));
  const manifest = read(`public/${line.manifestUrl}`);
  routes.set(line.id, read(`public/${manifest.routeUrl}`));
}
const STOP_FLOOR_M = 3;
function lookup(lineId: string, distance: number): RoadSpan {
  const pack = packs.get(lineId)!;
  const target = Math.max(0, Math.min(pack.totalM, distance));
  let hit = pack.spans[0];
  for (const span of pack.spans) if (span.startM <= target) hit = span; else break;
  return hit;
}
function playable(lineId: string) {
  const route = routes.get(lineId)!;
  return { from: Math.max(STOP_FLOOR_M, route.stops[0].routeDistance + 2), to: route.stops[route.stops.length - 1].routeDistance - 2 };
}
function namedSample(lineId: string) {
  const pack = packs.get(lineId)!;
  const range = playable(lineId);
  const span = pack.spans
    .filter(item => item.name && item.rank <= 2 && item.endM - item.startM >= 60 && item.startM >= range.from && item.endM <= range.to)
    .sort((a, b) => (b.endM - b.startM) - (a.endM - a.startM))[0];
  expect(span, `${lineId} must have a long named arterial span on the playable route`).toBeTruthy();
  return span!;
}
function unnamedSample(lineId: string) {
  const pack = packs.get(lineId)!;
  const range = playable(lineId);
  return pack.spans
    .filter(item => !item.name && item.startM >= range.from && item.endM <= range.to)
    .sort((a, b) => (b.endM - b.startM) - (a.endM - a.startM))[0] ?? null;
}

interface AuditApi {
  getState(): { distance: number; speedKmh: number; mode: string; lineId?: string };
  diagnostics(): { line?: string; quality?: string };
  lineId(): string;
  switchLine(id: string): string;
  setDistance(distance: number): unknown;
  setMode(mode: 'auto' | 'manual'): unknown;
  setManualInput(input: Partial<{ throttle: boolean; brake: boolean; left: boolean; right: boolean }>): unknown;
  setRunning(running: boolean): unknown;
  step(seconds: number): { distance: number; speedKmh: number; mode: string };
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
  await page.waitForFunction(() => Boolean(document.querySelector('[data-bus="road"]')?.textContent), undefined, { timeout: 30_000 });
  await drive(page);
}

async function roadHud(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('[data-bus="road"]')!;
    const hudLayer = document.querySelector<HTMLElement>('.hud')!;
    return {
      text: (element.textContent ?? '').trim(),
      wayId: element.dataset.wayId ?? '',
      title: element.title,
      fontSize: parseFloat(getComputedStyle(element).fontSize),
      insideBar: hudLayer.contains(element),
      hudOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
}

async function place(page: import('@playwright/test').Page, distance: number) {
  await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), distance);
  await page.waitForTimeout(350);
}

test('W59 road name follows mileage on all six line/direction combinations', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  const samples: Array<{ line: string; distance: number; expected: string; actual: string; wayId: string }> = [];
  for (const line of registry.lines.map(item => item.id)) {
    await switchLine(page, line);
    const span = namedSample(line);
    for (const fraction of [0.25, 0.6, 0.9]) {
      const distance = Math.round(span.startM + (span.endM - span.startM) * fraction);
      await place(page, distance);
      const hud = await roadHud(page);
      const expected = lookup(line, distance);
      expect(hud.text, `${line} @${distance} m HUD road`).toBe(expected.name);
      expect(hud.wayId, `${line} @${distance} m HUD wayId`).toBe(expected.wayId);
      expect(hud.insideBar, `${line} road name stays in the HUD card`).toBe(true);
      expect(hud.hudOverflow, `${line} HUD must not overflow`).toBeLessThanOrEqual(1);
      samples.push({ line, distance, expected: expected.name ?? '', actual: hud.text, wayId: hud.wayId });
    }

    // A legitimately unnamed way must read 无名路段, and the next move must replace
    // that text instead of carrying it along.
    const unnamed = unnamedSample(line);
    if (unnamed) {
      const middle = Math.round((unnamed.startM + unnamed.endM) / 2);
      await place(page, middle);
      const hud = await roadHud(page);
      expect(hud.text, `${line} @${middle} m unnamed way`).toBe('无名路段');
      expect(hud.wayId, `${line} unnamed wayId`).toBe(lookup(line, middle).wayId);
      const next = lookup(line, middle + 30);
      if (next.name) {
        await place(page, middle + 30);
        expect((await roadHud(page)).text, `${line} leaves unnamed way`).toBe(next.name);
      }
    }
  }
  writeFileSync(join(evidenceDir, 'road-name-samples.json'), JSON.stringify(samples, null, 2));
  expect(samples.length).toBe(18);
});

test('W59 direction switch and manual driving keep the road name exact', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  for (const [first, second] of [['m288', 'm288-inbound'], ['m198', 'm198-inbound'], ['m584', 'm584-inbound']] as const) {
    await switchLine(page, first);
    const span = namedSample(first);
    const distance = Math.round((span.startM + span.endM) / 2);
    await place(page, distance);
    expect((await roadHud(page)).text, `${first} @${distance}`).toBe(span.name);
    await switchLine(page, second);
    await place(page, distance);
    expect((await roadHud(page)).text, `${second} @${distance}`).toBe(lookup(second, distance).name);
  }

  // Manual driving must keep following the real mileage, not a cached name.
  await switchLine(page, 'm288');
  await place(page, 600);
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    api.setMode('manual');
    api.setRunning(true);
    api.setManualInput({ throttle: true });
  });
  for (let index = 0; index < 4; index += 1) {
    const state = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.step(1.5));
    await page.waitForTimeout(120);
    const hud = await roadHud(page);
    const expected = lookup('m288', state.distance);
    expect(state.mode, 'manual mode stays active').toBe('manual');
    expect(hud.text, `manual @${state.distance.toFixed(1)} m`).toBe(expected.name);
    expect(hud.wayId, `manual @${state.distance.toFixed(1)} m wayId`).toBe(expected.wayId);
  }
  await page.screenshot({ path: join(evidenceDir, 'road-name-manual-1280.png') });
});

test('W59 HUD road name screenshot at desktop and phone width', async ({ page }) => {
  await boot(page);
  await switchLine(page, 'm288');
  // 坂雪岗大道 is the long primary corridor at the start of M288; the screenshot must
  // be readable evidence, so place the bus well inside the span with a stop nearby.
  const pack = packs.get('m288')!;
  const span = pack.spans.find(item => item.name === '坂雪岗大道' && item.endM - item.startM > 300) ?? namedSample('m288');
  const distance = Math.round(span.startM + (span.endM - span.startM) * 0.5);
  for (const [width, height, name] of [[1280, 800, '1280'], [390, 844, '390']] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await place(page, distance);
    const hud = await roadHud(page);
    expect(hud.text, `${name}px road name`).toBe(span.name);
    expect(hud.fontSize, `${name}px road name font`).toBeGreaterThanOrEqual(11);
    await page.screenshot({ path: join(evidenceDir, `road-name-hud-${name}.png`) });
  }
});

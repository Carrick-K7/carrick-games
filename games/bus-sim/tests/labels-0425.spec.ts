import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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
mkdirSync(evidenceDir, { recursive: true });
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
  diagnostics(): { camera?: { distanceToBusMeters: number } };
  buildingLabels(): Array<{ id: string; name: string; areaM2: number; u: number; v: number; distanceM: number }> | null;
  crossLabels(): Array<{ wayId: string; name: string; alongM: number; u: number; v: number }> | null;
  labelAudit(): LabelAudit;
}
declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi }
}

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

async function switchLine(page: import('@playwright/test').Page, id: string) {
  await page.evaluate(next => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(next), id);
  await page.waitForFunction(target => window.__CARRICK_BUS_SIM_AUDIT__?.lineId() === target, id, { timeout: 90_000 });
  await page.waitForTimeout(500);
}

async function place(page: import('@playwright/test').Page, distance: number) {
  await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), distance);
  await page.waitForFunction(() => {
    const camera = window.__CARRICK_BUS_SIM_AUDIT__?.diagnostics().camera;
    return camera ? camera.distanceToBusMeters < 30 : false;
  }, undefined, { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(350);
}

async function visibleLabels(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const labels = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector))
      .filter(element => !element.hidden)
      .map(element => ({ text: (element.textContent ?? '').trim(), rect: element.getBoundingClientRect().toJSON() }));
    const hud = ['.hud-bar', '.hud-next-card', '.controls']
      .map(selector => document.querySelector<HTMLElement>(selector))
      .filter((element): element is HTMLElement => Boolean(element) && !element.hidden)
      .map(element => element.getBoundingClientRect());
    return {
      buildings: labels('.landmark-label'),
      roads: labels('.road-label'),
      crossRoads: labels('.cross-label'),
      hud,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
}

const overlaps = (a: { left: number; right: number; top: number; bottom: number }, b: { left: number; right: number; top: number; bottom: number }) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const prefix = (text: string) => text.endsWith('…') ? text.slice(0, -1) : text;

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
      await place(page, distance);
      const projected = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.crossLabels() ?? []);
      if (!projected.length) continue;
      const expected = crossings
        .filter(item => item.atM >= distance && item.atM <= distance + 80)
        .sort((a, b) => a.atM - b.atM)[0];
      expect(expected, `${line} projected a cross road with no pack crossing in the window`).toBeTruthy();
      expect(projected.length, `${line} at most one cross-road label`).toBeLessThanOrEqual(1);
      expect(projected[0].name, `${line} projected cross road`).toBe(expected!.name);
      expect(projected[0].alongM, `${line} cross road inside 80 m`).toBeGreaterThanOrEqual(0);
      expect(projected[0].alongM, `${line} cross road inside 80 m`).toBeLessThanOrEqual(80);

      const labels = await visibleLabels(page);
      const audit = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.labelAudit());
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
      await page.screenshot({ path: join(evidenceDir, `cross-${line}.png`) });
    }
    expect(captured, `${line} must show one cross-road plate at a named junction`).toBe(true);
  }
  console.log('visible cross-road labels', JSON.stringify(seen));
});

test('0.4.25 building plates come only from chunk names and stay within the four-plate cap', async ({ page }) => {
  test.setTimeout(420_000);
  await boot(page);
  const sampled: Record<string, string[]> = {};
  for (const line of registry.lines.map(item => item.id)) {
    await switchLine(page, line);
    const manifest = read(`public/${registry.lines.find(item => item.id === line)!.manifestUrl}`) as { routeUrl: string };
    const route = read(`public/${manifest.routeUrl}`) as { stops: { routeDistance: number }[] };
    const first = route.stops[0].routeDistance, last = route.stops[route.stops.length - 1].routeDistance;
    sampled[line] = [];
    for (let step = 0; step < 12 && sampled[line].length === 0; step += 1) {
      const distance = first + 200 + (last - first - 400) * step / 12;
      await place(page, distance);
      const candidates = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.buildingLabels() ?? []);
      const labels = await visibleLabels(page).then(result => result.buildings);
      if (!labels.length) continue;
      expect(labels.length, `${line} building plate cap`).toBeLessThanOrEqual(4);
      for (const label of labels) {
        expect(candidates.some(item => item.name === label.text || item.name.startsWith(prefix(label.text))),
          `${line} visible building plate "${label.text}" must be a chunk OSM name`).toBe(true);
      }
      sampled[line] = labels.map(label => label.text);
    }
    expect(sampled[line].length, `${line} must show at least one building plate`).toBeGreaterThan(0);
  }
  console.log('visible building labels', JSON.stringify(sampled));
  await page.screenshot({ path: join(evidenceDir, 'building-labels.png') });
});

test('0.4.25 reset key is visible and clickable at 1280 and 390; the mobile top bar leaves 165 px', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  for (const [width, height, name] of [[1280, 800, '1280'], [390, 844, '390']] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(3000));
    await page.waitForTimeout(300);
    const layout = await page.evaluate(() => {
      const reset = document.querySelector<HTMLElement>('[data-bus="reset"]')!;
      const bar = document.querySelector<HTMLElement>('.hud-bar')!;
      const resetRect = reset.getBoundingClientRect().toJSON();
      const triggers = ['#siteBrand', '#helpBtn', '#overflowBtn']
        .map(selector => document.querySelector<HTMLElement>(selector))
        .filter((element): element is HTMLElement => Boolean(element))
        .map(element => ({ selector: element.id || element.className, rect: element.getBoundingClientRect().toJSON() }));
      const topmost = document.elementFromPoint(resetRect.left + resetRect.width / 2, resetRect.top + resetRect.height / 2);
      const intersects = (a: typeof resetRect, b: typeof resetRect) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      return {
        reset: resetRect,
        bar: bar.getBoundingClientRect().toJSON(),
        resetCovered: triggers.some(trigger => intersects(resetRect, trigger.rect))
          || !(topmost === reset || reset.contains(topmost)),
        rightSpace: Math.round(window.innerWidth - bar.getBoundingClientRect().right),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    });
    expect(layout.resetCovered, `${name} reset key is covered`).toBe(false);
    expect(layout.reset.width, `${name} reset target width`).toBeGreaterThanOrEqual(40);
    expect(layout.reset.height, `${name} reset target height`).toBeGreaterThanOrEqual(40);
    expect(layout.scrollWidth, `${name} horizontal overflow`).toBeLessThanOrEqual(layout.innerWidth);
    if (width < 760) expect(layout.rightSpace, `${name} top bar leaves 165 px for the shell buttons`).toBeGreaterThanOrEqual(164);

    // A real click proves the button is not merely painted under a shell control.
    await page.locator('[data-bus="reset"]').click({ timeout: 5_000 });
    await page.waitForTimeout(500);
    const distance = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState().distance);
    expect(distance, `${name} reset ran`).toBeLessThan(300);
    await page.screenshot({ path: join(evidenceDir, `reset-${name}.png`) });
  }
});

import { expect, test } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BusSlope } from '../src/data';
import { formatSlope } from '../src/slope';

/**
 * W59 第三件 acceptance: the HUD shows the DEM-derived grade at the bus mileage on all
 * six lines and both viewport widths, labelled with the Copernicus DSM source. This is
 * display-only — no physics reads the slope.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-059-slope';
mkdirSync(evidenceDir, { recursive: true });
const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
const packs = new Map<string, BusSlope>();
for (const line of registry.lines) packs.set(line.id, read(`public/packs/${line.id}-slope.json`));

interface AuditApi {
  lineId(): string;
  switchLine(id: string): string;
  setDistance(distance: number): unknown;
  getState(): { distance: number; speedKmh: number };
  diagnostics(): { line?: string; camera?: { distanceToBusMeters: number } };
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
  await page.waitForTimeout(400);
  await drive(page);
}

async function place(page: import('@playwright/test').Page, distance: number) {
  await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), distance);
  await page.waitForTimeout(350);
}

async function slopeHud(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('[data-bus="slope"]')!;
    const road = document.querySelector<HTMLElement>('[data-bus="road"]')!;
    const hud = document.querySelector<HTMLElement>('.hud')!;
    return {
      text: (element.textContent ?? '').trim(),
      hidden: element.hidden,
      title: element.title,
      aria: element.getAttribute('aria-label'),
      font: parseFloat(getComputedStyle(element).fontSize),
      insideRoad: road.parentElement === element.parentElement,
      hudOverflow: hud.scrollWidth - hud.clientWidth,
      // 0.7.0: 版权与 DEM 溯源说明移出行驶 HUD、留在线路选择页页脚（该页暂停即可进入）；
      // 坡度值本身仍在 title / aria-label 里带同一句溯源，下面 title / aria-label 两条断言继续守。
      note: (document.querySelector('.start-foot')?.textContent ?? '').trim(),
    };
  });
}

function expectedAt(line: string, distance: number) {
  const pack = packs.get(line)!;
  const index = Math.max(0, Math.min(pack.samples - 1, Math.round(distance / pack.spacingM)));
  return { index, display: pack.displayPercent[index], raw: pack.raw[index], smooth: pack.smooth[index] };
}

test('W59 slope HUD follows the DEM profile on all six line/direction combinations', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  const samples: Array<{ line: string; distance: number; expected: string; actual: string }> = [];
  for (const line of registry.lines.map(item => item.id)) {
    await switchLine(page, line);
    const pack = packs.get(line)!;
    const route = read(`public/${registry.lines.find(item => item.id === line)!.manifestUrl}`);
    const routePack = read(`public/${route.routeUrl}`) as { stops: { routeDistance: number }[] };
    const from = Math.max(5, routePack.stops[0].routeDistance + 2);
    const to = routePack.stops[routePack.stops.length - 1].routeDistance - 2;
    const fractions = [0.2, 0.5, 0.8];
    for (const fraction of fractions) {
      const distance = Math.round(from + (to - from) * fraction);
      await place(page, distance);
      const hud = await slopeHud(page);
      const state = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState());
      const expected = expectedAt(line, state.distance);
      expect(hud.hidden, `${line} slope visible`).toBe(false);
      expect(hud.text, `${line} @${state.distance.toFixed(0)} m slope`).toBe(`坡度 ${formatSlope(expected.display)}`);
      expect(hud.title, `${line} source title`).toContain('Copernicus DEM 30m (DSM)');
      expect(hud.title, `${line} non-measured disclaimer`).toContain('非实测纵断面');
      expect(hud.aria, `${line} slope aria`).toContain('坡度');
      expect(hud.font, `${line} slope font`).toBeGreaterThanOrEqual(10);
      expect(hud.insideRoad, `${line} slope shares the road line`).toBe(true);
      expect(hud.hudOverflow, `${line} HUD overflow`).toBeLessThanOrEqual(1);
      expect(hud.note, `${line} attribution note`).toContain('Copernicus DEM 30m (DSM)');
      expect(hud.note).toContain('由 DEM 推算，非实测纵断面');
      samples.push({ line, distance: Math.round(state.distance), expected: hud.text, actual: hud.text });
    }
  }
  expect(samples.length).toBe(18);
  writeFileSync(join(evidenceDir, 'slope-samples.json'), JSON.stringify(samples, null, 2));
});

test('W59 slope screenshot at desktop and phone width', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await switchLine(page, 'm198');
  const pack = packs.get('m198')!;
  // Prefer a visible nonzero grade so the screenshot proves the value, not just the row.
  let best = { index: 0, value: 0 };
  for (let index = 0; index < pack.samples; index++) {
    const value = Math.abs(pack.displayPercent[index]);
    if (value >= 2 && value <= 9) { best = { index, value }; break; }
  }
  expect(best.value, 'a nonzero display slope sample').toBeGreaterThan(0);
  const distance = best.index * pack.spacingM;
  for (const [width, height, name] of [[1280, 800, '1280'], [390, 844, '390']] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await place(page, distance);
    const hud = await slopeHud(page);
    const state = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState());
    const expected = packs.get('m198')!.displayPercent[Math.round(state.distance / 10)];
    expect(hud.text, `${name}px slope @${state.distance.toFixed(0)} m`).toBe(`坡度 ${formatSlope(expected)}`);
    expect(hud.note).toContain('Copernicus DEM 30m (DSM)');
    await page.screenshot({ path: join(evidenceDir, `slope-hud-${name}.png`) });
  }
});

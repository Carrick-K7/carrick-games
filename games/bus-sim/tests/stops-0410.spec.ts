import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-0410';
mkdirSync(evidenceDir, { recursive: true });

interface StopRecord {
  sequence: number; name: string; line: string; terminal: boolean;
  parts: Record<string, number>;
  platformBottomY: number | null; platformTopY: number | null;
  posts: number; postsGrounded: number;
}
interface AuditApi {
  getState(): { lineId?: string; clockSeconds: number; running: boolean };
  lineId(): string;
  stopAudit(): { roadY: number; stopCount: number; stops: StopRecord[] } | null;
  topDownSnapshot(options: { distance?: number; widthMeters?: number; title?: string }): { dataUrl?: string } | null;
  setDistance(distance: number): unknown;
  switchLine(id: string): string;
  setRunning(running: boolean): unknown;
  setView(view: 'follow' | 'street' | 'overview'): unknown;
}
declare global { interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi } }

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const routeOf = (line: string) => read(`public/packs/${line}-route.json`) as { stops: { sequence: number; name: string; routeDistance: number }[] };

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

async function switchLine(page: import('@playwright/test').Page, id: string) {
  await page.evaluate(lineId => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(lineId), id);
  await page.waitForFunction(lineId => window.__CARRICK_BUS_SIM_AUDIT__?.lineId() === lineId, id, { timeout: 60_000 });
  // Give the freshly mounted scene a moment to create its simulation; a jump issued
  // before that is lost when mount() replaces the simulation.
  await page.waitForTimeout(1200);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
}

async function jumpTo(page: import('@playwright/test').Page, distance: number, sequence: number) {
  // The scene may still be mounting right after a line switch; keep re-applying the
  // jump until the target stop's chunk is actually streamed in.
  const deadline = Date.now() + 60_000;
  let attempt = 0;
  while (Date.now() < deadline) {
    // 0.5.1: re-applying the identical distance does not change the stream signature, so
    // the loader never re-pumps; alternate by 1.5 m to force a fresh wanted list while the
    // stop's own chunk is still the one under the bus.
    const jitter = attempt % 2 === 0 ? 0 : 1.5;
    attempt += 1;
    await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), Math.max(0, distance + jitter));
    try {
      await page.waitForFunction(seq => {
        const audit = window.__CARRICK_BUS_SIM_AUDIT__?.stopAudit();
        return Boolean(audit?.stops.some(stop => stop.sequence === seq));
      }, sequence, { timeout: 4_000 });
      return;
    } catch { /* retry: the switch may still be replacing the simulation */ }
  }
  throw new Error(`stop ${sequence} at ${distance} m was never streamed in`);
}

async function recordOf(page: import('@playwright/test').Page, sequence: number) {
  return page.evaluate(seq => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__!.stopAudit()!;
    return { roadY: audit.roadY, stop: audit.stops.find(item => item.sequence === seq) ?? null, all: audit.stops.map(item => item.sequence) };
  }, sequence);
}

function expectStopBody(record: { roadY: number; stop: StopRecord }, label: string) {
  const { stop, roadY } = record;
  expect(stop, label).not.toBeNull();
  expect(stop.parts['站台面'] ?? 0, `${label} 站台面`).toBeGreaterThanOrEqual(1);
  expect(stop.parts['站台顶棚'] ?? 0, `${label} 站台顶棚`).toBeGreaterThanOrEqual(1);
  expect(stop.parts['站牌'] ?? 0, `${label} 站牌`).toBeGreaterThanOrEqual(2);
  expect(stop.parts['候车座椅'] ?? 0, `${label} 候车座椅`).toBeGreaterThanOrEqual(3);
  expect(stop.parts['站台立柱'] ?? 0, `${label} 站台立柱`).toBeGreaterThanOrEqual(2);
  expect(stop.platformBottomY, `${label} platform bottom`).not.toBeNull();
  expect(Math.abs((stop.platformBottomY ?? 99) - roadY), `${label} platform must sit on the road, got ${stop.platformBottomY} vs ${roadY}`).toBeLessThanOrEqual(0.02);
  expect(stop.postsGrounded, `${label} grounded posts`).toBeGreaterThanOrEqual(Math.min(2, stop.posts));
}

test('0.4.10 站台：M288 起点总站有落地站台、顶棚立柱、站牌与座椅', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  const stops = routeOf('m288').stops;
  await jumpTo(page, stops[0].routeDistance + 2, 1);
  const record = await recordOf(page, 1);
  expect(record.stop?.terminal, 'M288 start stop is a terminal').toBe(true);
  expectStopBody(record, 'M288#1 坂田旭景佳园总站');
  await page.screenshot({ path: join(evidenceDir, 'm288-terminal-street.png') });
  const top = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.topDownSnapshot({ distance: 4, widthMeters: 80, title: 'M288 起点总站' }));
  if (top?.dataUrl) writeFileSync(join(evidenceDir, 'm288-terminal-top.png'), Buffer.from(top.dataUrl.split(',')[1], 'base64'));
});

test('0.4.10 站台：M288 路边站与 M584 路边站同样齐全', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  const m288 = routeOf('m288').stops;
  await jumpTo(page, m288[9].routeDistance + 2, m288[9].sequence);
  expectStopBody(await recordOf(page, m288[9].sequence), 'M288 路边站');
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('street'));
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(evidenceDir, 'm288-roadside-street.png') });

  await switchLine(page, 'm584');
  const m584 = routeOf('m584').stops;
  const mid = m584[Math.floor(m584.length / 2)];
  await jumpTo(page, mid.routeDistance + 2, mid.sequence);
  expectStopBody(await recordOf(page, mid.sequence), 'M584 路边站');
  await page.screenshot({ path: join(evidenceDir, 'm584-roadside.png') });
});

test('0.4.10 站台：M198 回程场站首站不重复建，第二站站台齐全', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  await switchLine(page, 'm198-inbound');
  const stops = routeOf('m198-inbound').stops;
  await jumpTo(page, stops[1].routeDistance + 2, stops[1].sequence);
  const record = await recordOf(page, stops[1].sequence);
  expectStopBody(record, 'M198 回程第二站');
  // 皇庭广场首站由架空层场站承担，scene 里不应再出现一块路边站台。
  expect(record.all.includes(1), 'M198 回程首站 stop platform is skipped inside the terminal').toBe(false);
  await page.screenshot({ path: join(evidenceDir, 'm198-inbound-stop2.png') });
});

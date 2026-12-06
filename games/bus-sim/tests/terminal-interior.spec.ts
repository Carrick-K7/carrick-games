import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtCatalog } from '../../../tests/support/releases';

/**
 * 0.4.5 gate: 皇庭广场 架空层公交场站 (M198 回程首站) and the cabin interior.
 *
 * The terminal must not exist on other lines; on M198 inbound it must expose the
 * roof, 7 departure bays, 16 parking spaces and the east platform, with the
 * boarding point inside the platform and off the live lane.
 *
 * The interior audit hides the body shell and renders the cabin alone from the
 * door side; every non-background pixel inside the projected body is interior
 * geometry, so an empty cabin would score 0.
 */

interface TerminalAudit {
  enabled: boolean;
  stopName?: string;
  roof: number;
  departureBays: number;
  parkingSpaces: number;
  eastPlatforms: number;
  columns: number;
  boardingInsidePlatform?: boolean;
  boardingLaneDistanceM?: number;
  stopLaneHalfWidthM?: number;
  frozenStopInsideFootprint?: boolean;
  platformContainsFrozenStop?: boolean;
}

interface InteriorAudit {
  seats: number;
  verticalPoles: number;
  horizontalBars: number;
  floor: number;
  windowLiners: number;
  frontSigns: number;
  cardReaders: number;
  ratio: number;
  interiorPixels: number;
  bodyPixels: number;
  dataUrl: string;
}

interface OrthographicResult { dataUrl: string; view: string; doorsOpen: boolean }

/** 0.4.18: what the follow / street-level cameras actually see in the right half of the frame. */
interface FacadeView {
  columns: number; eaves: number; railings: number; signs: number;
  wallShare: number; rays: number; nearestStructureM: number | null;
  samples: Record<string, number>;
}
interface FacadeAudit {
  enabled: boolean;
  counts: Record<string, number>;
  walls: string[];
  views: { follow: FacadeView; street: FacadeView } | null;
}

interface TerminalShot { view: string; dataUrl: string; width: number; height: number }

interface BusAuditHandle {
  terminalAudit: () => TerminalAudit | null;
  terminalFacadeAudit: () => FacadeAudit | null;
  interiorAudit: () => InteriorAudit;
  orthographicSnapshot: (view: 'side', options?: { doorsOpen?: boolean; face?: 'door' | 'far' }) => OrthographicResult;
  terminalSnapshot: (view: 'top' | 'entry') => TerminalShot;
  interiorView: () => { dataUrl: string; width: number; height: number };
}

declare global {
  interface Window { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }
}

/** Interior pixels must cover at least this share of the projected body box. */
const MIN_INTERIOR_RATIO = 0.12;

async function waitForAudit(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__;
    return Boolean(handle?.terminalAudit && handle?.interiorAudit);
  }, { timeout: 90_000 });
}

function saveDataUrl(dir: string, name: string, dataUrl: string) {
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  writeFileSync(join(dir, name), Buffer.from(base64, 'base64'));
}

test('0.4.5/0.4.18 皇庭广场架空层场站（结构线）+ 车厢内饰', async ({ page }) => {
  test.setTimeout(300_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-045-terminal';
  mkdirSync(evidenceDir, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 90_000 });
  await waitForAudit(page);
  await page.waitForFunction(() => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { loadingAudit?: () => { metrics?: { firstRoadFrameAt?: number | null } } } }).__CARRICK_BUS_SIM_AUDIT__;
    return Number.isFinite(handle?.loadingAudit?.()?.metrics?.firstRoadFrameAt);
  }, { timeout: 120_000 });
  await expect(page.locator('[data-bus="loading-mask"]')).toBeHidden();

  // M288 (and every non-terminal line) must not build the terminal.
  const defaultTerminal = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.terminalAudit());
  expect(defaultTerminal?.enabled).toBe(false);

  // Switch to M198 then 回程: the 皇庭广场 terminal is the first stop of that direction.
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine('m198'));
  await expect(page.locator('[data-bus="current"]')).toContainText('平湖任屋村总站', { timeout: 90_000 });
  if (await page.locator('[data-bus="line-page"]').isVisible()) await page.locator('[data-bus="line-start"]').click();
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine('m198-inbound'));
  await expect(page.locator('[data-bus="current"]')).toContainText('皇庭广场公交首末站', { timeout: 120_000 });
  if (await page.locator('[data-bus="line-page"]').isVisible()) await page.locator('[data-bus="line-start"]').click();
  await page.waitForTimeout(1500);
  await waitForAudit(page);

  const terminal = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.terminalAudit());
  expect(terminal?.enabled).toBe(true);
  expect(terminal?.stopName).toBe('皇庭广场公交首末站');
  expect(terminal?.roof).toBeGreaterThanOrEqual(1);
  expect(terminal?.departureBays).toBe(7);
  expect(terminal?.parkingSpaces).toBe(16);
  expect(terminal?.eastPlatforms).toBeGreaterThanOrEqual(1);
  expect(terminal?.columns).toBeGreaterThanOrEqual(8);
  expect(terminal?.boardingInsidePlatform).toBe(true);
  expect(terminal?.frozenStopInsideFootprint).toBe(true);
  expect(terminal?.platformContainsFrozenStop).toBe(true);
  expect(terminal!.boardingLaneDistanceM!).toBeGreaterThan(terminal!.stopLaneHalfWidthM!);

  // 0.4.18 结构线断言：跟车视角（车后 15 m / 6 m 高）与 1.7 m 街面视角的右半屏，
  // 每一类结构都必须真的被打到（不是只在场景里存在），且没有任何墙占屏。
  const facade = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.terminalFacadeAudit());
  expect(facade?.enabled).toBe(true);
  expect(facade!.walls, JSON.stringify(facade!.counts)).toEqual(['场站背景墙']);
  expect(facade!.counts['场站立柱']).toBeGreaterThanOrEqual(16);
  expect(facade!.counts['场站檐口']).toBeGreaterThanOrEqual(4);
  expect(facade!.counts['场站栏杆']).toBeGreaterThanOrEqual(1);
  expect(facade!.counts['场站站名']).toBe(1);
  for (const view of ['follow', 'street'] as const) {
    const stats = facade!.views![view];
    const detail = JSON.stringify(stats);
    expect(stats.rays, detail).toBeGreaterThan(300);
    expect(stats.columns, `柱 ${detail}`).toBeGreaterThan(0);
    expect(stats.eaves, `檐口 ${detail}`).toBeGreaterThan(0);
    expect(stats.railings, `栏杆 ${detail}`).toBeGreaterThan(0);
    expect(stats.wallShare, `新增墙体占屏 ${detail}`).toBeLessThan(0.2);
    expect(stats.nearestStructureM ?? 999, detail).toBeLessThan(40);
  }
  expect(facade!.views!.follow.signs, JSON.stringify(facade!.views!.follow)).toBeGreaterThan(0);

  const interior = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.interiorAudit());
  expect(interior.seats).toBeGreaterThanOrEqual(8);
  expect(interior.verticalPoles).toBeGreaterThanOrEqual(4);
  expect(interior.horizontalBars).toBeGreaterThanOrEqual(1);
  expect(interior.floor).toBe(1);
  // Phase 2-4：玻璃透明后两块不透明的侧窗内壁撤掉了。
  expect(interior.windowLiners).toBe(0);
  expect(interior.frontSigns).toBe(1);
  expect(interior.cardReaders).toBe(1);
  expect(interior.bodyPixels).toBeGreaterThan(10_000);
  expect(interior.ratio).toBeGreaterThanOrEqual(MIN_INTERIOR_RATIO);

  const doorTab = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.orthographicSnapshot('side', { doorsOpen: true, face: 'door' }));
  expect(doorTab.doorsOpen).toBe(true);
  const cabinView = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.interiorView());
  expect(cabinView.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  const terminalTop = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.terminalSnapshot('top'));
  const terminalEntry = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__.terminalSnapshot('entry'));
  expect(terminalTop.view).toBe('top');
  expect(terminalEntry.view).toBe('entry');
  expect(terminalTop.dataUrl.startsWith('data:image/png;base64,')).toBe(true);

  // Evidence: the bus at the terminal, a wider street view, the door-open side frame
  // and the isolated cabin render.
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('follow'));
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(evidenceDir, 'terminal-follow.png') });
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('street'));
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(evidenceDir, 'terminal-street.png') });
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('overview'));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(evidenceDir, 'terminal-overview.png') });
  saveDataUrl(evidenceDir, 'door-open-side.png', doorTab.dataUrl);
  saveDataUrl(evidenceDir, 'cabin-door-open.png', cabinView.dataUrl);
  saveDataUrl(evidenceDir, 'terminal-cutaway-top.png', terminalTop.dataUrl);
  saveDataUrl(evidenceDir, 'terminal-street-entry.png', terminalEntry.dataUrl);
  // 同一张 1.7 m 街面视角单独存一份，作为「街面右侧能读出柱 + 檐口 + 栏杆」的证据帧。
  saveDataUrl(evidenceDir, 'terminal-street-level.png', terminalEntry.dataUrl);
  saveDataUrl(evidenceDir, 'cabin-isolated.png', interior.dataUrl);
  writeFileSync(join(evidenceDir, 'terminal-interior.json'), JSON.stringify({
    release: { version: release.version, revision: release.revision },
    terminal, facade, interior: { ...interior, dataUrl: undefined }, minInteriorRatio: MIN_INTERIOR_RATIO, errors,
  }, null, 2));

  expect(errors).toEqual([]);
});

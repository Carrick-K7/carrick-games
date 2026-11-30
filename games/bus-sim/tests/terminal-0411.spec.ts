import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.4.11 acceptance in the real built shell:
 *  - stop platforms sit on a pavement apron with their own kerb (M584 inbound 市健研中心);
 *  - the 皇庭广场 terminal roof is split into readable segments with beams, skylights and
 *    a name plate, and the bays/parking stay visible from the follow and overview cameras.
 * No pixel eyeballing: every number comes from the scene audit and the pure readability
 * geometry in terminal.ts.
 */

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-0411';
mkdirSync(evidenceDir, { recursive: true });

interface StopRecord {
  sequence: number; name: string; line: string; terminal: boolean;
  parts: Record<string, number>;
  platformBottomY: number | null; platformTopY: number | null;
  posts: number; postsGrounded: number;
}
interface TerminalAudit {
  enabled: boolean; roof: number; departureBays: number; parkingSpaces: number;
  eastPlatforms: number; columns: number; beams: number; skylights: number; terminalSigns: number;
  roofSegments: number;
  readability: { follow: { bays: number; parking: number }; overview: { bays: number; parking: number }; edgeVisible: boolean };
}
interface AuditApi {
  getState(): { lineId?: string; clockSeconds: number; running: boolean };
  lineId(): string;
  stopAudit(): { roadY: number; stopCount: number; stops: StopRecord[] } | null;
  terminalAudit(): TerminalAudit | { enabled: false };
  terminalSnapshot(view: 'top' | 'entry'): { dataUrl?: string } | null;
  setDistance(distance: number): unknown;
  switchLine(id: string): string;
  setView(view: 'follow' | 'street' | 'overview'): unknown;
}
declare global { interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi } }

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

async function switchLine(page: import('@playwright/test').Page, id: string) {
  await page.evaluate(lineId => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine(lineId), id);
  await page.waitForFunction(lineId => window.__CARRICK_BUS_SIM_AUDIT__?.lineId() === lineId, id, { timeout: 60_000 });
  await page.waitForTimeout(1200);
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
}

async function jumpTo(page: import('@playwright/test').Page, distance: number, sequence: number) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    await page.evaluate(value => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(value), Math.max(0, distance));
    try {
      await page.waitForFunction(seq => {
        const audit = window.__CARRICK_BUS_SIM_AUDIT__?.stopAudit();
        return Boolean(audit?.stops.some(stop => stop.sequence === seq));
      }, sequence, { timeout: 4_000 });
      return;
    } catch { /* retry while the switch finishes mounting */ }
  }
  throw new Error(`stop ${sequence} at ${distance} m was never streamed in`);
}

test('0.4.11 stop platforms carry a pavement apron and kerb', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await switchLine(page, 'm584-inbound');
  await jumpTo(page, 1662.9, 4);
  const audit = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.stopAudit());
  const stop = audit?.stops.find(item => item.name === '市健研中心');
  expect(stop, JSON.stringify(audit?.stops.map(item => item.name))).toBeTruthy();
  expect(stop!.parts['站台面']).toBeGreaterThanOrEqual(1);
  expect(stop!.parts['站台铺装']).toBeGreaterThanOrEqual(1);
  expect(stop!.parts['站台铺装路缘']).toBeGreaterThanOrEqual(3);
  expect(stop!.platformBottomY).toBe(audit!.roadY);
  for (const item of audit!.stops) {
    expect(item.parts['站台铺装'], `${item.name} apron`).toBeGreaterThanOrEqual(1);
    expect(item.parts['站台铺装路缘'], `${item.name} apron kerb`).toBeGreaterThanOrEqual(3);
  }
  await page.screenshot({ path: join(evidenceDir, 'm584-inbound-jianyan-apron.png') });
});

test('0.4.11 terminal roof reads as structure and keeps bays visible', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await switchLine(page, 'm198-inbound');
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(0));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__?.terminalAudit()?.enabled === true, undefined, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const audit = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.terminalAudit());
  expect(audit.enabled).toBe(true);
  const terminal = audit as TerminalAudit;
  expect(terminal.roof).toBe(1);
  expect(terminal.departureBays).toBe(7);
  expect(terminal.parkingSpaces).toBe(16);
  expect(terminal.beams).toBeGreaterThanOrEqual(6);
  expect(terminal.skylights).toBe(2);
  expect(terminal.roofSegments).toBeGreaterThanOrEqual(2);
  expect(terminal.terminalSigns).toBe(1);
  expect(terminal.readability.edgeVisible).toBe(true);
  expect(terminal.readability.follow.bays, JSON.stringify(terminal.readability)).toBeGreaterThanOrEqual(4);
  expect(terminal.readability.overview.bays, JSON.stringify(terminal.readability)).toBeGreaterThanOrEqual(4);
  expect(terminal.readability.overview.parking, JSON.stringify(terminal.readability)).toBeGreaterThanOrEqual(6);
  await page.screenshot({ path: join(evidenceDir, 'terminal-follow.png') });
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('overview'));
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(evidenceDir, 'terminal-overview.png') });
  for (const view of ['top', 'entry'] as const) {
    const shot = await page.evaluate(v => window.__CARRICK_BUS_SIM_AUDIT__!.terminalSnapshot(v), view);
    if (shot?.dataUrl) writeFileSync(join(evidenceDir, `terminal-${view}.png`), Buffer.from(shot.dataUrl.split(',')[1], 'base64'));
  }
  writeFileSync(join(evidenceDir, 'terminal-audit.json'), JSON.stringify(terminal, null, 2));
});

import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.4.20 W66: the three terminal-view polish items from the 0.4.18 follow frame.
 *
 *  1. no floating label may render with fewer than two readable characters — the empty
 *     "…" plate from the 0.4.18 screenshot must be impossible, and remaining labels must
 *     not overlap or stack;
 *  2. the blank east platform carries the 7 departure-bay and 16 parking-space paint, by
 *     object name and inside the platform footprint;
 *  3. every near building (within the terminal's 220 m radius) carries a named window band.
 *
 * The evidence frames use the same follow camera as the 0.4.18 acceptance screenshot.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-066';
mkdirSync(evidenceDir, { recursive: true });

interface LabelEntry { text: string; kind: string; x: number; y: number; width: number; height: number }
interface LabelAudit {
  visible: LabelEntry[];
  count: number;
  tooShort: string[];
  ellipsisOnly: string[];
  overlaps: Array<[string, string]>;
}
interface TerminalAudit {
  enabled: boolean; departureBays: number; parkingSpaces: number;
  platformPaint?: { bays: number; parking: number; heightM: number; insidePlatform: boolean };
}
interface FacadeAudit {
  enabled: boolean; radiusM: number; nearBuildings: number; banded: number; bands: number; allBanded: boolean;
}
interface AuditApi {
  lineId(): string;
  switchLine(id: string): string;
  setDistance(distance: number): unknown;
  setView(view: 'follow' | 'street' | 'overview'): unknown;
  terminalAudit(): TerminalAudit | { enabled: false };
  terminalSnapshot(view: 'top' | 'entry'): { dataUrl?: string } | null;
  facadeAudit(): FacadeAudit;
  labelAudit(): LabelAudit;
}
declare global { interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi } }

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

test('0.4.20 terminal polish: readable labels only, painted platform, near-building bands', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await boot(page);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.switchLine('m198-inbound'));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__?.lineId() === 'm198-inbound', undefined, { timeout: 60_000 });
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setDistance(0));
  await page.waitForFunction(() => window.__CARRICK_BUS_SIM_AUDIT__?.terminalAudit().enabled === true, undefined, { timeout: 60_000 });
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('follow'));
  // Give the 20 Hz label/coverage updates several frames to settle at the terminal.
  await page.waitForTimeout(2_000);

  const labelAudit = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.labelAudit());
  expect(labelAudit.count, JSON.stringify(labelAudit)).toBeGreaterThan(0);
  expect(labelAudit.tooShort, JSON.stringify(labelAudit)).toEqual([]);
  expect(labelAudit.ellipsisOnly, JSON.stringify(labelAudit)).toEqual([]);
  expect(labelAudit.overlaps, JSON.stringify(labelAudit)).toEqual([]);
  for (const label of labelAudit.visible) {
    expect(Array.from(label.text.trim()).length, `${label.text} is readable`).toBeGreaterThanOrEqual(2);
    expect(label.width, `${label.text} has a painted plate`).toBeGreaterThan(0);
    expect(label.height, `${label.text} has a painted plate`).toBeGreaterThan(0);
  }
  expect(labelAudit.visible.map(label => label.text)).toContain('福华路');

  const terminal = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.terminalAudit()) as TerminalAudit;
  expect(terminal.departureBays).toBe(7);
  expect(terminal.parkingSpaces).toBe(16);
  expect(terminal.platformPaint, JSON.stringify(terminal)).toMatchObject({ bays: 7, parking: 16, insidePlatform: true });
  expect(terminal.platformPaint!.heightM).toBeGreaterThan(0.52);

  // The terminal chunk streams in asynchronously; wait for its near buildings to be built.
  await expect.poll(async () => (await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.facadeAudit())).nearBuildings, { timeout: 60_000 }).toBeGreaterThan(0);
  const facade = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.facadeAudit());
  expect(facade, JSON.stringify(facade)).toMatchObject({ enabled: true, allBanded: true });
  expect(facade.banded).toBe(facade.nearBuildings);
  expect(facade.bands).toBeGreaterThanOrEqual(facade.nearBuildings);
  expect(facade.radiusM).toBeGreaterThan(0);

  await page.screenshot({ path: join(evidenceDir, 'follow-0.4.20.png') });
  for (const view of ['top', 'entry'] as const) {
    const shot = await page.evaluate(v => window.__CARRICK_BUS_SIM_AUDIT__!.terminalSnapshot(v), view);
    if (shot?.dataUrl) writeFileSync(join(evidenceDir, `terminal-${view}-0.4.20.png`), Buffer.from(shot.dataUrl.split(',')[1], 'base64'));
  }
  // The paint plan is also visible from the overview camera, not only in the numbers.
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setView('overview'));
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(evidenceDir, 'overview-0.4.20.png') });
  await testInfo.attach('w66-terminal-polish-evidence', {
    body: Buffer.from(JSON.stringify({ labelAudit, terminal, facade }, null, 2)),
    contentType: 'application/json',
  });
});

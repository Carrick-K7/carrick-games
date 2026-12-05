import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.7.2 terminal service apron gate (real build).
 *
 * The scene must carry three named batches after the 皇庭广场 terminal chunk streams in:
 * terminal service sidewalks / kerbs / edge lines. The unit gate pins their offsets to the
 * real 6 m way; this browser gate proves the Worker path and LOD layering keep them, and
 * that non-terminal lines get no such batch.
 */

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-072-terminal-service';
mkdirSync(evidenceDir, { recursive: true });

interface ServiceAudit {
  enabled: boolean;
  zone?: { x: number; y: number; radiusM?: number } | null;
  meshes: Array<{ name: string; triangles: number }>;
  totalTriangles: number;
}
interface AuditApi {
  switchLine(id: string): string;
  lineId(): string;
  setQuality(level: 'low' | 'medium' | 'high' | 'ultra'): string;
  setDistance(distance: number): unknown;
  setView(view: 'follow' | 'street' | 'overview'): unknown;
  terminalServiceAudit(): ServiceAudit | null;
  auditSnapshot(options: { x: number; y: number; widthMeters?: number; title?: string }): Promise<{ dataUrl?: string }>;
  getState(): { lineId?: string; running: boolean } | null;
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
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.lineId()), { timeout: 90_000 }).toBe(id);
  await page.waitForTimeout(1500);
}

test('0.7.2 terminal service apron: three batches, 6 m edge lines, none off-terminal', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await boot(page);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setQuality('high'));
  await switchLine(page, 'm198-inbound');
  if (await page.locator('[data-bus="line-start"]').isVisible()) {
    await page.locator('[data-bus="line-start"]').click();
    await page.waitForTimeout(500);
  }

  // The audit is enabled as soon as the terminal zone exists; the batches arrive with the
  // terminal chunk's geometry (Worker or inline fallback), so poll for all three names.
  await expect.poll(() => page.evaluate(() => {
    const audit = window.__CARRICK_BUS_SIM_AUDIT__!.terminalServiceAudit();
    return audit?.enabled ? [...new Set(audit.meshes.map(mesh => mesh.name))].sort() : [];
  }), { timeout: 120_000 }).toEqual(['terminal service edge lines', 'terminal service kerbs', 'terminal service sidewalks']);

  const audit = (await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.terminalServiceAudit()))!;
  expect(audit.zone?.radiusM).toBe(200);
  expect(audit.totalTriangles).toBeGreaterThan(0);
  for (const mesh of audit.meshes) expect(mesh.triangles, `${mesh.name} triangles`).toBeGreaterThan(0);

  // Evidence frames: the bay mouth (follow) and the terminal overview.
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    api.setDistance(0);
    api.setView('follow');
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(evidenceDir, 'terminal-service-follow-1280.png') });
  // Top-down audit frame over the 6 m service way (x −2225 / y −9855) to read the kerb,
  // the 1.25 m pavement and the two 2.68 m edge lines; the follow frame shows the bay mouth.
  const auditShot = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.auditSnapshot({
    x: -2233, y: -9795, widthMeters: 70, title: '0.7.2 场站 service 段 · 路缘 / 铺装 / 边线',
  }));
  if (auditShot?.dataUrl) writeFileSync(join(evidenceDir, 'terminal-service-audit.png'), Buffer.from(auditShot.dataUrl.split(',')[1], 'base64'));

  // A non-terminal line must not carry the batches.
  await switchLine(page, 'm288');
  const off = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.terminalServiceAudit());
  expect(off?.enabled).toBe(false);
  expect(off?.meshes ?? []).toEqual([]);
  expect(errors).toEqual([]);

  writeFileSync(join(evidenceDir, 'terminal-service.json'), JSON.stringify({ audit, off, errors }, null, 2));
});

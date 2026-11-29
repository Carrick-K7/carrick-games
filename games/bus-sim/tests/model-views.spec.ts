import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtCatalog } from '../../../tests/support/releases';

/**
 * W17-4 gate: the real built shell must expose the measured K8 envelope and two
 * orthographic proof frames (top + front) with a 1 m grid and scale bar. The
 * numbers are hard-coded from the acceptance sheet, matching the unit test; this
 * case is the render-path check (software GL in CI included).
 */

interface K8DoorAudit { widthM: number; heightM: number; thresholdM: number; leafCount: number; swingDeg: number }
interface K8ModelAudit {
  model: string
  dimensions: { lengthM: number; widthM: number; heightM: number }
  ratios: { lengthToWidth: number; heightToLength: number }
  axles: { wheelbaseM: number; frontOverhangM: number; rearOverhangM: number; frontAxleZ: number; rearAxleZ: number }
  wheel: { diameterM: number; radiusM: number; archOpeningM: number; archToDiameterRatio: number; diameterToHeightRatio: number }
  doors: { front: K8DoorAudit; middle: K8DoorAudit }
  windows: { bottomM: number; topM: number; bandM: number; bandToHeightRatio: number; pillarWidthM: number; pillarCount: number }
  windshield: { rakeDeg: number }
  fascia: { frontCornerRadiusM: number; rearCornerRadiusM: number }
  quality: string
}

interface OrthographicResult {
  view: 'top' | 'front'
  dataUrl: string
  widthMeters: number
  heightMeters: number
  pixelsPerMetre: number
  gridStepM: number
  scaleBarMeters: number
  audit: K8ModelAudit
}

interface BusAuditHandle {
  modelAudit: () => K8ModelAudit | null
  orthographicSnapshot: (view: 'top' | 'front', options?: { widthMeters?: number; heightMeters?: number; title?: string }) => OrthographicResult
}

const ACCEPTANCE = {
  lengthM: 10.49, widthM: 2.5, heightM: 3.2,
  lengthToWidth: 4.196, heightToLength: 0.305,
  wheelDiameterM: 1.02, archToDiameterRatio: 1.24, diameterToHeightRatio: 1.02 / 3.2,
  wheelbaseM: 5.0, frontOverhangM: 2.33, rearOverhangM: 3.16,
  frontDoorWidthM: 1.1, middleDoorWidthM: 1.35, doorHeightM: 2.0, doorThresholdM: 0.34,
  windowBottomM: 1.54, windowBandToHeightRatio: 1.04 / 3.2, windowPillarM: 0.1,
  windshieldRakeDeg: 8, frontCornerRadiusM: 0.26, rearCornerRadiusM: 0.24,
} as const;

function error(value: number, target: number) { return Math.abs(value - target) / Math.abs(target); }
function near(value: number, target: number, tolerance: number, label: string) {
  expect(error(value, target), `${label}: measured ${value}, target ${target}, tolerance ${tolerance * 100}%`).toBeLessThanOrEqual(tolerance);
}

function pngSize(dataUrl: string): { width: number; height: number } {
  const data = dataUrl.replace(/^data:image\/png;base64,/, '');
  const bytes = Buffer.from(data, 'base64');
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test('K8 model meets W17-4 dimensions and renders two orthographic views', async ({ page }) => {
  test.setTimeout(180_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-036-model';
  mkdirSync(evidenceDir, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__;
    return Boolean(handle?.modelAudit?.());
  }, { timeout: 60_000 });

  const audit = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__.modelAudit()!);
  expect(audit.model).toBe('CK6100LGEV2');
  for (const [label, value, target] of [
    ['length', audit.dimensions.lengthM, ACCEPTANCE.lengthM],
    ['width', audit.dimensions.widthM, ACCEPTANCE.widthM],
    ['height', audit.dimensions.heightM, ACCEPTANCE.heightM],
  ] as const) near(value, target, 0.03, label);
  near(audit.ratios.lengthToWidth, ACCEPTANCE.lengthToWidth, 0.03, 'length:width');
  near(audit.ratios.heightToLength, ACCEPTANCE.heightToLength, 0.03, 'height:length');
  near(audit.axles.wheelbaseM, ACCEPTANCE.wheelbaseM, 0.01, 'wheelbase');
  near(audit.axles.frontOverhangM, ACCEPTANCE.frontOverhangM, 0.01, 'front overhang');
  near(audit.axles.rearOverhangM, ACCEPTANCE.rearOverhangM, 0.01, 'rear overhang');
  near(audit.wheel.diameterM, ACCEPTANCE.wheelDiameterM, 0.05, 'wheel diameter');
  near(audit.wheel.archToDiameterRatio, ACCEPTANCE.archToDiameterRatio, 0.05, 'arch/wheel');
  near(audit.wheel.diameterToHeightRatio, ACCEPTANCE.diameterToHeightRatio, 0.05, 'wheel/height');
  for (const [door, width] of [[audit.doors.front, ACCEPTANCE.frontDoorWidthM], [audit.doors.middle, ACCEPTANCE.middleDoorWidthM]] as const) {
    expect(door.leafCount).toBe(2);
    expect(door.swingDeg).toBe(72);
    near(door.widthM, width, 0.02, 'door width');
    near(door.heightM, ACCEPTANCE.doorHeightM, 0.02, 'door height');
    near(door.thresholdM, ACCEPTANCE.doorThresholdM, 0.05, 'door threshold');
  }
  near(audit.windows.bottomM, ACCEPTANCE.windowBottomM, 0.02, 'window sill');
  near(audit.windows.bandToHeightRatio, ACCEPTANCE.windowBandToHeightRatio, 0.05, 'window band/height');
  near(audit.windows.pillarWidthM, ACCEPTANCE.windowPillarM, 0.05, 'window pillar');
  expect(audit.windows.pillarCount).toBeGreaterThan(0);
  near(audit.windshield.rakeDeg, ACCEPTANCE.windshieldRakeDeg, 0.05, 'windshield rake');
  expect(audit.fascia.frontCornerRadiusM).toBeCloseTo(ACCEPTANCE.frontCornerRadiusM, 2);
  expect(audit.fascia.rearCornerRadiusM).toBeCloseTo(ACCEPTANCE.rearCornerRadiusM, 2);

  const views: Record<string, unknown> = {};
  for (const view of ['top', 'front'] as const) {
    const shot = await page.evaluate(v => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__.orthographicSnapshot(v), view);
    expect(shot.view).toBe(view);
    expect(shot.gridStepM).toBe(1);
    expect(shot.pixelsPerMetre).toBeGreaterThan(20);
    expect(shot.scaleBarMeters).toBeGreaterThanOrEqual(1);
    expect(shot.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    const size = pngSize(shot.dataUrl);
    expect(size.width).toBeGreaterThanOrEqual(640);
    expect(size.height).toBeGreaterThanOrEqual(360);
    near(shot.audit.dimensions.lengthM, audit.dimensions.lengthM, 0.001, `${view} snapshot length`);
    near(shot.audit.dimensions.heightM, audit.dimensions.heightM, 0.001, `${view} snapshot height`);
    const file = join(evidenceDir, `bus-k8-${view}-view.png`);
    writeFileSync(file, Buffer.from(shot.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    views[view] = { ...shot, dataUrl: undefined, file, png: size };
    console.log(`[model-views] ${view}: ${size.width}x${size.height}px ${shot.pixelsPerMetre}px/m grid=${shot.gridStepM}m bar=${shot.scaleBarMeters}m -> ${file}`);
  }
  writeFileSync(join(evidenceDir, 'model-audit.json'), JSON.stringify({
    capturedAt: new Date().toISOString(),
    url: 'http://localhost/#/bus-sim',
    release: { id: release.id, version: release.version, revision: release.revision },
    audit, views,
  }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'bus-k8-shell.png') });
  expect(errors).toEqual([]);
  console.log('[model-audit] ' + JSON.stringify(audit));
});

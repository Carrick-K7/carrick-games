import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { builtCatalog } from '../../../tests/support/releases';
import type { OrthographicView } from '../src/model-views';

/**
 * W17-4 gate: the real built shell must expose the measured K8 envelope and the
 * orthographic proof frames with a 1 m grid and scale bar.
 *
 * 0.3.6 shipped the top and front frames. 0.3.7 adds the side frame (the body
 * side cannot be measured from the other two) plus a 72°-open variant that shows
 * the two double inward-swing doors and their openings. The numbers are
 * hard-coded from the acceptance sheet, matching the unit tests; this case is
 * the render-path check (software GL in CI included).
 */

interface K8DoorAudit {
  widthM: number; heightM: number; thresholdM: number; centerZM: number;
  side: 'right'; lateralOffsetM: number; leafCount: number; swingDeg: number;
}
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
  view: OrthographicView
  doorsOpen: boolean
  dataUrl: string
  widthMeters: number
  heightMeters: number
  pixelsPerMetre: number
  gridStepM: number
  scaleBarMeters: number
  audit: K8ModelAudit
}

interface PixelStats {
  /** Pixels that are not the flat 0x101820 clear colour. */
  nonBackground: number
  /** Blue livery pixels (b > r + 25, b > 70); informative, view dependent. */
  livery: number
  /** Gold annotation pixels (dimension lines, arrows, labels). */
  gold: number
  /** Non-background pixels inside the projected bus envelope / envelope area. */
  bodyFraction: number
  total: number
}

interface BusAuditHandle {
  modelAudit: () => K8ModelAudit | null
  orthographicSnapshot: (
    view: OrthographicView,
    options?: { widthMeters?: number; heightMeters?: number; title?: string; doorsOpen?: boolean; face?: 'door' | 'far' },
  ) => OrthographicResult
}

interface Capture { shot: OrthographicResult; pixels: PixelStats }

const ACCEPTANCE = {
  lengthM: 10.49, widthM: 2.5, heightM: 3.15,
  lengthToWidth: 4.196, heightToLength: 3.15 / 10.49,
  wheelDiameterM: 0.9565, archToDiameterRatio: 1.24, diameterToHeightRatio: 0.9565 / 3.15,
  wheelbaseM: 5.0, frontOverhangM: 2.33, rearOverhangM: 3.16,
  frontDoorWidthM: 1.1, middleDoorWidthM: 1.35, doorHeightM: 2.0, doorThresholdM: 0.34,
  windowBottomM: 1.54, windowBandToHeightRatio: 1.04 / 3.15, windowPillarM: 0.1,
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

function pngBytes(dataUrl: string): Buffer {
  return Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
}

type Page = Parameters<Parameters<typeof test>[1]>[0]['page'];

/** Render one frame through the real audit hook and measure what actually reached the pixels. */
async function capture(page: Page, view: OrthographicView, options: { doorsOpen?: boolean; face?: 'door' | 'far' } = {}): Promise<Capture> {
  return page.evaluate(async ({ view, options }) => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__;
    const shot = handle.orthographicSnapshot(view, options);
    const image = new Image();
    image.src = shot.dataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, image.width, image.height).data;
    // Projected bus envelope in screen pixels; if the render were empty this box
    // would only hold background plus the sparse 1 m grid lines.
    const ppm = shot.pixelsPerMetre;
    const centerX = image.width / 2;
    const groundY = image.height / 2 + 1.6 * ppm;
    const halfLength = shot.audit.dimensions.lengthM / 2 * ppm;
    const halfWidth = shot.audit.dimensions.widthM / 2 * ppm;
    const bodyTop = groundY - shot.audit.dimensions.heightM * ppm;
    const box = view === 'top'
      ? { x0: centerX - halfLength, x1: centerX + halfLength, y0: image.height / 2 - halfWidth, y1: image.height / 2 + halfWidth }
      : view === 'front'
        ? { x0: centerX - halfWidth, x1: centerX + halfWidth, y0: bodyTop, y1: groundY }
        : { x0: centerX - halfLength, x1: centerX + halfLength, y0: bodyTop, y1: groundY };
    let nonBackground = 0, livery = 0, gold = 0, bodyPixels = 0;
    const x0 = Math.max(0, Math.floor(box.x0)), x1 = Math.min(image.width, Math.ceil(box.x1));
    const y0 = Math.max(0, Math.floor(box.y0)), y1 = Math.min(image.height, Math.ceil(box.y1));
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const index = (y * image.width + x) * 4;
        const red = data[index], green = data[index + 1], blue = data[index + 2];
        const notBackground = Math.abs(red - 0x10) + Math.abs(green - 0x18) + Math.abs(blue - 0x20) > 24;
        if (notBackground) nonBackground++;
        if (blue > red + 25 && blue > 70) livery++;
        if (red > 200 && green > 170 && blue < 140) gold++;
        if (notBackground && x >= x0 && x < x1 && y >= y0 && y < y1) bodyPixels++;
      }
    }
    const bodyArea = Math.max(1, (x1 - x0) * (y1 - y0));
    return { shot, pixels: { nonBackground, livery, gold, bodyFraction: bodyPixels / bodyArea, total: image.width * image.height } };
  }, { view, options });
}

/** Count pixels that differ between two PNG data URLs; `exact` ignores anti-aliasing tolerance. */
async function diffFrames(page: Page, first: string, second: string, exact = false): Promise<{ total: number; changed: number }> {
  return page.evaluate(async ({ first, second, exact }) => {
    const load = async (source: string) => {
      const image = new Image(); image.src = source; await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width; canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height).data;
    };
    const left = await load(first), right = await load(second);
    if (left.length !== right.length) return { total: 0, changed: -1 };
    let changed = 0;
    for (let index = 0; index < left.length; index += 4) {
      const delta = Math.abs(left[index] - right[index]) + Math.abs(left[index + 1] - right[index + 1]) + Math.abs(left[index + 2] - right[index + 2]);
      if (exact ? delta !== 0 : delta > 12) changed++;
    }
    return { total: left.length / 4, changed };
  }, { first, second, exact });
}

test('K8 model meets W17-4 dimensions and renders top, front and side orthographic views', async ({ page }) => {
  test.setTimeout(240_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-042-model';
  mkdirSync(evidenceDir, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
  await page.waitForFunction(() => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: BusAuditHandle }).__CARRICK_BUS_SIM_AUDIT__;
    return Boolean(handle?.modelAudit?.());
  }, { timeout: 60_000 });

  // The 0.3.5 loading gate paints the whole scene with identity colours; wait until it has
  // lifted (firstRoadFrameAt) or the proof frames would capture that flat fake.
  await page.waitForFunction(() => {
    const handle = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: {
      loadingAudit?: () => { metrics?: { firstRoadFrameAt?: number | null } }
    } }).__CARRICK_BUS_SIM_AUDIT__;
    const firstRoadFrameAt = handle?.loadingAudit?.()?.metrics?.firstRoadFrameAt;
    return Number.isFinite(firstRoadFrameAt);
  }, { timeout: 120_000 });
  await expect(page.locator('[data-bus="loading-mask"]')).toBeHidden();
  // 0.9.x Phase 2-7: at high/ultra the GLB shell swaps in asynchronously; the proof frames must
  // not straddle that swap, or the byte-stability check below would compare two skins.
  await page.waitForFunction(() => {
    const state = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { shellState?: () => { active: boolean; ready: boolean } } }).__CARRICK_BUS_SIM_AUDIT__?.shellState?.();
    return !state || !state.active || state.ready;
  }, undefined, { timeout: 120_000 });
  await page.waitForTimeout(150);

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
    // 0.4.2 B3: both doors sit on the right-hand side (body local -X).
    expect(door.side).toBe('right');
    expect(door.lateralOffsetM).toBeLessThan(-1);
    expect(door.leafCount).toBe(2);
    expect(door.swingDeg).toBe(72);
    near(door.widthM, width, 0.02, 'door width');
    near(door.heightM, ACCEPTANCE.doorHeightM, 0.02, 'door height');
    near(door.thresholdM, ACCEPTANCE.doorThresholdM, 0.05, 'door threshold');
  }
  // The side view annotates the doors by their measured centres: front ahead of middle.
  expect(audit.doors.front.centerZM).toBeGreaterThan(audit.doors.middle.centerZM);
  expect(audit.doors.front.centerZM - audit.doors.middle.centerZM).toBeGreaterThan(2);
  near(audit.windows.bottomM, ACCEPTANCE.windowBottomM, 0.02, 'window sill');
  near(audit.windows.bandToHeightRatio, ACCEPTANCE.windowBandToHeightRatio, 0.05, 'window band/height');
  near(audit.windows.pillarWidthM, ACCEPTANCE.windowPillarM, 0.05, 'window pillar');
  expect(audit.windows.pillarCount).toBeGreaterThan(0);
  near(audit.windshield.rakeDeg, ACCEPTANCE.windshieldRakeDeg, 0.05, 'windshield rake');
  expect(audit.fascia.frontCornerRadiusM).toBeCloseTo(ACCEPTANCE.frontCornerRadiusM, 2);
  expect(audit.fascia.rearCornerRadiusM).toBeCloseTo(ACCEPTANCE.rearCornerRadiusM, 2);

  const evidence: Record<string, unknown> = {};
  const closed: Partial<Record<OrthographicView, Capture>> = {};
  for (const view of ['top', 'front', 'side'] as const) {
    const shot = await capture(page, view);
    closed[view] = shot;
    expect(shot.shot.view).toBe(view);
    expect(shot.shot.doorsOpen).toBe(false);
    expect(shot.shot.gridStepM).toBe(1);
    expect(shot.shot.pixelsPerMetre).toBeGreaterThan(20);
    expect(shot.shot.scaleBarMeters).toBeGreaterThanOrEqual(1);
    expect(shot.shot.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    const size = pngSize(shot.shot.dataUrl);
    expect(size.width).toBeGreaterThanOrEqual(640);
    expect(size.height).toBeGreaterThanOrEqual(360);
    // The returned frame must match the pixels it produced: px/m = image width / view width.
    // Both fields are rounded to 2 decimals, so allow 0.5 px/m of rounding slack.
    expect(Math.abs(shot.shot.pixelsPerMetre - size.width / shot.shot.widthMeters)).toBeLessThan(0.5);
    expect(Math.abs(shot.shot.heightMeters - size.height / shot.shot.pixelsPerMetre)).toBeLessThan(0.05);
    // Same 1 m grid and gold dimension lines as 0.3.6, plus the side frame's annotations.
    expect(shot.pixels.gold).toBeGreaterThan(200);
    // The vehicle really rendered: its screen-space envelope is not empty background.
    expect(shot.pixels.bodyFraction, `${view} body coverage`).toBeGreaterThan(0.5);
    if (view === 'top') {
      expect(shot.shot.widthMeters).toBeCloseTo(11.6, 2);
      expect(shot.shot.scaleBarMeters).toBe(5);
    } else if (view === 'front') {
      expect(shot.shot.heightMeters).toBeCloseTo(3.8, 2);
      expect(shot.shot.scaleBarMeters).toBe(1);
    } else {
      // Side view: 11.6 m wide by default, 1 m scale bar, body spans the whole length.
      expect(shot.shot.widthMeters).toBeCloseTo(11.6, 2);
      expect(shot.shot.scaleBarMeters).toBe(1);
      // The side silhouette runs the full 10.49 m body: no empty gap along it.
      expect(shot.pixels.bodyFraction, 'side body coverage').toBeGreaterThan(0.6);
    }
    near(shot.shot.audit.dimensions.lengthM, audit.dimensions.lengthM, 0.001, `${view} snapshot length`);
    near(shot.shot.audit.dimensions.heightM, audit.dimensions.heightM, 0.001, `${view} snapshot height`);
    const bytes = pngBytes(shot.shot.dataUrl);
    const file = join(evidenceDir, `bus-k8-${view}-view.png`);
    writeFileSync(file, bytes);
    evidence[view] = {
      ...shot.shot, dataUrl: undefined, file, png: size, pixels: shot.pixels,
      bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    };
    console.log(`[model-views] ${view}: ${size.width}x${size.height}px ${shot.shot.pixelsPerMetre}px/m grid=${shot.shot.gridStepM}m bar=${shot.shot.scaleBarMeters}m body=${(shot.pixels.bodyFraction * 100).toFixed(1)}% livery=${shot.pixels.livery} gold=${shot.pixels.gold} -> ${file}`);
  }

  // 0.3.7: the same side frame with both double inward-swing doors at 72°.
  const open = await capture(page, 'side', { doorsOpen: true });
  expect(open.shot.view).toBe('side');
  expect(open.shot.doorsOpen).toBe(true);
  expect(open.shot.gridStepM).toBe(1);
  const closedSide = closed.side!;
  expect(open.shot.audit.dimensions).toEqual(closedSide.shot.audit.dimensions);
  expect(open.shot.audit.doors).toEqual(closedSide.shot.audit.doors);
  expect(open.pixels.bodyFraction).toBeGreaterThan(0.6);
  expect(open.pixels.gold).toBeGreaterThan(200);
  const openBytes = pngBytes(open.shot.dataUrl);
  const openFile = join(evidenceDir, 'bus-k8-side-open.png');
  writeFileSync(openFile, openBytes);
  evidence.sideOpen = {
    ...open.shot, dataUrl: undefined, file: openFile, png: pngSize(open.shot.dataUrl), pixels: open.pixels,
    bytes: openBytes.length, sha256: createHash('sha256').update(openBytes).digest('hex'),
  };
  console.log(`[model-views] side-open: body=${(open.pixels.bodyFraction * 100).toFixed(1)}% livery=${open.pixels.livery} gold=${open.pixels.gold} -> ${openFile}`);

  // Only the door leaves may change between the two side frames.
  const doorDiff = await diffFrames(page, closedSide.shot.dataUrl, open.shot.dataUrl);
  expect(doorDiff.total).toBeGreaterThan(0);
  expect(doorDiff.changed).toBeGreaterThan(2000);
  expect(doorDiff.changed).toBeLessThan(doorDiff.total * 0.25);

  // The closed frame must be repeatable pixel-for-pixel, or the diff above proves nothing.
  const closedAgain = await capture(page, 'side');
  const reproducibility = await diffFrames(page, closedSide.shot.dataUrl, closedAgain.shot.dataUrl, true);
  expect(reproducibility.changed, 'the closed side frame must be byte-stable between calls').toBe(0);
  console.log(`[model-views] door-open diff: ${doorDiff.changed}/${doorDiff.total} px changed`);

  // 0.4.2 B3: the right-hand door side and the far side must both render, and they
  // cannot be the same picture: the doors only exist on the right of the bus.
  const far = await capture(page, 'side', { face: 'far' });
  expect(far.shot.view).toBe('side');
  expect(far.shot.gridStepM).toBe(1);
  expect(far.shot.widthMeters).toBeCloseTo(11.6, 2);
  expect(far.pixels.bodyFraction, 'far side body coverage').toBeGreaterThan(0.5);
  const farBytes = pngBytes(far.shot.dataUrl);
  const farFile = join(evidenceDir, 'bus-k8-side-far.png');
  writeFileSync(farFile, farBytes);
  evidence.sideFar = {
    ...far.shot, dataUrl: undefined, file: farFile, png: pngSize(far.shot.dataUrl), pixels: far.pixels,
    bytes: farBytes.length, sha256: createHash('sha256').update(farBytes).digest('hex'),
  };
  const sideVsFar = await diffFrames(page, closedSide.shot.dataUrl, far.shot.dataUrl);
  expect(sideVsFar.changed, 'door side and far side must not be the same frame').toBeGreaterThan(sideVsFar.total * 0.02);
  console.log(`[model-views] far side: body=${(far.pixels.bodyFraction * 100).toFixed(1)}% diff=${sideVsFar.changed}/${sideVsFar.total} -> ${farFile}`);

  writeFileSync(join(evidenceDir, 'model-audit-042.json'), JSON.stringify({
    capturedAt: new Date().toISOString(),
    url: 'http://localhost/#/bus-sim',
    release: { id: release.id, version: release.version, revision: release.revision },
    audit, views: evidence,
    doorOpenPixelDiff: doorDiff, closedFrameReproducibility: reproducibility,
  }, null, 2));
  await page.screenshot({ path: join(evidenceDir, 'bus-k8-shell.png') });
  expect(errors).toEqual([]);
  console.log('[model-audit] ' + JSON.stringify(audit));
});

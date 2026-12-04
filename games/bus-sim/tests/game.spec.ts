import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtCatalog } from '../../../tests/support/releases';

test('Carrick Bus Sim release loads frozen packs and usable native controls', async ({ page }) => {
  test.setTimeout(90_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const errors: string[] = [], wrongPaths: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/bus') || path.includes('restapi.amap') || path.includes('geofabrik')) wrongPaths.push(request.url());
    if (path.includes('/packs/') && !path.startsWith(release.assetBase)) wrongPaths.push(request.url());
  });
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  await expect(page.locator('[data-bus="next"]')).toContainText('五园小学');
  // 0.4.22: 当前线路只出现一次（高亮按钮），不再 badge + 按钮各一个。
  expect(await page.locator('.plate-route').evaluate(el => (el.textContent?.match(/M288/g) ?? []).length)).toBe(1);
  await page.locator('[data-bus="toggle"]').click();
  await page.waitForFunction(() => document.querySelector('[data-bus="speed"]')?.textContent !== '0');
  await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { step(seconds: number): unknown } }).__CARRICK_BUS_SIM_AUDIT__.step(2));
  await page.locator('[data-bus="toggle"]').click();
  // 0.4.19: pausing mid-trip reads 继续 (0.4.18 read 开始 while the stale speed stayed
  // on screen, which players read as a dead brake).
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('继续');
  await expect(page.locator('[data-bus="dock"]')).toContainText('已暂停');
  for (const view of ['street', 'overview', 'follow']) {
    await page.locator(`[data-bus-view="${view}"]`).click();
    await expect(page.locator(`[data-bus-view="${view}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('[data-bus="reset"]').click();
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站');
  await expect(page.locator('[data-bus="speed"]')).toHaveText('0');
  await page.locator('#gameCanvas').focus();
  for (const [key, view] of [['2', 'street'], ['3', 'overview'], ['1', 'follow']] as const) {
    await page.keyboard.press(key);
    await expect(page.locator(`[data-bus-view="${view}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.press('Space');
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('暂停');
  await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: { step(seconds: number): unknown } }).__CARRICK_BUS_SIM_AUDIT__.step(2));
  await page.keyboard.press('Space');
  // 0.4.19: pausing mid-trip reads 继续 (0.4.18 read 开始 while the stale speed stayed
  // on screen, which players read as a dead brake).
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('继续');
  await expect(page.locator('[data-bus="dock"]')).toContainText('已暂停');
  expect(errors).toEqual([]); expect(wrongPaths).toEqual([]);
});

type BusGuidanceAudit = {
  __CARRICK_BUS_SIM_AUDIT__?: {
    guidanceAudit: () => {
      points: number
      segments: number
      joins: number
      lengthMeters: number
      triangles: number
      ribbon: { visible: boolean; drawRange: { count: number } } | null
      berth: { lengthM: number; widthM: number; strokeM: number } | null
    }
    setDistance: (distance: number) => unknown
    guidanceCoverageAudit: (options: { spacing?: number }) => Promise<{
      checked: number
      total: number
      failures: unknown[]
      runs: unknown[]
      sampleCount: number
    }>
  }
}

test('Carrick Bus Sim draws one continuous guide line for the whole route', async ({ page }) => {
  test.setTimeout(300_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  // 0.3.3 rebuilt a 78 m dashed window every frame. The shipped line is one static strip
  // spanning the whole route, and jumping the bus must not rebuild or shrink it.
  const guidance = await page.evaluate(() => (window as unknown as BusGuidanceAudit).__CARRICK_BUS_SIM_AUDIT__!.guidanceAudit());
  const before = guidance.ribbon!.drawRange.count;
  await page.evaluate(() => (window as unknown as BusGuidanceAudit).__CARRICK_BUS_SIM_AUDIT__!.setDistance(12_000));
  const after = await page.evaluate(() => (window as unknown as BusGuidanceAudit).__CARRICK_BUS_SIM_AUDIT__!.guidanceAudit().ribbon!.drawRange.count);
  await page.evaluate(() => (window as unknown as BusGuidanceAudit).__CARRICK_BUS_SIM_AUDIT__!.setDistance(0));
  expect(guidance.points).toBeGreaterThan(500);
  expect(guidance.segments).toBe(guidance.points - 1);
  expect(guidance.joins).toBeGreaterThan(0);
  expect(guidance.lengthMeters).toBeGreaterThan(15_000);
  expect(guidance.ribbon?.visible).toBe(true);
  // 0.4.22: 停靠位是 11.5 × 3.0 m 车形框，不是 5.7 m 圆环。
  expect(guidance.berth).toEqual({ lengthM: 11.5, widthM: 3.0, strokeM: 0.15 });
  expect(before).toBe(guidance.triangles * 3);
  expect(after).toBe(before);
  // Real depth-tested render, every 10 m of the snapped route: the lane centre must show
  // the guide identity colour, not the carriageway, the ground or the sky.
  const coverage = await page.evaluate(() => (window as unknown as BusGuidanceAudit).__CARRICK_BUS_SIM_AUDIT__!.guidanceCoverageAudit({ spacing: 10 }));
  expect(coverage.checked).toBeGreaterThanOrEqual(Math.floor(coverage.total / 10));
  expect(coverage.sampleCount).toBe(coverage.checked);
  expect(coverage.failures).toEqual([]);
  expect(coverage.runs).toEqual([]);
});

test('Carrick Bus Sim keeps a drawn carriageway along the whole route', async ({ page }) => {
  test.setTimeout(120_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  const surfaces = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { surfaceAudit: () => unknown } }).__CARRICK_BUS_SIM_AUDIT__?.surfaceAudit());
  expect(surfaces).toBeTruthy();
  const audit = surfaces as { groundBackground: boolean; ground: { depthTest: boolean; depthWrite: boolean } };
  // Structural guarantee: the ground is a depth-inert background layer, not a 38 km plane
  // competing with the carriageway 10 cm above it.
  expect(audit.groundBackground).toBe(true);
  expect(audit.ground.depthTest).toBe(false);
  expect(audit.ground.depthWrite).toBe(false);
  // Every 50 m on the real follow camera: carriageway mesh exists and the depth-tested
  // render shows road/paint, never ground/background. 0.3.0 failed 263 of 317 samples.
  const coverage = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { roadCoverageAudit: (o: unknown) => Promise<unknown> } }).__CARRICK_BUS_SIM_AUDIT__!.roadCoverageAudit({ spacing: 50 }));
  const result = coverage as { checked: number; total: number; failures: unknown[]; runs: unknown[]; occluded: unknown[] };
  expect(result.checked).toBeGreaterThanOrEqual(Math.floor(result.total / 50));
  expect(result.failures).toEqual([]);
  expect(result.runs).toEqual([]);
});

type LineAudit = {
  __CARRICK_BUS_SIM_AUDIT__?: {
    lineId: () => string
    guidanceCoverageAudit: (options: { spacing?: number }) => Promise<{ checked: number; total: number; sampleCount: number; failures: unknown[]; runs: unknown[] }>
    roadCoverageAudit: (options: { spacing?: number }) => Promise<{ checked: number; total: number; failures: unknown[]; runs: unknown[]; occluded: unknown[] }>
    surfaceAudit: () => { groundBackground: boolean; ground: { depthTest: boolean; depthWrite: boolean } }
  }
}

// Every selectable line+direction. M288 outbound is covered by the two dedicated tests
// above; the loop below covers its reverse and all four Longgang combinations.
const COMBOS = [
  { id: 'm288-inbound', line: 'm288', dir: 'inbound', label: 'M288 回程', firstStop: '文澜有轨电车站', lastStop: '坂田旭景佳园总站' },
  { id: 'm198', line: 'm198', dir: 'outbound', label: 'M198 去程', firstStop: '平湖任屋村总站', lastStop: '上海宾馆西2' },
  { id: 'm198-inbound', line: 'm198', dir: 'inbound', label: 'M198 回程', firstStop: '皇庭广场公交首末站', lastStop: '山厦路口' },
  { id: 'm584', line: 'm584', dir: 'outbound', label: 'M584 去程', firstStop: '观景路中', lastStop: '科学馆地铁公交接驳站' },
  { id: 'm584-inbound', line: 'm584', dir: 'inbound', label: 'M584 回程', firstStop: '科学馆地铁站', lastStop: '观景路中' },
] as const;

for (const line of COMBOS) {
  test(`Carrick Bus Sim ${line.label} keeps its own frozen line, guide and carriageway`, async ({ page }) => {
    test.setTimeout(600_000);
    const release = builtCatalog().games.find(game => game.id === 'bus-sim');
    if (!release) throw new Error('bus-sim is not in the built catalog');
    const errors: string[] = [], wrongPaths: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.includes('restapi.amap') || path.includes('geofabrik')) wrongPaths.push(request.url());
      if (path.includes('/packs/') && !path.startsWith(release.assetBase)) wrongPaths.push(request.url());
    });
    await page.goto(`/?line=${line.id}#/bus-sim`);
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
    await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });
    await expect(page.locator('[data-bus="current"]')).toContainText(line.firstStop, { timeout: 60_000 });
    await expect(page.locator('[data-bus="next"]')).not.toHaveText(line.firstStop);
    await expect(page.locator(`[data-bus-line="${line.line}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`[data-bus-dir="${line.dir}"]`)).toHaveAttribute('aria-pressed', 'true');
    await page.waitForFunction(() => Boolean((window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: unknown }).__CARRICK_BUS_SIM_AUDIT__), { timeout: 60_000 });
    const lineId = await page.evaluate(() => (window as unknown as LineAudit).__CARRICK_BUS_SIM_AUDIT__!.lineId());
    expect(lineId).toBe(line.id);
    const surfaces = await page.evaluate(() => (window as unknown as LineAudit).__CARRICK_BUS_SIM_AUDIT__!.surfaceAudit());
    expect(surfaces.groundBackground).toBe(true);
    expect(surfaces.ground.depthTest).toBe(false);
    expect(surfaces.ground.depthWrite).toBe(false);
    // Same two machine gates as M288: guide line visible at every 10 m, carriageway at
    // every 50 m, both read back from the identity render of the real built shell.
    const guidance = await page.evaluate(() => (window as unknown as LineAudit).__CARRICK_BUS_SIM_AUDIT__!.guidanceCoverageAudit({ spacing: 10 }));
    expect(guidance.checked).toBeGreaterThanOrEqual(Math.floor(guidance.total / 10));
    expect(guidance.sampleCount).toBe(guidance.checked);
    expect(guidance.failures).toEqual([]);
    expect(guidance.runs).toEqual([]);
    const road = await page.evaluate(() => (window as unknown as LineAudit).__CARRICK_BUS_SIM_AUDIT__!.roadCoverageAudit({ spacing: 50 }));
    expect(road.checked).toBeGreaterThanOrEqual(Math.floor(road.total / 50));
    expect(road.failures).toEqual([]);
    expect(road.runs).toEqual([]);
    expect(errors).toEqual([]);
    expect(wrongPaths).toEqual([]);
    console.log(`[${line.id}] ` + JSON.stringify({ checked: guidance.checked, total: guidance.total, roadChecked: road.checked, roadTotal: road.total }));
  });
}

test('Carrick Bus Sim switches lines in place without leaving the running game', async ({ page }) => {
  test.setTimeout(180_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  // The 0.3.5 mask covers the HUD until the new line's first carriageway frame; wait it out
  // before clicking the next line, exactly like a player would.
  const maskHidden = () => expect(page.locator('[data-bus="loading-mask"]')).toHaveClass(/is-hidden/, { timeout: 90_000 });
  const activeCombo = () => page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__?: { lineId: () => string } }).__CARRICK_BUS_SIM_AUDIT__!.lineId());
  await page.locator('[data-bus-line="m198"]').click();
  await expect(page.locator('[data-bus-line="m198"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
  await expect(page.locator('[data-bus-dir="outbound"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-bus="current"]')).toContainText('平湖任屋村总站', { timeout: 60_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await maskHidden();
  expect(await activeCombo()).toBe('m198');
  // Switching the direction keeps the line and reloads its own frozen reverse packs.
  await page.locator('[data-bus-dir="inbound"]').click();
  await expect(page.locator('[data-bus-dir="inbound"]')).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('皇庭广场公交首末站', { timeout: 60_000 });
  await maskHidden();
  expect(await activeCombo()).toBe('m198-inbound');
  // A line switch keeps the current direction and lands on that line's reverse packs.
  await page.locator('[data-bus-line="m584"]').click();
  await expect(page.locator('[data-bus-dir="inbound"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-bus="current"]')).toContainText('科学馆地铁站', { timeout: 60_000 });
  await maskHidden();
  expect(await activeCombo()).toBe('m584-inbound');
  await page.locator('[data-bus-line="m288"]').click();
  await expect(page.locator('[data-bus="current"]')).toContainText('文澜有轨电车站', { timeout: 60_000 });
  await maskHidden();
  await page.locator('[data-bus-dir="outbound"]').click();
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 60_000 });
  await maskHidden();
  expect(errors).toEqual([]);
});

type CameraAudit = {
  __CARRICK_BUS_SIM_AUDIT__?: {
    diagnostics: () => { camera?: { view: string; frameDeltaSeconds: number; distanceToBusMeters: number; position: [number, number, number] } }
    getState?: () => { distance: number; speedKmh: number }
  }
}

test('Carrick Bus Sim chase camera keeps up with the bus at shell frame rates', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });
  await page.locator('[data-bus="toggle"]').click();
  await expect(page.locator('[data-bus="toggle"]')).toHaveText('暂停');
  // 0.4.0's shell path passed dt=0 to the chase smoothing, so on this SwiftShader
  // renderer the camera sat ~95 m behind the bus after 60 s. 15 s of auto driving
  // is enough to fail that regression long before the bus reaches the first stop.
  await page.waitForTimeout(15_000);
  const camera = await page.evaluate(() => (window as unknown as CameraAudit).__CARRICK_BUS_SIM_AUDIT__?.diagnostics().camera ?? null);
  const state = await page.evaluate(() => (window as unknown as CameraAudit).__CARRICK_BUS_SIM_AUDIT__?.getState?.() ?? null);
  expect(state?.distance, `bus only moved ${state?.distance} m`).toBeGreaterThan(40);
  expect(camera, 'scene diagnostics must expose the chase camera').not.toBeNull();
  expect(camera!.view).toBe('follow');
  expect(camera!.frameDeltaSeconds, `frameDeltaSeconds=${camera!.frameDeltaSeconds}`).toBeGreaterThan(0);
  expect(camera!.distanceToBusMeters, `distanceToBusMeters=${camera!.distanceToBusMeters} position=${camera!.position.join(',')}`).toBeLessThanOrEqual(40);
});

type LightStateAudit = {
  left: boolean; right: boolean; brake: boolean; position: boolean; phaseOn: boolean;
  turnLeftInput: boolean; turnRightInput: boolean;
  intensity: { turn: number; turnOff: number; brake: number; brakeOff: number; position: number };
}
type LampAudit = {
  __CARRICK_BUS_SIM_AUDIT__?: {
    lights: () => LightStateAudit | null
    doorSide: () => { side: 'left' | 'right'; lateralMeters: number } | null
    setMode: (mode: 'auto' | 'manual') => unknown
    setManualInput: (input: { throttle?: boolean; brake?: boolean; left?: boolean; right?: boolean }) => unknown
    setRunning: (running: boolean) => unknown
    getState: () => { speedKmh: number; doors: { state: string } }
  }
}

test('K8 lamps follow the driving state and the doors stay on the right side', async ({ page }) => {
  test.setTimeout(180_000);
  const release = builtCatalog().games.find(game => game.id === 'bus-sim');
  if (!release) throw new Error('bus-sim is not in the built catalog');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="current"]')).toContainText('坂田旭景佳园总站', { timeout: 45_000 });

  const read = () => page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.lights() ?? null);
  // 宿主负载高时 page.evaluate 单次可能 >100 ms，固定 2 s 只能采到 7 个点；
  // 改成「够 12 个点才停，最长再等 8 s」，采样数断言不变（软件渲染下防 flake）。
  const sample = async (milliseconds: number, minimum = 12) => {
    const samples: LightStateAudit[] = [];
    const started = Date.now();
    while (Date.now() - started < milliseconds || samples.length < minimum) {
      if (Date.now() - started > milliseconds + 8_000) break;
      const state = await read();
      if (state) samples.push(state);
      await page.waitForTimeout(50);
    }
    return samples;
  };

  // Stationary, no input: both indicators dark for 2 s (the 0.4.1 lamps were always on).
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setRunning(true));
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setMode('manual'));
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ throttle: false, brake: false, left: false, right: false }));
  const idle = await sample(2_000);
  expect(idle.length).toBeGreaterThan(10);
  expect(idle.every(state => !state.left && !state.right), 'stationary indicators must be dark').toBe(true);
  expect(idle.every(state => state.position), 'position lamps must be always on').toBe(true);
  expect(idle.every(state => !state.brake), 'brake lamp must be dark with no brake input').toBe(true);

  // Left indicator: only the left side blinks, and the 1.5 Hz cycle is visible.
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ left: true }));
  const leftSamples = await sample(1_800);
  expect(leftSamples.some(state => state.left), 'left indicator never lit').toBe(true);
  expect(leftSamples.some(state => !state.left), 'left indicator never dark (no blink)').toBe(true);
  expect(leftSamples.every(state => !state.right), 'right indicator must stay dark while turning left').toBe(true);
  const leftCycle = leftSamples.filter(state => state.left).length / leftSamples.length;
  expect(leftCycle, `left duty=${leftCycle.toFixed(2)}`).toBeGreaterThan(0.25);
  expect(leftCycle, `left duty=${leftCycle.toFixed(2)}`).toBeLessThan(0.75);
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ left: false }));

  // Right indicator: mirror behaviour.
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ right: true }));
  const rightSamples = await sample(1_800);
  expect(rightSamples.some(state => state.right)).toBe(true);
  expect(rightSamples.some(state => !state.right)).toBe(true);
  expect(rightSamples.every(state => !state.left)).toBe(true);
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ right: false }));

  // Brake lamp: on while the pedal is applied, off when released; brighter than position.
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ brake: true }));
  await page.waitForTimeout(400);
  const braking = await read();
  expect(braking?.brake, 'brake lamp must light while braking').toBe(true);
  expect(braking!.intensity.brake).toBeGreaterThan(braking!.intensity.position);
  await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.setManualInput({ brake: false }));
  // The pedal releases at its physical rate, so give it a real (bounded) window.
  await page.waitForFunction(() => {
    const state = (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.lights();
    return state?.brake === false;
  }, undefined, { timeout: 3_000 });
  const released = await read();
  expect(released?.brake, 'brake lamp must go dark when released').toBe(false);

  // 0.4.2 B3: the doors are on the right of the bus on all three lines.
  const doorSides: Array<{ line: string; side: 'left' | 'right'; lateralMeters: number }> = [];
  for (const [line, firstStop] of [['m288', '坂田旭景佳园总站'], ['m198', '平湖任屋村总站'], ['m584', '观景路中']] as const) {
    if (line !== 'm288') {
      await page.locator(`[data-bus-line="${line}"]`).click();
      await expect(page.locator('[data-bus="current"]')).toContainText(firstStop, { timeout: 60_000 });
      await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
    }
    const side = await page.evaluate(() => (window as unknown as LampAudit).__CARRICK_BUS_SIM_AUDIT__?.doorSide() ?? null);
    expect(side, `${line} door side missing`).not.toBeNull();
    expect(side!.side, `${line} doors must be on the right`).toBe('right');
    expect(side!.lateralMeters, `${line} door lateral`).toBeGreaterThan(1.0);
    expect(side!.lateralMeters, `${line} door lateral`).toBeLessThan(1.25);
    doorSides.push({ line, side: side!.side, lateralMeters: side!.lateralMeters });
  }

  const evidenceDir = process.env.BUS_EVIDENCE_DIR;
  if (evidenceDir) {
    mkdirSync(evidenceDir, { recursive: true });
    writeFileSync(join(evidenceDir, 'lights-stages.json'), JSON.stringify({
      capturedAt: new Date().toISOString(),
      idle: { samples: idle.length, allDark: idle.every(state => !state.left && !state.right), positionOn: idle.every(state => state.position), brakeOff: idle.every(state => !state.brake) },
      left: { samples: leftSamples.length, on: leftSamples.filter(state => state.left).length, off: leftSamples.filter(state => !state.left).length, rightNeverLit: leftSamples.every(state => !state.right) },
      right: { samples: rightSamples.length, on: rightSamples.filter(state => state.right).length, off: rightSamples.filter(state => !state.right).length, leftNeverLit: rightSamples.every(state => !state.left) },
      brake: { whileBraking: braking?.brake, afterRelease: released?.brake, brakeIntensity: braking?.intensity.brake, positionIntensity: braking?.intensity.position },
      doorSides,
    }, null, 2));
    await page.screenshot({ path: join(evidenceDir, 'production-042-lights.png') });
  }
  expect(errors).toEqual([]);
});

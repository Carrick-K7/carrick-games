import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decodePng, luminance } from './lib/png.mjs';
import { captureEvidence, waitForBusAudit } from './bus-browser';

/**
 * 0.8.4 Bus-feel machine gate. Runs the real `?bench=1` page, reads the same JSON a
 * reviewer would copy, then measures the tail-lamp pixels from 1280 screenshots (the
 * four evidence images land in `test-results/feel-084/`).
 */

interface AuditApi {
  setRunning(running: boolean): unknown;
  setMode(mode: 'auto' | 'manual'): unknown;
  setManualInput(input: Partial<{ throttle: boolean; brake: boolean }>): unknown;
  setDistance(distance: number): unknown;
  setOrbit(yaw: number, pitch: number, zoom: number): unknown;
  step(seconds: number): unknown;
  feelLive(): {
    speedKmh: number; pitchDeg: number; rollDeg: number; heaveM: number;
    tailLamp: { position: boolean; brake: boolean; mode: 'day' | 'brake' };
  } | null;
  tailLampAudit(): {
    brake: boolean; position: boolean;
    left: { x: number; y: number; width: number; height: number };
    right: { x: number; y: number; width: number; height: number };
  } | null;
}

interface LampCrop { mean: number }

function meanLuminance(path: string): number {
  const image = decodePng(path);
  const plane = luminance(image);
  let sum = 0;
  for (const value of plane) sum += value;
  return sum / plane.length;
}

async function captureLamps(page: import('@playwright/test').Page, dir: string, name: string) {
  const audit = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.tailLampAudit());
  expect(audit, 'tail lamp audit must be available in localhost QA').not.toBeNull();
  const crops: Record<'left' | 'right', LampCrop> = { left: { mean: 0 }, right: { mean: 0 } };
  for (const side of ['left', 'right'] as const) {
    const rect = audit![side];
    const path = resolve(dir, `${name}-${side}.png`);
    const buffer = await page.screenshot({ clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } });
    writeFileSync(path, buffer);
    crops[side].mean = meanLuminance(path);
  }
  return { audit, crops };
}

test('0.8.4 feel gates and 1280 evidence', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?bench=1#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 60_000 });
  await waitForBusAudit(page, 60_000);
  // The start button exists only after the route registry paints; clicking too early
  // leaves the start overlay up and every later screenshot would show the menu.
  await expect(page.locator('[data-bus="line-start"]')).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 60_000 });

  const outputDir = resolve('test-results', 'feel-084');
  mkdirSync(outputDir, { recursive: true });

  // The panel samples 6 s before collecting; wait for the merged `feel` object, not just
  // the first pre block (that one has no feel evidence yet).
  await page.waitForFunction(() => {
    const pre = document.querySelector('[data-bus="bench-panel"] pre');
    if (!pre?.textContent) return false;
    try { return Boolean((JSON.parse(pre.textContent) as { feel?: unknown }).feel); } catch { return false; }
  }, undefined, { timeout: 180_000 });
  const report = JSON.parse(await page.evaluate(() => document.querySelector('[data-bus="bench-panel"] pre')!.textContent ?? '{}'));

  expect(report.kind).toBe('carrick-bus-sim-bench');
  expect(report.feel.kind).toBe('carrick-bus-sim-feel');
  // Item 1: two distinct launch segments and a front/rear slope ratio >= 1.4.
  expect(report.feel.accel.t40Seconds).toBeGreaterThanOrEqual(8);
  expect(report.feel.accel.t40Seconds).toBeLessThanOrEqual(10);
  expect(report.feel.accel.segment40to60Seconds).toBeGreaterThanOrEqual(6);
  expect(report.feel.accel.segment40to60Seconds).toBeLessThanOrEqual(8);
  expect(report.feel.accel.averageSlopeRatio).toBeGreaterThanOrEqual(1.4);
  expect(report.feel.accel.curve.length).toBeGreaterThan(40);
  // Item 2: hard-stop pitch and the 0.4 s settle.
  expect(report.feel.brake.hardPeakDeg).toBeGreaterThanOrEqual(1.0);
  expect(report.feel.brake.hardPeakDeg).toBeLessThanOrEqual(2.0);
  expect(report.feel.brake.pitchAt04sDeg).toBeLessThanOrEqual(0.05);
  expect(report.feel.brake.coastPeakDeg).toBeLessThan(0.5);
  // Item 3: criterion roll, no >5° frame jump, bounded heave.
  expect(Math.abs(report.feel.roll.targetRollDeg)).toBeLessThanOrEqual(2.0);
  expect(report.feel.roll.measuredRollDeg).toBeLessThanOrEqual(2.0);
  expect(report.feel.roll.maxFrameDeltaDeg).toBeLessThan(5);
  expect(report.feel.heave.maxAbsM).toBeLessThanOrEqual(0.03);
  // Item 4: the copyable JSON always carries a tailLamp state.
  expect(report.feelLive.tailLamp.position).toBe(true);
  expect(report.feelLive.tailLamp.mode).toBe('day');
  expect(report.feelLive.tailLamp.brake).toBe(false);
  expect(report.feel.tailLamp.brightness.brakeGain).toBeGreaterThanOrEqual(0.3);
  expect(await page.evaluate(() => document.querySelector('[data-bench="chart"] polyline')?.getAttribute('points')?.split(' ').length ?? 0)).toBeGreaterThan(40);
  if (captureEvidence) await page.screenshot({ path: resolve(outputDir, '01-accel-curve-1280.png') });

  // Pitch evidence: pause a full-service stop just past the 0.35 s pedal ramp.
  await page.evaluate(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    audit.setRunning(false); audit.setDistance(0); audit.setMode('manual');
    audit.setRunning(true); audit.setManualInput({ throttle: true, brake: false }); audit.step(10); audit.setRunning(false);
    audit.setRunning(true); audit.setManualInput({ throttle: false, brake: true }); audit.step(0.35); audit.setRunning(false);
  });
  await page.waitForTimeout(500);
  const braking = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.feelLive());
  expect(braking!.pitchDeg).toBeLessThan(-1.0);
  // Keep the live readout in the frame but move it to the left edge so it does not
  // cover the bus; the chart/JSON are only needed in 01-accel-curve.
  await page.evaluate(() => {
    const panel = document.querySelector('[data-bus="bench-panel"]');
    if (!(panel instanceof HTMLElement)) return;
    panel.style.left = '12px'; panel.style.right = 'auto'; panel.style.width = '520px';
    for (const selector of ['pre', '.bench-feel', '.bench-panel-actions']) panel.querySelectorAll(selector).forEach(element => { if (element instanceof HTMLElement) element.style.display = 'none'; });
  });
  if (captureEvidence) {
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(outputDir, '02-brake-pitch-1280.png') });
  }

  // Roll evidence: a real bend 7.4 s after departure (about 2° at 37 km/h).
  await page.evaluate(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    audit.setRunning(false); audit.setDistance(0); audit.setMode('auto');
    audit.setRunning(true); audit.step(7.4); audit.setRunning(false);
  });
  await page.waitForTimeout(400);
  const rolling = await page.evaluate(() => (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__.feelLive());
  expect(Math.abs(rolling!.rollDeg)).toBeGreaterThan(1.0);
  if (captureEvidence) await page.screenshot({ path: resolve(outputDir, '03-roll-1280.png') });

  // Tail-lamp evidence: close rear view, day state then brake state.
  await page.evaluate(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    audit.setRunning(false); audit.setDistance(0); audit.setMode('manual');
    audit.setRunning(true); audit.setManualInput({ throttle: true, brake: false }); audit.step(9); audit.setRunning(false);
    audit.setOrbit(-0.126, -0.3, 0.5);
  });
  await page.waitForTimeout(800);
  const day = await captureLamps(page, outputDir, '04-tail-day');
  if (captureEvidence) await page.screenshot({ path: resolve(outputDir, '04-tail-day-1280.png') });
  await page.evaluate(() => {
    const audit = (window as unknown as { __CARRICK_BUS_SIM_AUDIT__: AuditApi }).__CARRICK_BUS_SIM_AUDIT__;
    audit.setRunning(true); audit.setManualInput({ throttle: false, brake: true }); audit.step(0.4); audit.setRunning(false);
  });
  await page.waitForTimeout(300);
  const brake = await captureLamps(page, outputDir, '05-tail-brake');
  if (captureEvidence) await page.screenshot({ path: resolve(outputDir, '05-tail-brake-1280.png') });
  expect(day.audit!.brake).toBe(false);
  expect(brake.audit!.brake).toBe(true);
  for (const side of ['left', 'right'] as const) {
    const gain = (brake.crops[side].mean - day.crops[side].mean) / day.crops[side].mean;
    expect(gain, `${side} tail-lamp pixel luminance gain`).toBeGreaterThanOrEqual(0.3);
  }
});

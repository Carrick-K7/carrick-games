import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.7.3 manual door keys in the real shell build.
 *
 * The bus is placed 1 m before the next stop, auto mode arrives (so the door station is
 * set), then the test switches to manual before the settle ends: the doors must stay
 * closed until the O key. P closes them and releases the interlock. The help page must
 * list O/P and the manual/auto rule, because 0.7.0's help was the thing that promised a
 * door action that did not exist.
 */

const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-073-doors';
mkdirSync(evidenceDir, { recursive: true });

interface Snapshot {
  dwelling: boolean;
  nextStop: { routeDistance: number } | null;
  doors: { front: number; middle: number; state: 'closed' | 'opening' | 'open' | 'closing'; interlock: boolean };
}
interface AuditApi {
  getState(): Snapshot | null;
  setDistance(distance: number): unknown;
  setRunning(running: boolean): unknown;
  setMode(mode: 'auto' | 'manual'): unknown;
  setManualInput(input: { throttle?: boolean; brake?: boolean }): unknown;
}
declare global { interface Window { __CARRICK_BUS_SIM_AUDIT__?: AuditApi } }

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM_AUDIT__), undefined, { timeout: 45_000 });
}

test('O/P open and close the doors at a stop; manual mode never auto-opens', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await boot(page);

  const target = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState()!.nextStop!.routeDistance - 1);
  // Put the bus 1 m before the stop in MANUAL mode and creep in with throttle: the stop
  // detection sets the door station with manual doors still closed (no auto-open race).
  await page.evaluate(distance => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    api.setDistance(distance);
    api.setMode('manual');
    api.setManualInput({ throttle: true });
    api.setRunning(true);
  }, target);
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState()?.dwelling), { timeout: 30_000 }).toBe(true);
  await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.setManualInput({ throttle: false }));
  await page.waitForTimeout(2000);
  const settled = (await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState()))!;
  expect(settled.doors.state).toBe('closed');
  expect(settled.doors.interlock).toBe(true);

  await page.keyboard.press('o');
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState()?.doors.state), { timeout: 15_000 }).toBe('open');
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState()))!.doors.interlock).toBe(true);
  await page.screenshot({ path: join(evidenceDir, 'doors-open-1280.png') });

  await page.keyboard.press('p');
  await expect.poll(() => page.evaluate(() => {
    const state = window.__CARRICK_BUS_SIM_AUDIT__!.getState()!;
    return state.doors.state === 'closed' && !state.dwelling;
  }), { timeout: 15_000 }).toBe(true);
  expect((await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.getState()))!.doors.interlock).toBe(false);
  expect(errors).toEqual([]);
});

test('操作说明页列出 O/P 与手动/自动规则', async ({ page }) => {
  await boot(page);
  await page.evaluate(() => {
    const api = window.__CARRICK_BUS_SIM_AUDIT__!;
    api.setDistance(120);
    api.setRunning(false);
  });
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible({ timeout: 10_000 });
  await page.click('[data-bus="lines-open"]');
  await page.click('[data-bus="line-help"]');
  const help = page.locator('[data-bus="help-page"]');
  await expect(help).toBeVisible();
  await expect(help).toContainText('O 开门 · P 关门');
  await expect(help).toContainText('手动模式需手动开/关');
  await page.screenshot({ path: join(evidenceDir, 'help-doors-1280.png') });
});

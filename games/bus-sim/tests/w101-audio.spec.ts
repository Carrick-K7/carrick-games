import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * W101 B: zero-asset synthesized audio.
 * - no AudioContext before a user gesture (browser autoplay policy);
 * - after a gesture the nodes exist, mute drives master gain to exactly 0 while nodes stay;
 * - master/category levels persist; 0 pageerror.
 */
interface AudioAudit { created: boolean; state: string; nodes: number; masterGain: number; engineGain: number; muted: boolean }
declare global { interface Window { __CARRICK_BUS_SIM_AUDIO__?: () => AudioAudit } }

test('W101 B: synthesized audio unlocks on gesture, mute=0, settings persist', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 45_000 });

  // No autoplay: the audit hook exists but no AudioContext was created before a gesture.
  const before = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__?.() ?? null);
  expect(before, 'audio audit hook').not.toBeNull();
  expect(before!.created, 'no AudioContext before user gesture').toBe(false);

  // First gesture (opening settings) unlocks the context and builds the nodes.
  await page.locator('[data-bus="line-settings"]').click();
  await expect(page.locator('[data-bus="settings-page"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__!().created), { timeout: 10_000 }).toBe(true);
  const created = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__!());
  expect(created.nodes).toBeGreaterThan(0);

  // Mute: master gain exactly 0, nodes remain created.
  await page.locator('[data-sound="muted"]').check();
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__!().masterGain)).toBe(0);
  const muted = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__!());
  expect(muted.muted).toBe(true);
  expect(muted.nodes).toBeGreaterThan(0);

  // Unmute and set the master slider to 35%.
  await page.locator('[data-sound="muted"]').uncheck();
  await page.locator('[data-sound="master"]').evaluate((input: HTMLInputElement) => {
    input.value = '35'; input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__!().masterGain)).toBeGreaterThan(0.3);
  await expect(page.locator('[data-sound-output="master"]')).toHaveText('35%');

  const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? join(process.cwd(), 'test-results');
  mkdirSync(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, 'audio-settings-1280.png') });

  // Persistence: reload, open settings, the master stays at 35%.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#gameCanvas')?.getAttribute('data-game-running') === 'true', undefined, { timeout: 60_000 });
  await page.locator('[data-bus="line-settings"]').click();
  await expect(page.locator('[data-sound="master"]')).toHaveValue('35');
  await expect(page.locator('[data-sound-output="master"]')).toHaveText('35%');

  // Engine sound follows the drive once unlocked.
  await page.locator('[data-bus="settings-back"]').click();
  await page.locator('[data-bus="line-start"]').click();
  await page.waitForTimeout(1500);
  const driving = await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIO__!());
  expect(driving.created).toBe(true);
  expect(driving.engineGain).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 0.8.1 acceptance: the second batch of the immersive UI.
 * - pause menu has exactly four entries;
 * - settings has 画面/声音/操作/游戏, every control persists in localStorage;
 * - H hides the three HUD items but arrival/pause/interlock notifications stay visible;
 * - the quality choice survives a reload and still rebuilds the scene.
 */
const evidenceDir = process.env.BUS_EVIDENCE_DIR ?? 'test-results/bus-081-immersive';
mkdirSync(evidenceDir, { recursive: true });

async function boot(page: import('@playwright/test').Page) {
  await page.goto('/#/bus-sim');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'bus-sim', { timeout: 45_000 });
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 45_000 });
  await page.locator('[data-bus="line-start"]').click();
  await expect(page.locator('[data-bus="line-page"]')).toBeHidden({ timeout: 15_000 });
  await expect(page.locator('[data-im="hud"]')).toBeVisible();
}

test('0.8.1 settings persist and H keeps notifications while hiding the HUD', async ({ page }) => {
  test.setTimeout(180_000);
  await boot(page);
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  const pause = page.locator('[data-bus="pause-overlay"]');
  await expect(pause).toBeVisible();
  await expect(pause.locator('button')).toHaveCount(4);
  await page.locator('[data-bus="settings-open"]').click();
  await expect(page.locator('[data-bus="settings-page"]')).toBeVisible();
  await expect(page.locator('.settings-heading')).toHaveText(['画面', '声音', '操作', '游戏']);
  // 0.8.6: the sound section is live; assert the controls instead of the old "未上线" note.
  await expect(page.locator('.settings-note')).toContainText('首次点击或按键后才启用');
  await expect(page.locator('[data-sound="master"]')).toBeVisible();
  await expect(page.locator('[data-sound="muted"]')).toBeVisible();
  await page.locator('[data-pref="hud-next"]').uncheck();
  await page.locator('[data-pref="show-fps"]').check();
  await page.locator('[data-bus-quality-option="medium"]').click();
  await page.locator('[data-bus="settings-back"]').click();
  await expect(pause).toBeVisible();
  await page.locator('[data-bus="resume"]').click();
  await expect(page.locator('[data-im="hud"]')).toBeVisible();
  await expect(page.locator('[data-im="next"]')).toBeHidden();
  await expect(page.locator('[data-im="speed"]')).toBeVisible();
  await expect(page.locator('[data-im="fps"]')).toBeVisible();
  await expect(page.locator('[data-im="fps"]')).toContainText('fps');

  // H: all three HUD items go away; the toast lives outside `.im-hud` and stays.
  await page.keyboard.press('h');
  await expect(page.locator('[data-im="hud"]')).toBeHidden();
  await expect(page.locator('[data-im="next"]')).toBeHidden();
  await expect(page.locator('[data-bus="dock"]')).toBeVisible();
  await expect(page.locator('[data-bus="dock"]')).toContainText('HUD 已隐藏');
  await page.screenshot({ path: join(evidenceDir, 'hud-hidden-with-toast-1280.png') });

  // Pause is also a notification, not part of the HUD. The capsule pause works whether
  // the auto stop left the simulation running or dwelling, so it does not race Space.
  await page.mouse.move(640, 715);
  await page.waitForTimeout(250);
  await page.locator('[data-im-capsule="pause"]').click();
  await expect(pause).toBeVisible();
  await expect(page.locator('[data-bus="dock"]')).toContainText('已暂停');
  await expect(page.locator('[data-im="hud"]')).toBeHidden();
  await page.screenshot({ path: join(evidenceDir, 'hud-hidden-with-pause-1280.png') });
  await page.locator('[data-bus="resume"]').click();
  await expect(pause).toBeHidden();
  await page.keyboard.press('h');

  // Persistence: the one JSON object survives a reload; next stays off, FPS on, quality medium.
  await page.reload();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true', { timeout: 45_000 });
  await expect(page.locator('[data-bus="line-page"]')).toBeVisible({ timeout: 45_000 });
  await page.locator('[data-bus="line-settings"]').click();
  await expect(page.locator('[data-pref="hud-next"]')).not.toBeChecked();
  await expect(page.locator('[data-pref="show-fps"]')).toBeChecked();
  await expect(page.locator('[data-bus-quality-option="medium"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__CARRICK_BUS_SIM_AUDIT__!.diagnostics().quality)).toBe('medium');
  await page.screenshot({ path: join(evidenceDir, 'settings-1280.png') });
  await page.locator('[data-bus="settings-back"]').click();
});

test('pause → 退出 opens the shell game library', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-bus="pause-overlay"]')).toBeVisible();
  await page.locator('[data-bus="exit-game"]').click();
  await expect(page.locator('#gamePickerBtn')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#gameLibrary')).toBeVisible();
});

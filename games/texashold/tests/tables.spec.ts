import { test, expect, type Page } from '@playwright/test';

const info = (page: Page) => page.evaluate(() => (window as any).__GAME_VIEWPORT_DEBUG__.info());
const settings = (page: Page) => page.locator('[data-texashold-settings]');
const panel = (page: Page) => page.locator('[data-texashold-picker]');
const actions = (page: Page) => page.locator('[data-texashold-actions]');
const radio = (page: Page, field: string, value: string | number) =>
  panel(page).locator(`input[name="${field}"][value="${value}"]`);

test('a draft can be cancelled, and opening it does not consume a turn or confirm a bet', async ({ page }) => {
  await page.goto('/poker/');
  const initial = await infoAfterLoad(page);
  expect(initial.settings).toEqual({ seats: 4, hands: 10, stack: 200, difficulty: 'standard' });
  await actions(page).locator('[data-action=all-in]').click();
  await settings(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(actions(page)).toBeHidden();
  await radio(page, 'seats', 8).check();
  await page.keyboard.press('a');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  expect(await info(page)).toMatchObject({ settings: initial.settings, chips: initial.chips,
    currentPlayer: 0, pot: 30, completedHands: 0, allInConfirmation: false });
  await actions(page).locator('[data-action=call]').click();
  await page.locator('#overflowBtn').click();
  await page.locator('[data-action-id=table-settings]').click();
  await expect(panel(page)).toBeVisible();
  await expect(radio(page, 'seats', 4)).toBeChecked();
  const during = await info(page);
  await page.waitForTimeout(1250);
  expect(await info(page)).toEqual(during);
  await panel(page).locator('[data-cancel-table]').click();
  await expect(actions(page)).toBeVisible();
  await expect.poll(async () => (await info(page)).currentPlayer).not.toBe(during.currentPlayer);
});

async function infoAfterLoad(page: Page) {
  await expect(settings(page)).toBeVisible();
  await expect(actions(page).locator('[data-action=call]')).toBeEnabled();
  return info(page);
}

test('win odds are touch accessible, pause the table and leave bets and focus intact', async ({ browser, baseURL }, testInfo) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true,
    locale: 'zh-CN', colorScheme: 'dark' });
  try {
    const page = await context.newPage();
    await page.goto('/poker/');
    const initial = await infoAfterLoad(page);
    const odds = page.locator('[data-texashold-odds]');
    const dialog = page.locator('[data-texashold-analysis]');
    await expect(odds).toBeEnabled();
    expect((await odds.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const value = await odds.locator('b').innerText();
    await odds.tap();
    await expect(dialog).toBeVisible();
    await expect(actions(page)).toBeHidden();
    await expect(dialog.locator('header')).toContainText('3 位对手');
    await expect(dialog.locator('header')).toContainText('20,000');
    await page.keyboard.press('f');
    await page.keyboard.press('a');
    await page.setViewportSize({ width: 480, height: 320 });
    await expect(dialog).toBeVisible();
    const content = dialog.locator('.odds-content');
    expect(await content.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await content.locator('footer').scrollIntoViewIfNeeded();
    await expect(dialog.locator('button')).toBeInViewport();
    await dialog.locator('button').tap();
    await expect(odds.locator('b')).toHaveText(value);
    await expect(page.locator('#gameCanvas')).toBeFocused();
    expect(await info(page)).toMatchObject({ currentPlayer: 0, pot: 30, chips: initial.chips, allInConfirmation: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await actions(page).locator('[data-action=all-in]').tap();
    await expect(odds).toBeHidden();
    await actions(page).locator('[data-action=cancel]').tap();
    await actions(page).locator('[data-action=call]').tap();
    await odds.tap();
    await expect(dialog).toBeVisible();
    const held = await info(page);
    await page.screenshot({ path: testInfo.outputPath('win-odds.png') });
    await page.waitForTimeout(1250);
    expect(await info(page)).toEqual(held);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect.poll(async () => (await info(page)).currentPlayer).not.toBe(held.currentPlayer);
  } finally {
    await context.close();
  }
});

for (const [width, height, seats] of [[1440, 900, 10], [390, 844, 9], [320, 480, 2], [480, 320, 6]]) {
  test(`table setup at ${width}×${height} applies once and survives resize and reload`, async ({ browser, baseURL }, testInfo) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, hasTouch: true, locale: 'zh-CN', colorScheme: 'dark' });
    try {
      const page = await context.newPage();
      await page.goto('/poker/');
      await infoAfterLoad(page);
      await settings(page).tap();
      for (const [key, value] of Object.entries({ seats, hands: 50, stack: 5000, difficulty: 'expert' })) {
        const input = radio(page, key, value);
        await input.tap();
        await expect(input).toBeChecked();
        const rect = await input.boundingBox();
        expect(Math.min(rect!.height, rect!.width)).toBeGreaterThanOrEqual(44);
      }
      await expect(panel(page).locator('[data-strategy]')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath('configuration.png') });
      await panel(page).locator('[data-new-table]').tap();
      const initial = await infoAfterLoad(page);
      expect(initial.settings).toEqual({ seats, hands: 50, stack: 5000, difficulty: 'expert' });
      expect(initial.chips).toHaveLength(seats);
      expect(initial.chips.map((n: number, i: number) => n + (i === initial.smallBlind ? 10 : i === initial.bigBlind ? 20 : 0)))
        .toEqual(Array(seats).fill(5000));
      expect(initial.layout.opponents).toHaveLength(seats - 1);
      expect(initial.visibleHoleSeats).toEqual([0]);
      expect(initial.currentPlayer).toBe(0);
      expect(initial.pot).toBe(30);
      expect(initial.completedHands).toBe(0);
      await page.waitForTimeout(900);
      await page.screenshot({ path: testInfo.outputPath('playing.png') });
      await page.setViewportSize({ width: height, height: width });
      expect(await info(page)).toMatchObject({ settings: initial.settings, chips: initial.chips, pot: 30, currentPlayer: 0 });
      await page.reload();
      const restored = await infoAfterLoad(page);
      expect(restored.settings).toEqual(initial.settings);
      expect(restored.chips).toEqual(initial.chips);
    } finally { await context.close(); }
  });
}

test('a single heads-up hand ends the match and Play again keeps its settings', async ({ page }) => {
  await page.goto('/poker/');
  await settings(page).click();
  await radio(page, 'seats', 2).check();
  await radio(page, 'hands', 1).check();
  await radio(page, 'stack', 1000).check();
  await radio(page, 'difficulty', 'casual').check();
  await panel(page).locator('[data-new-table]').click();
  expect(await infoAfterLoad(page)).toMatchObject({ chips: [990, 980], smallBlind: 0, bigBlind: 1, dealer: 0, currentPlayer: 0 });
  await actions(page).locator('[data-action=fold]').click();
  await expect(actions(page).locator('[data-action=next]')).toBeVisible();
  expect(await info(page)).toMatchObject({ state: 'gameOver', completedHands: 1, chips: [990, 1010] });
  await actions(page).locator('[data-action=next]').click();
  expect(await infoAfterLoad(page)).toMatchObject({ state: 'playing', completedHands: 0, chips: [990, 980],
    settings: { seats: 2, hands: 1, stack: 1000, difficulty: 'casual' } });
});

import { test, expect } from '@playwright/test';
import { collectErrors, selectGame, startGame, filterFavicon, canvasColorCount } from './support/gameplay';
import { KEYBOARD_GAMES, CLICK_GAMES, selectedProfiles } from './support/profiles';

const profiles = selectedProfiles([...KEYBOARD_GAMES, ...CLICK_GAMES]);
if (!profiles.length) throw new Error('No published games selected for browser smoke coverage');
const entryRoute = `/#/${profiles.find(p => p.id === 'gacha')?.id ?? profiles[0].id}`;

// Exercise repeated switches in one document. Read the frame before the touch,
// without doing a second cold traversal of the same catalog. Native taps and
// multi-touch behavior are tested separately; these events are synthetic.
test('each selected game renders and accepts a synthetic touch across switches', async ({ page }) => {
  test.setTimeout(180_000);
  const { pageErrors } = await collectErrors(page);
  await page.goto(entryRoute);
  const canvas = page.locator('#gameCanvas');
  for (const { id } of profiles) await test.step(id, async () => {
    await selectGame(page, id);
    await startGame(page);
    await expect(canvas).toHaveAttribute('data-render-style', 'minimal-hd');
    expect(await canvasColorCount(page)).toBeGreaterThanOrEqual(1);
    await canvas.evaluate((element: HTMLCanvasElement) => {
      const rect = element.getBoundingClientRect();
      const touch = new Touch({ identifier: 1, target: element, clientX: rect.left + rect.width / 2,
        clientY: rect.top + rect.height / 2, radiusX: 2, radiusY: 2 });
      for (const type of ['touchstart', 'touchend']) {
        const touches = type === 'touchstart' ? [touch] : [];
        element.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,
          touches, targetTouches: touches, changedTouches: [touch] }));
      }
    });
    expect(pageErrors).toEqual([]);
  });
  expect(pageErrors).toEqual([]);
});

const extraKeys: Record<string, string[]> = { wordle: [...'apple'], sudoku: ['1', '2'], texashold: ['c', 'f'] };
for (const profile of profiles) {
  test(`${profile.id}: handles its configured keyboard and pointer input`, async ({ page }) => {
    if (profile.id === 'villa') test.setTimeout(60_000);
    if (profile.id === 'armory') test.setTimeout(90_000);
    const { consoleErrors, pageErrors } = await collectErrors(page);
    await page.goto(entryRoute);
    await selectGame(page, profile.id);
    await startGame(page);
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toBeVisible();
    const counts = await page.evaluateHandle(() => {
      const seen = { keys: 0, clicks: 0 };
      window.addEventListener('keydown', e => { if (e.isTrusted) seen.keys++; }, true);
      window.addEventListener('pointerdown', e => { if (e.isTrusted) seen.clicks++; }, true);
      return seen;
    });
    const keys = [...(profile.keys ?? []), ...(extraKeys[profile.id] ?? [])];
    const clicks = profile.clicks ?? (keys.length ? 0 : 1);
    for (let i = 0; i < clicks; i++) {
      const box = await canvas.boundingBox();
      if (!box) throw new Error(`${profile.id}: no playable canvas`);
      await page.mouse.click(box.x + box.width * (0.3 + (i % 3) * 0.2), box.y + box.height * (0.3 + (i % 2) * 0.3));
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    if (profile.ready) {
      await expect(page.locator(profile.ready)).toBeVisible();
      await canvas.focus();
    }
    for (const [index, key] of keys.entries()) {
      await page.keyboard.press(key);
      if (index === 0 && profile.afterFirstKey) await expect(page.locator(profile.afterFirstKey)).toBeVisible();
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    // This is an explicit observation window for delayed failures, not a readiness delay.
    if (profile.delayMs) await page.waitForTimeout(profile.delayMs);
    const seen = await counts.jsonValue();
    expect(seen.keys).toBeGreaterThanOrEqual(keys.length);
    expect(seen.clicks).toBeGreaterThanOrEqual(clicks);
    await expect(canvas).toHaveAttribute('data-game-id', profile.id);
    await expect(canvas).toHaveAttribute('data-game-running', 'true');
    expect(filterFavicon(consoleErrors)).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
}

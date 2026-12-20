import { expect, test } from '@playwright/test';

test('a direct visit shows a centered opening screen while the game script is in flight', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/fortune/releases/**/assets/page-*.js', async (route) => {
    await ready;
    await route.continue();
  });
  try {
    await page.goto('/fortune/', { waitUntil: 'commit' });
    const opening = page.locator('#gameApp > [role="status"]');
    await expect(opening).toHaveText('Carrick Fortune');
    await expect(opening).toHaveCSS('background-color', 'rgb(57, 197, 187)');
    await expect(page.locator('#gameCanvas')).toHaveCount(0);
    for (const [width, height] of [[1280, 720], [320, 640], [740, 360]]) {
      await page.setViewportSize({ width, height });
      await expect(opening).toHaveCSS('width', width + 'px');
      await expect(opening).toHaveCSS('height', height + 'px');
      const title = await opening.locator('strong').boundingBox();
      expect(Math.abs(title!.x + title!.width / 2 - width / 2)).toBeLessThan(2);
      expect(Math.abs(title!.y + title!.height / 2 - height / 2)).toBeLessThan(20);
    }
    expect(await opening.evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('none');
  } finally {
    release();
  }
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await expect(page.locator('.game-opening')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';
import { library } from '../src/library';

for (const [id, name] of library) {
  test('detail links and guide for ' + name, async ({ page }) => {
    await page.route('**/*/current.json', (route) => route.abort());
    await page.goto('/');
    await page.locator('#shelf [data-id="' + id + '"]').click();
    await expect(page).toHaveURL('/?game=' + id);
    await expect(page).toHaveTitle('Carrick ' + name + ' · Carrick Games');
    await expect(page.locator('#enter')).toHaveAttribute('href', '/' + id + '/');
    await expect(page.locator('#enter')).toHaveAccessibleName('进入游戏 · Carrick ' + name);
    await expect(page.locator('.guide li')).toHaveCount(3);
    await expect(page.locator('.reel button')).toHaveCount(5);
    await expect(page.locator('canvas, iframe, #app-recovery')).toHaveCount(0);
    await page.locator('#language').click();
    await expect(page.locator('#how')).toHaveText('How to play');
    await expect(page.locator('#enter')).toHaveAccessibleName('Play now · Carrick ' + name);
    await page.locator('#back').click();
    await expect(page.locator('#shelf a')).toHaveCount(library.length);
    await expect(page.locator('#title')).toHaveText('Library');
  });
}

test('Poker keeps the same card size on high-density screens and falls back if the larger image fails', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, deviceScaleFactor: 2 });
  try {
    await page.route('**/*/current.json', route => route.abort());
    await page.goto('/');
    const cover = page.locator('#shelf [data-id=poker] img');
    const loaded = () => cover.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      return [image.currentSrc.split('/').pop(), image.naturalWidth, image.naturalHeight];
    });
    await expect.poll(loaded).toEqual(['poker-2x.webp', 640, 400]);
    await page.route('**/covers/poker-2x.webp', route => route.abort());
    await page.reload();
    await expect(cover).not.toHaveAttribute('srcset', /2x/);
    await expect.poll(loaded).toEqual(['poker.webp', 640, 400]);
    await expect(cover).toBeVisible();
  } finally {
    await page.close();
  }
});

test('unknown details and media failure keep the library and game reachable', async ({ page }) => {
  await page.goto('/?game=other');
  await expect(page.locator('#shelf a')).toHaveCount(7);
  await page.route('**/trailer.mp4', (route) => route.abort());
  await page.locator('#shelf a').first().click();
  await page.locator('.poster').click();
  await expect(page.locator('.media-error')).toContainText('视频暂时无法播放');
  await expect(page.locator('#enter')).toHaveAttribute('href', '/fps/');
  await page.locator('.reel button').nth(1).click();
  await expect(page.locator('.media-error')).toBeEmpty();
  await page.locator('#previous').click();
  await expect(page).toHaveURL('/?game=fortune');
  await page.locator('#next').click();
  await expect(page).toHaveURL('/?game=fps');
  await expect(page.locator('#app-recovery')).toHaveCount(0);
});

test('all details fit narrow screens, landscape and desktop in both languages', async ({ page }) => {
  test.setTimeout(60000);
  for (const [id] of library) {
    await page.goto('/?game=' + id);
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [920, 768],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      for (let i = 0; i < 2; i++) {
        await page.locator('#language').click();
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await expect(page.locator('#enter')).toBeVisible();
      }
    }
  }
});

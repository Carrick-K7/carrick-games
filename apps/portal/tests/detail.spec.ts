import { expect, test } from '@playwright/test';
import { library } from '../src/library';

for (const [id, name] of library) {
  test('details, trailer and screenshots for ' + name, async ({ page }) => {
    const movies: string[] = [];
    const fullSize: string[] = [];
    await page.route('**/*/current.json', (route) => route.abort());
    page.on('request', (r) => {
      if (r.resourceType() === 'media') movies.push(r.url());
      if (/\/media\/fps\/[1-4]\.webp$/.test(r.url())) fullSize.push(r.url());
    });
    await page.goto('/');
    await page.locator('#shelf [data-id="' + id + '"]').click();
    await expect(page).toHaveURL('/?game=' + id);
    await expect(page).toHaveTitle('Carrick ' + name + ' · Carrick Games');
    await expect(page.locator('#enter')).toHaveAttribute('href', '/' + id + '/');
    await expect(page.locator('#enter')).toHaveAccessibleName('进入游戏 · Carrick ' + name);
    await expect(page.locator('.guide li')).toHaveCount(3);
    await expect(page.locator('.reel button')).toHaveCount(5);
    await expect(page.locator('canvas, iframe, #app-recovery')).toHaveCount(0);
    await page.locator('img[src]').evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
    const shots = await page
      .locator('.reel img')
      .evaluateAll((items) =>
        items
          .slice(1)
          .map((item) => [(item as HTMLImageElement).naturalWidth, (item as HTMLImageElement).naturalHeight]),
      );
    expect(shots).toEqual(Array(4).fill(id === 'fps' ? [416, 234] : [1024, 576]));
    expect(fullSize).toEqual([]);
    const seconds = id === 'fps' ? 48 : 12;
    await expect(page.locator('.legend time')).toHaveText('0:' + seconds);
    await expect(page.locator('.legend time')).toHaveAttribute('datetime', 'PT' + seconds + 'S');
    expect(movies).toEqual([]);
    const video = page.locator('video');
    await page.getByRole('button', { name: '播放 · 实机预告片' }).click();
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0);
    expect(await video.evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)])).toEqual(
      id === 'fps' ? [1280, 720, 48] : [1024, 576, 12],
    );
    if (id === 'fps') {
      await video.evaluate((v) => { v.currentTime = 42; });
      await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(42);
    }
    expect(movies[0]).toContain('/media/' + id + '/trailer.mp4');
    const thumbnails = page.locator('.reel button');
    await thumbnails.nth(1).click();
    await expect(video).toBeHidden();
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    await thumbnails.nth(1).press('ArrowRight');
    await expect(thumbnails.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.poster').click();
    const viewer = page.getByRole('dialog');
    await expect(viewer).toBeVisible();
    await viewer.locator('img').evaluate(img => img.decode());
    await page.keyboard.press('ArrowLeft');
    await expect(viewer.locator('img')).toHaveAttribute('src', /\/1\.webp$/);
    await page.keyboard.press('ArrowLeft');
    await expect(viewer.locator('img')).toHaveAttribute('src', /\/4\.webp$/);
    if (id === 'fps') {
      for (const index of [4, 1, 2, 3]) {
        const photo = viewer.locator('img');
        await expect(photo).toHaveAttribute('src', new RegExp('/fps/' + index + '\\.webp$'));
        expect(await photo.evaluate(async (img) => {
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        })).toEqual([2560, 1440]);
        await page.keyboard.press('ArrowRight');
      }
    }
    await page.keyboard.press('Escape');
    await expect(page.locator('.poster')).toBeFocused();
    await page.locator('#language').click();
    await expect(page.locator('#how')).toHaveText('How to play');
    await expect(page.locator('#enter')).toHaveAccessibleName('Play now · Carrick ' + name);
    await page.locator('#back').click();
    await expect(page.locator('#shelf a')).toHaveCount(library.length);
    await expect(page.locator('#title')).toHaveText('Library');
  });
}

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

import { expect, test } from '@playwright/test';
import { library } from '../src/library';

const hdMedia: Partial<Record<(typeof library)[number][0], { video: number[]; photo: number[] }>> = {
  fps: { video: [1920, 1080, 48], photo: [2560, 1440] },
  villa: { video: [1920, 1080, 36], photo: [3840, 2160] },
  reality: { video: [1920, 1080, 60], photo: [3840, 2160] },
  utopia: { video: [1920, 1080, 40], photo: [3840, 2160] },
  snooker: { video: [1280, 720, 48], photo: [2560, 1440] },
  fortune: { video: [1920, 1080, 32], photo: [2560, 1440] },
  poker: { video: [1920, 1080, 36], photo: [3840, 2160] },
};

for (const [id, name] of library) {
  test('details, trailer and screenshots for ' + name, async ({ page }) => {
    const hd = hdMedia[id];
    const movies: string[] = [];
    const fullSize: string[] = [];
    await page.route('**/*/current.json', (route) => route.abort());
    page.on('request', (r) => {
      if (r.resourceType() === 'media') movies.push(r.url());
      const shot = new URL(r.url()).pathname.match(/\/media\/([^/]+)\/[1-4]\.webp$/);
      if (shot && Object.hasOwn(hdMedia, shot[1])) fullSize.push(r.url());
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
    expect(shots).toEqual(Array(4).fill(hd ? [416, 234] : [1024, 576]));
    expect(fullSize).toEqual([]);
    if (id === 'poker' || id === 'villa') {
      const poster = page.locator('.poster img');
      await expect(poster).toHaveAttribute('src', new RegExp('/media/' + id + '/poster\\.webp$'));
      expect(await poster.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1920, 1080]);
    }
    const expectedVideo = hd?.video ?? [1024, 576, 12];
    const seconds = expectedVideo[2];
    await expect(page.locator('.legend time')).toHaveText(seconds === 60 ? '1:00' : '0:' + seconds);
    await expect(page.locator('.legend time')).toHaveAttribute('datetime', 'PT' + seconds + 'S');
    expect(movies).toEqual([]);
    const video = page.locator('video');
    await page.getByRole('button', { name: '播放 · 实机预告片' }).click();
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0);
    expect(await video.evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)])).toEqual(expectedVideo);
    if (hd) {
      const seek = id === 'fortune' ? 30 : seconds - 6;
      await video.evaluate((v, target) => { v.currentTime = target; }, seek);
      await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(seek);
    }
    expect(movies[0]).toContain('/media/' + id + '/trailer.mp4');
    const thumbnails = page.locator('.reel button');
    await thumbnails.nth(1).click();
    await expect(video).toBeHidden();
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    if (hd) {
      await page.locator('.poster img').evaluate((img: HTMLImageElement) => img.decode());
      expect(fullSize.map((url) => new URL(url).pathname.split('/media/').pop())).toEqual([id + '/1.webp']);
    }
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
    if (hd) {
      for (const index of [4, 1, 2, 3]) {
        const photo = viewer.locator('img');
        await expect(photo).toHaveAttribute('src', new RegExp('/' + id + '/' + index + '\\.webp$'));
        expect(await photo.evaluate(async (img) => {
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        })).toEqual(hd.photo);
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

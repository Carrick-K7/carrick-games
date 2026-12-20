import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { library } from '../src/library';
import { media } from '../src/media';

const selection = process.env.CG_APPS === 'portal' && process.env.CG_PORTAL_MEDIA
  ? process.env.CG_PORTAL_MEDIA.split(',') : undefined;
if (selection?.some(id => !Object.hasOwn(media, id))) throw Error('Unknown media selection');

for (const [id, name] of library) {
  if (selection && !selection.includes(id)) continue;
  test('trailer and screenshots for ' + name, async ({ page }) => {
    const hd = media[id];
    expect(Object.keys(hd).sort()).toEqual(['en', 'photo', 'poster', 'video', 'zh']);
    expect(hd.video).toHaveLength(3);
    expect(hd.photo).toHaveLength(2);
    if (hd.poster !== null) expect(hd.poster).toHaveLength(2);
    for (const value of [...hd.video, ...hd.photo, ...(hd.poster ?? [])])
      expect(Number.isSafeInteger(value) && value > 0).toBe(true);
    for (const labels of [hd.zh, hd.en]) {
      expect(labels).toHaveLength(4);
      expect(labels.every((text) => typeof text === 'string' && text.trim().length > 0)).toBe(true);
    }
    const dir = join('apps/portal/public/media', id);
    const hashes = [1, 2, 3, 4].map(n => createHash('sha256').update(readFileSync(join(dir, n + '.webp'))).digest('hex'));
    expect(new Set(hashes).size).toBe(4);
    expect(existsSync(join(dir, 'poster.webp'))).toBe(hd.poster !== null);
    const movies: string[] = [];
    const fullSize: string[] = [];
    await page.route('**/*/current.json', (route) => route.abort());
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.endsWith('/trailer.mp4')) movies.push(r.url());
      const shot = new URL(r.url()).pathname.match(/\/media\/([^/]+)\/[1-4]\.webp$/);
      if (shot) fullSize.push(r.url());
    });
    await page.goto('/?game=' + id);
    await expect(page.locator('.reel button')).toHaveCount(5);
    await page.locator('img[src]').evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
    const art = await page.evaluate(async id => {
      const root = new URL('../../', document.querySelector<HTMLImageElement>('.reel button:nth-child(2) img')!.src);
      return Promise.all(['covers/' + id + '.webp', 'scenes/' + id + '.webp', ...(id === 'poker' ? ['covers/poker-2x.webp'] : [])].map(async path => {
        const img = new Image();
        img.src = new URL(path, root).href;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }));
    }, id);
    expect(art[0]).toEqual([640, 400]);
    if (id === 'poker') expect(art[2]).toEqual([1280, 800]);
    const shots = await page
      .locator('.reel img')
      .evaluateAll((items) =>
        items
          .slice(1)
          .map((item) => [(item as HTMLImageElement).naturalWidth, (item as HTMLImageElement).naturalHeight]),
      );
    expect(shots).toEqual(Array(4).fill([416, 234]));
    expect(fullSize).toEqual([]);
    if (hd.poster) {
      const poster = page.locator('.poster img');
      await expect(poster).toHaveAttribute('src', new RegExp('/media/' + id + '/poster\\.webp$'));
      expect(await poster.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual(hd.poster);
    }
    const expectedVideo = hd.video;
    const seconds = expectedVideo[2];
    const label = await page.locator('.legend time').innerText();
    expect(label).toMatch(/^\d+:[0-5]\d$/);
    const [minutes, remainder] = label.split(':').map(Number);
    expect(60 * minutes + remainder).toBe(seconds);
    await expect(page.locator('.legend time')).toHaveAttribute('datetime', 'PT' + seconds + 'S');
    expect(movies).toEqual([]);
    const video = page.locator('video');
    await page.getByRole('button', { name: '播放 · 实机预告片' }).click();
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute('src', /^blob:/);
    await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0);
    expect(await video.evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)])).toEqual(expectedVideo);
    const seek = Math.max(0, seconds - 2);
    await video.evaluate((v, target) => { v.currentTime = target; }, seek);
    await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(seek);
    expect(movies).toHaveLength(1);
    expect(movies[0]).toContain('/media/' + id + '/trailer.mp4');
    const thumbnails = page.locator('.reel button');
    for (const [i, caption] of hd.zh.entries())
      await expect(thumbnails.nth(i + 1)).toHaveAttribute('aria-label', caption);
    await thumbnails.nth(1).click();
    await expect(video).toBeHidden();
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    await page.locator('.poster img').evaluate((img: HTMLImageElement) => img.decode());
    expect(fullSize.map((url) => new URL(url).pathname.split('/media/').pop())).toEqual([id + '/1.webp']);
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
    for (const index of [4, 1, 2, 3]) {
      const photo = viewer.locator('img');
      await expect(photo).toHaveAttribute('src', new RegExp('/' + id + '/' + index + '\\.webp$'));
      expect(await photo.evaluate(async (img) => {
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      })).toEqual(hd.photo);
      await page.keyboard.press('ArrowRight');
    }
    // Compare the decoded images at a common scale. Filenames and dimensions
    // alone cannot catch a swap of two otherwise valid thumbnails.
    const nearest = await page.locator('.reel img').evaluateAll(async (items) => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 36;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = 'high';
      const pixels = async (src: string) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      const urls = items.slice(1).map(img => (img as HTMLImageElement).src);
      const photos = await Promise.all(urls.map(url => pixels(url.replace('-thumb.webp', '.webp'))));
      return Promise.all(urls.map(async url => {
        const thumb = await pixels(url);
        const errors = photos.map(photo => thumb.reduce((sum, v, i) => sum + Math.abs(v - photo[i]), 0));
        return errors.indexOf(Math.min(...errors));
      }));
    });
    expect(nearest).toEqual([0, 1, 2, 3]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.poster')).toBeFocused();
    await page.locator('#language').click();
    for (const [i, caption] of hd.en.entries())
      await expect(thumbnails.nth(i + 1)).toHaveAttribute('aria-label', caption);
  });
}

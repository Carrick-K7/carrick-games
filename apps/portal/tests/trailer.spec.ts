import { readFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { expect, test } from '@playwright/test';

test('a playable first half cannot start the trailer, and pending loads can be cancelled', async ({ page }) => {
  const file = readFileSync('apps/portal/public/media/fortune/trailer.mp4');
  const split = Math.ceil(file.length / 2);
  const transfers: ServerResponse[] = [];
  const server = createServer((_req, res) => {
    transfers.push(res);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Cache-Control', 'no-store');
    if (transfers.length !== 2) res.setHeader('Content-Length', file.length);
    res.write(file.subarray(0, split));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('Expected a TCP listener');
    await page.route('**/trailer.mp4', route => route.continue({
      url: 'http://127.0.0.1:' + address.port + '/trailer.mp4',
    }));
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/?game=fortune');
    const video = page.locator('video');
    const poster = page.locator('.poster');
    const cancel = page.locator('.film-loading button');
    const size = page.locator('.film-size');
    const thumbs = page.locator('.reel button');
    await poster.click();
    await expect(size).toHaveText('50%');
    await expect(video).toBeHidden();
    await expect(video).not.toHaveAttribute('src');
    await expect(cancel).toHaveAccessibleName('取消加载');
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await cancel.click();
    await expect(poster).toBeFocused();
    await expect.poll(() => transfers[0].destroyed).toBe(true);
    await poster.click();
    await expect(size).toHaveText(/ MB$/);
    await thumbs.nth(1).click();
    await expect.poll(() => transfers[1].destroyed).toBe(true);
    await expect(cancel).toBeHidden();
    await expect(video).not.toHaveAttribute('src');
    await thumbs.first().click();
    await poster.click();
    await expect(size).toHaveText('50%');
    await page.locator('#language').click();
    await expect(page.getByRole('progressbar', { name: 'Loading trailer' })).toHaveJSProperty('value', 50);
    await expect(video).not.toHaveAttribute('src');
    transfers[2].end(file.subarray(split));
    await expect.poll(() => video.evaluate(v => v.currentTime)).toBeGreaterThan(0);
    const src = await video.evaluate(v => v.currentSrc);
    expect(src).toMatch(/^blob:/);
    expect(await page.evaluate(async url => (await (await fetch(url)).blob()).size, src)).toBe(file.length);
    await thumbs.nth(1).click();
    await thumbs.first().click();
    await poster.click();
    await expect(video).toHaveJSProperty('paused', false);
    await expect(video).toHaveAttribute('src', src);
    expect(transfers).toHaveLength(3);
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    await expect(video).not.toHaveAttribute('src');
    expect(await page.evaluate(url => fetch(url).then(() => false, () => true), src)).toBe(true);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test('partial or empty responses allow retry and a second play gesture reuses the completed file', async ({ page }) => {
  let requests = 0;
  await page.route('**/trailer.mp4', route => {
    if (++requests === 1) return route.fulfill({ status: 206, contentType: 'video/mp4', body: 'partial' });
    if (requests === 2) return route.fulfill({ status: 200, contentType: 'video/mp4', body: '' });
    return route.continue();
  });
  await page.addInitScript(() => {
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      HTMLMediaElement.prototype.play = original;
      return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
    };
  });
  await page.goto('/?game=fortune');
  const poster = page.locator('.poster');
  const video = page.locator('video');
  const message = page.locator('.media-error');
  for (let i = 0; i < 2; i++) {
    await poster.click();
    await expect(message).toContainText('视频暂时无法播放');
    await expect(video).not.toHaveAttribute('src');
  }
  await poster.click();
  await expect(message).toContainText('已加载完成');
  await expect(poster).toBeVisible();
  await poster.click();
  await expect.poll(() => video.evaluate(v => v.currentTime)).toBeGreaterThan(0);
  await expect(message).toBeEmpty();
  expect(requests).toBe(3);
});

import { expect, test } from '@playwright/test';
import { library } from '../src/library';

test('the arrows flank the artwork without covering the game title', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#scenery img.ready')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const previous = page.getByRole('button', { name: '上一款游戏' });
  const next = page.getByRole('button', { name: '下一款游戏' });
  for (const [width, height] of [
    [1440, 900],
    [844, 390],
    [681, 768],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    const image = (await page.locator('#scenery .scene').boundingBox())!;
    const title = (await page.locator('#game').boundingBox())!;
    const left = (await previous.boundingBox())!;
    const right = (await next.boundingBox())!;
    expect(left.x).toBeLessThan(width * 0.08);
    expect(right.x + right.width).toBeGreaterThan(width * 0.92);
    for (const button of [left, right]) {
      expect(button.y + button.height / 2).toBeCloseTo(image.y + image.height / 2, 0);
      expect(
        button.x + button.width <= title.x || button.x >= title.x + title.width || button.y + button.height <= title.y,
      ).toBe(true);
    }
  }
  await previous.click();
  await expect(page.locator('#enter')).toHaveAttribute('href', '/fortune/');
  await next.click();
  await expect(page.locator('#enter')).toHaveAttribute('href', '/fps/');
});

test('the cover rail, keyboard and arrows preview the same game without launching it', async ({ page }) => {
  const scenes = new Set<string>();
  page.on('request', (r) => {
    if (r.url().includes('/scenes/')) scenes.add(r.url().split('/').pop()!);
  });
  await page.goto('/');
  const links = page.locator('#shelf a');
  const enter = page.locator('#enter');
  await expect(page.locator('#game img')).toBeVisible();
  await expect(page.locator('#scenery img.ready')).toBeVisible();
  expect([...scenes].sort()).toEqual(['fps.svg', 'fps.webp']);
  await page.evaluate(() => document.fonts.ready);
  const next = page.locator('#next');
  const position = await next.boundingBox();
  for (const [id, name, copy] of library) {
    await expect(enter).toHaveAttribute('href', '/' + id + '/');
    await expect(enter).toHaveAccessibleName('进入游戏 · Carrick ' + name);
    await expect(page.locator('#shelf .selected')).toHaveAttribute('data-id', id);
    await expect(page.locator('.descriptions p:visible')).toHaveText(copy.zh.description.replace('。', '。 '));
    if (id !== 'poker') await expect(page.locator('#scenery img.ready')).toBeVisible();
    expect(await next.boundingBox()).toEqual(position);
    await next.click();
  }
  expect(scenes.size).toBe(library.length + 1);
  await expect(enter).toHaveAttribute('href', '/fps/');
  await next.press('ArrowLeft');
  await expect(enter).toHaveAttribute('href', '/fortune/');
  await links.nth(2).hover();
  await expect(enter).toHaveAttribute('href', '/reality/');
  await page.locator('#list').focus();
  await page.keyboard.press('Tab');
  await expect(links.first()).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(links.last()).toBeFocused();
  await expect(enter).toHaveAttribute('href', '/fortune/');
  await page.locator('#language').click();
  await expect(enter).toHaveAccessibleName('Play now · Carrick Fortune');
  await expect(page.locator('.descriptions p:visible')).toHaveText(library[6][2].en.description);
  await expect(page).toHaveURL(/\/$/);
});

test('list mode keeps detail links, full copy and preferences without fetching a backdrop', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cg-theme', 'light'));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('#theme').click();
  await page.locator('#list').click();
  await page.locator('#language').click();
  const requested: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/scenes/')) requested.push(r.url());
  });
  await page.reload();
  await expect(page.locator('#showcase')).toBeHidden();
  await expect(page.locator('#list')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#gallery')).toHaveAccessibleName('Cover view');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');
  expect(await page.evaluate(() => localStorage.getItem('cg-theme'))).toBe('light');
  let bottom = 0;
  for (const [id, name, copy] of library) {
    const link = page.locator('#shelf a[href="/?game=' + id + '"]');
    await expect(link.locator('h3')).toHaveText('Carrick ' + name);
    await expect(link.locator('p')).toBeVisible();
    await expect(link.locator('p')).toHaveText(copy.en.description);
    const box = (await link.boundingBox())!;
    expect(box.y).toBeGreaterThan(bottom);
    bottom = box.y + box.height;
  }
  expect(requested).toEqual([]);
  await page.locator('#gallery').click();
  await expect(page.locator('#enter')).toHaveAttribute('href', '/fps/');
  await expect(page.locator('#showcase')).toBeVisible();
});

test('slow and mismatched releases cannot overwrite the selected version or disable its link', async ({ page }) => {
  const revision = 'a'.repeat(40);
  let resume!: () => void;
  const delayed = new Promise<void>((resolve) => (resume = resolve));
  await page.route('**/*/current.json', async (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[1];
    if (id === 'fps') await delayed;
    const version = id === 'fps' ? '3.2.1' : '1.4.0';
    const base = '/' + id + '/releases/' + version + '/' + revision + '/';
    return route.fulfill({
      json: { schema: 2, id: id === 'reality' ? 'fps' : id, version, revision, base, updated: '2026-09-21' },
    });
  });
  await page.goto('/');
  await page.locator('#next').click();
  await expect(page.locator('#release')).toHaveText('v1.4.0 · 2026-09-21');
  resume();
  await expect(page.locator('#shelf small').first()).toContainText('v3.2.1');
  await expect(page.locator('#release')).toHaveText('v1.4.0 · 2026-09-21');
  await page.locator('#next').click();
  await expect(page.locator('#release')).toBeEmpty();
  await expect(page.locator('#enter')).toHaveAttribute('href', '/reality/');
  await expect(page.locator('#shelf small').nth(2)).toBeEmpty();
});

test('missing art, storage and status still leave text and real navigation', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { value: null }));
  await page.route('**/scenes/*', (route) => route.abort());
  await page.route('**/covers/fps.webp', (route) => route.abort());
  await page.route('**/*/current.json', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#game .wordmark')).toHaveCSS('opacity', '1');
  await expect(page.locator('#shelf img').first()).toBeHidden();
  await expect(page.locator('#release')).toBeEmpty();
  await page.locator('#next').click();
  await expect(page.locator('#scenery img.ready')).toHaveAttribute('src', /\/covers\/villa.webp$/);
  await page.locator('#language').click();
  await page.locator('#list').click();
  await expect(page.locator('#shelf h3').first()).toBeVisible();
  await page.route('**/fps/', (route) => route.fulfill({ contentType: 'text/html', body: '<title>FPS</title>' }));
  await page.locator('#shelf a').first().click();
  await expect(page).toHaveURL(/\/\?game=fps$/);
  await page.locator('#enter').click();
  await expect(page).toHaveURL(/\/fps\/$/);
  await page.goBack();
  await expect(page.locator('.detail')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#shelf a')).toHaveCount(7);
});

test.describe('touch and narrow layouts', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  test('swipes only change the preview and a tap still follows a link', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    const stage = page.locator('#showcase');
    const touch = { pointerType: 'touch', pointerId: 2, isPrimary: true, clientX: 280, clientY: 140 };
    await stage.dispatchEvent('pointerdown', touch);
    await stage.dispatchEvent('pointerup', { ...touch, clientX: 125, clientY: 320 });
    await expect(page.locator('#enter')).toHaveAttribute('href', '/fps/');
    await stage.dispatchEvent('pointerdown', touch);
    await stage.dispatchEvent('pointerup', { ...touch, clientX: 125 });
    await expect(page.locator('#enter')).toHaveAttribute('href', '/villa/');
    await expect(page.locator('#scenery img.ready')).toHaveCSS('animation-name', 'none');
    await page.route('**/villa/', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Villa</title>' }));
    await page.locator('#enter').tap();
    await expect(page).toHaveURL(/\/villa\/$/);
  });

  test('all seven titles fit in both views, in both languages and after rotation', async ({ page }) => {
    await page.goto('/');
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      for (const view of ['gallery', 'list']) {
        await page.locator('#' + view).tap();
        for (let i = 0; i < 2; i++) {
          await page.locator('#language').tap();
          await page.evaluate(() => document.fonts.ready);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          expect(
            await page
              .locator('#shelf h3')
              .evaluateAll((titles) =>
                titles.every((t) => t.clientWidth >= t.scrollWidth && t.clientHeight >= t.scrollHeight),
              ),
          ).toBe(true);
          expect(
            await page
              .locator('button:visible')
              .evaluateAll((buttons) =>
                buttons.every((b) => b.getBoundingClientRect().width >= 44 && b.getBoundingClientRect().height >= 44),
              ),
          ).toBe(true);
        }
      }
    }
  });
});

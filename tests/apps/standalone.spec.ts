import { expect, test } from '@playwright/test';
import { ids, target } from '../../scripts/targets.mjs';

for (const key of process.env.CG_APPS?.split(',') ?? ids) {
  const app = target(key);
  for (const phone of [false, true]) {
    test.describe(`${key} standalone ${phone ? 'phone' : 'desktop'}`, () => {
      if (phone)
        test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      test('launches within its own scope', async ({ page, request }) => {
        test.setTimeout(95000);
        const failures: string[] = [];
        page.on('pageerror', (e) => failures.push(e.message));
        page.on('response', (r) => {
          const path = new URL(r.url()).pathname;
          if (r.status() >= 400 && !(key === 'portal' && path.endsWith('/current.json'))) failures.push(path);
        });
        if (key !== 'portal' && process.env.CG_APPS === key) expect((await request.get('/')).status()).toBe(404);
        const current = await (await request.get(app.prefix + 'current.json')).json();
        const manifest = await (await request.get(current.base + 'app.webmanifest')).json();
        expect(manifest).toMatchObject({ name: app.title, scope: app.prefix, start_url: app.prefix, id: app.prefix });
        for (const icon of manifest.icons) {
          expect(icon.src.startsWith(current.base)).toBe(true);
          expect((await request.get(icon.src)).status()).toBe(200);
        }
        if (key !== 'portal') {
          await page.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.pathname !== app.prefix && !url.pathname.startsWith(current.base)) {
              failures.push('outside application ' + url.pathname);
              return route.abort();
            }
            return route.continue();
          });
        }
        await page.goto(app.prefix, { timeout: 60000 });
        await expect(page).toHaveTitle(app.title);
        await expect(page.locator('link[rel=icon]').first()).toHaveAttribute('href', /.+/);
        if (app.format === 'canvas') {
          const canvas = page.locator('#gameCanvas');
          await expect(canvas).toHaveAttribute('data-game-running', 'true', { timeout: 45000 });
          await expect(canvas).toHaveAttribute('data-game-id', app.name);
          await expect(canvas).toHaveAttribute('data-game-version', current.version);
          await expect(canvas).toHaveAttribute('data-game-revision', current.revision);
          await expect(canvas).toHaveAttribute('data-game-asset-base', current.base);
          await expect(canvas).toHaveAttribute('data-game-prepare-count', '1');
          const descriptor = await (await request.get(current.base + 'release.json')).json();
          const styles = await page
            .locator('link[rel=stylesheet]')
            .evaluateAll((items) => items.map((i) => new URL((i as HTMLLinkElement).href).pathname).sort());
          expect(styles).toEqual(
            Object.keys(descriptor.files)
              .filter((name) => name.endsWith('.css'))
              .map((name) => current.base + name)
              .sort(),
          );
          await page.setViewportSize(phone ? { width: 844, height: 390 } : { width: 1024, height: 700 });
          expect(
            await page.evaluate(() =>
              document.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'F11', code: 'F11', cancelable: true, bubbles: true }),
              ),
            ),
          ).toBe(true);
          await page.locator('#helpBtn').click();
          await expect(canvas).toHaveAttribute('data-game-presentation', 'paused');
          await page.keyboard.press('Escape');
          await expect(canvas).toHaveAttribute('data-game-presentation', 'active');
          await expect(canvas).toHaveAttribute('data-game-prepare-count', '1');
          await expect(canvas).toBeFocused();
        } else if (key === 'fps') {
          await expect(page.locator('#formats button')).toHaveCount(4);
          await expect(page.locator('#formats button').last()).toContainText('占领');
        } else if (key === 'utopia') {
          await expect(page.locator('#welcome header small')).toHaveText('V' + current.version);
          await page.locator('#welcome [data-start=resume]').click();
          await expect(page.locator('#welcome')).toHaveCount(0, { timeout: 60000 });
          await expect(page.locator('#loading')).toHaveCount(0, { timeout: 60000 });
          await expect(page.locator('#game')).toBeVisible();
        } else if (key === 'reality') {
          await expect(page.locator('.choice')).toHaveCount(2);
          await page.locator('.choice').first().click();
          await expect(page.locator('h1')).toHaveText('深圳');
        } else {
          await expect(page.locator('#shelf a')).toHaveCount(7);
          await expect
            .poll(() =>
              page
                .locator('#shelf img')
                .evaluateAll((images) => images.every((i) => (i as HTMLImageElement).naturalWidth === 640)),
            )
            .toBe(true);
        }
        await expect(page.locator('#app-recovery,iframe')).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        expect(failures).toEqual([]);
      });
    });
  }
}

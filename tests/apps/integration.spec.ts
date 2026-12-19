import { test, expect } from '@playwright/test';

test('an old hash enters its own document and keeps the URL query', async ({ page }) => {
  for (const [hash, path] of [
    ['#gacha', 'fortune'],
    ['#/texashold', 'poker'],
    ['#/city', 'reality'],
  ]) {
    await page.goto('/?ref=old' + hash);
    await expect(page).toHaveURL(new RegExp('/' + path + '/\\?ref=old$'));
    await expect(page).toHaveTitle('Carrick ' + path[0].toUpperCase() + path.slice(1));
  }
  await page.goto('/texashold/?ref=old');
  await expect(page).toHaveURL(/\/poker\/\?ref=old$/);
  await page.route('**/legacy/', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Retained host</title>' }),
  );
  await page.goto('/#/snake');
  await expect(page).toHaveURL(/\/legacy\/#\/snake$/);
  await expect(page).toHaveTitle('Retained host');
});

test('the real portal and installed games share no runtime', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#shelf small')).toHaveCount(7);
  await expect
    .poll(() => page.locator('#shelf small').allTextContents())
    .toEqual(Array(7).fill(expect.stringMatching(/^v\d+\.\d+\.\d+/)));
  await page.locator('a[href="/poker/"]').click();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'texashold');
  await page.locator('#siteBrand').click();
  await expect(page).toHaveTitle('Carrick Games');
  await expect(page.locator('canvas, [data-texashold-actions]')).toHaveCount(0);
});

test('entry loss offers recovery, other games still play, reload returns to the same app', async ({ page }) => {
  const failed = '**/poker/releases/**/assets/page-*.js';
  await page.route(failed, (route) => route.abort());
  await page.goto('/poker/');
  await expect(page.locator('#app-recovery button')).toBeVisible();
  const other = await page.context().newPage();
  await other.goto('/fortune/');
  await expect(other.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await page.unroute(failed);
  await page.locator('#app-recovery button').click();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await expect(other.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await other.close();
});

test('legacy saves and preferences survive new per-game settings', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('cg-lang', 'zh');
    localStorage.setItem('cg-theme', 'light');
    localStorage.setItem('cg-records', '{"texashold":25,"snake":100}');
    localStorage.setItem('gacha-stats', JSON.stringify({ totalPulls: 17 }));
    localStorage.setItem('carrick.snooker.preferences.v1', '{"view":"2d","sound":false}');
  });
  await page.goto('/fortune/');
  await expect(page.locator('[data-value=pulls]')).toHaveText('17');
  await page.locator('#overflowBtn').click();
  await page.locator('.lang-btn[data-lang=en]').click();
  await page.locator('.theme-btn[data-set=dark]').click();
  await page.goto('/poker/');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'zh');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/fortune/');
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('[data-value=pulls]')).toHaveText('17');
  expect(
    await page.evaluate(() => [
      localStorage.getItem('cg-records'),
      localStorage.getItem('carrick.snooker.preferences.v1'),
      localStorage.getItem('cg-lang'),
    ]),
  ).toEqual(['{"texashold":25,"snake":100}', '{"view":"2d","sound":false}', 'zh']);
});

test('no wildcard HTML fallback for missing files', async ({ request }) => {
  for (const id of ['fps', 'utopia', 'poker', 'fortune', 'reality', 'villa', 'snooker']) {
    const { base } = await (await request.get('/' + id + '/current.json')).json();
    expect((await request.get(base + 'missing.js')).status()).toBe(404);
    expect((await request.get(base + 'missing.html')).status()).toBe(404);
  }
});

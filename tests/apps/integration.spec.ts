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
  await page.locator('#shelf a[data-id=poker]').click();
  await expect(page).toHaveURL(/\/\?game=poker$/);
  await page.locator('a[href="/poker/"]').click();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-id', 'texashold');
  await page.locator('#siteBrand').click();
  await expect(page).toHaveTitle('Carrick Games');
  await expect(page.locator('canvas, [data-texashold-actions]')).toHaveCount(0);
});

test('entry loss offers recovery, other games still play, reload returns to the same app', async ({ page }) => {
  const failed = '**/poker/releases/**/assets/page-*.js';
  await page.route(failed, (route) => route.abort());
  await page.goto('/?game=poker');
  await page.locator('#enter').click();
  await expect(page.locator('#app-recovery button')).toBeVisible();
  await expect(page.locator('#cg-launch')).toHaveCount(0);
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
  await page.goto('/poker/');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'zh');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('#overflowBtn').click();
  await page.locator('.lang-btn[data-lang=en]').click();
  await page.locator('.theme-btn[data-set=dark]').click();
  await page.goto('/fortune/');
  await expect(page.locator('[data-value=pulls]')).toHaveText('17');
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'zh');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/poker/');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(
    await page.evaluate(() => [
      localStorage.getItem('cg-records'),
      localStorage.getItem('carrick.snooker.preferences.v1'),
      localStorage.getItem('cg-lang'),
      localStorage.getItem('cg-theme'),
    ]),
  ).toEqual(['{"texashold":25,"snake":100}', '{"view":"2d","sound":false}', 'zh', 'light']);
});

test('no wildcard HTML fallback for missing files', async ({ request }) => {
  for (const id of ['fps', 'utopia', 'poker', 'fortune', 'reality', 'villa', 'snooker']) {
    const { base } = await (await request.get('/' + id + '/current.json')).json();
    expect((await request.get(base + 'missing.js')).status()).toBe(404);
    expect((await request.get(base + 'missing.html')).status()).toBe(404);
  }
});

for (const id of ['fps', 'villa', 'reality', 'utopia', 'snooker', 'poker', 'fortune']) {
  test('the portal hands off to ' + id + ' and Enter on its home link returns to the library', async ({ page }) => {
    test.setTimeout(100000);
    await page.addInitScript(() => {
      window.addEventListener(
        'carrick:ready',
        () => {
          const launch = document.getElementById('cg-launch');
          document.documentElement.dataset.transitionAtReady =
            launch?.shadowRoot?.querySelector('strong')?.textContent ?? '';
        },
        { once: true },
      );
    });
    await page.goto('/?game=' + id);
    await page.locator('#enter').click({ timeout: 75000 });
    await expect(page).toHaveURL('/' + id + '/');
    const name = id === 'fps' ? 'FPS' : id[0].toUpperCase() + id.slice(1);
    await expect(page.locator('html')).toHaveAttribute('data-transition-at-ready', 'Carrick ' + name, {
      timeout: 70000,
    });
    await expect(page.locator('#cg-launch')).toHaveCount(0, { timeout: 15000 });
    await expect(page.locator('#app-recovery')).toHaveCount(0);
    // Villa exposes its collection link inside the accessible pause menu.
    if (id === 'villa') await page.getByRole('button', { name: /庄园菜单|Villa menu/ }).click();
    const home = page.getByRole('link', { name: id === 'villa' ? /返回游戏全集|Carrick Games/ : /Carrick Games/ });
    await expect(home).toBeVisible();
    await expect(home).toHaveAttribute('href', '/');
    await home.press('Enter');
    await expect(page).toHaveURL('/');
    await expect(page.locator('#shelf a')).toHaveCount(7);
    await expect(page.locator('#cg-launch')).toHaveCount(0);
  });
}

test('the same launch screen spans a delayed document and entry module, then clears on Back', async ({ page }) => {
  let documentReady!: () => void;
  let moduleReady!: () => void;
  const html = new Promise<void>((done) => (documentReady = done));
  const script = new Promise<void>((done) => (moduleReady = done));
  await page.route('**/poker/', async (route) => {
    await html;
    await route.continue();
  });
  await page.route('**/poker/releases/**/assets/page-*.js', async (route) => {
    await script;
    await route.continue();
  });
  await page.goto('/?game=poker');
  await page.locator('#language').click();
  const transition = page.locator('#cg-launch');
  // Read the outgoing document in the click task. Locator assertions would
  // wait for navigation, which is deliberately blocked by this test.
  const outgoing = await page.locator('#enter').evaluate((a) => {
    a.click();
    const layer = document.getElementById('cg-launch')!;
    return {
      full: layer.clientHeight === innerHeight && layer.clientWidth === innerWidth,
      color: getComputedStyle(layer).backgroundColor,
      text: layer.shadowRoot!.querySelector('[role=status]')!.textContent,
    };
  });
  expect(outgoing.full).toBe(true);
  expect(outgoing.color).toBe('rgb(57, 197, 187)');
  expect(outgoing.text).toContain('Opening');
  documentReady();
  await page.waitForURL('**/poker/', { waitUntil: 'commit' });
  await expect(transition.getByRole('status')).toContainText('Carrick Poker');
  await expect(page.locator('#gameCanvas')).toHaveCount(0);
  moduleReady();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await expect(transition).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.detail')).toBeVisible();
  await expect(transition).toHaveCount(0);
});

import { test, expect } from '@playwright/test';
import { library } from '../src/library';

test('portal works with no game service or catalog', async ({ page }) => {
  await page.route('**/*/current.json', (route) => route.abort());
  await page.goto('/');
  const cards = page.locator('#shelf a');
  await expect(cards).toHaveCount(7);
  for (const [id, name] of library) {
    await expect(cards.filter({ hasText: 'Carrick ' + name })).toHaveAttribute('href', '/?game=' + id);
  }
  await page.locator('#language').click();
  await expect(page.locator('#title')).toHaveText('Library');
  await expect(page.locator('header button')).toHaveCount(1);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(243, 245, 247)');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('canvas,iframe')).toHaveCount(0);
  await expect(page.locator('#app-recovery')).toHaveCount(0);
});

test('the library and game details stay light without changing old theme preferences', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('cg-theme', 'dark');
    localStorage.setItem('cg:portal:theme', 'dark');
  });
  await page.reload();
  const checkLight = async () => {
    await expect(page.locator('header button')).toHaveAccessibleName('English');
    await expect(page.locator('html')).toHaveCSS('color-scheme', /\blight\b/);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(243, 245, 247)');
  };
  await checkLight();
  await page.locator('#list').click();
  await checkLight();
  await page.locator('#shelf a').first().click();
  await expect(page.locator('.detail')).toBeVisible();
  await checkLight();
  await page.emulateMedia({ colorScheme: 'light' });
  await checkLight();
  expect(
    await page.evaluate(() => [localStorage.getItem('cg-theme'), localStorage.getItem('cg:portal:theme')]),
  ).toEqual(['dark', 'dark']);
});

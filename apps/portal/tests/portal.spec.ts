import { test, expect } from '@playwright/test';
import { library } from '../src/library';

test('portal works with no game service or catalog', async ({ page }) => {
  await page.route('**/*/current.json', (route) => route.abort());
  await page.goto('/');
  const cards = page.locator('#shelf a');
  await expect(cards).toHaveCount(7);
  for (const [id, name] of library) {
    await expect(cards.filter({ hasText: 'Carrick ' + name })).toHaveAttribute('href', '/' + id + '/');
  }
  await page.locator('#language').click();
  await expect(page.locator('#title')).toHaveText('Library');
  await page.locator('#theme').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('canvas,iframe')).toHaveCount(0);
  await expect(page.locator('#app-recovery')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

for (const city of ['bantian', 'singapore'])
  test('enter ' + city + ' from the map selector', async ({ page }) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (!r.ok() && r.status() !== 304) errors.push(r.url());
    });
    await page.goto('/reality/');
    await page
      .locator('.choice')
      .nth(city === 'bantian' ? 0 : 1)
      .click();
    await page.locator('.start').click();
    await page.waitForURL('**/' + city + '.html');
    await expect(page).toHaveTitle('Carrick Reality');
    await expect(page.locator(city === 'bantian' ? '#openAtlas' : '#mapBtn')).toBeVisible({ timeout: 60000 });
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            Array.from(document.querySelectorAll('canvas')).some(
              (c) => c.width > 500 && c.getBoundingClientRect().width > 500,
            ),
          ),
        { timeout: 60000 },
      )
      .toBe(true);
    await page.keyboard.press('m');
    await expect(page.locator('#app-recovery')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

test('both historical save keys remain readable and a current save wins', async ({ page }) => {
  await page.goto('/reality/');
  await page.evaluate(() => {
    for (const key of ['carrick.city.journey.v1', 'carrick.sg.2'])
      localStorage.setItem(key, JSON.stringify({ car: { x: 20, z: 50, parked: 'old' } }));
    localStorage.setItem('carrick.last', '0');
    localStorage.setItem('carrick.reality.sg.1', JSON.stringify({ car: { x: 30, z: 40, parked: 'new' } }));
  });
  await page.reload();
  await expect(page.locator('h1')).toHaveText('深圳');
  await expect(page.locator('.choice small')).toHaveText(['已停放 · old', '已停放 · new']);
  expect(await page.evaluate(() => localStorage.getItem('carrick.sg.2'))).toContain('old');
});

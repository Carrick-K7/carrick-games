import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, place: string, destination: string) {
  await page.clock.setFixedTime(new Date('2026-12-21T00:00:00Z'));
  await page.goto('/reality/?city=sg&cpu=1&place=' + place + '&map=places');
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 75000 });
  await expect(page.locator('#map')).toBeVisible();
  await page.locator('#search').fill(destination);
  await page.locator('#rows .row button').first().click();
  await expect(page.locator('#pin button')).toContainText(['驾车路线', '步行路线', '前往']);
}

test('map plans a drive and pedestrian connection, retains travel and does not drive for the player', async ({ page }, info) => {
  test.setTimeout(145000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.setViewportSize({ width: 1050, height: 680 });
  await open(page, 'bay', 'The Hive');
  const pin = page.locator('#pin');
  await pin.getByRole('button', { name: '驾车路线' }).click();
  await expect(pin.locator('small')).toContainText(/驾车 \d+\.\d km · 下车后步行 /, { timeout: 20000 });
  await page.screenshot({ path: info.outputPath('drive.png') });
  await pin.getByRole('button', { name: '开始导航' }).click();
  await expect(page.locator('#routeHint')).toContainText('上车后开始驾车导航');
  await page.keyboard.press('f');
  await expect(page.locator('#routeHint strong')).toContainText(/m|靠|转|直行|汇入/);
  await page.locator('#routeHint').click();
  await expect(pin.locator('small')).toContainText('下车后步行');
  await pin.getByRole('button', { name: '重新规划' }).click();
  await expect(pin.getByRole('button', { name: '开始导航' })).toBeVisible({ timeout: 20000 });
  await pin.getByRole('button', { name: '结束导航' }).click();
  await pin.getByRole('button', { name: '前往', exact: true }).click();
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator('#routeHint')).toBeHidden();
  expect(errors).toEqual([]);
});

test('phone can choose and cancel the actual NTU walking link', async ({ page }, info) => {
  test.setTimeout(125000);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'lwn', 'The Arc');
  const pin = page.locator('#pin');
  await pin.getByRole('button', { name: '步行路线' }).click();
  await expect(pin.locator('small')).toHaveText(/步行 1[12]\d m/);
  const geometry = await page.evaluate(() => {
    const map = document.getElementById('mapbox')!.getBoundingClientRect();
    return [...document.querySelectorAll('#pin button')].map(n => {
      const b = n.getBoundingClientRect();
      return b.top >= map.top && b.bottom <= map.bottom && b.left >= map.left && b.right <= map.right;
    });
  });
  expect(geometry).toEqual([true, true, true]);
  await page.screenshot({ path: info.outputPath('walk.png') });
  await pin.getByRole('button', { name: '开始导航' }).click();
  await expect(page.locator('#routeHint')).toContainText(/左转|右转|靠左|靠右/);
  await page.locator('#routeHint').click();
  await pin.getByRole('button', { name: '结束导航' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#routeHint')).toBeHidden();
});

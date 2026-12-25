import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1080, height: 690 } });
async function enter(page: Page, query: string) {
  await page.goto('/reality/?city=sg&cpu=1' + query);
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#settings')).toBeVisible();
}
const state = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

test('Toa Payoh separates boarding 142, alighting at L and reversing out at 143', async ({ page }) => {
  test.setTimeout(210000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&bus=142&ride=0&time=day');
  await expect(page.locator('#task')).toContainText('B1');
  await page.keyboard.press('5');
  const card = page.locator('.departures');
  await expect(card).toContainText('A8 与 A9 施工');
  await card.getByRole('button', { name: '步行前往 52009 B1 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('52009/B1');
  await page.keyboard.press('f');
  const choices = page.locator('#rows .row em');
  await expect(choices).toHaveCount(4);
  expect((await choices.allTextContents()).sort()).toEqual(['142', '142A', '231', '238']);
  await choices.filter({ hasText: /^142$/ }).click();
  const ride = page.locator('.routeAct button').filter({ hasText: '搭乘' });
  await ride.click();
  expect((await state(page)).b).toMatchObject({ no: '142', stopId: '52009', auto: true });
  await page.keyboard.press('5');
  const end = page.locator('#rows .row').last();
  await expect(end).toContainText('52009');
  await expect(end).toContainText(' · L');
  await end.locator('.loc').click();
  expect((await state(page)).foot.waiting).toBe('52009/L');
  await expect(page.locator('#street')).toContainText('L ·');
  await page.keyboard.press('5');
  await choices.filter({ hasText: /^143$/ }).click();
  await card.getByRole('button', { name: '步行前往 52009 A1 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('52009/A1');
  await page.keyboard.press('f');
  await expect(choices).toHaveText(['143']);
  await choices.click();
  await ride.click();
  for (const [gear, message] of [['R', '倒车出位'], ['P', '停稳换挡'], ['D', '2 /']]) {
    await page.waitForFunction(([g, word]) =>
      document.querySelector('#gear')?.textContent === g &&
      document.querySelector('#task')?.textContent?.includes(word),
    [gear, message], { timeout: 80000 });
  }
  // The opposite direction ends at the same nose-in bay. The map's
  // arrival action must stand at the rear door, not in the front queue.
  await enter(page, '&bus=143&dir=1&ride=0');
  await page.keyboard.press('5');
  await expect(end).toContainText(' · A1');
  await end.locator('.loc').click();
  const exit = (await state(page)).foot;
  expect(exit.waiting).toBe('52009/A1');
  expect(exit.z).toBeCloseTo(2014.59, 1);
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  expect((await state(page)).foot).toMatchObject({ x: exit.x, z: exit.z, waiting: '52009/A1' });
  expect(errors).toEqual([]);
});

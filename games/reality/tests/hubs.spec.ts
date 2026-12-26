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

test('Bedok routes the express arrival, regular departure and EW5 exit separately', async ({ page }) => {
  test.setTimeout(120000);
  await enter(page, '&bus=854e&ride=0&stop=23&time=night');
  await page.keyboard.press('5');
  const end = page.locator('#rows .row').last();
  await expect(end).toContainText('84009');
  await expect(end).toContainText(' · A3');
  await end.locator('.loc').click();
  const arrival = (await state(page)).foot;
  expect(arrival.waiting).toBe('84009/A3');
  expect(arrival.y).toBeCloseTo(1.82, 2);
  await page.keyboard.press('5');
  const choices = page.locator('#rows .row em');
  await expect(choices.filter({ hasText: /^854e$/ })).toHaveCount(0);
  await choices.filter({ hasText: /^854$/ }).click();
  const card = page.locator('.departures');
  await expect(card).toContainText('B9 施工');
  await card.getByRole('button', { name: '步行前往 84009 B10 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('84009/B10');
  await page.keyboard.press('f');
  await expect(choices).toHaveCount(6);
  expect((await choices.allTextContents()).sort()).toEqual(['33', '33B', '40', '854', '9', '9A']);
  await choices.filter({ hasText: /^854$/ }).click();
  await page.locator('.routeAct button').filter({ hasText: '驾驶' }).click();
  const driver = await state(page);
  expect(driver.b).toMatchObject({ no: '854', stopId: '84009', auto: false, dir: 1 });
  expect(driver.car.elev).toBeCloseTo(0.072, 2);
  await page.keyboard.press('f');
  expect((await state(page)).foot.waiting).toBe('84009/B10');
  await page.keyboard.press('f');
  await page.keyboard.press('5');
  await card.getByRole('button', { name: '从勿洛地铁站 B 出口步行' }).click();
  const entry = (await state(page)).foot;
  expect(entry).toMatchObject({ x: 12204.91, z: 2856.41, y: 1.82, ok: true });
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  expect((await state(page)).foot).toMatchObject({ x: entry.x, z: entry.z, y: entry.y });
});

test('Bukit Batok keeps the north transfer and adjacent end-on queues separate', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&bus=941&ride=0&stop=17&time=day');
  await page.keyboard.press('5');
  const end = page.locator('#rows .row').last();
  await expect(end).toContainText('43009');
  await expect(end).toContainText(' · B2');
  await end.locator('.loc').click();
  expect((await state(page)).foot.waiting).toBe('43009/B2');
  await page.keyboard.press('5');
  const choices = page.locator('#rows .row em');
  const card = page.locator('.departures');
  await expect(choices).toHaveCount(18);
  await choices.filter({ hasText: /^173$/ }).click();
  await expect(card).toContainText('A1、A2 为无障碍专用');
  await card.getByRole('button', { name: '步行前往 43009 A4 候车区' }).click();
  const wait = (await state(page)).foot;
  expect(wait.waiting).toBe('43009/A4');
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  expect((await state(page)).foot).toMatchObject({ x: wait.x, z: wait.z, waiting: wait.waiting });
  await page.keyboard.press('f');
  await expect(choices).toHaveText(['173']);
  await choices.click();
  await page.locator('.routeAct button').filter({ hasText: '驾驶' }).click();
  expect((await state(page)).b).toMatchObject({ no: '173', dir: 0, stopId: '43009', auto: false });
  await page.keyboard.press('f');
  expect((await state(page)).foot.waiting).toBe('43009/A4');
  // The 947 alighting bay borders A4. Its departure uses A7 in the
  // same published A5–A7 group, and cannot offer an A4 departure.
  await enter(page, '&bus=947&ride=0&stop=12&time=night');
  await page.keyboard.press('5');
  await expect(end).toContainText(' · A5');
  await end.locator('.loc').click();
  expect((await state(page)).foot.waiting).toBe('43009/A5');
  await page.keyboard.press('5');
  await choices.filter({ hasText: /^947$/ }).click();
  await card.getByRole('button', { name: '步行前往 43009 A7 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('43009/A7');
  await page.keyboard.press('f');
  await expect(choices).toHaveText(['947']);
  await choices.click();
  await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
  expect((await state(page)).b).toMatchObject({ no: '947', stopId: '43009', auto: true });
  await expect(page.locator('#task')).toContainText('倒车出位', { timeout: 35000 });
  expect(errors).toEqual([]);
});

test('Sengkang B4 continues on 83 and A2 terminates on 83T by the LRT', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&bus=83&ride=0&stop=14&time=day');
  await page.keyboard.press('5');
  const stop = page.locator('#rows .row').filter({ hasText: '67009' });
  await expect(stop).toHaveCount(1);
  await expect(stop).toContainText(' · B4');
  await stop.getByRole('button', { name: '选为起点' }).click();
  await page.getByRole('button', { name: '步行前往 67009 B4 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('67009/B4');
  await page.keyboard.press('f');
  const choices = page.locator('#rows .row em');
  await expect(choices).toHaveCount(2);
  expect((await choices.allTextContents()).sort()).toEqual(['83', '86']);
  await choices.filter({ hasText: /^83$/ }).click();
  await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
  expect((await state(page)).b).toMatchObject({ no: '83', index: 15, stopId: '67009', auto: true });
  await enter(page, '&bus=83T&ride=0&stop=14&time=night');
  await page.keyboard.press('5');
  await expect(stop).toContainText(' · A2');
  await stop.locator('.loc').click();
  expect((await state(page)).foot.waiting).toBe('67009/A2');
  await page.keyboard.press('5');
  await expect(choices.filter({ hasText: /^83T$/ })).toHaveCount(0);
  await choices.filter({ hasText: /^372$/ }).click();
  const card = page.locator('.departures');
  await expect(card).toContainText('83 在 B4 续行');
  await card.getByRole('button', { name: '步行前往 67009 B1 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('67009/B1');
  await page.keyboard.press('f');
  await choices.filter({ hasText: /^372$/ }).click();
  await card.getByRole('button', { name: '从盛港地铁站 D 出口步行' }).click();
  const entry = (await state(page)).foot;
  expect(entry.x).toBeCloseTo(8425.26, 1);
  expect(entry.z).toBeCloseTo(-4685.16, 1);
  expect(entry.y).toBeCloseTo(1.82, 2);
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  expect((await state(page)).foot).toMatchObject({ x: entry.x, z: entry.z, y: entry.y });
  expect(errors).toEqual([]);
});

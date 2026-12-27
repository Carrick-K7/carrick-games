import { expect, test, type Page } from '@playwright/test';

const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

async function begin(page: Page, query: string) {
  await page.goto('/reality/?city=sg&cpu=1' + query);
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#settings')).toBeVisible();
}

test('dispatch from Soon Lee starts empty and the same 502A picks passengers up on the road', async ({page}) => {
  test.setTimeout(180000);
  await page.clock.setFixedTime(new Date('2026-12-20T22:50:00Z'));
  await begin(page, '&bus=502A&ride=0&depart=07:16');
  await expect(page.locator('#wiperMode')).toHaveText('自动');
  const driver = await saved(page);
  expect(driver.b).toMatchObject({no:'502A', auto:false, index:1, at:0, stopId:'22191'});
  expect(driver.car.open).toBe(false);
  await page.keyboard.press('u');
  await expect(page.locator('#wiperMode')).toHaveText('连续');
  await page.keyboard.press('f');
  await expect(page.locator('#toast')).toContainText('车场不办理上下客');
  await page.keyboard.press('5');
  const card = page.locator('.departures');
  await expect(card).toContainText('搭乘从 22191');
  await page.locator('#rows .row').filter({hasText:'22609'}).locator('.loc').click();
  await page.locator('.routeAct button').filter({hasText:'搭乘'}).click();
  await expect(page.locator('#wiperMode')).toHaveText('自动');
  const passenger = await saved(page);
  expect(passenger.b).toMatchObject({no:'502A', auto:true, index:1, stopId:'22191'});
  expect(passenger.car.open).toBe(true);
  expect(passenger.car.runKey).toBe(driver.car.runKey);
  // Saved wall clocks advance between animation frames. Compare the
  // scheduled timestamp and the exact operating clock at the public bay.
  expect(passenger.b.departure.ts).toBe(driver.b.departure.ts);
  expect(passenger.b.runTime+passenger.b.wait).toBeCloseTo(180, 6);
  expect(passenger.virtualTime-passenger.b.runTime*1000).toBeCloseTo(driver.b.departure.ts, 0);
  expect(passenger.b.at).toBeGreaterThan(80);
  expect(passenger.b.at).toBeLessThan(110);
});

test('Buona Vista shows the public bay for each direction and hides the empty return ride', async ({page}) => {
  test.setTimeout(180000);
  await begin(page,'&bus=185&dir=1&ride=0');
  expect((await saved(page)).b).toMatchObject({index:1,stopId:'11381',auto:false});
  await page.keyboard.press('5');
  const card = page.locator('.departures');
  await expect(card).toContainText('搭乘从 11381');
  await expect(card).toContainText('最后下客站为 22199');
  await page.locator('#rows .row').filter({hasText:'22199'}).locator('.loc').click();
  await expect(page.locator('.routeAct button').filter({hasText:'驾驶'})).toBeVisible();
  await expect(page.locator('.routeAct button').filter({hasText:'搭乘'})).toHaveCount(0);
});

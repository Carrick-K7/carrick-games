import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 920, height: 540 }, timezoneId: 'America/New_York' });

async function timetable(page: Page, no: string, iso: string, dir = 0) {
  await page.clock.setFixedTime(new Date(iso));
  await page.goto('/reality/?city=sg&cpu=1&map=bus');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 70000 });
  await page.locator('#search').fill(no);
  await page.locator('#rows .row em').filter({ hasText: new RegExp('^' + no + '$') }).nth(dir).click();
}

const state = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

test('Singapore estimates remain estimates at an intermediate stop, on board and after reload', async ({ page }) => {
  test.setTimeout(170000);
  await timetable(page, '95', '2026-12-20T23:11:20Z');
  const card = page.locator('.departures');
  await expect(card.locator('.interval')).toContainText('班距推算');
  await expect(card.locator('[data-at]').first()).toHaveText('班距推算 07:12');
  await page.locator('#rows .row .loc').nth(2).click();
  await card.locator('[data-at]').first().click();
  await expect(card.locator('.when')).toHaveText(/首站班距推算 07:\d\d · 本站预计 07:\d\d/);
  const target = Number(await card.locator('[data-at]').first().getAttribute('data-at'));
  await page.locator('.routeAct').getByText('搭乘', { exact: true }).click();
  await expect(page.locator('.serviceClock')).toContainText('班距推算');
  const journey = await state(page);
  expect(journey.b).toMatchObject({ index: 2, no: '95', auto: true, departure: { exact: false, method: 'headway', at: target } });
  // A save may follow the first animation tick. The remaining wait and the clock must agree to a millisecond.
  expect(journey.b.wait).toBeGreaterThan(0);
  expect(journey.b.wait).toBeLessThanOrEqual(6);
  expect(Math.round(journey.virtualTime + 1000 * journey.b.wait)).toBe(target);
  expect(journey.car.runKey).toBe('95/0/' + journey.b.departure.ts);
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 70000 });
  await expect(page.locator('.serviceClock')).toContainText('班距推算');
  await page.locator('#clock').click();
  await expect(page.locator('#task strong')).toHaveText('95');
  await expect(page.locator('.serviceClock')).toHaveCount(0);
  await expect(page.locator('#clock')).toHaveText('07:11');
});

test('Woodlands 648 weekday model and departure are direction-specific', async ({ page }) => {
  test.setTimeout(125000);
  await timetable(page, '648', '2026-12-20T23:23:15Z');
  await page.locator('.times [data-time="453"]').click();
  await expect(page.locator('.fleet')).toContainText('班次配车 · MAN A22');
  await expect(page.locator('.when')).toContainText('首站计划发车 07:33');
  await page.locator('.routeAct').getByText('驾驶', { exact: true }).click();
  const stamp = Date.UTC(2026, 11, 21, 7, 33);
  expect((await state(page)).car).toMatchObject({ model: 'A22', route: '648', runKey: '648/0/' + stamp });
  await expect(page.locator('.serviceClock')).toContainText('计划发车 07:33');
});

test('holiday eve window does not present the ordinary afternoon as a verified duty', async ({ page }) => {
  test.setTimeout(125000);
  await timetable(page, '660', '2026-12-31T04:57:00Z', 1);
  await expect(page.locator('.departures')).toContainText('今日节前调班');
  await expect(page.locator('.when')).toContainText('首站时段推算 13:12');
  await expect(page.locator('.fleet')).not.toContainText('班次配车');
  await page.locator('.routeAct').getByText('搭乘', { exact: true }).click();
  expect((await state(page)).b.departure).toMatchObject({ m: 792, ts: Date.UTC(2026, 11, 31, 13, 12), exact: false });
});

test('Orchard diversion removes the closed call from the playable service and survives reload', async ({ page }) => {
  test.setTimeout(170000);
  await timetable(page, '123', '2026-12-24T10:15:00Z');
  await expect(page.locator('.departures')).toContainText('跳过 09048');
  const skipped = page.locator('#rows .row.skipped');
  await expect(skipped).toHaveCount(1);
  await expect(skipped).toContainText('09048');
  await skipped.locator('.loc').click();
  await expect(page.locator('.routeAct').getByText('搭乘', { exact: true })).toBeDisabled();
  await page.locator('.departures').getByText('回首站选班次', { exact: true }).click();
  await page.locator('.departures [data-at]').first().click();
  await page.locator('.routeAct').getByText('搭乘', { exact: true }).click();
  await expect(page.locator('#task')).toContainText('1 / 42');
  expect((await state(page)).b.detour).toBe('orchard-20261224');
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 70000 });
  await expect(page.locator('#task')).toContainText('/ 42');
});

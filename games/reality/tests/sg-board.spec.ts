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

test('term holidays postpone 983M and preserve the registered BYD duty', async ({ page }) => {
  test.setTimeout(150000);
  await timetable(page, '983M', '2026-12-20T22:10:00Z');
  await expect(page.locator('.departures')).toContainText('放假停驶');
  await expect(page.locator('.when')).toContainText('1月4日');
  await page.locator('.times [data-time="410"]').click();
  await expect(page.locator('.fleet')).toContainText('班次配车 · BYD B12');
  await page.locator('.routeAct').getByText('搭乘', { exact: true }).click();
  const journey = await state(page);
  expect(journey.b.departure.ts).toBe(Date.UTC(2027, 0, 4, 6, 50));
  expect(journey.car.model).toBe('BC12A04');
});

test('a short working of 95 starts at Holland Village and keeps its origin after reload', async ({ page }) => {
  test.setTimeout(185000);
  await timetable(page, '95', '2026-12-20T21:58:00Z');
  await page.locator('#rows .row').filter({ hasText: '11261' }).locator('.loc').click();
  const entry = page.locator('.departures [data-origin="11261"]').first();
  await expect(entry).toContainText('06:00');
  await entry.click();
  await expect(page.locator('.when')).toContainText('11261 区间发车 06:00');
  await page.locator('.routeAct').getByText('搭乘', { exact: true }).click();
  const state1 = await state(page);
  expect(state1.b).toMatchObject({ no: '95', stopId: '11261', index: 14, departure: { origin: '11261', m: 360 } });
  expect(state1.car.runKey).toBe('95/0/' + Date.UTC(2026, 11, 21, 6) + '@11261');
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 70000 });
  await expect(page.locator('.serviceClock')).toContainText('区间发车 06:00');
  expect((await state(page)).car.runKey).toBe(state1.car.runKey);
});

test('NTU 27111 enters the 179 timetable on the Singapore service date, then resumes at the bay', async ({ page }) => {
  test.setTimeout(255000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await timetable(page, '179', '2026-12-26T03:30:00Z');
  const stops = page.locator('#rows .row');
  await expect(stops).toHaveCount(24);
  await expect(stops.nth(13)).toContainText('27231');
  await page.clock.setFixedTime(new Date('2026-12-27T03:30:00Z'));
  await page.goto('/reality/?city=sg&cpu=1&map=bus');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 70000 });
  await page.locator('#search').fill('179');
  await page.locator('#rows .row em').filter({ hasText: /^179$/ }).first().click();
  await expect(stops).toHaveCount(25);
  await expect(stops.nth(12)).toContainText('27221');
  await expect(stops.nth(13)).toContainText('27111');
  await expect(stops.nth(14)).toContainText('27231');
  await stops.nth(13).locator('.loc').click();
  await page.locator('.routeAct').getByText('驾驶', { exact: true }).click();
  const ride = await state(page);
  expect(ride.b).toMatchObject({ no: '179', index: 13, stopId: '27111', ntuRev: 1, auto: false });
  expect(ride.car.x).toBeCloseTo(-15724.8, 0);
  await page.keyboard.press('f');
  const outside = await state(page);
  expect(outside.foot.y).toBeCloseTo(1.82);
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 70000 });
  expect((await state(page)).foot).toMatchObject({ x: outside.foot.x, z: outside.foot.z });
  await page.keyboard.press('f');
  expect((await state(page)).foot).toBeNull();
  await expect(page.locator('#task')).toContainText('14 / 25');
  expect(errors).toEqual([]);
});

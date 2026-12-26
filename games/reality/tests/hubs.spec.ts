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

test('Tampines pins both entrances, offers the two loop directions and links 39 to Concourse', async ({ page }) => {
  test.setTimeout(210000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&place=75009&map=places');
  const first = (await state(page)).foot;
  expect(first.x).toBeCloseTo(13764.14, 2);
  expect(first.z).toBeCloseTo(-538.56, 2);
  const search = page.locator('#search');
  const rows = page.locator('#rows');
  const pin = page.locator('#pin');
  const map = page.locator('#map');
  const pick = async (query: string, id: string) => {
    await page.locator('[data-tab="stops"]').click();
    await search.fill(query);
    const choice = rows.locator('.row').filter({ hasText: id });
    await expect(choice).toHaveCount(1);
    await choice.locator('button').first().click();
    await expect(pin).toContainText(id);
  };
  // Use the real map hit targets, not just the search action. Each
  // interchange has its own bounds and therefore a different zoom.
  const clickPin = async (span: number, X: number, Z: number) => {
    const size = await map.evaluate(el => [el.clientWidth, el.clientHeight]);
    const scale = Math.min(size[0], size[1] * 1.36) / span;
    await map.click({ position: { x: size[0] / 2 + X * scale, y: size[1] / 2 + Z * scale } });
  };
  await page.locator('[data-tab="stops"]').click();
  await search.fill('淡滨尼北巴士转换站');
  await expect(rows.locator('.row').filter({ hasText: '74009' })).toContainText('Tampines Nth Int');
  await pick('淡滨尼巴士转换站', '75009');
  await clickPin(324.8, 7.685, 18.205);
  await expect(pin).toContainText('淡滨尼巴士转换站 · B8');
  await clickPin(324.8, 44.295, -55.374);
  await expect(pin).toContainText('75009 · 淡滨尼巴士转换站 · 淡滨尼地铁站 D 出口');
  await pin.getByRole('button', { name: '经停线路' }).click();
  const services = rows.locator('.row');
  const loops = services.filter({ hasText: /^29[13]/ });
  await expect(loops).toHaveCount(4);
  for (const title of ['291B9 · 西环', '291B8 · 东环', '293B4 · 西环', '293B3 · 东环']) {
    await expect(loops.filter({ hasText: title })).toHaveCount(1);
  }
  await expect(services.filter({ hasText: /^39B/ })).toHaveCount(0);
  await rows.getByRole('button', { name: /查看 75019/ }).click();
  await clickPin(256.65, 1.575, -6.697);
  await expect(pin).toContainText('淡滨尼广场巴士转换站 · B1');
  await clickPin(256.65, -14.931, 37.065);
  await expect(pin).toContainText('75019 · 淡滨尼广场巴士转换站 · 淡滨尼广场转换站西入口');
  await expect(services).toHaveCount(1);
  await expect(services).toContainText('39B1');
  await pin.getByRole('button', { name: '步行路线' }).click();
  await expect(pin).toContainText('步行 657 m · 75009 ↔ 75019');
  await pin.getByRole('button', { name: '结束导航' }).click();
  await pin.getByRole('button', { name: '前往', exact: true }).click();
  const west = (await state(page)).foot;
  expect(west.x).toBeCloseTo(13521.66, 1);
  expect(west.z).toBeCloseTo(-772.68, 1);
  await page.keyboard.press('m');
  await pick('75019', '75019');
  await pin.getByRole('button', { name: '经停线路' }).click();
  await services.getByRole('button', { name: '候车' }).click();
  expect((await state(page)).foot.waiting).toBe('75019/B1');
  await page.keyboard.press('f');
  await expect(rows.locator('.row em')).toHaveText('39');
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await pick('75009', '75009');
  await pin.getByRole('button', { name: '经停线路' }).click();
  await loops.filter({ hasText: '291B8 · 东环' }).getByRole('button', { name: '候车' }).click();
  expect((await state(page)).foot.waiting).toBe('75009/B8');
  await page.keyboard.press('f');
  await services.filter({ hasText: '291B8 · 东环' }).locator('em').click();
  await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
  expect((await state(page)).b).toMatchObject({ no: '291', index: 13, stopId: '75009', auto: true });
  expect(errors).toEqual([]);
});

test('Yishun separates two street stops from four alighting and eight boarding bays', async ({ page }) => {
  test.setTimeout(210000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&place=59009&map=places');
  const first = (await state(page)).foot;
  expect(first.x).toBeCloseTo(1735.4, 1);
  expect(first.z).toBeCloseTo(-8647.81, 1);
  const rows = page.locator('#rows');
  const services = rows.locator('.row');
  const pin = page.locator('#pin');
  const openStation = async () => {
    await page.locator('[data-tab="stops"]').click();
    await page.locator('#search').fill('义顺巴士转换站');
    await services.filter({ hasText: '59009' }).locator('button').first().click();
    await expect(pin).toContainText('59009 · 义顺巴士转换站 · 纳福城南翼一层入口');
    await pin.getByRole('button', { name: '经停线路' }).click();
    await expect(rows).toContainText('59072 与 59073 在商场外');
  };
  await openStation();
  const east = services.filter({ hasText: '812B1 · 东环' });
  const west = services.filter({ hasText: '812B3 · 西环' });
  await expect(east).toHaveCount(1);
  await expect(west).toHaveCount(1);
  for (const berth of ['859B3', '860B7']) {
    await expect(services.filter({ hasText: berth })).toHaveCount(1);
  }
  // The station picker only lists departures. The terminal row on
  // each individual route still opens its own rear-door landing.
  await expect(services).toHaveCount(32);
  await expect(services.filter({ hasText: /A[1-4] · 下客区|859T|860T/ })).toHaveCount(0);
  for (const [id, name, count, x, z] of [
    ['59072', 'Yishun Stn Exit E', 8, 1720.43, -8777.63],
    ['59073', 'Opp Yishun Stn', 10, 1716.75, -8698.06],
  ] as const) {
    await rows.getByRole('button', { name: '查看路边站 ' + id + ' ' + name }).click();
    await expect(services).toHaveCount(count);
    await expect(rows).toContainText('YISHUN AVENUE 2');
    await expect(rows).not.toContainText('812B3');
    await expect(services.locator('em').filter({ hasText: /^(169A|858A|965A)$/ })).toHaveCount(0);
    await pin.getByRole('button', { name: '前往', exact: true }).click();
    const foot = (await state(page)).foot;
    expect(foot.waiting).toBe(id);
    expect(foot.x).toBeCloseTo(x, 1);
    expect(foot.z).toBeCloseTo(z, 1);
    await page.keyboard.press('f');
    await rows.getByRole('button', { name: '查看 59009 义顺巴士转换站' }).click();
    await expect(west).toHaveCount(1);
  }
  await west.getByRole('button', { name: '候车' }).click();
  expect((await state(page)).foot.waiting).toBe('59009/B3');
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  expect((await state(page)).foot.waiting).toBe('59009/B3');
  await page.keyboard.press('f');
  await expect(services).toHaveCount(3);
  await west.locator('em').click();
  await expect(page.locator('.departures')).toContainText('812 东环 B1、西环 B3');
  await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
  expect((await state(page)).b).toMatchObject({ no: '812', index: 13, stopId: '59009', auto: true });
  for (const [no, berth] of [['812', 'A3'], ['859T', 'A3'], ['860T', 'A2']]) {
    await enter(page, '&bus=' + no + '&ride=0&time=night');
    await page.keyboard.press('5');
    const end = services.last();
    await expect(end).toContainText('59009');
    await expect(end).toContainText(' · ' + berth);
    await expect(end.getByRole('button', { name: '候车' })).toHaveCount(0);
    await end.locator('.loc').click();
    expect((await state(page)).foot.waiting).toBe('59009/' + berth);
  }
  expect(errors).toEqual([]);
});

test('temporary stops on 851 use the kerb on Rochor Road and the diversion on Thomson Road', async ({ page }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&bus=851&dir=1&ride=0&stop=9&time=day');
  for (const [id, index, label, x, z, services, mode] of [
    ['07551', 15, '福禄寿大厦临时站', 3851.07, 5255.72, 7, '驾驶'],
    ['51011', 24, '汤申路施工改道', 2221.71, 2419.68, 14, '搭乘'],
  ] as const) {
    await page.keyboard.press('5');
    const row = page.locator('#rows .row').filter({ hasText: id });
    await row.getByRole('button', { name: '选为起点' }).click();
    await page.getByRole('button', { name: '步行前往 ' + id + ' 候车区' }).click();
    const wait = (await state(page)).foot;
    expect(wait.waiting).toBe(id);
    expect(wait.x).toBeCloseTo(x, 1);
    expect(wait.z).toBeCloseTo(z, 1);
    expect(wait.y).toBeCloseTo(1.82, 2);
    await page.reload();
    await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
    expect((await state(page)).foot).toMatchObject({ x: wait.x, z: wait.z, waiting: id });
    await page.keyboard.press('f');
    const rows = page.locator('#rows');
    await expect(rows).toContainText(label);
    await expect(rows).toContainText('候车位置距站表参考点');
    const choices = rows.locator('.row em');
    await expect(choices).toHaveCount(services);
    await choices.filter({ hasText: /^851$/ }).click();
    await page.locator('.routeAct button').filter({ hasText: mode }).click();
    const saved = await state(page);
    expect(saved.b).toMatchObject({ no: '851', dir: 1, index, stopId: id, auto: mode === '搭乘' });
    expect(saved.roadRev).toBe(30);
    expect(Math.hypot(saved.car.x - x, saved.car.z - z)).toBeLessThan(5);
  }
  expect(errors).toEqual([]);
});

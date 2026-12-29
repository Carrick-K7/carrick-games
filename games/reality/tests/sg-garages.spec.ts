import { expect, test, type Page } from '@playwright/test';

async function enter(page: Page, city = 'sg') {
  await page.goto('/reality/?city=' + city + '&cpu=1');
  await page.waitForURL(city === 'sg' ? '**/singapore.html*' : '**/bantian.html*');
  await expect(page.locator(city === 'sg' ? '#loader' : '#boot')).toBeHidden({ timeout: 65000 });
}

test('parking references keep simulated bays, old height signs and private sites distinct', async ({ page }) => {
  test.setTimeout(175000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [city, sites] of [
    ['sg', [['SIN', '2021'], ['WDL', 'Woodlands Square'], ['PGL', 'Punggol Central']]],
    ['sz', [['HUA', '未核实访客权限'], ['VAN', '免费时长'], ['CLD', '经营方']]],
  ] as const) {
    await enter(page, city);
    await page.keyboard.press('k');
    await expect(page.locator('#lotSummary')).toBeVisible();
    await page.locator('#lotSummary').click();
    for (const [id, label] of sites) {
      await page.locator('#lotList').selectOption(id);
      await expect(page.locator('#lotInfo')).toContainText(label);
      await expect(page.locator('#lotSummary')).toContainText('现实净高待核');
      expect(await page.locator('#lots').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.locator('#lotsClose').click();
    await expect(page.locator('#lots')).toBeHidden();
  }
});

const sg = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

test('a basement bay survives walking, another map and a new tab before release', async ({ page, context }) => {
  test.setTimeout(230000);
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await enter(page);
  await page.keyboard.press('k');
  await page.locator('#lotList').selectOption('PGB');
  await expect(page.locator('#parkGate')).toContainText('B1');
  await page.locator('#parkNow').click();
  await expect(page.locator('#parkHint')).toContainText('PGB-02');
  const parked = await sg(page);
  expect(parked.car.elev).toBeCloseTo(-3.327);
  expect(parked.car.garage.id).toBe('PGL');
  await page.keyboard.press('f');
  await expect(page.locator('#parkHint')).toContainText('我的车 · B1 PGB-02');
  expect((await sg(page)).foot.garage.id).toBe('PGL');
  await enter(page, 'sz');
  const again = await context.newPage();
  again.on('pageerror', err => errors.push(err.message));
  await again.clock.install();
  await enter(again);
  await expect(again.locator('#parkHint')).toContainText('B1 PGB-02');
  // Returning from another tab can delay the next rendered frame.
  // The saved seat and the available parking action must agree immediately.
  await again.clock.pauseAt(new Date(await again.evaluate(() => Date.now() + 1500)));
  try {
    await again.keyboard.press('f');
    expect((await sg(again)).foot).toBeNull();
    await expect(again.locator('#parkHint')).toContainText('已驻车 · PGB-02');
    await again.keyboard.press('f');
    expect((await sg(again)).foot.garage.id).toBe('PGL');
    await expect(again.locator('#parkHint')).toContainText('我的车 · B1 PGB-02');
    await again.keyboard.press('f');
    expect((await sg(again)).foot).toBeNull();
    await expect(again.locator('#parkHint')).toContainText('已驻车 · PGB-02');
  } finally {
    await again.clock.resume();
  }
  await again.keyboard.press('k');
  await expect(again.locator('#parkHint')).toBeHidden();
  expect((await sg(again)).car.parked).toBeNull();
  await again.keyboard.press('k');
  await again.locator('#lotList').selectOption('PGB');
  await expect(again.locator('#bays button').nth(1)).toContainText('可停放');
  await again.locator('#lotList').selectOption('W57');
  await expect(again.locator('#parkGate')).toContainText('2.15 m');
  await again.locator('#parkGate').click();
  const approach = await sg(again);
  expect(approach.car.garage.aim).toBe('W57-02');
  expect(approach.car.parked).toBeNull();
  await again.close();
  expect(errors).toEqual([]);
});

test('Jurong West 659 connects a real entrance to the simulated L1 practice bays', async ({ page }) => {
  test.setTimeout(165000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install();
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page);
  await page.keyboard.press('k');
  await page.locator('#lotList').selectOption('JM16');
  await page.locator('#lotSummary').click();
  await expect(page.locator('#lotInfo')).toContainText('仅模拟一层');
  await expect(page.locator('#parkGate')).toContainText('2.15 m');
  expect(await page.locator('#lots').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 3000)));
  try {
    await page.locator('#parkGate').click();
    const entry = await sg(page);
    expect(entry.car.parkingAim).toBe('JM16-02');
    expect(entry.car.z).toBeCloseTo(1392.33, 0);
    await page.keyboard.down('w');
    await page.clock.fastForward(2500);
    await page.keyboard.up('w');
    await page.keyboard.down('s');
    await page.clock.fastForward(2500);
    await page.keyboard.up('s');
    const inside = await sg(page);
    expect(inside.car.z).toBeGreaterThan(1399);
    expect(inside.car.parkingAim).toBe('JM16-02');
    expect(inside.car.parked).toBeFalsy();
  } finally {
    await page.clock.resume();
  }
  await page.keyboard.press('k');
  await page.locator('#lotList').selectOption('JM16');
  await page.locator('#parkNow').click();
  await expect(page.locator('#parkHint')).toContainText('JM16-02');
  await page.keyboard.press('f');
  await expect(page.locator('#parkHint')).toContainText('我的车 · L1 JM16-02');
  await page.reload();
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#parkHint')).toContainText('我的车 · L1 JM16-02');
  await page.keyboard.press('f');
  await expect(page.locator('#parkHint')).toContainText('已驻车');
  await page.keyboard.press('k');
  expect((await sg(page)).car.parked).toBeNull();
  expect(errors).toEqual([]);
});

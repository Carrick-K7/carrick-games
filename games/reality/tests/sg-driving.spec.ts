import { expect, test, type Page } from '@playwright/test';
import { checkDeparture } from './departure';

test.use({ viewport: { width: 1080, height: 690 } });

async function enter(page: Page, query = '') {
  await page.goto('/reality/?city=sg&cpu=1' + query);
  await page.waitForURL('**/singapore.html*');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#settings')).toBeVisible();
}

const state = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

test('Woodlands temporary boarding stays on the surface and lists only the chosen berth', async ({ page }) => {
  test.setTimeout(175000);
  await enter(page, '&bus=925A&ride=0');
  await expect(page.locator('#task')).toContainText('B1');
  await page.keyboard.press('5');
  await page.locator('.departures').getByRole('button', { name: '步行前往 47009 B1 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('47009/B1');
  await expect(page.locator('#street')).toContainText('B1');
  await page.keyboard.press('f');
  const choices = page.locator('#rows .row em');
  await expect(choices).toHaveCount(5);
  await expect(choices.filter({ hasText: /^950$/ })).toHaveCount(0);
  await choices.filter({ hasText: /^925A$/ }).click();
  await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
  const passenger = await state(page);
  expect(passenger.b).toMatchObject({ no: '925A', index: 0, auto: true, stopId: '47009' });
  expect(passenger.car.elev).toBeCloseTo(0.072, 2);
});

test('Airline Road separates the public checkpoint from the driver-only cargo loop', async ({ page }) => {
  test.setTimeout(200000);
  await enter(page, '&bus=9&ride=1&stop=39');
  const visitor = await state(page);
  expect(visitor.b).toBeNull();
  expect(visitor.foot.name).toBe('Police Pass Off');
  await enter(page, '&bus=9&ride=0&stop=39');
  const driver = await state(page);
  expect(driver.b).toMatchObject({ no: '9', index: 39, stopId: '95061', auto: false });
  expect(driver.car.z).toBeCloseTo(-3123.2, 0);
  await page.keyboard.press('f');
  await expect(page.locator('#toast')).toContainText('留在驾驶室');
  await page.keyboard.press('5');
  await page.locator('#rows .row').filter({ hasText: '95061' }).locator('.loc').click();
  await expect(page.locator('.departures')).toContainText('访客请在 95131');
  await expect(page.locator('.routeAct')).not.toContainText('搭乘');
  await page.locator('.departures').getByRole('button', { name: '前往门岗 95131' }).click();
  expect((await state(page)).foot.name).toBe('Police Pass Off');
});

test('Gali Batu retains the empty run for the driver and boards at Blk 634 CP', async ({ page }) => {
  test.setTimeout(220000);
  await enter(page, '&bus=75&ride=1&stop=0');
  await expect(page.locator('#task')).toContainText('Blk 634 CP');
  expect((await state(page)).b).toMatchObject({ no: '75', index: 1, stopId: '44069', auto: true });
  await enter(page, '&bus=184&ride=0&stop=0');
  const driver = await state(page);
  expect(driver.b).toMatchObject({ no: '184', index: 1, at: 0, stopId: '44069', auto: false });
  expect(driver.car.open).toBe(false);
  await page.keyboard.press('5');
  const card = page.locator('.departures');
  await expect(card).toContainText('Gali Batu 总站不办理上下客');
  await page.locator('#rows .row').filter({ hasText: '44989' }).locator('.loc').click();
  await card.getByRole('button', { name: '步行前往 44069 候车区' }).click();
  expect((await state(page)).foot.waiting).toBe('44069');
  await page.keyboard.press('f');
  await page.locator('#atlas .row em').filter({ hasText: /^184$/ }).click();
  await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
  expect((await state(page)).b).toMatchObject({ no: '184', index: 1, stopId: '44069', auto: true });
});

test('walk to B7, board 157, ride the return 79 at B4 and resume across cities', async ({ page }) => {
  test.setTimeout(240000);
  await page.clock.install();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const walk = async (gate: number, service: string) => {
    await enter(page, '&time=day&place=bl' + gate);
    await page.keyboard.down('w');
    try {
      await expect(page.locator('#drive')).toContainText('搭乘 ' + service, { timeout: 30000 });
    } finally {
      await page.keyboard.up('w');
    }
    await expect(page.locator('#street')).toContainText('B' + gate);
  };
  await walk(7, '157');
  await checkDeparture(page, async () => {
    await page.keyboard.press('f');
    expect((await state(page)).b.index).toBe(0);
    await page.clock.fastForward(400);
    await expect(page.locator('#task strong')).toHaveText('157');
  }, '2 / 56');
  await walk(4, '199');
  await page.keyboard.press('5');
  await page.locator('#atlas .row em').filter({ hasText: /^79$/ }).click();
  // Start the clock control while the route picker is still open. On a
  // slow render the 4.6 s dwell can expire between reading the HUD and
  // clicking pause. Let the game itself hold the berth across the trip.
  const boarding = { no: '79', index: 27, stopId: '22009' };
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 3000)));
  try {
    await page.locator('.routeAct button').filter({ hasText: '搭乘' }).click();
    await page.clock.fastForward(400);
    await expect(page.locator('#task strong')).toHaveText('79');
    await expect(page.locator('#task small')).toContainText('28 / 57');
    expect((await state(page)).b).toMatchObject({ ...boarding, paused: false });
    await page.locator('#task').click();
    await page.clock.fastForward(7000);
    await expect(page.locator('#task small')).toContainText('继续搭乘');
    expect((await state(page)).b).toMatchObject({ ...boarding, paused: true });
  } finally {
    await page.clock.resume();
  }

  const parked = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('carrick.reality.sz.1')!)?.car?.parked);
  await page.goto('/reality/?city=sz&cpu=1');
  await page.waitForURL('**/bantian.html*');
  await expect(page.locator('#boot')).toBeHidden({ timeout: 65000 });
  await page.keyboard.press('k');
  await page.locator('#lotList').selectOption('CLD');
  await page.locator('#bays button').nth(2).click();
  await page.locator('#parkNow').click();
  await expect.poll(parked).toBe('CLD-03');
  await page.reload();
  await expect(page.locator('#boot')).toBeHidden({ timeout: 65000 });
  expect(await parked()).toBe('CLD-03');
  await enter(page);
  await expect(page.locator('#task strong')).toHaveText('79');
  expect((await state(page)).b).toMatchObject({ ...boarding, paused: true });
  expect(await parked()).toBe('CLD-03');
  expect(errors).toEqual([]);
});

test('Singapore bus produces audio on the first keyboard gesture and silences it while paused', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = new Proxy(connect, {
      apply(original, source: AudioNode, args) {
        if (args[0] instanceof AudioDestinationNode) {
          const meter = source.context.createAnalyser();
          meter.fftSize = 2048;
          Reflect.apply(original, source, [meter]);
          Object.assign(window, { meter });
        }
        return Reflect.apply(original, source, args);
      },
    });
  });
  const rms = () =>
    page.evaluate(() => {
      const meter = (window as Window & { meter?: AnalyserNode }).meter;
      if (!meter) return -1;
      const a = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(a);
      return Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    });
  await enter(page, '&bus=179&ride=0&time=day');
  await expect(page.locator('#task')).toContainText('179');
  await page.keyboard.press('t');
  await expect(page.locator('#pickup')).toContainText('开门');
  await expect.poll(rms).toBeGreaterThan(0.005);
  await page.keyboard.down('w');
  await expect.poll(() => page.locator('#speed').evaluate(el => Number(el.textContent)), { timeout: 15000 }).toBeGreaterThan(4);
  await page.keyboard.up('w');
  await page.keyboard.press('v');
  await expect.poll(rms).toBeGreaterThan(0.005);
  await page.keyboard.press('n');
  await expect.poll(rms).toBe(0);
  await page.locator('#sound').click();
  await expect.poll(rms).toBeGreaterThan(0.005);
  await page.keyboard.press('Escape');
  await page.locator('#tabWorld').click();
  await expect.poll(rms).toBe(0);
  await page.locator('#volume').press('Home');
  await expect(page.locator('#volValue')).toHaveText('0%');
  await page.locator('#volume').press('End');
  await expect(page.locator('#volValue')).toHaveText('100%');
  await page.locator('#close').click();
  await expect.poll(rms).toBeGreaterThan(0.005);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(rms).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(rms).toBeGreaterThan(0.005);
  expect(errors).toEqual([]);
});

test('Singapore garage, input handover, responsive tabs and save restoration', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await enter(page, '&place=bay&car=e200&time=day');
  expect((await state(page)).car.spec).toBe('e200');
  await expect(page.locator('#pickup')).toBeHidden();
  await page.keyboard.press('g');
  await expect(page.getByRole('tab')).toHaveCount(5);
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(page.locator('#modelTitle')).toHaveText('Mercedes-Benz E 200');
  await expect(page.locator('#dimensions')).toContainText('2961');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#keyboard')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('End');
  await expect(page.locator('#aboutPage')).toBeVisible();
  await page.keyboard.press('Home');
  await page.locator('[data-car=carrera]').click();
  await expect(page.locator('#modelTitle')).toHaveText('Porsche 911 Carrera');
  await expect(page.locator('#dimensions')).toContainText('2450');
  const pixels = () =>
    page.locator('#showroom').evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let red = 0;
      for (let i = 0; i < data.length; i += 16) if (data[i] > 125 && data[i] > 2 * data[i + 1]) red++;
      return red;
    });
  await expect.poll(pixels).toBeGreaterThan(500);
  const before = await pixels();
  await page.locator('#angles button').nth(1).click();
  await expect.poll(pixels).not.toBe(before);
  await page.locator('#showroom').press('ArrowLeft');
  await expect(page.locator('#angles [aria-pressed=true]')).toHaveCount(0);
  await page.locator('#chooseCar').click();
  expect((await state(page)).car.spec).toBe('carrera');
  await page.keyboard.press('4');
  expect((await state(page)).car.spec).toBe('jazz');
  await page.keyboard.press('b');
  await expect(page.locator('#inputMode')).toContainText('鼠标');
  await page.mouse.move(385, 320);
  await page.mouse.move(660, 320);
  await page.keyboard.down('w');
  await expect.poll(() => page.locator('#speed').evaluate(el => Number(el.textContent)), { timeout: 12000 }).toBeGreaterThan(3);
  await page.keyboard.press('g');
  const driving = await state(page);
  expect(driving.car.steer).toBeGreaterThan(0);
  expect(driving.mouse).toBe(true);
  expect(await page.locator('#city').evaluate(c => c.hasPointerCapture(1))).toBe(false);
  await page.keyboard.up('w');
  for (const [width, height] of [[390, 844], [820, 390]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#chooseCar')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#modelTitle')).toHaveText('Honda Jazz Crosstar');
    await expect(page.locator('#dimensions')).toContainText('2531');
    for (const tab of ['Control', 'World', 'Keys', 'About', 'Garage']) {
      await page.locator('#tab' + tab).click();
      await expect(page.getByRole('tabpanel')).toHaveCount(1);
      expect(await page.locator('#prefPages').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    }
  }
  await page.locator('#tabControl').click();
  await page.locator('#sensitivity').press('End');
  await page.locator('#keyboard').click();
  await expect(page.locator('#sensitivity')).toBeDisabled();
  await page.locator('#mouse').click();
  await page.locator('#close').click();
  await enter(page);
  const saved = await state(page);
  expect(saved).toMatchObject({ car: { spec: 'jazz', v: 0, steer: 0 }, mouse: true, sensitivity: 180 });
  await page.keyboard.press('b');
  await expect(page.locator('#inputMode')).toContainText('键盘');
  for (const [width, height] of [[390, 844], [640, 360]]) {
    await page.setViewportSize({ width, height });
    const gaps = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const mode = rect('#inputMode'), pedal = rect('[data-k=KeyW]'), meter = rect('#counter');
      return [meter.top - mode.bottom, Math.max(mode.top - pedal.bottom, pedal.top - meter.bottom)];
    });
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(4);
  }
  await page.setViewportSize({ width: 820, height: 390 });
  await page.keyboard.press('1');
  await expect(page.locator('#pickup')).toBeVisible();
  await page.keyboard.press('5');
  await expect(page.locator('#atlas')).toBeVisible();
  expect(errors).toEqual([]);
});

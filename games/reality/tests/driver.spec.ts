import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1080, height: 690 } });

const saved = (page: Page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('carrick.reality.sg.1')!));

async function voices(page: Page) {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.assign(window, { calls });
    Object.defineProperty(window, 'speechSynthesis', { value: {
      getVoices: () => [
        { lang: 'en-SG', localService: false },
        { lang: 'en-US', localService: true },
        { lang: 'zh-CN', localService: true },
      ],
      speak: (u: SpeechSynthesisUtterance) => calls.push(u.voice!.lang + ' ' + u.text),
      cancel: () => calls.push('cancel'),
    } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class {
      text: string;
      constructor(text: string) { this.text = text; }
    } });
  });
}
const lastCall = (page: Page) => page.evaluate(() =>
  (window as Window & { calls?: string[] }).calls?.at(-1) ?? '');

test('driver controls in Singapore separate looking, steering and pedals', async ({ page }) => {
  test.setTimeout(145000);
  await page.goto('/reality/?city=sg&cpu=1&place=bay&car=e200&time=day');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#gear')).toHaveText('1');
  await page.mouse.move(480, 348);
  await page.mouse.move(560, 305);
  await page.keyboard.press('g');
  const look = await saved(page);
  expect(look.pan).toBeGreaterThan(0);
  expect(look.tilt).toBeLessThan(0);
  expect(look.car.steer).toBe(0);
  await page.locator('#close').click();
  await page.mouse.move(548, 307);
  await page.mouse.down();
  await page.mouse.move(458, 387);
  await page.mouse.up();
  await page.keyboard.press('g');
  const drag = await saved(page);
  expect(drag.pan).toBeLessThan(look.pan);
  expect(drag.tilt).toBeGreaterThan(look.tilt);
  await page.locator('#close').click();
  await page.keyboard.press('b');
  await page.mouse.move(760, 310);
  await page.mouse.down();
  await expect.poll(async () => (await saved(page)).car.steer, { timeout: 11000 }).toBeGreaterThan(0);
  await expect(page.locator('#speed')).toHaveText('0');
  await page.mouse.up();
  await page.mouse.move(540, 310);
  await page.keyboard.press('Shift');
  await expect(page.locator('#gear')).toHaveText('2');
  await page.keyboard.down('w');
  await expect.poll(async () => Number(await page.locator('#speed').innerText())).toBeGreaterThan(3);
  await page.keyboard.down('s');
  await expect(page.locator('#speed')).toHaveText('0');
  await page.keyboard.up('w');
  await expect.poll(async () => (await saved(page)).car.brake, { timeout: 10000 }).toBe(true);
  await expect(page.locator('#speed')).toHaveText('0');
  await page.keyboard.up('s');
  for (const gear of ['1', 'N', 'R']) {
    await page.keyboard.press('Control');
    await expect(page.locator('#gear')).toHaveText(gear);
  }
  await page.keyboard.down('w');
  await expect.poll(async () => Number(await page.locator('#speed').innerText())).toBeGreaterThan(2);
  await page.keyboard.up('w');
  await page.keyboard.press('g');
  expect((await saved(page)).car.v).toBeLessThan(0);
});

test('driver controls on bus 179 flash and cancel indicators and call the next stop', async ({ page }) => {
  test.setTimeout(130000);
  await voices(page);
  await page.clock.install();
  await page.goto('/reality/?city=sg&cpu=1&bus=179&ride=0&time=day');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 65000 });
  await expect(page.locator('#signals')).toBeVisible({ timeout: 65000 });
  const left = page.locator('#leftTurn'), right = page.locator('#rightTurn');
  // At a 900 ms period, polling a slow software frame can repeatedly
  // sample the dark half. Drive real game frames inside each half-cycle.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 3000)));
  try {
    await page.keyboard.press('q');
    await page.clock.fastForward(200);
    await expect(left).toHaveAttribute('aria-pressed', 'true');
    await expect(left).toHaveClass(/lit/);
    await expect(left.locator('svg')).toHaveCSS('filter', /drop-shadow/);
    await expect(right).not.toHaveClass(/lit/);
    await page.clock.fastForward(400);
    await expect(left).toHaveAttribute('aria-pressed', 'true');
    await expect(left).not.toHaveClass(/lit/);
    await expect(left.locator('svg')).toHaveCSS('filter', 'none');
    await page.clock.fastForward(400);
    await expect(left).toHaveClass(/lit/);
    await page.keyboard.press('e');
    await page.clock.fastForward(200);
    await expect(right).toHaveAttribute('aria-pressed', 'true');
    await expect(right).toHaveClass(/lit/);
    await expect(left).toHaveAttribute('aria-pressed', 'false');
    await expect(left).not.toHaveClass(/lit/);
  } finally {
    await page.clock.resume();
  }
  await right.click();
  await expect(right).toHaveAttribute('aria-pressed', 'false');
  await expect(right).not.toHaveClass(/lit/);
  await page.keyboard.press('t');
  await expect.poll(() => lastCall(page), { timeout: 15000 }).toMatch(/^en-US Next stop\. /);
  await page.keyboard.press('n');
  await expect.poll(() => lastCall(page)).toBe('cancel');
  await page.keyboard.press('n');
  // Reopening at the previous stop must not announce arrival at the next one.
  await page.keyboard.press('t');
  await page.keyboard.press('r');
  await expect.poll(() => lastCall(page)).toMatch(/^en-US Next stop\. /);
  await page.keyboard.press('Escape');
  await expect.poll(() => lastCall(page)).toBe('cancel');
  await page.locator('#close').click();
  for (const [width, height] of [[320, 600], [390, 844], [510, 336], [552, 336], [640, 360]]) {
    await page.setViewportSize({ width, height });
    await expect(left).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#shiftDown')).toBeInViewport({ ratio: 1 });
    const overlap = await page.evaluate(() => {
      const rect = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      return ['signals', 'counter'].some(id => ['mini', 'actions'].some(other => {
        const a = rect(id), b = rect(other);
        return a.left < b.right && a.top < b.bottom && a.bottom > b.top;
      }));
    });
    expect(overlap).toBe(false);
  }
});

test('driver controls in Shenzhen support bus announcements and sequential shifting', async ({ page }) => {
  test.setTimeout(120000);
  await voices(page);
  await page.goto('/reality/?city=sz&cpu=1&bus=M198');
  await expect(page.locator('#boot')).toBeHidden({ timeout: 65000 });
  await page.keyboard.press('r');
  await expect.poll(() => lastCall(page)).toMatch(/^zh-CN .+到了/);
  await page.keyboard.press('t');
  await expect.poll(() => lastCall(page), { timeout: 12000 }).toMatch(/^zh-CN 下一站/);
  for (const [key, gear] of [['Shift', '2'], ['Control', '1'], ['Control', 'N'], ['Control', 'R']]) {
    await page.keyboard.press(key);
    await expect(page.locator('#gear')).toHaveText(gear);
  }
  // Resize before the first driving gesture enters fullscreen.
  for (const [width, height] of [[320, 600], [390, 844], [640, 360]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#shiftUp')).toBeInViewport({ ratio: 1 });
    const layout = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return { gap: box('.guide').top - box('#shiftPad').bottom, height: box('#service').height };
    });
    expect(layout.gap).toBeGreaterThan(0);
    expect(layout.height).toBeLessThan(height / 2);
  }
  await page.locator('#shiftUp').click();
  await expect(page.locator('#shiftGear')).toHaveText('N');
  await page.keyboard.press('Control');
  await expect(page.locator('#gear')).toHaveText('R');
  await page.keyboard.down('w');
  await expect.poll(async () => Number(await page.locator('#number').textContent())).toBeGreaterThan(1);
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await expect(page.locator('#number')).toHaveText('0');
  await page.keyboard.up('s');
});

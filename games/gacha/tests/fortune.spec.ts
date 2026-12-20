import { expect, test, type Page } from '@playwright/test';

const screen = (page: Page) => page.locator('#gameCanvas');
const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gacha-stats') ?? 'null'));
const dollars = (amount: number) => '$' + amount.toLocaleString('en-US');

async function start(page: Page, lang = 'zh') {
  await page.addInitScript(language => localStorage.setItem('cg:gacha:lang', language), lang);
  await page.goto('/fortune/');
  await expect(screen(page)).toHaveAttribute('data-game-running', 'true');
  await expect(page.getByTestId('gacha-case')).toBeVisible();
}

test('the upgrade preserves issued dollars, comparisons and simulated orders never spend them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await page.evaluate(() => {
    localStorage.setItem('gacha-stats', JSON.stringify({
      totalPulls: 102, itemCounts: { glock18: 100, awp: 1, 'knife-butterfly': 1 },
      tierCounts: { milspec: 100, covert: 1, rarespecial: 1 },
      history: [{ itemId: 'awp', tierId: 'covert', at: 1000 }],
      wealth: { total: 1375000, earned: { case: 1375000 }, rounds: { case: 102 },
        history: [{ mode: 'case', itemId: 'awp', amount: 350000, at: 1000 }] },
    }));
    localStorage.setItem('other-game-save', 'intact');
  });
  await page.reload();
  const balance = page.locator('[data-value="balance"]');
  await expect(balance).toHaveText('$1,458,000');
  await expect(page.locator('[data-value="today"]')).toHaveText('+$83,000');
  const saved = await state(page);
  await balance.click();
  await expect(page.getByTestId('fortune-balance')).toHaveText('$1,458,000');
  await expect(page.getByTestId('equivalent-gold')).toContainText('kg');
  await expect(page.getByTestId('equivalent-bitcoin')).toContainText('BTC');
  await expect(page.getByTestId('equivalent-cash')).toContainText('14,580');
  await expect(page.getByTestId('equivalent-bars')).toContainText('13 块');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('wealth-buying')).toHaveAttribute('aria-pressed', 'true');
  const car = page.locator('[data-product="car"]');
  await expect(car).toContainText('可买 12 辆');
  await expect(page.locator('[data-product="island"]')).toContainText('暂时买不起');
  await page.getByTestId('affordable-only').check();
  await expect(page.locator('[data-product="island"]')).toBeHidden();
  const add = (id: string) => page.locator(`[data-product="${id}"] button`).last();
  await add('car').click();
  await add('car').click();
  await add('luxury').click();
  await add('luxury').click();
  await expect(page.locator('[data-total]')).toHaveText('$1,440,200');
  await expect(page.locator('[data-remainder]')).toHaveText('$17,800');
  await expect(add('car')).toBeDisabled();
  await page.keyboard.press('s');
  await expect(page.getByTestId('wealth-wall')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-total]')).toHaveText('$1,440,200');
  await page.keyboard.press('s');
  await expect(page.getByTestId('wealth-wall')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('wealth-buying').click();
  await car.getByRole('button').first().click();
  await expect(add('car')).toBeEnabled();
  await page.getByTestId('clear-list').click();
  await expect(page.locator('[data-remainder]')).toHaveText('$1,458,000');
  await page.getByTestId('wealth-stats').click();
  await expect(page.locator('.ft-log')).not.toContainText('AWP');
  await expect(page.locator('.ft-log')).toContainText('+$350,000');
  await page.reload();
  await expect(balance).toHaveText('$1,458,000');
  expect(await state(page)).toEqual(saved);
  expect(await page.evaluate(() => localStorage.getItem('other-game-save'))).toBe('intact');
});

test('first touch pays for the scratch ticket once, with the same foil after help, resize and wealth browsing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, 'en');
  const initial = await state(page);
  await page.getByTestId('gacha-scratch').click();
  const foil = page.getByTestId('scratch-foil');
  const result = page.getByTestId('scratch-result');
  const balance = page.locator('[data-value="balance"]');
  const cells = page.locator('.ftg-amounts b');
  const readFoil = () => foil.evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!;
    return [.15, .80].map(x => ctx.getImageData(canvas.width * x, canvas.height / 2, 1, 1).data[3]);
  });
  await expect(balance).toHaveText('$1,000');
  expect(await cells.allTextContents()).toEqual(['', '', '']);
  expect(await state(page)).toEqual(initial);
  const p = (await foil.boundingBox())!;
  await page.mouse.move(p.x + 12, p.y + p.height * .5);
  await page.mouse.down();
  const paid = await state(page);
  const original = await cells.allTextContents();
  const sum = original.reduce((n, s) => n + Number(s.replace(/[$,]/g, '')), 0);
  expect(paid.wealth.rounds.scratch).toBe(1);
  expect(paid.wealth.history[0]).toMatchObject({ mode: 'scratch', amount: sum, cost: 20 });
  expect(paid.wealth.total).toBe(1000 + sum - 20);
  await page.mouse.move(p.x + p.width * .32, p.y + p.height * .5, { steps: 6 });
  expect(await readFoil()).toEqual([0, 255]);
  await expect(balance).toHaveText('$980');
  expect(await result.getAttribute('data-dollars')).toBeNull();
  await page.keyboard.press('?');
  await expect(screen(page)).toHaveAttribute('data-game-presentation', 'paused');
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-game-presentation', 'active');
  await page.mouse.move(p.x + p.width, p.y + p.height * .5);
  await page.getByTestId('gacha-wealth').click();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByTestId('gacha-back').click();
  await expect(foil).toBeVisible();
  expect(await readFoil()).toEqual([0, 255]);
  expect(await cells.allTextContents()).toEqual(original);
  expect(await state(page)).toEqual(paid);
  const next = (await foil.boundingBox())!;
  await page.mouse.move(next.x + next.width * .30, next.y + next.height / 2);
  await page.mouse.down();
  await page.mouse.move(next.x + next.width * .99, next.y + next.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(result).toHaveAttribute('data-dollars', String(sum));
  await expect(result).toHaveText(dollars(sum));
  await expect(balance).toBeVisible();
  await expect(balance).toHaveText(dollars(paid.wealth.total));
  await page.getByTestId('gacha-wealth').click();
  await page.getByTestId('gacha-back').click();
  await expect(page.getByTestId('scratch-next')).toBeVisible();
  await page.getByTestId('scratch-next').click();
  expect(await state(page)).toEqual(paid);
  expect(await cells.allTextContents()).toEqual(['', '', '']);
  await page.getByTestId('scratch-reveal').focus();
  await page.keyboard.press('Enter');
  await expect(result).toHaveAttribute('data-dollars', /^\d+$/);
  const secondSum = Number(await result.getAttribute('data-dollars'));
  const saved = await state(page);
  expect(saved.wealth.rounds.scratch).toBe(2);
  expect(saved.wealth.total).toBe(1000 + sum + secondSum - 40);
  expect(saved.wealth.spent.scratch).toBe(40);
  expect(saved.wealth.earned.scratch).toBe(sum + secondSum);
  expect(saved.totalPulls).toBe(0);
  await page.reload();
  await expect(balance).toHaveText(dollars(saved.wealth.total));
});

test('dice stay hidden until a guess and every round debits exactly one ticket across all three games', async ({ page }) => {
  await start(page);
  await screen(page).focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('gacha-open')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(screen(page)).toHaveAttribute('data-gacha-screen', 'unlock');
  const opened = await state(page);
  const box = opened.wealth.history.find((row: {mode: string}) => row.mode === 'case');
  const reward = box.amount;
  const awards = reward === 20_000 ? 1 : 0;
  expect(box).toMatchObject({ mode: 'case', cost: 50 });
  expect(opened.wealth.total).toBe(1000 + reward - 50 + awards * 500);
  await page.keyboard.press('Escape');
  await page.keyboard.press('2');
  await page.getByTestId('scratch-reveal').click();
  const ticket = Number(await page.getByTestId('scratch-result').getAttribute('data-dollars'));
  await page.getByTestId('gacha-back').click();
  await page.keyboard.press('3');
  const first = page.getByTestId('dice-first');
  const second = page.getByTestId('dice-second');
  let total = opened.wealth.total + ticket - 20;
  let diceGross = 0;
  for (const [i, choice] of ['seven', 'high', 'low'].entries()) {
    if (i) await page.getByTestId('dice-next').click();
    expect(await first.getAttribute('data-value')).toBeNull();
    expect(await second.getAttribute('data-value')).toBeNull();
    await page.keyboard.press('c');
    await expect(screen(page)).toHaveAttribute('data-gacha-screen', 'wealth');
    await page.keyboard.press('Escape');
    await expect(screen(page)).toHaveAttribute('data-gacha-screen', 'dice');
    expect(await first.getAttribute('data-value')).toBeNull();
    expect(await second.getAttribute('data-value')).toBeNull();
    expect((await state(page)).wealth.total).toBe(total);
    await page.getByTestId('dice-' + choice).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await expect(first).toHaveAttribute('data-value', /^[1-6]$/);
    await expect(second).toHaveAttribute('data-value', /^[1-6]$/);
    for (const die of [first, second]) {
      await expect(die.locator('.ftg-side:visible i')).toHaveCount(Number(await die.getAttribute('data-value')));
    }
    const sum = Number(await first.getAttribute('data-value')) + Number(await second.getAttribute('data-value'));
    const answer = sum < 7 ? 'low' : sum === 7 ? 'seven' : 'high';
    const amount = answer === choice ? (sum === 7 ? 165 : 66) : 0;
    await expect(page.getByTestId('dice-result')).toHaveAttribute('data-dollars', String(amount));
    await expect(page.getByTestId('dice-result').locator('.ftg-prize')).toHaveText(dollars(amount));
    await expect(page.getByTestId('dice-result')).not.toContainText(/净额|[-−]\s*\$/);
    total += amount - 30;
    diceGross += amount;
    const { wealth } = await state(page);
    expect(wealth.total).toBe(total);
    expect(wealth.history).toHaveLength(i + 3 + awards);
    expect(wealth.history[0]).toMatchObject({ mode: 'dice', amount, cost: 30 });
    expect(wealth.rounds).toEqual({ case: 1, scratch: 1, dice: i + 1 });
    expect(wealth.earned).toEqual({ case: reward, scratch: ticket, dice: diceGross });
    expect(wealth.spent).toEqual({ case: 50, scratch: 20, dice: (i + 1) * 30 });
  }
  await page.reload();
  await expect(page.locator('[data-value="balance"]')).toHaveText(dollars(total));
  await page.getByTestId('gacha-wealth').click();
  await page.getByTestId('wealth-stats').click();
  await expect(page.locator('.ft-log > div')).toHaveCount(5 + awards);
});

test('zero prizes stay at $0 while the balance and activity reflect both paid tickets', async ({ page }) => {
  // Three empty spots followed by a roll of 1 + 1.
  await page.addInitScript(() => { Math.random = () => .1; });
  await start(page);
  await page.getByTestId('gacha-scratch').click();
  await page.getByTestId('scratch-reveal').click();
  await expect(page.getByTestId('scratch-result')).toHaveText('$0');
  await expect(page.locator('.ftg-price')).toHaveText('已付 $20');
  await page.getByTestId('gacha-back').click();
  await page.getByTestId('gacha-dice').click();
  await page.getByTestId('dice-high').click();
  await expect(page.getByTestId('dice-result')).toHaveText('1 + 1 = 2 · 未中 $0');
  await expect(page.locator('.ftg-price')).toHaveText('已付 $30');
  await page.getByTestId('gacha-back').click();
  await expect(page.locator('[data-value=balance]')).toHaveText('$950');
  await expect(page.locator('[data-value=today]')).toHaveText('减少 $50');
  await page.getByTestId('gacha-wealth').click();
  await page.getByTestId('wealth-stats').click();
  await expect(page.locator('.ft-log small')).toHaveText(['奖金 $0 · 票价 $30', '奖金 $0 · 票价 $20']);
  await expect(page.locator('.ft-log b')).toHaveText(['减少 $30', '减少 $20']);
});

test.describe('touch and keyboard alternatives', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
  test('a phone can reveal, change game, scroll the catalogue and return to a settled round', async ({ page }) => {
    await start(page, 'en');
    await page.getByTestId('gacha-scratch').tap();
    await page.getByTestId('scratch-reveal').tap();
    const prize = Number(await page.getByTestId('scratch-result').getAttribute('data-dollars'));
    expect((await state(page)).wealth.total).toBe(1000 - 20 + prize);
    await page.getByTestId('gacha-back').tap();
    await page.getByTestId('gacha-dice').tap();
    await page.getByTestId('dice-seven').tap();
    const saved = await state(page);
    await page.getByTestId('gacha-wealth').tap();
    await page.getByTestId('wealth-buying').tap();
    const last = page.locator('[data-product="arena"]');
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    expect(await page.locator('.ft-center').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
    await page.getByTestId('gacha-back').tap();
    await expect(page.getByTestId('dice-next')).toBeVisible();
    expect(await state(page)).toEqual(saved);
  });

  test('a fast touch swipe reveals once and the next single tap opens wealth', async ({ page }) => {
    await start(page);
    await page.getByTestId('gacha-scratch').tap();
    const foil = page.getByTestId('scratch-foil');
    const box = (await foil.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const point = (fraction: number) => [{ id: 1, x: box.x + fraction * box.width, y: box.y + box.height / 2 }];
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(.04) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(.96) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.getByTestId('gacha-wealth').tap();
      await expect(screen(page)).toHaveAttribute('data-gacha-screen', 'wealth');
    } finally {
      await cdp.detach();
    }
    await page.getByTestId('gacha-back').tap();
    await expect(page.getByTestId('scratch-next')).toBeVisible();
    const { wealth } = await state(page);
    expect(wealth.rounds.scratch).toBe(1);
    expect(wealth.spent.scratch).toBe(20);
    await expect(page.getByTestId('scratch-result')).toHaveAttribute('data-dollars', String(wealth.earned.scratch));
  });
});

test('single totals preview freely, roll once, pause in place and count the payout after landing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { Math.random = () => .1; });
  await start(page);
  const balance = page.locator('[data-value=balance]');
  const id = (name: string) => page.getByTestId('dice-' + name);
  await page.getByTestId('gacha-dice').click();
  await id('group-sum').click();
  await id('sum-5').click();
  await expect(id('exact')).toContainText('$247');
  await id('sum-2').click();
  await expect(id('exact')).toContainText('$990');
  await expect(id('exact')).toContainText('33×');
  await expect(balance).toHaveText('$1,000');
  const tray = page.locator('.ftg-tray');
  const startY = (await tray.boundingBox())!.y;
  await id('exact').evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await page.keyboard.press('?');
  await expect(screen(page)).toHaveAttribute('data-game-presentation', 'paused');
  await expect(balance).toHaveText('$970');
  await expect(id('exact')).toBeDisabled();
  await expect(id('first')).not.toHaveAttribute('data-value');
  await expect(id('result')).not.toHaveAttribute('data-dollars');
  const rotations = () => page.locator('.ftg-cube').evaluateAll(cubes => cubes.map(node => getComputedStyle(node).transform));
  const frozen = await rotations();
  expect(frozen).toHaveLength(2);
  await page.waitForTimeout(120);
  expect(await rotations()).toEqual(frozen);
  await page.keyboard.press('Escape');
  await expect.poll(rotations).not.toEqual(frozen);
  await expect(id('result')).toHaveAttribute('data-dollars', '990');
  await expect(id('first')).toHaveAttribute('data-value', '1');
  await expect(id('second')).toHaveAttribute('data-value', '1');
  for (const die of [id('first'), id('second')]) {
    await expect(die.locator('.ftg-side:visible')).toHaveCount(1);
    await expect(die.locator('.ftg-side:visible i')).toHaveCount(1);
  }
  expect((await tray.boundingBox())!.y).toBeCloseTo(startY, 0);
  await expect(page.locator('.ft-gain')).toHaveText('+$990');
  await expect(balance).toHaveText('$1,960');
  await expect(page.locator('.ft-gain')).toBeHidden();
  const { wealth } = await state(page);
  expect(wealth.rounds.dice).toBe(1);
  expect(wealth.spent.dice).toBe(30);
  await id('next').click();
  await id('group-parity').click();
  await id('pair').click();
  await expect(id('result')).toHaveAttribute('data-dollars', '165');
  await expect(balance).toHaveText('$2,095');
});

test('the embedded currency face aligns dollars with tabular figures and separates each fare', async ({ page }) => {
  await start(page);
  const result = await page.evaluate(async () => {
    const c = document.createElement('canvas').getContext('2d')!;
    const measures = [];
    for (const family of ['Fortune Currency', 'Fortune Currency Text']) {
      const font = '700 100px "' + family + '"';
      const faces = await document.fonts.load(font, '$0123456789');
      c.font = font;
      const boxes = Array.from('$0123456789', digit => c.measureText(digit));
      measures.push({
        loaded: faces.length,
        advance: c.measureText('$1,234,567.89').width,
        widths: new Set(boxes.map(box => box.width)).size,
        top: Math.abs(boxes[0].actualBoundingBoxAscent - boxes[1].actualBoundingBoxAscent),
        bottom: Math.abs(boxes[0].actualBoundingBoxDescent - boxes[1].actualBoundingBoxDescent),
      });
    }
    return { measures, titles: (await document.fonts.load('700 20px "Fortune Display"', '宝石秘匣')).length,
      separate: Array.from(document.querySelectorAll('.ft-entry')).every(el =>
        el.querySelector('small')!.getBoundingClientRect().top >= el.querySelector('span')!.getBoundingClientRect().bottom) };
  });
  expect(result.titles).toBe(1);
  expect(result.measures[0].advance).toBeCloseTo(result.measures[1].advance, 3);
  await expect(page.locator('[data-value=balance]')).toHaveCSS('font-family', /^"Fortune Currency",/);
  await expect(page.locator('.ft-cost').first()).toHaveCSS('font-family', /^"Fortune Currency Text",/);
  expect(result.separate).toBeTruthy();
  for (const row of result.measures) {
    expect(row.loaded).toBe(1);
    expect(row.widths).toBe(1);
    expect(row.top).toBeLessThanOrEqual(1);
    expect(row.bottom).toBeLessThanOrEqual(1);
  }
});

test('each settled die shows exactly its rolled pips, including with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    Math.random = () => (Number(document.documentElement?.dataset.roll ?? 1) - .5) / 6;
  });
  await start(page);
  await page.getByTestId('gacha-dice').click();
  await page.getByTestId('dice-group-parity').click();
  for (let value = 1; value <= 6; value++) {
    if (value > 1) await page.getByTestId('dice-next').click();
    await page.evaluate(n => { document.documentElement.dataset.roll = String(n); }, value);
    await page.getByTestId('dice-pair').click();
    await expect(page.getByTestId('dice-result')).toHaveAttribute('data-dollars', '165');
    for (const name of ['first', 'second']) {
      const die = page.getByTestId('dice-' + name);
      await expect(die).toHaveAttribute('data-value', String(value));
      await expect(die.locator('.ftg-side:visible')).toHaveCount(1);
      await expect(die.locator('.ftg-side:visible i')).toHaveCount(value);
    }
  }
});

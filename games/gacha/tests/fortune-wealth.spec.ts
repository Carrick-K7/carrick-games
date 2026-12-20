import { test, expect, type Page } from '@playwright/test';
import { scriptDraws } from './draws';

const wallet = (page: Page) => page.locator('[data-value=balance]');
const save = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('gacha-stats')!).wealth);
async function start(page: Page, words: number[] = []) {
  await scriptDraws(page, words);
  await page.addInitScript(() => localStorage.setItem('cg:gacha:lang', 'zh'));
  await page.goto('/fortune/');
  await expect(page.getByTestId('gacha-case')).toBeVisible();
}

async function setFactor(page: Page, n: number) {
  await page.getByTestId('leverage').click();
  await page.getByTestId('leverage-input').fill(String(n));
  await page.getByTestId('leverage-apply').click();
  await expect(page.getByTestId('leverage')).toHaveText(new RegExp(n + '×'));
}

test('opposite choices and different stakes evaluate the same two dice', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, [2, 5, 2, 5]);
  const id = (name: string) => page.getByTestId(name);
  await id('gacha-dice').click();
  await id('dice-high').click();
  await expect(id('dice-result')).toContainText('3 + 6 = 9');
  await expect(id('dice-result')).toHaveAttribute('data-dollars', '66');
  await id('dice-next').click();
  await id('dice-group-sum').click();
  await id('dice-sum-12').click();
  await id('dice-group-range').click();
  await setFactor(page, 7);
  await id('dice-low').click();
  await expect(id('dice-result')).toContainText('3 + 6 = 9');
  await expect(id('dice-result')).toHaveAttribute('data-dollars', '0');
  expect(await save(page)).toMatchObject({ total: 826, rounds: { dice: 2 }, spent: { dice: 240 } });
});

for (const [mode, action] of [['case', 'gacha-open'], ['scratch', 'scratch-reveal'], ['dice', 'dice-low']]) {
  test(`an interrupted ${mode} draw costs nothing and can be retried`, async ({ page }) => {
    await start(page, [1]);
    const before = await save(page);
    await page.getByTestId('gacha-' + mode).click();
    const button = page.getByTestId(action);
    await button.click();
    await expect(page.getByRole('alert')).toHaveText('暂时不能开奖，未扣费');
    await expect(wallet(page)).toHaveText('$1,000');
    expect(await save(page)).toEqual(before);
    await page.evaluate(() => Reflect.deleteProperty(crypto, 'getRandomValues'));
    await button.click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect((await save(page)).rounds[mode]).toBe(1);
  });
}

test('an exact-cost miss reaches zero and stays there in the single browser save', async ({ page }) => {
  await page.setViewportSize({width:320,height:568});
  await start(page, [0, 0, 0]);
  await page.getByTestId('gacha-scratch').click();
  await page.getByTestId('leverage').click();
  const input = page.getByTestId('leverage-input');
  for (const value of ['0','1.2','51','-1']) {
    await input.fill(value);
    await expect(page.getByTestId('leverage-apply')).toBeDisabled();
  }
  await input.press('Escape');
  await expect(page.getByTestId('scratch-reveal')).toContainText('$20');
  await setFactor(page, 50);
  await expect(page.getByTestId('scratch-reveal')).toContainText('$1,000');
  await page.getByTestId('scratch-reveal').click();
  await expect(wallet(page)).toHaveText('$0');
  await expect(page.getByTestId('scratch-next')).toBeDisabled();
  await page.reload();
  await page.keyboard.press('Shift+R');
  await expect(wallet(page)).toHaveText('$0');
  for (const mode of ['case','scratch','dice']) await expect(page.getByTestId('gacha-' + mode)).toBeDisabled();
  expect(await save(page)).toMatchObject({total:0, honors:0, curve:[1000,0], spent:{scratch:1000}});
  await expect(page.getByRole('button', {name: /新建存档|重置存档|重新开始/})).toHaveCount(0);
});

test('a leveraged case pays multiple medals once and leaves one round on the chart', async ({ page }) => {
  await start(page, [9999, 1]);
  const id = (name: string) => page.getByTestId(name);
  await id('gacha-case').click();
  await id('leverage').click();
  await id('leverage-input').fill('5');
  await id('leverage-input').press('Enter');
  await expect(id('gacha-open')).toContainText('$250');
  expect((await save(page)).total).toBe(1000);
  await id('gacha-open').click();
  await expect(wallet(page)).toHaveText('$750');
  await expect(page.locator('.ft-toast')).toHaveCount(0);
  const saved = await save(page);
  expect(saved).toMatchObject({total:108750, honors:3, curve:[1000,108750], spent:{case:250}, earned:{case:100000}});
  await expect(page.locator('.ft-again [role=status]')).toHaveText('$100,000', {timeout:15000});
  await expect(page.locator('.ft-toast')).toContainText('+$8,000');
  await expect(wallet(page)).toHaveText('$108,750');
  await id('gacha-stats').click();
  await expect(page.locator('.ft-honors article')).toHaveCount(7);
  await expect(page.locator('[data-earned=true]')).toHaveCount(3);
  await expect(page.locator('[data-earned=false]')).toHaveCount(4);
  await expect(page.locator('[data-target="100000000"]')).toContainText('+$5,000,000');
  await expect(page.locator('.ft-unlocks article')).toHaveCount(13);
  await expect(page.getByRole('slider')).toHaveAttribute('max','1');
  for (const period of ['day','week','month','round']) {
    await id('curve-' + period).click();
    await expect(id('curve-' + period)).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.ft-chart output')).toContainText('$108,750');
  }
  await page.reload();
  await expect(wallet(page)).toHaveText('$108,750');
  expect(await save(page)).toEqual(saved);
});

test('dice lock the chosen stake and the next ticket can fall back to 1×', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await start(page, [0, 0, 0, 0]);
  const id = (name: string) => page.getByTestId(name);
  await id('gacha-dice').click();
  await setFactor(page, 20);
  await expect(id('dice-high')).toContainText('$1,320');
  await expect(id('dice-high')).toContainText('$600');
  await id('dice-high').click();
  await expect(id('leverage')).toBeDisabled();
  await expect(id('dice-result')).toHaveAttribute('data-dollars','0');
  await id('dice-next').click();
  await expect(id('leverage')).toBeEnabled();
  await expect(id('dice-low')).toContainText('$30');
  await setFactor(page, 3);
  await id('dice-group-sum').click();
  await id('dice-sum-2').click();
  await expect(id('dice-exact')).toContainText('$2,970');
  await id('dice-exact').click();
  await expect(id('dice-result')).toHaveAttribute('data-dollars','2970');
  await expect(wallet(page)).toHaveText('$3,280');
  expect(await save(page)).toMatchObject({rounds:{dice:2}, earned:{dice:2970}, spent:{dice:690}, curve:[1000,400,3280]});
});

test('a paid scratch ticket keeps its original factor and its three amounts after browsing', async ({page}) => {
  await start(page, [990, 990, 990]);
  await page.getByTestId('gacha-scratch').click();
  await setFactor(page, 4);
  await page.getByTestId('scratch-foil').click();
  await expect(page.getByTestId('leverage')).toBeDisabled();
  await expect(wallet(page)).toHaveText('$920');
  await page.getByTestId('gacha-wealth').click();
  await page.getByTestId('gacha-back').click();
  await page.getByTestId('scratch-reveal').click();
  await expect(page.locator('.ftg-amounts b')).toHaveText(['$200','$200','$200']);
  await expect(page.getByTestId('scratch-result')).toHaveAttribute('data-dollars','600');
  expect(await save(page)).toMatchObject({total:1520, rounds:{scratch:1}, earned:{scratch:600}, spent:{scratch:80}});
});

test('medals and products retain a decodable preview when the larger images cannot load', async ({page}) => {
  await page.route('**/assets/*.webp', route => route.abort());
  await start(page);
  await page.getByTestId('gacha-stats').click();
  const art = page.locator('.ft-emblem, .ft-unlocks .ft-tile, .ft-vault-art i');
  await expect(art).toHaveCount(21);
  const sizes = await art.evaluateAll(async nodes => {
    const previews = new Set(nodes.map(node => getComputedStyle(node).backgroundImage.match(/data:image\/webp;base64,[\w+/=]+/)?.[0]));
    return Promise.all([...previews].map(async src => {
      if (!src) return 0;
      const img = new Image();
      img.src = src;
      await img.decode();
      return img.naturalWidth;
    }));
  });
  expect(sizes).toHaveLength(3);
  expect(Math.min(...sizes)).toBeGreaterThan(100);
});

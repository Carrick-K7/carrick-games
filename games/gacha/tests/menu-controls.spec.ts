import { test, expect, type Page } from '@playwright/test';
import { rectsOverlap } from '@carrick/game-sdk/layout';

async function navigationFits(page: Page) {
  const {width,height} = page.viewportSize()!;
  const buttons = page.locator('.ft-bar button, .ft-bar a, #helpBtn');
  const boxes = [];
  for (const button of await buttons.all()) {
    await expect(button).toHaveAccessibleName(/.+/);
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    const rect = { x:box.x, y:box.y, w:box.width, h:box.height };
    for (const other of boxes) expect(rectsOverlap(rect, other)).toBe(false);
    boxes.push(rect);
  }
}

for (const lang of ['en', 'zh']) {
  test(`standalone Fortune removes the picker and settings, keeps ticket rules and focus (${lang})`, async ({ page }) => {
    await page.addInitScript(l => localStorage.setItem('cg:gacha:lang', l), lang);
    await page.goto('/fortune/');
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toHaveAccessibleName(/Carrick Fortune/);
    await expect(page.locator('#siteBrand,#gamePickerBtn,#overflowBtn,#overflowMenu,.theme-btn,.lang-btn')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Carrick Games/ })).toHaveAttribute('href', '/');
    const lobby = page.getByTestId('gacha-progress');
    await expect(lobby.locator('.ft-cost')).toHaveCount(3);
    await expect(lobby).not.toContainText(/平均|模拟|不可充值|Avg\.|payout|simulated|deposit|withdrawal/i);
    await expect(lobby.locator('.ft-caption,.ft-game-copy small')).toHaveCount(0);
    await page.locator('#helpBtn').click();
    await expect(page.locator('#helpGameName')).toHaveText('Carrick Fortune');
    await expect(page.locator('#keyboardPanel')).toContainText(lang === 'zh' ? '票价和玩法' : 'Tickets and play');
    await expect(canvas).toHaveAttribute('data-game-presentation', 'paused');
    await page.keyboard.press('Escape');
    await expect(canvas).toBeFocused();
    await expect(page).toHaveTitle('Carrick Fortune');
  });
}

test.describe('native Fortune navigation', () => {
  test.use({hasTouch:true});
  for (const [width,height] of [[320,568],[390,844],[844,390],[667,240],[320,240]]) {
    test(`${width}×${height} shows accessible actions, permits scrolling and never charges for navigation`,async({page})=>{
      await page.setViewportSize({width,height});
      await page.addInitScript(() => localStorage.setItem('cg:gacha:lang','en'));
      await page.goto('/fortune/');
      const id = (testId:string) => page.getByTestId(testId);
      const canvas = page.locator('#gameCanvas');
      await expect(canvas).toHaveAttribute('data-game-running','true');
      await expect(id('gacha-wealth')).toHaveAccessibleName('Wealth center');
      await expect(id('gacha-stats')).toHaveAccessibleName('Achievements');
      await navigationFits(page);
      await expect(page.locator('.ft-game')).toHaveCount(3);
      for (const button of await page.locator('.ft-game').all()) {
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport();
        expect(await button.evaluate(el => el.scrollWidth<=el.clientWidth)).toBe(true);
      }
      await id('gacha-wealth').tap();
      await expect(canvas).toHaveAttribute('data-gacha-screen','wealth');
      await navigationFits(page);
      await id('gacha-back').tap();
      await id('gacha-stats').tap();
      await expect(id('wealth-wall')).toHaveAttribute('aria-pressed','true');
      await id('gacha-back').tap();
      await expect(page.locator('[data-value=balance]')).toHaveText('$1,000');
      await id('gacha-case').tap();
      await expect(canvas).toHaveAttribute('data-gacha-screen','vault');
      await expect(page.locator('[data-value=pulls]')).toHaveText('0');
      const amount = (await page.locator('[data-value=balance]').boundingBox())!;
      expect(amount.x + amount.width / 2).toBeCloseTo(width / 2, 0);
      await id('gacha-open').tap();
      await expect(canvas).toHaveAttribute('data-gacha-screen',/unlock|opening/);
      await navigationFits(page);
      await id('gacha-back').tap();
      await expect(page.locator('[data-value=pulls]')).toHaveText('1');
    });
  }

  test('shortcuts on real controls and during the help dialog cannot duplicate purchases',async({page})=>{
    await page.goto('/fortune/');
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toHaveAttribute('data-game-prepare-count','1');
    await page.getByTestId('gacha-wealth').focus();
    await page.keyboard.press('Space');
    await expect(canvas).toHaveAttribute('data-gacha-screen','wealth');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-value=pulls]')).toHaveText('0');
    await page.getByTestId('gacha-case').click();
    await page.getByTestId('gacha-open').click();
    await page.locator('#helpBtn').click();
    await expect(canvas).toHaveAttribute('data-game-presentation','paused');
    await page.keyboard.press('Space');
    await page.keyboard.press('1');
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveAttribute('data-game-presentation','active');
    await page.getByTestId('gacha-wealth').click();
    await expect(page.locator('[data-value=pulls]')).toHaveText('1');
    await expect(canvas).toHaveAttribute('data-game-prepare-count','1');
  });
});

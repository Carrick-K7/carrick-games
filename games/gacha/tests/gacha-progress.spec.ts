import { test, expect } from '@playwright/test';

for (const viewport of [{ width:1280,height:800 }, { width:320,height:568 }, { width:667,height:375 }]) {
  test(`case debits the ticket and announces the full prize once the reel stops at width ${viewport.width}`, async ({page})=>{
    const assets: string[] = [];
    page.on('request', req => assets.push(req.url()));
    await page.setViewportSize(viewport);
    await page.goto('/fortune/');
    const balance = page.locator('[data-value=balance]');
    const canvas = page.locator('#gameCanvas');
    await expect(balance).toHaveText('$1,000');
    await expect(page.getByTestId('gacha-case').locator('.ft-cost')).toContainText('$50');
    await canvas.focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('gacha-open')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(canvas).toHaveAttribute('data-gacha-screen','unlock');
    await expect(page.locator('[data-value=pulls]')).toHaveText('1');
    await expect(balance).toHaveText('$950');
    await expect(canvas).toHaveAttribute('data-gacha-screen','opening');
    await expect(balance).toHaveText('$950');
    await expect(canvas).toHaveAttribute('data-gacha-screen','result',{timeout:15000});
    const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem('gacha-stats')!));
    const prize = saved.wealth.history.find((row: {mode:string})=>row.mode==='case');
    expect(prize.cost).toBe(50);
    expect(saved.wealth.total).toBe(950+prize.amount+(prize.amount===20000?500:0));
    const final = '$'+saved.wealth.total.toLocaleString('en-US');
    await expect(balance).toHaveText(final);
    await expect(page.locator('.ft-again [role=status]')).toHaveText('$' + prize.amount.toLocaleString('en-US'));
    await page.reload();
    await expect(balance).toHaveText(final);
    expect(assets.filter(u=>u.includes('/weapons/'))).toHaveLength(0);
    await page.keyboard.press('Shift+R');
    await expect(page.locator('[data-value=pulls]')).toHaveText('1');
    await expect(balance).toHaveText(final);
  });
}

test.describe('daily countdown', () => {
  test.use({ timezoneId: 'America/New_York', viewport: { width: 320, height: 568 } });

  test('tracks a 25-hour day, survives reload and unlocks at midnight without granting money', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cg:gacha:lang', 'zh'));
    await page.clock.setFixedTime(new Date('2026-11-01T00:00:01-04:00'));
    await page.goto('/fortune/');
    const daily = page.getByTestId('gacha-daily');
    const timer = daily.locator('[role=timer]');
    await expect(timer).toHaveCount(0);
    await daily.click();
    await expect(daily).toBeDisabled();
    await expect(daily).toContainText('下次签到');
    await expect(timer).toHaveText('24:59:59');
    await page.reload();
    await expect(timer).toHaveText('24:59:59');
    await page.clock.setFixedTime(new Date('2026-11-01T23:59:58.700-05:00'));
    await expect(timer).toHaveText('00:00:02');
    const original = await timer.elementHandle();
    await page.clock.setFixedTime(new Date('2026-11-01T23:59:59.999-05:00'));
    await expect(timer).toHaveText('00:00:01');
    expect(await original.evaluate(el => el.isConnected)).toBe(true);
    await page.clock.setFixedTime(new Date('2026-11-02T00:00:00-05:00'));
    await expect(daily).toBeEnabled();
    await expect(daily).toContainText('签到 +$2,000');
    await expect(timer).toHaveCount(0);
    const ledger = () => page.evaluate(() => JSON.parse(localStorage.getItem('gacha-stats')!).wealth);
    expect(await ledger()).toMatchObject({ total: 3000, checkIns: 1 });
    await daily.click();
    await expect(timer).toHaveText('24:00:00');
    expect(await ledger()).toMatchObject({ total: 5000, checkIns: 2 });
  });
});

test('daily claim, curve and wealth milestones survive reload, including a player below the ticket price', async ({page})=>{
  await page.goto('/fortune/');
  await page.evaluate(()=>{
    localStorage.setItem('cg:gacha:lang','zh');
    localStorage.setItem('gacha-stats', JSON.stringify({
      // Three profitable tickets followed by 59 losses of $20 and one loss of $10.
      wealth: {
        total:10, peak:1200, best:110, bestNet:90, bestStreak:3, bestStreakProfit:200,
        rounds:{scratch:63}, earned:{scratch:270}, spent:{scratch:1260},
        curve:[1000,1030,1110,1200,...Array.from({length:59},(_,i)=>1180-i*20),10],
      }
    }));
  });
  await page.reload();
  for (const mode of ['case','scratch','dice']) await expect(page.getByTestId('gacha-'+mode)).toBeDisabled();
  await page.keyboard.press('1');
  await page.keyboard.press('2');
  await page.keyboard.press('3');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-gacha-screen','menu');
  await page.getByTestId('gacha-stats').click();
  await expect(page.locator('.ft-unlocks')).toContainText('曾达到');
  await page.getByTestId('gacha-back').click();
  await expect(page.getByTestId('gacha-daily')).toContainText('签到 +$2,000');
  const credit = await page.getByTestId('gacha-daily').evaluate((button: HTMLButtonElement) => {
    button.click();
    return [document.querySelector('[data-value=balance]')?.textContent, document.querySelector('.ft-gain')?.textContent];
  });
  expect(credit).toEqual(['$10', '+$2,000']);
  await expect(page.locator('[data-value=balance]')).toHaveText('$2,010');
  await expect(page.getByTestId('gacha-daily')).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId('gacha-daily')).toBeDisabled();
  await expect(page.getByTestId('gacha-case')).toBeEnabled();
  await page.getByTestId('gacha-stats').click();
  await expect(page.getByTestId('metric-peak')).toContainText('$2,010');
  await expect(page.getByTestId('metric-streak')).toContainText('3 局');
  await expect(page.getByTestId('metric-profit')).toContainText('+$200');
  await expect(page.locator('.ft-unlocks')).toContainText('买得起');
  const slider = page.getByRole('slider');
  await slider.focus();
  await expect(slider).toHaveValue('63');
  await expect(page.locator('.ft-chart output')).toContainText('$10 · 减少 $10');
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveValue('62');
  await expect(page.locator('.ft-chart output')).toContainText('$20 · 减少 $20');
  await page.getByTestId('curve-day').click();
  await expect(page.locator('.ft-chart output')).toContainText('$2,010');
  await page.getByTestId('wealth-stats').click();
  await expect(page.locator('.ft-log > div')).toHaveCount(1);
  await expect(page.locator('.ft-log')).toContainText('签到');
  await expect(page.locator('.ft-modes')).toContainText('减少 $990');
});

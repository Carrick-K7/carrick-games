import { test, expect, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';

async function fixture(page: Page, zh = true, dark = true) {
  await page.route('**/poker-remake-fixture', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}#gameApp{position:fixed;inset:0;overflow:hidden}canvas{position:absolute}</style></head><body><div id="gameApp"><canvas id="gameCanvas" tabindex="0"></canvas></div></body></html>',
  }));
  await page.goto('/poker-remake-fixture');
  await page.evaluate(async ({ url, zh, dark }) => {
    const { TexasHoldGame } = await import(url);
    const w = window as any;
    w.menuBatches = [];
    document.documentElement.dataset.lang = zh ? 'zh' : 'en';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const g = new TexasHoldGame({
      assetUrl: (path: string) => new URL(path, new URL(url, location.href)).href,
      canvas: document.querySelector('canvas'),
      logicalWidth: 440,
      logicalHeight: 520,
      isDarkTheme: () => document.documentElement.dataset.theme === 'dark',
      isZhLang: () => document.documentElement.dataset.lang === 'zh',
      isPixelMode: () => false,
      getRecord: () => null,
      reportScore: () => {},
      requestShellRender() {},
      presentation: {
        setActions(actions: any[]) { w.menuBatches.push(actions); },
      },
    });
    w.poker = g;
    await Promise.all([g.renderer.portraits.decode(), g.renderer.court.decode()]);
    g.init();
    g.setViewport({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } });
    g.currentPlayerIndex = 0;
    g.pendingSystemAction = null;
    g.community = [{ rank: 14, suit: 3 }, { rank: 10, suit: 1 }, { rank: 7, suit: 2 }];
    g.stage = 'flop';
    g.players[0].hole = [{ rank: 14, suit: 0 }, { rank: 13, suit: 3 }];
    g.motion.settle();
    g.renderFrame();
    g.bindInput();
  }, { url: gameModuleUrl('texashold'), zh, dark });
}

test('No-Limit raise sizing bar adjusts presets and slider, commits exact bet, and respects pause/teardown', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixture(page, false, true);

  const sizing = page.locator('[data-texashold-sizing]');
  const slider = sizing.locator('input[type="range"]');
  const raiseBtn = page.locator('[data-texashold-actions] button[data-action="raise"]');

  await expect(sizing).toBeVisible();
  await expect(raiseBtn).toHaveText('Raise to 40');

  // Slider has a programmatically connected native label and live aria-valuetext.
  const sliderId = await slider.getAttribute('id');
  await expect(sizing.locator(`label[for="${sliderId}"]`)).toHaveCount(1);
  await expect(slider).toHaveAttribute('aria-valuetext', 'Raise to 40');

  // Clicking Pot preset updates raise amount cleanly.
  await sizing.locator('button[data-preset="pot"]').click();
  await expect(raiseBtn).toHaveText('Raise to 70');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Raise to 70');

  // Sliding to custom amount 115 updates raise button and stakes exactly 115.
  await slider.evaluate((el: HTMLInputElement) => {
    el.value = '115';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(raiseBtn).toHaveText('Raise to 115');
  await raiseBtn.click();

  const after = await page.evaluate(() => {
    const g = (window as any).poker;
    return {
      bet: g.players[0].bet,
      chips: g.players[0].chips,
      currentBet: g.currentBet,
      lastRaiseSize: g.lastRaiseSize,
      totalChips: g.players.reduce((s: number, p: any) => s + p.chips + p.committed, 0),
    };
  });
  expect(after.bet).toBe(115);
  expect(after.chips).toBe(85);
  expect(after.currentBet).toBe(115);
  // Real No-Limit min-raise increment updated to 115 - 20 = 95!
  expect(after.lastRaiseSize).toBe(95);
  expect(after.totalChips).toBe(800);

  // Pause hides both action dock and sizing bar; teardown removes sizing bar cleanly.
  await page.evaluate(() => {
    const g = (window as any).poker;
    g.currentPlayerIndex = 0; g.pendingSystemAction = null; g.currentBet = 20; g.players[0].bet = 0; g.players[0].chips = 200; g.lastRaiseSize = 20;
    g.renderFrame();
  });
  await expect(sizing).toBeVisible();
  await page.evaluate(() => (window as any).poker.setPresentationPaused(true));
  await expect(sizing).toBeHidden();
  await page.evaluate(() => (window as any).poker.destroy());
  await expect(page.locator('[data-texashold-sizing]')).toHaveCount(0);
});

test('compact landscape keeps felt clear by default and opens sizing popover via keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 320 });
  await fixture(page, true, false);

  const sizing = page.locator('[data-texashold-sizing]');
  await expect(sizing).toBeHidden();

  // Verify pot pill sits strictly between opponent cards and community cards (regression guard).
  const geom = await page.evaluate(() => {
    const g = (window as any).poker;
    const l = g.layout();
    return {
      potY: l.potAnchor.y,
      boardY: l.board.y,
      oppCardBottom: l.opponents[0].y + 23 + l.opponentCardHeight + 10,
    };
  });
  expect(geom.potY).toBeGreaterThan(geom.oppCardBottom);
  expect(geom.potY).toBeLessThan(geom.boardY);

  // Pressing ArrowUp nudges raise target and opens the floating sizing bar; Escape dismisses it.
  await page.keyboard.press('ArrowUp');
  await expect(sizing).toBeVisible();
  await expect(page.locator('[data-texashold-actions] button[data-action="raise"]')).toHaveText('加到 50');
  await page.keyboard.press('Escape');
  await expect(sizing).toBeHidden();
});

test('menu preferences toggle felt theme, 4-color deck and live hint without redealing', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixture(page, true, true);

  const before = await page.evaluate(() => {
    const g = (window as any).poker;
    const canvas = document.querySelector('canvas')!;
    return {
      hole: JSON.stringify(g.players[0].hole),
      community: JSON.stringify(g.community),
      pixels: canvas.toDataURL(),
      menuIds: (window as any).menuBatches.at(-1).map((a: any) => a.id),
    };
  });
  expect(before.menuIds).toEqual(['table-settings', 'sound', 'four-color', 'hand-hint', 'felt', 'fast-pace']);

  // Switch to Midnight Royal Blue felt + 4-color deck via menu actions.
  const mid = await page.evaluate(() => {
    const w = window as any;
    const run = (id: string) => w.menuBatches.at(-1).find((a: any) => a.id === id).run();
    run('felt');
    run('four-color');
    const g = w.poker;
    return {
      hole: JSON.stringify(g.players[0].hole),
      community: JSON.stringify(g.community),
      pixels: document.querySelector('canvas')!.toDataURL(),
      diag: g.getDiagnostics(),
    };
  });
  expect(mid.hole).toBe(before.hole);
  expect(mid.community).toBe(before.community);
  expect(mid.pixels).not.toBe(before.pixels);
  expect(mid.diag.feltStyle).toBe('midnight');
  expect(mid.diag.fourColorDeck).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('midnight-4color.png') });

  // Switch to Burgundy Salon felt as well and verify visual update.
  const burg = await page.evaluate(() => {
    const w = window as any;
    w.menuBatches.at(-1).find((a: any) => a.id === 'felt').run();
    return {
      diag: w.poker.getDiagnostics(),
      pixels: document.querySelector('canvas')!.toDataURL(),
    };
  });
  expect(burg.diag.feltStyle).toBe('burgundy');
  expect(burg.pixels).not.toBe(mid.pixels);
  await page.screenshot({ path: testInfo.outputPath('burgundy-salon.png') });
  const odds = page.locator('[data-texashold-odds]');
  await expect(odds).toBeEnabled();
  const toggleHints = () => page.evaluate(() => {
    const w = window as any;
    w.menuBatches.at(-1).find((a: any) => a.id === 'hand-hint').run();
    return JSON.stringify(w.poker.players[0].hole);
  });
  expect(await toggleHints()).toBe(before.hole);
  await expect(odds).toBeHidden();
  expect(await toggleHints()).toBe(before.hole);
  await expect(odds).toBeEnabled();
});

test('multi-hand automated tournament conserves all 800 chips across variable NLHE AI betting', async ({ page }) => {
  await fixture(page, false, true);
  const summary = await page.evaluate(() => {
    const g = (window as any).poker;
    let seed = 20261217;
    const orig = Math.random;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000);
    const chipTotals: number[] = [];
    let handsPlayed = 0;
    try {
      g.init();
      for (let step = 0; step < 6000 && handsPlayed < 4; step += 1) {
        const total = g.players.reduce((sum: number, p: any) => sum + p.chips + (g.state === 'playing' ? p.committed : 0), 0);
        chipTotals.push(total);
        if (g.state === 'gameOver') {
          handsPlayed += 1;
          g.init();
        } else if (g.state === 'betweenHands') {
          handsPlayed += 1;
          g.startNewHand();
        } else if (g.isHumanTurn()) {
          const actions = g.getActions();
          const raise = actions.find((a: any) => a.id === 'raise' && a.enabled);
          // A full-stack raise changes the available controls until explicitly confirmed.
          if (actions.some((a: any) => a.tone === 'confirm-allin' && a.enabled)) g.handleHumanAction('all-in');
          else if (raise && step % 5 === 0) g.handleHumanAction('raise');
          else g.handleHumanAction('call');
        } else {
          g.update(0.25);
        }
      }
      return { handsPlayed, minTotal: Math.min(...chipTotals), maxTotal: Math.max(...chipTotals) };
    } finally {
      Math.random = orig;
    }
  });
  expect(summary.handsPlayed).toBeGreaterThanOrEqual(4);
  expect(summary.minTotal).toBe(800);
  expect(summary.maxTotal).toBe(800);
});

for (const viewport of [{ width: 320, height: 480 }, { width: 480, height: 320 }]) {
  test(`touch bet sizing stays above the dock at ${viewport.width}×${viewport.height}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport, hasTouch: true, deviceScaleFactor: 2 });
    try {
      const page = await context.newPage();
      await fixture(page, false);
      const adjust = page.getByRole('button', { name: 'Adjust bet size' });
      const sizing = page.locator('[data-texashold-sizing]');
      const dock = page.locator('[data-texashold-actions]');
      const original = await dock.boundingBox();
      await expect(adjust).toHaveAttribute('aria-expanded', 'false');
      await adjust.tap();
      await expect(sizing).toBeVisible();
      const close = page.getByRole('button', { name: 'Hide bet sizing' });
      const toggleBox = (await close.boundingBox())!;
      const boxes = await sizing.locator('button:visible,input').evaluateAll(nodes => nodes.map(node => {
        const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
        return { left, right, top, bottom, width, height };
      }));
      expect(boxes.length).toBeGreaterThanOrEqual(3);
      for (const box of boxes) {
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(toggleBox.x);
        expect(box.top).toBeGreaterThanOrEqual(64);
        expect(box.bottom).toBeLessThanOrEqual(original!.y);
      }
      await sizing.locator('[data-preset="pot"]').tap();
      await close.tap();
      await expect(sizing).toBeHidden();
      await expect(dock.locator('[data-action="raise"]')).toHaveText('Raise to 70');
      expect(await dock.boundingBox()).toEqual(original);
      expect(await page.evaluate(() => (window as any).poker.getDiagnostics().chips[0])).toBe(200);
      await page.evaluate(() => (window as any).poker.destroy());
      await expect(page.locator('[data-texashold-adjust]')).toHaveCount(0);
    } finally { await context.close(); }
  });
}

test('full-stack raises from the slider use the all-in confirmation for clicks and shortcuts', async ({ page }) => {
  await fixture(page, false);
  const slider = page.locator('[data-texashold-sizing] input');
  await slider.focus();
  await page.keyboard.press('End');
  const dock = page.locator('[data-texashold-actions]');
  await expect(dock.locator('[data-action="raise"]')).toHaveText('Raise to 200');
  await dock.locator('[data-action="raise"]').click();
  await expect(dock.locator('[data-action="all-in"]')).toHaveText('Confirm 200');
  await dock.locator('[data-action="cancel"]').click();
  await page.locator('canvas').focus();
  await page.keyboard.press('r');
  const pending = await page.evaluate(() => (window as any).poker.getDiagnostics());
  expect(pending.allInConfirmation).toBe(true);
  expect(pending.chips[0]).toBe(200);
  await page.keyboard.press('Enter');
  const final = await page.evaluate(() => (window as any).poker.getDiagnostics());
  expect(final.allInConfirmation).toBe(false);
  expect(final.chips[0]).toBe(0);
  expect(final.pot).toBe(pending.pot + 200);
});

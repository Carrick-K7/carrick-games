import { test, expect } from '@playwright/test';
import { scriptDraws } from './draws';
import { gameModuleUrl } from '../../../tests/support/releases';

test('all grades keep their frame, name and full prize through spin, resize, landing and reveal', async ({ page }) => {
  await scriptDraws(page, [0, 0, 5500, 0, 9000, 0, 9900, 0, 9999, 1]);
  await page.goto('/fortune/');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  const draws = await page.evaluate(async url => {
    const { GachaGame } = await import(url);
    const root = document.createElement('div');
    root.id = 'gameApp';
    const canvas = document.createElement('canvas');
    root.append(canvas);
    const game = new GachaGame({
      canvas, logicalWidth: 640, logicalHeight: 480,
      isDarkTheme: () => true, isZhLang: () => true, isPixelMode: () => false,
      getRecord: () => null, reportScore: () => {}, requestShellRender: () => {},
    });
    const resize = (width: number, height: number) => game.setViewport({
      width, height, dpr: 1, safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    game.init();
    game.sfx.enabled = false;
    const labels: string[] = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      labels.push(args[0]);
      fill.apply(this, args);
    };
    // Read both sides of the lower rail, clear of the pointer's 24px
    // glow. The window stops above the dynamic prize on both viewports.
    const railRows = () => {
      const { width, height } = canvas;
      const rgb = parseInt(game.roll.tier.color.slice(1), 16);
      const y = game.screen === 'result' ? .68 : .54;
      const pixels = canvas.getContext('2d')!.getImageData(width / 2 - 48, height * y, 96, height * .12);
      const { data } = pixels;
      const matches = (i: number) => data[i+3] === 255 &&
        ((data[i] << 16) | (data[i+1] << 8) | data[i+2]) === rgb;
      let rows = 0;
      for (let row = 0; row < pixels.height; row++) {
        let pairs = 0;
        for (let x = 0; x < 24; x++) {
          const offset = row * pixels.width;
          if (matches((offset + x) * 4) && matches((offset + 95 - x) * 4)) pairs++;
        }
        if (pairs >= 22) rows++;
      }
      return rows;
    };
    try {
      return Array.from({ length: 5 }, () => {
        resize(1280, 800);
        game.play('case');
        game.startUnlock();
        game.update(1.1);
        const samples = [];
        for (let frame = 0; frame < 6; frame++) {
          game.update(.17);
          labels.length = 0;
          game.renderFrame();
          const mode = game.animMode;
          const index = Math.round(mode.position);
          samples.push({ index, shown: labels.at(-1), expected: '$' + mode.cards[index].item.reward.toLocaleString('en-US') });
        }
        game.update(4.55 - .17 * 6);
        labels.length = 0;
        game.renderFrame();
        const moving = railRows();
        const reel = labels.slice();
        resize(320, 568);
        const portrait = railRows();
        game.update(.08);
        game.renderFrame();
        const landed = railRows();
        const finalQuote = labels.at(-1);
        game.update(.6);
        game.update(2);
        labels.length = 0;
        game.renderFrame();
        return { color: game.roll.tier.color, moving, reel, samples, finalQuote, portrait, landed, result: railRows(), win: labels.slice(),
          live: root.querySelector('[role=status]')?.textContent, pulls: game.stats.totalPulls };
      });
    } finally {
      CanvasRenderingContext2D.prototype.fillText = fill;
      game.destroy();
    }
  }, gameModuleUrl('gacha'));

  const tiers = ['晶石', '珍稀', '典藏', '御藏', '传世'];
  const expected = [
    [0x519cff, '冰晶石', '$5'], [0xa574ff, '蓝托帕石', '$50'], [0xf45ad2, '坦桑石', '$75'],
    [0xff5458, '鸽血红宝石', '$160'], [0xffca53, '极光蓝钻', '$20,000'],
  ] as const;
  for (const [i, [rgb, name, prize]] of expected.entries()) {
    const draw = draws[i];
    expect(draw.pulls).toBe(i + 1);
    expect(new Set(draw.samples.map((sample: { index: number }) => sample.index)).size).toBeGreaterThan(4);
    for (const sample of draw.samples) expect(sample.shown).toBe(sample.expected);
    expect(draw.reel).toContain('本次预期收益');
    expect(draw.reel.some((text: string) => tiers.includes(text) || text.endsWith(' 起'))).toBe(false);
    expect(draw.reel.at(-1)).toBe(prize);
    expect(draw.finalQuote).toBe(prize);
    expect(draw.color).toBe('#' + rgb.toString(16));
    for (const stage of ['moving', 'portrait', 'landed', 'result'] as const) {
      expect(draw[stage], name + ' ' + stage).toBeGreaterThanOrEqual(2);
    }
    expect(draw.win).toEqual(expect.arrayContaining([tiers[i], name, prize]));
    expect(draw.win.filter(text => text.includes('$'))).toEqual([prize]);
    expect(draw.win).not.toContain('本次奖金');
    expect(draw.live).toBe(prize);
  }
});

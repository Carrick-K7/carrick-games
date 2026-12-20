import { test, expect, type Page } from '@playwright/test';
import { collectErrors, canvasColorCount } from '../../../tests/support/gameplay';
import { builtCatalog, gameModuleUrl } from '../../../tests/support/releases';

function state(page: Page) {
  return page.evaluate(() => (window as any).__GAME_VIEWPORT_DEBUG__.info());
}

async function lobby(page: Page, view = '2d') {
  const errors = await collectErrors(page);
  await page.addInitScript((view) => {
    localStorage.setItem('cg-lang', 'en');
    const key = 'carrick.snooker.preferences.v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ view }));
  }, view);
  await page.goto('/snooker/');
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toHaveAttribute('data-game-running', 'true');
  await expect(canvas).toHaveAttribute('data-game-id', 'snooker');
  await expect(canvas).toHaveAttribute('data-viewport-mode', 'responsive');
  await expect(page.locator('.snk-hud')).toHaveCount(1);
  await expect(page.locator('.snk-lobby')).toBeVisible();
  return errors;
}

async function open(page: Page, view = '2d') {
  const errors = await lobby(page, view);
  await page.locator('[data-start="ai"]').click();
  await expect(page.locator('.snk-lobby')).toBeHidden();
  return errors;
}

async function action(page: Page, id: string) {
  await page.locator('#overflowBtn').click();
  await page.locator('[data-action-id="snooker-' + id + '"]').click();
  if (id === 'pace' || id === 'venue') await page.locator('#menuCloseBtn').click();
}

async function checkLayout(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await expect.poll(async () => (await state(page)).width).toBe(width);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const all = [
          ...document.querySelectorAll('.snk-hud button,.snk-hud input,.snk-board,#siteBrand,#helpBtn,#overflowBtn'),
        ];
        const boxes = all.map((btn) => btn.getBoundingClientRect()).filter((r) => r.width && r.height);
        // In the shot camera the butt of the cue occupies the centre
        // of the lower edge, even when no two buttons overlap.
        const centre = innerWidth / 2;
        const coversCue = (r: DOMRect) => r.bottom > innerHeight - 48 && r.left < centre + 16 && r.right > centre - 16;
        return boxes
          .filter(
            (r, i) =>
              r.width < 44 ||
              r.height < 44 ||
              r.x < 0 ||
              r.y < 0 ||
              r.right > innerWidth ||
              r.bottom > innerHeight ||
              coversCue(r) ||
              boxes.slice(i + 1).some((b) => b.x < r.right && b.right > r.x && b.y < r.bottom && b.bottom > r.y),
          )
          .map((r) => r.toJSON());
      }),
    )
    .toEqual([]);
  await expect(page.locator('.snk-lift')).toBeVisible();
  await expect(page.locator('.snk-board')).toBeVisible();
}

test('aim, cancel, shoot, pause, resume and let the computer reply', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  const errors = await open(page);
  const canvas = page.locator('#gameCanvas');
  const base = await canvas.getAttribute('data-game-asset-base');
  expect(base).toBeTruthy();
  await expect.poll(() => urls.filter((u) => u.endsWith('.wav')).length).toBe(8);
  expect(urls.filter((u) => u.endsWith('.wav')).every((u) => u.includes(base!))).toBe(true);
  expect(urls.some((u) => u.includes('/chunks/view3d-'))).toBe(false);
  const { cueScreen: p } = await state(page);
  await page.mouse.move(p.x + 340, p.y);
  const before = (await state(page)).angle;
  await page.keyboard.press('Shift+ArrowRight');
  const fine = (await state(page)).angle;
  expect(fine - before).toBeCloseTo(0.00045, 6);
  await page.mouse.down();
  await page.mouse.move(p.x + 270, p.y);
  expect((await state(page)).pull).toBeGreaterThan(20);
  expect((await state(page)).angle).toBe(fine);
  await page.keyboard.press('?');
  await page.mouse.up();
  await expect(canvas).toHaveAttribute('data-game-presentation', 'paused');
  expect(await state(page)).toMatchObject({ shots: 0, pull: null });
  await page.keyboard.press('Escape');
  await page.keyboard.press('s');
  expect((await state(page)).spin.y).toBeLessThan(0);
  await page.mouse.move(p.x + 320, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 290, p.y);
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).shots).toBe(1);
  expect((await state(page)).spin).toEqual({ x: 0, y: 0 });
  await page.keyboard.press('?');
  const paused = await state(page);
  await page.waitForTimeout(220);
  expect((await state(page)).time).toBe(paused.time);
  await page.setViewportSize({ width: 938, height: 580 });
  expect((await state(page)).cue).toEqual(paused.cue);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).shots, { timeout: 15000 }).toBe(2);
  expect((await state(page)).scores[1]).toBeGreaterThanOrEqual(4);
  await page.locator('.snk-history').click();
  await page.locator('[data-step="next"]').click();
  expect(await state(page)).toMatchObject({ history: 2, turn: 1, replay: { kind: 'frame', number: 2, paused: true } });
  await expect(page.locator('.snk-board[data-turn="1"] .snk-side:last-child span')).toHaveText('CPU');
  await page.keyboard.press('Escape');
  expect(await state(page)).toMatchObject({ shots: 2, replay: null });
  expect(urls.some((url) => url.includes(base!) && url.includes('planner-worker'))).toBe(true);
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('cloth pace survives a room change and reload and stays fixed during competitive play', async ({ page }) => {
  const errors = await open(page);
  const { cue, frame, scores, angle } = await state(page);
  expect(await state(page)).toMatchObject({ pace: 'standard', rollDeceleration: 0.125 });
  await action(page, 'pace');
  await action(page, 'venue');
  const fast = { pace: 'fast', rollDeceleration: 0.083, venue: 'club', cue, frame, scores, angle };
  expect(await state(page)).toMatchObject(fast);
  await page.reload();
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-running', 'true');
  await page.locator('[data-start="ai"]').click();
  expect(await state(page)).toMatchObject(fast);
  await page.locator('.snk-slider input').fill('2');
  await page.locator('.snk-strike').click();
  await expect.poll(async () => (await state(page)).shots).toBe(1);
  await page.locator('#overflowBtn').click();
  await expect(page.locator('[data-action-id="snooker-venue"]')).toBeVisible();
  await expect(page.locator('[data-action-id="snooker-pace"]')).toHaveCount(0);
  await expect(page.locator('.snk-options [data-setting="pace"] button:disabled')).toHaveCount(2);
  expect((await state(page)).pace).toBe('fast');
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('practice placement, shot undo, rack changes, and score preservation on cancel', async ({ page }) => {
  const errors = await open(page);
  await action(page, 'mode');
  expect((await state(page)).mode).toBe('practice');
  await action(page, 'line');
  const { cue, cueScreen: p, frame } = await state(page);
  await page.locator('.snk-place').click();
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 120, p.y - 15);
  await page.mouse.up();
  const moved = (await state(page)).cue;
  expect(moved.x).toBeGreaterThan(cue.x);
  await page.locator('.snk-place').click();
  await page.locator('.snk-slider input').fill('2');
  await page.locator('.snk-strike').click();
  await expect(page.locator('.snk-undo')).toBeVisible({ timeout: 5000 });
  const stopped = await state(page);
  await action(page, 'pace');
  expect(await state(page)).toMatchObject({ pace: 'fast', shots: 1, cue: stopped.cue, undo: stopped.undo });
  await expect(page.locator('.snk-frame')).toHaveText('Practice');
  for (const [w, h] of [
    [320, 568],
    [560, 320],
    [670, 375],
    [800, 560],
    [1141, 700],
    [1261, 800],
    [1280, 800],
  ]) {
    await checkLayout(page, w, h);
  }
  await page.locator('.snk-undo').click();
  expect(await state(page)).toMatchObject({ cue: moved, undo: 0, history: 0 });
  await expect(page.locator('.snk-history')).toBeHidden();
  await action(page, 'colours');
  await page.locator('[data-choice="cancel"]').click();
  expect(await state(page)).toMatchObject({ frame, cue: moved, reds: 15 });
  await action(page, 'colours');
  await page.locator('[data-choice="confirm"]').click();
  expect(await state(page)).toMatchObject({ reds: 0, shots: 0, mode: 'practice' });
  await page.keyboard.press('g');
  await action(page, 'venue');
  expect(await state(page)).toMatchObject({ guideLength: 500, venue: 'club' });
  await page.reload();
  await expect(page.locator('.snk-hud')).toHaveCount(1);
  expect(await state(page)).toMatchObject({ guideLength: 500, venue: 'club', view: '2d' });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('finishing the 3D download during a pull preserves the first stroke', async ({ page }) => {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/chunks/view3d-*.js', async (route) => {
    await ready;
    await route.continue();
  });
  const errors = await open(page, 'smart');
  const { cueScreen: p, loading } = await state(page);
  expect(loading).toBe(true);
  await page.mouse.move(p.x + 240, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 196, p.y);
  const { pull } = await state(page);
  expect(pull).toBeGreaterThan(0);
  release();
  await expect.poll(async () => (await state(page)).loading).toBe(false);
  expect(await state(page)).toMatchObject({ renderer: '2d', pull, shots: 0 });
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).shots).toBe(1);
  expect(await state(page)).toMatchObject({ renderer: '2d', status: 'moving', pull: null });
  await expect.poll(async () => (await state(page)).renderer, { timeout: 20000 }).toMatch(/-3d$/);
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('software 3D keeps both venues, three views and the selected aim without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: any[]) {
      if (type === 'webgl2') return null;
      return get.call(this, type, ...args);
    } as typeof get;
  });
  const errors = await open(page, 'smart');
  await expect.poll(async () => (await state(page)).renderer, { timeout: 15000 }).toBe('software-3d');
  expect(await canvasColorCount(page)).toBeGreaterThan(20);
  await page.keyboard.press('Shift+ArrowRight');
  const { angle, cueScreen: smart } = await state(page);
  await page.keyboard.press('3');
  await expect.poll(async () => (await state(page)).cueScreen.y).toBeLessThan(smart.y - 60);
  const { cueScreen: full, width, height } = await state(page);
  // The break-off white is at the far end, just left of the centre line.
  expect(full.y).toBeLessThan(height * 0.35);
  expect(full.x).toBeGreaterThan(width * 0.43);
  expect(full.x).toBeLessThan(width / 2);
  await action(page, 'venue');
  expect((await state(page)).cueScreen).toEqual(full);
  await page.keyboard.press('2');
  await page.keyboard.press('c');
  await expect.poll(async () => (await state(page)).cueScreen.x).toBeCloseTo(smart.x, 0);
  expect(await state(page)).toMatchObject({ angle, view: 'smart', venue: 'club', frame: 1, shots: 0 });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('the broadcast view maps the aim and restores the framing after zoom and orbit', async ({ page }) => {
  const errors = await open(page, 'table');
  await expect.poll(async () => (await state(page)).renderer, { timeout: 15000 }).toMatch(/-3d$/);
  const { cueScreen: white, height } = await state(page);
  await page.mouse.move(white.x + height * 0.1, white.y + height * 0.25);
  const { angle } = await state(page);
  expect(angle).toBeLessThan(-0.12);
  expect(angle).toBeGreaterThan(-0.3);
  await page.mouse.wheel(0, -180);
  await expect.poll(async () => (await state(page)).cueScreen.y).toBeLessThan(white.y - 12);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(white.x - 40, white.y + height * 0.3);
  await page.mouse.up({ button: 'right' });
  expect(Math.abs((await state(page)).cueScreen.x - white.x)).toBeGreaterThan(30);
  await page.keyboard.press('3');
  await expect.poll(() => state(page)).toMatchObject({ cueScreen: white, angle, view: 'table', shots: 0 });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 });
  test('fits controls, maps the portrait table, adjusts spin and survives rotation', async ({ page }) => {
    const errors = await open(page);
    for (const [width, height] of [
      [320, 568],
      [375, 812],
      [410, 900],
      [428, 926],
      [456, 920],
      [568, 320],
      [844, 390],
      [1201, 760],
      [390, 844],
    ]) {
      await checkLayout(page, width, height);
    }
    const { cueScreen: p } = await state(page);
    await page.touchscreen.tap(p.x, p.y - 180);
    expect(Math.abs((await state(page)).angle)).toBeLessThan(0.01);
    await page.locator('.snk-lift').tap();
    expect((await state(page)).lift).toBe(6);
    await expect(page.locator('.snk-lift')).toHaveText('6.0°');
    await expect(page.locator('.snk-message')).toBeHidden();
    const spin = page.locator('.snk-spin');
    const box = (await spin.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + 7);
    expect((await state(page)).spin.y).toBeGreaterThan(0.5);
    await page.locator('.snk-more').tap();
    await page.locator('.snk-strike').tap();
    await expect.poll(async () => (await state(page)).shots).toBe(1);
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await state(page)).toMatchObject({ frame: 1, shots: 1, lift: 0, spin: { x: 0, y: 0 } });
    expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
  });
});

async function localFrame(page: Page) {
  const styles = builtCatalog().games.find((g) => g.id === 'snooker')!.styles;
  await page.route('**/snooker-fixture', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><style>*{box-sizing:border-box;margin:0;padding:0}[hidden]{display:none!important}#gameApp{position:relative;width:100vw;height:100vh;--safe-top:0px;--safe-right:0px;--safe-bottom:0px;--safe-left:0px;--font-ui:sans-serif}</style>
        ${styles.map((href) => `<link rel="stylesheet" href="${href}">`).join('')}
        <div id="gameApp"><canvas id="gameCanvas" tabindex="0"></canvas></div>`,
    }),
  );
  await page.goto('/snooker-fixture');
  return page.evaluateHandle(async (url) => {
    const { create } = await import(url);
    localStorage.setItem('carrick.snooker.preferences.v1', JSON.stringify({ view: '2d', sound: false }));
    const canvas = document.querySelector('canvas')!,
      scores: number[] = [];
    const app = create({
      canvas,
      assetUrl: (path: string) => new URL(path, new URL(url, location.href)).href,
      logicalWidth: 980,
      logicalHeight: 620,
      isZhLang: () => true,
      isDarkTheme: () => false,
      isPixelMode: () => false,
      getRecord: () => null,
      reportScore: (n: number) => scores.push(n),
      requestShellRender() {},
    });
    app.prepare();
    app.start();
    return { app, scores };
  }, gameModuleUrl('snooker'));
}

test('a pack split keeps the first ball attack and frees complete layers when muted', async ({ page }) => {
  const frame = await localFrame(page);
  await frame.evaluate(({ app }) => {
    app.audio.enabled = true;
    app.audio.unlock();
  });
  await expect.poll(() => frame.evaluate(({ app }) => app.audio.buffers.size)).toBe(8);
  const results = await frame.evaluate(({ app }) => {
    const { audio, game } = app;
    const ctx = audio.context as AudioContext;
    // All contacts below are delivered in a single playback quantum.
    let now = ctx.currentTime;
    Object.defineProperty(ctx, 'currentTime', { get: () => now });
    const active = () => Array.from(audio.impacts, (hit: any) => [...hit.sources]).flat();
    const apex = game.balls.find((b: { id: number }) => b.id === 8);
    const angle = Math.atan2(apex.y - game.cue.y, apex.x - game.cue.x);
    const world = game.world;
    let count = 0;
    let first: AudioBufferSourceNode[] = [];
    world.onEvent = (event: { type: string }) => {
      if (event.type !== 'ball') return;
      audio.play(event, 0);
      if (count++ === 0) first = active();
    };
    world.strike(angle, 80, { x: 0, y: 0 });
    for (let i = 0; i < 500 && !count; i++) world.tick();
    world.tick();
    const pack = active();
    // Even unrelated rail impacts cannot cut off a fresh velocity blend.
    for (let a = 1; a < 20; a++) audio.play({ type: 'cushion', speed: 1, a }, 0);
    const crowded = active();
    now += 0.06;
    audio.play({ type: 'pot', speed: 1, a: 8 }, 0);
    const later = active();
    audio.silence();
    const silent = active().length;
    app.destroy();
    return {
      count,
      first: first.length,
      pack: pack.length,
      crowded: crowded.length,
      preserved: first.every((s) => crowded.includes(s)),
      retired: first.every((s) => !later.includes(s)),
      silent,
    };
  });
  expect(results.count).toBeGreaterThan(16);
  expect(results).toMatchObject({ first: 2, pack: 6, crowded: 16, preserved: true, retired: true, silent: 0 });
});

test('only a committed pot lights the object line and pocket when the player changes power', async ({ page }) => {
  const frame = await localFrame(page);
  const feedback = await frame.evaluate(({ app }) => {
    const g = app.game;
    g.hand = false;
    g.mode = 'practice';
    const red = g.balls.find((ball: { id: number }) => ball.id === 8);
    const x = 3.569 / 2;
    g.world.balls = [Object.assign(g.cue, { x, y: 1.54 }), Object.assign(red, { x, y: 1.08 })];
    app.shot.angle = -Math.PI / 2;
    g.changed();
    const ctx = document.querySelector('canvas')!.getContext('2d')!;
    const labels: string[] = [];
    const arc = ctx.arc.bind(ctx);
    let contactRings = 0;
    ctx.arc = (cx, cy, ...args) => {
      // The cue meets the red one ball diameter behind its centre.
      if (Math.hypot(cx - x, cy - (1.08 + 0.0525)) < 0.002) contactRings++;
      arc(cx, cy, ...args);
    };
    const fill = ctx.fillText.bind(ctx);
    ctx.fillText = (text, x, y) => {
      labels.push(text);
      fill(text, x, y);
    };
    function mintAt(y: number) {
      const point = app.view.project({ x, y });
      const ratio = ctx.canvas.width / app.width;
      const { data } = ctx.getImageData(Math.round(point.x * ratio) - 8, Math.round(point.y * ratio) - 8, 16, 16);
      for (let i = 0; i < data.length; i += 4) if (data[i] < 165 && data[i + 1] > 210 && data[i + 2] > 175) return true;
      return false;
    }
    function check(power: number, length = 100, offset = 0) {
      labels.length = 0;
      app.prefs.guideLength = length;
      app.shot.angle = -Math.PI / 2 + offset;
      const slider = document.querySelector<HTMLInputElement>('.snk-slider input')!;
      slider.value = String(power);
      slider.dispatchEvent(new Event('input'));
      app.renderFrame();
      return [mintAt(0.55), mintAt(-0.077), labels.includes('停在袋口'), labels.includes('袋角弹出')];
    }
    const samples = [check(27), check(28), check(44, 100, 0.005), check(28, 35), check(28, 0)];
    app.destroy();
    return { samples, contactRings };
  });
  expect(feedback.contactRings).toBe(0);
  expect(feedback.samples).toEqual([
    [false, false, true, false],
    [true, true, false, false],
    [false, false, false, true],
    [false, true, false, false],
    [false, false, false, false],
  ]);
});

test('the score shows the inferred colour, respects a nomination and offers free balls in place', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const frame = await localFrame(page);
  const angle = await frame.evaluate(({ app }) => {
    const game = app.game;
    game.phase = 'colour';
    game.hand = false;
    const blue = game.balls.find((ball: { value: number }) => ball.value === 5);
    app.shot.angle = Math.atan2(blue.y - game.cue.y, blue.x - game.cue.x);
    game.break = 107;
    game.scores = [107, 28];
    game.changed();
    app.renderFrame();
    return app.getDiagnostics().angle;
  });
  const target = page.locator('.snk-status');
  const select = page.getByRole('combobox', { name: '指定彩球' });
  await expect(page.locator('.snk-frame')).toHaveText('单杆 107');
  await expect(target).toHaveText('蓝球');
  expect((await select.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await select.selectOption('7');
  expect(
    await frame.evaluate(({ app }) => {
      app.renderFrame();
      return app.getDiagnostics();
    }),
  ).toMatchObject({ angle, nominated: 7, shots: 0 });
  await expect(target).toHaveText('黑球');
  await select.selectOption('');
  await frame.evaluate(({ app }) => app.renderFrame());
  await expect(target).toHaveText('蓝球');
  await frame.evaluate(({ app }) => {
    const game = app.game;
    game.phase = 'red';
    game.break = 0;
    game.freeAvailable = true;
    game.changed();
    app.renderFrame();
  });
  await expect(page.locator('.snk-frame')).toHaveText('自由球');
  await page.getByRole('combobox', { name: '指定自由球' }).selectOption('3');
  expect(
    await frame.evaluate(({ app }) => {
      app.renderFrame();
      return app.getDiagnostics();
    }),
  ).toMatchObject({ angle, nominated: 3, target: 1, shots: 0 });
  await expect(target).toHaveText('绿球');
  await frame.evaluate(({ app }) => app.destroy());
});

test('a final black submits once, restarts on Enter and closes without a stale HUD', async ({ page }) => {
  const frame = await localFrame(page);
  const result = await frame.evaluate(({ app, scores }) => {
    const canvas = document.querySelector('canvas')!;
    const game = app.game;
    for (const b of game.balls) if (b.value && b.value !== 7) b.active = false;
    game.phase = 'clear';
    game.clearValue = 7;
    game.shoot(0, 30);
    game.world.first = [7];
    game.world.potted = [7];
    game.balls.find((b: { id: number }) => b.id === 7).active = false;
    game.finishShot();
    game.changed();
    app.renderFrame();
    app.renderFrame();
    const title = canvas.dataset.gameResultTitle;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const again = app.getDiagnostics();
    app.destroy();
    return { title, scores, again, count: document.querySelectorAll('.snk-hud').length };
  });
  expect(result).toMatchObject({ title: '你赢得本局', scores: [7], again: { frame: 2, reds: 15, shots: 0 }, count: 0 });
});

test('preserves manual aim, elevation and frame when moving between the two 3D venues', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() =>
    localStorage.setItem(
      'carrick.snooker.preferences.v1',
      JSON.stringify({ view: 'smart', sound: false, guideLength: 0 }),
    ),
  );
  const errors = await open(page, 'smart');
  await expect.poll(async () => (await state(page)).renderer, { timeout: 30000 }).toMatch(/-3d$/);
  await page.keyboard.press('Shift+ArrowRight');
  const { angle, cue, frame } = await state(page);
  await page.keyboard.press('e');
  await action(page, 'room');
  await expect.poll(async () => (await state(page)).overview).toBe(true);
  await action(page, 'venue');
  expect(await state(page)).toMatchObject({
    angle,
    cue,
    frame,
    view: 'table',
    venue: 'club',
    lift: 6,
    guideLength: 0,
    shots: 0,
  });
  await page.keyboard.press('c');
  await expect.poll(async () => (await state(page)).overview).toBe(false);
  expect(await state(page)).toMatchObject({ view: 'smart', angle, frame, lift: 6, shots: 0 });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});
test('accepts a deliberate forward delivery and keeps a return to the origin cancellable', async ({ page }) => {
  const errors = await open(page);
  const { cueScreen: p } = await state(page);
  const x = p.x + 240;
  await page.mouse.move(x, p.y);
  await page.mouse.down();
  await page.mouse.move(x - 80, p.y);
  await page.mouse.move(x, p.y);
  await page.mouse.up();
  expect((await state(page)).shots).toBe(0);
  await page.mouse.down();
  await page.mouse.move(x - 80, p.y);
  const peak = (await state(page)).pull;
  await page.mouse.move(x + 25, p.y);
  await expect.poll(async () => (await state(page)).shots).toBe(1);
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ shots: 1, power: peak, pull: null });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

async function checkReplayTip(page: Page, label: string) {
  const diagram = page.locator('.snk-replay-tip');
  await expect(diagram).toBeVisible();
  await expect(diagram).toHaveAccessibleName(label);
  await expect(diagram.locator('b')).toHaveText(label.split(' · ')[1]);
  const { spin } = await state(page);
  const offset = await diagram.evaluate((el) => {
    const ball = el.querySelector('.snk-ball-face')!.getBoundingClientRect();
    const dot = el.querySelector('i')!.getBoundingClientRect();
    return {
      x: (dot.x + dot.width / 2 - ball.x) / ball.width,
      y: (dot.y + dot.height / 2 - ball.y) / ball.height,
    };
  });
  expect(offset.x).toBeCloseTo(0.5 + 0.4 * spin.x, 2);
  expect(offset.y).toBeCloseTo(0.5 - 0.4 * spin.y, 2);
}

test('maximum replay seeks from the start, pauses for overlays and preserves the live frame', async ({ page }) => {
  const errors = await open(page);
  expect((await state(page)).pace).toBe('standard');
  await page.keyboard.press('s');
  await page.keyboard.press('e');
  await page.keyboard.press('ArrowUp');
  const { angle, power, spin, frame, lift, cue } = await state(page);
  await action(page, 'replay');
  expect((await state(page)).pace).toBe('fast');
  const controls = page.locator('.snk-playback');
  const step = (key: string) => controls.locator(`[data-step="${key}"]`);
  await expect(controls).toBeVisible();
  const board = page.locator('.snk-board');
  await expect(board.locator('.snk-side span')).toHaveText(['Ronnie O’Sullivan', 'Mick Price']);
  await expect(board.locator('.snk-frame')).toHaveText('8 (19) 5');
  const match = page.locator('.snk-match');
  await expect(controls.locator('.snk-match')).toHaveCount(0);
  await expect(match).toContainText('Final 10–6');
  await expect(match).toContainText('Frame 14');
  await expect(match).toContainText('21 Apr 1997');
  await expect(match).toContainText('147 / 5:08');
  await expect(page.locator('.snk-strike')).toBeHidden();
  await expect(controls.locator('.snk-replay-tip')).toHaveCount(0);
  await expect(page.locator('.snk-spin')).toBeHidden();
  await checkReplayTip(page, 'Spin (est.) · Low left');
  await expect.poll(async () => (await state(page)).shots).toBe(1);
  await page.keyboard.press('?');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-presentation', 'paused');
  const frozen = (await state(page)).replay;
  await page.waitForTimeout(150);
  expect((await state(page)).replay).toEqual(frozen);
  await page.keyboard.press('Escape');
  await step('play').click();
  await step('next').click();
  expect((await state(page)).replay).toMatchObject({ number: 2, paused: true });
  await checkReplayTip(page, 'Spin (est.) · High left');
  await page.keyboard.press('ArrowLeft');
  expect((await state(page)).replay).toMatchObject({ number: 1, seconds: 0, paused: true });
  await checkReplayTip(page, 'Spin (est.) · Low left');
  await page.keyboard.press('g');
  await expect(step('trace')).toHaveAttribute('aria-pressed', 'true');
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [560, 320],
    [568, 320],
    [820, 600],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await state(page)).width).toBe(width);
    expect(
      await board
        .locator('.snk-side')
        .evaluateAll((sides) => sides.every((side) => side.querySelector('span')!.scrollWidth <= side.clientWidth)),
    ).toBe(true);
    if (width < 560) {
      const bounds = await board.boundingBox();
      expect(Math.abs(bounds!.x + bounds!.width / 2 - width / 2)).toBeLessThan(1);
    }
    const bad = await page.evaluate(() => {
      const rects = [
        ...document.querySelectorAll(
          '.snk-hud button,.snk-hud input,.snk-progress,.snk-board,.snk-replay-tip,#siteBrand,#helpBtn,#overflowBtn',
        ),
      ]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width && r.height);
      return rects
        .filter(
          (r, i) =>
            r.width < 44 ||
            r.height < 44 ||
            r.left < 0 ||
            r.right > innerWidth ||
            r.bottom > innerHeight ||
            rects
              .slice(i + 1)
              .some((b) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top),
        )
        .map((r) => r.toJSON());
    });
    expect(bad).toEqual([]);
  }
  await controls.locator('input').fill('14');
  await page.keyboard.press('3');
  await expect.poll(async () => (await state(page)).renderer).toMatch(/-3d$/);
  await page.keyboard.press('c');
  expect(await state(page)).toMatchObject({ view: 'smart', replay: { number: 14, paused: true } });
  await checkReplayTip(page, 'Spin (est.) · Low');
  await page.keyboard.press('2');
  await controls.locator('input').fill('36');
  expect(await state(page)).toMatchObject({
    shots: 35,
    scores: [140, 0],
    replay: { number: 36, paused: true, failedAt: null },
  });
  await step('play').click();
  await expect.poll(async () => (await state(page)).replay.complete, { timeout: 12000 }).toBe(true);
  await expect(board.locator('.snk-side b')).toHaveText(['147', '0']);
  await expect(board.locator('.snk-frame')).toHaveText('9 (19) 5');
  await expect(page.locator('.snk-progress time')).toHaveText('5:08');
  await checkReplayTip(page, 'Spin (est.) · Low right');
  const trace = await page.locator('#gameCanvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  await step('trace').click();
  await expect(step('trace')).toHaveAttribute('aria-pressed', 'false');
  expect(
    await page
      .locator('#gameCanvas')
      .evaluate((canvas, previous) => (canvas as HTMLCanvasElement).toDataURL() !== previous, trace),
  ).toBe(true);
  await step('exit').click();
  await expect(controls).toBeHidden();
  await expect(page.locator('.snk-replay-tip')).toBeHidden();
  await expect(page.locator('.snk-spin')).toBeVisible();
  await expect(board.locator('.snk-side span')).toHaveText(['You', 'CPU']);
  expect(await state(page)).toMatchObject({
    angle,
    power,
    spin,
    frame,
    lift,
    cue,
    shots: 0,
    scores: [0, 0],
    view: '2d',
    replay: null,
    pace: 'standard',
  });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('start screen exposes the cameras, frame settings and the classic match without starting a game', async ({
  page,
}) => {
  const errors = await lobby(page, 'smart');
  const start = page.locator('.snk-lobby');
  await expect(start.locator('[data-value="smart"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(start.locator('[data-watch="frame"]')).toBeDisabled();
  await expect(page.locator('.snk-hud')).toBeHidden();
  await page.keyboard.press('Space');
  expect(await state(page)).toMatchObject({ screen: 'start', shots: 0, time: 0, loading: false });
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await state(page)).width).toBe(width);
    expect(
      await start.evaluate((root) => {
        const controls = [...document.querySelectorAll('.snk-lobby button, #overflowBtn, #helpBtn, #siteBrand')];
        const boxes = controls.map((el) => el.getBoundingClientRect()).filter((r) => r.width);
        return (
          root.scrollWidth <= innerWidth &&
          boxes.every(
            (r, i) =>
              r.height >= 44 &&
              r.width >= 44 &&
              r.top >= 0 &&
              r.bottom <= innerHeight &&
              r.left >= 0 &&
              r.right <= innerWidth &&
              !boxes
                .slice(i + 1)
                .some((b) => b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom),
          )
        );
      }),
    ).toBe(true);
  }
  await start.locator('[data-value="table"]').click();
  await page.locator('#overflowBtn').click();
  const menu = page.locator('#overflowMenu');
  await expect(menu.locator('[data-value="table"]')).toHaveAttribute('aria-pressed', 'true');
  await menu.locator('[data-setting="venue"] [data-value="club"]').click();
  await menu.locator('[data-value="expert"]').click();
  await menu.locator('[data-setting="sound"] [data-value="false"]').click();
  await menu.locator('[data-value="35"]').click();
  await menu.locator('[data-set="dark"]').click();
  await menu.locator('[data-lang="zh"]').click();
  await expect(menu.locator('#gameMenuTitle')).toHaveText('斯诺克设置');
  await menu.locator('[data-value="2d"]').click();
  await page.keyboard.press('Escape');
  await expect(start.locator('[data-value="2d"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await state(page)).toMatchObject({
    screen: 'start',
    venue: 'club',
    view: '2d',
    difficulty: 'expert',
    guideLength: 35,
    sound: false,
  });
  await expect(start.locator('[data-watch="classic"]')).toContainText('经典对局');
  await start.locator('[data-watch="classic"]').click();
  await expect(page.locator('.snk-board .snk-side span')).toHaveText(['罗尼·奥沙利文', '米克·普莱斯']);
  await checkReplayTip(page, '推算击点 · 低杆左塞');
  await expect(page.locator('.snk-playback')).toBeVisible();
  expect(await state(page)).toMatchObject({ replay: { kind: 'classic', count: 36 }, history: 0 });
  await page.locator('[data-step="exit"]').click();
  await expect(start).toBeVisible();
  await start.locator('[data-start="ai"]').click();
  expect(await state(page)).toMatchObject({ frame: 1, shots: 0, screen: 'table', mode: 'ai' });
  await expect(page.locator('[data-view="table"]')).toContainText('3D');
  await expect(page.locator('#gameCanvas')).toHaveAttribute('data-game-prepare-count', '1');
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('review practice shots, then resume the same frame from the start screen', async ({ page }) => {
  const errors = await lobby(page);
  await page.locator('[data-start="practice"]').click();
  for (let n = 1; n <= 2; n++) {
    if (n === 2) {
      await page.keyboard.press('w');
      await page.keyboard.press('d');
    }
    await page.locator('.snk-slider input').fill('2');
    await page.locator('.snk-strike').click();
    await expect.poll(async () => (await state(page)).history).toBe(n);
    await expect(page.locator('.snk-undo')).toBeVisible();
  }
  const { scores, frame, cue, angle, time, undo } = await state(page);
  await page.locator('.snk-history').click();
  await expect(page.locator('.snk-playback input')).toHaveAttribute('max', '2');
  await checkReplayTip(page, 'Cue spin · Centre');
  await page.locator('[data-step="next"]').click();
  await checkReplayTip(page, 'Cue spin · High right');
  await page.locator('[data-step="trace"]').click();
  expect(await state(page)).toMatchObject({
    screen: 'replay',
    replay: { kind: 'frame', number: 2, paused: true, trace: true },
  });
  await page.locator('[data-step="play"]').click();
  await expect.poll(async () => (await state(page)).replay.complete).toBe(true);
  expect(await state(page)).toMatchObject({ cue, scores, replay: { failedAt: null } });
  await page.locator('[data-step="exit"]').click();
  expect(await state(page)).toMatchObject({ scores, frame, cue, angle, time, undo, screen: 'table', history: 2 });
  await action(page, 'home');
  await page.locator('[data-watch="frame"]').click();
  expect(await state(page)).toMatchObject({ replay: { kind: 'frame', count: 2 } });
  await page.keyboard.press('Escape');
  await page.locator('[data-start="resume"]').click();
  expect(await state(page)).toMatchObject({ scores, frame, cue, angle, time, undo, replay: null });
  await action(page, 'restart');
  await page.locator('[data-choice="cancel"]').click();
  expect(await state(page)).toMatchObject({ history: 2, scores, cue, time });
  await action(page, 'restart');
  await page.locator('[data-choice="confirm"]').click();
  expect(await state(page)).toMatchObject({ history: 0, shots: 0, undo: 0, frame: frame + 1 });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

test('reviewing the final black preserves the result and submits the live score only once', async ({ page }) => {
  const frame = await localFrame(page);
  await frame.evaluate(({ app }) => {
    const game = app.game;
    for (const b of game.balls) if (b.value !== 0 && b.value !== 7) b.active = false;
    game.phase = 'clear';
    game.clearValue = 7;
    game.scores = [34, 34];
    game.hand = false;
    game.changed();
    app.renderFrame();
  });
  await page.locator('.snk-slider input').fill('2');
  await page.locator('.snk-strike').click();
  const canvas = page.locator('#gameCanvas');
  await expect(canvas).toHaveAttribute('data-game-result-title', '电脑赢得本局');
  await page.locator('.snk-history').click();
  await expect(page.locator('.snk-playback')).toBeVisible();
  await expect(page.locator('.snk-board .snk-side b')).toHaveText(['34', '41']);
  await expect(page.locator('.snk-match')).toContainText('终局 34–41');
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-game-result-title', '电脑赢得本局');
  const result = await frame.evaluate(({ app, scores }) => {
    const state = app.getDiagnostics();
    app.destroy();
    return { state, scores };
  });
  expect(result).toMatchObject({
    state: { status: 'over', scores: [34, 41], history: 1, replay: null, frame: 1 },
    scores: [34],
  });
});
test('favorites persist on this device and archived play leaves the live practice frame intact', async ({ page }) => {
  const errors = await lobby(page);
  const locale = page.locator('.snk-locale');
  await expect(locale).toHaveText('中文');
  await locale.click();
  await expect(page.locator('[data-library]')).toContainText('历史对局');
  await page.locator('[data-start="practice"]').click();
  await expect(page.locator('#siteBrand')).toBeHidden();
  await expect(page.locator('#helpBtn')).toBeHidden();
  await page.locator('#overflowBtn').click();
  await page.locator('.snk-guide').click();
  await expect(page.locator('#helpOverlay')).toBeVisible();
  await page.keyboard.press('Escape');
  for (let i = 1; i <= 2; i++) {
    await page.locator('.snk-slider input').fill('2');
    await page.locator('.snk-strike').click();
    await expect.poll(async () => (await state(page)).history).toBe(i);
    await expect(page.locator('.snk-undo')).toBeVisible();
    if (i === 1) {
      await page.locator('.snk-history').click();
      const star = page.locator('.snk-match .snk-star');
      await expect(star).toHaveAttribute('aria-pressed', 'false');
      await star.click();
      await expect(star).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-step="exit"]').click();
    }
  }
  const { cue, scores } = await state(page);
  await action(page, 'home');
  await page.locator('[data-library]').click();
  await expect(page.locator('.snk-open')).toHaveCount(1);
  await expect(page.locator('.snk-open')).toContainText('2 杆');
  await page.reload();
  await expect(page.locator('[data-library]')).toContainText('历史对局');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('[data-library]').click();
  await page.locator('[data-filter="stars"]').click();
  await expect(page.locator('.snk-open')).toContainText('2 杆');
  await page.locator('.snk-open').click();
  await expect(page.locator('.snk-match')).toContainText('自由练习');
  await page.locator('[data-step="next"]').click();
  await page.locator('[data-step="play"]').click();
  await expect.poll(async () => (await state(page)).replay.complete).toBe(true);
  expect(await state(page)).toMatchObject({ cue, scores, history: 0, replay: { count: 2, failedAt: null } });
  await page.locator('[data-step="exit"]').click();
  await expect(page.locator('.snk-saved .snk-star')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.snk-saved .snk-star').click();
  await expect(page.locator('.snk-open')).toHaveCount(0);
  await page.locator('[data-filter="recent"]').click();
  await expect(page.locator('.snk-open')).toHaveCount(1);
  await page.locator('.snk-back').click();
  await locale.click();
  await expect(page.locator('[data-library]')).toContainText('My matches');
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});
test('practice undo removes the discarded replay and unavailable storage leaves live review usable', async ({
  page,
}) => {
  const errors = await lobby(page);
  const play = async () => {
    await page.locator('[data-start=practice]').click();
    await page.locator('.snk-slider input').fill('2');
    await page.locator('.snk-strike').click();
    await expect(page.locator('.snk-undo')).toBeVisible();
  };
  await play();
  await page.locator('.snk-undo').click();
  await action(page, 'home');
  await page.locator('[data-library]').click();
  await expect(page.locator('.snk-saved p')).toContainText('Play a shot');
  await page.addInitScript(() =>
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError');
      },
    }),
  );
  await page.reload();
  await play();
  await page.locator('.snk-history').click();
  await expect(page.locator('.snk-message')).toContainText('Could not save');
  await expect.poll(async () => (await state(page)).replay?.complete).toBe(true);
  await page.locator('[data-step=exit]').click();
  expect(await state(page)).toMatchObject({ history: 1, screen: 'table' });
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});
test('a slow lobby photo never blocks portal handoff or controls', async ({ page, baseURL }) => {
  const errors = await collectErrors(page);
  let release!: () => void;
  const paused = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/lobby.webp', async (route) => {
    await paused;
    await route.continue();
  });
  await page.addInitScript(() => {
    window.addEventListener('carrick:ready', () => {
      document.documentElement.dataset.launchAtReady = String(!!document.getElementById('cg-launch'));
    });
  });
  const photo = page.locator('.snk-photo');
  try {
    const requested = page.waitForRequest('**/lobby.webp');
    await page.goto('/snooker/', { referer: new URL('/', baseURL).href, waitUntil: 'commit' });
    await requested;
    await expect(page.locator('html')).toHaveAttribute('data-launch-at-ready', 'true');
    await expect(page.locator('#cg-launch')).toHaveCount(0);
    await expect(photo).toHaveCSS('background-image', /data:image\/webp/);
    expect(await photo.evaluate((el: HTMLImageElement) => el.complete)).toBe(false);
    await page.locator('#overflowBtn').click();
    await expect(page.locator('#overflowMenu')).toBeVisible();
    await page.keyboard.press('Escape');
  } finally {
    release();
  }
  await photo.evaluate((el: HTMLImageElement) => el.decode());
  expect(await photo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1920);
  expect(errors).toEqual({ consoleErrors: [], pageErrors: [] });
});

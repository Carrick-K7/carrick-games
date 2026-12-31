import { expect, test, type Page, type Route } from '@playwright/test';

test('lobby retains its small cover if the full image fails to decode', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    value: { saveData: false, effectiveType: '4g', downlink: 30 },
  }));
  const full = /\/art\/carrick-fps\.webp\?v=/;
  await page.route(full, route => route.fulfill({ contentType: 'image/webp', body: 'truncated image' }));
  const failed = page.waitForResponse(full);
  await page.goto('/fps/');
  await (await failed).finished();
  const keyart = page.locator('#keyart');
  await expect(keyart).toHaveCSS('background-image', /\/art\/lobby\.webp/);
  const width = await keyart.evaluate(async node => {
    const img = new Image();
    img.src = getComputedStyle(node).backgroundImage.slice(5, -2);
    await img.decode();
    return img.naturalWidth;
  });
  expect(width).toBe(896);
  await expect(page.locator('#formats button')).toHaveCount(4);
  await page.unroute(full);
  await page.reload();
  await expect(keyart).toHaveCSS('background-image', /\/art\/carrick-fps\.webp/, { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('recover an interrupted render import while the scene and field packs load in parallel', async ({ page }) => {
  test.setTimeout(110000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    value: { saveData: true, effectiveType: '3g' },
  }));
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname.split('/').pop()!));
  let interrupted: Route | undefined;
  const held = /\/render\.js\?v=/;
  await page.route(held, route => { interrupted = route; }, { times: 1 });
  await page.goto('/fps/');
  await expect(page.locator('[data-do=play]')).toBeVisible();
  expect(requests).not.toContain('render.js');
  await page.locator('[data-do=play]').click();
  await expect.poll(() => Boolean(interrupted)).toBe(true);
  // These imports belong to the renderer. It has yet to send its first byte.
  await expect.poll(() => requests).toEqual(expect.arrayContaining([
    'blade-art.js', 'relight.js', 'field-kit.bin', 'three.module.js',
  ]));
  await interrupted!.abort('connectionreset');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
  await expect(page.locator('#matchBar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
  expect(requests.filter(file => file === 'render.js')).toHaveLength(2);
  for (const name of ['field-kit.bin', 'field-units.bin', 'field-surfaces.bin', 'field-gear.bin', 'three.core.js']) {
    expect(requests.filter(file => file === name)).toHaveLength(1);
  }
  expect(errors).toEqual([]);
});

test('a transient lobby failure recovers without a modal or duplicate startup', async ({ page }) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/\/app\.js\?v=/, async route => {
    requests.push(route.request().url());
    if (requests.length < 3) await route.abort('connectionreset');
    else await route.continue();
  });
  await page.goto('/fps/');
  await expect(page.locator('[data-do=play]')).toBeVisible({ timeout: 12000 });
  await expect(page.locator('#formats button')).toHaveCount(4);
  await expect(page.locator('#app-recovery')).toHaveCount(0);
  await expect(page.locator('#startup')).toBeHidden();
  expect(requests.length).toBe(3);
  expect(new Set(requests.map(url => url.split('#')[0])).size).toBe(1);
  expect(errors).toEqual([]);
});

test('a persistent interruption stops at a usable lobby or a manual reconnect', async ({ page }) => {
  test.setTimeout(50000);
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    value: { saveData: true, effectiveType: '3g' },
  }));
  const entry = /\/app\.js\?v=/;
  let lobby = 0, battle = 0;
  await page.route(entry, route => { lobby++; return route.abort('connectionreset'); });
  await page.goto('/fps/');
  const reconnect = page.getByRole('button', { name: '重新连接' });
  await expect(reconnect).toBeVisible({ timeout: 12000 });
  await expect(page.locator('#app-recovery')).toHaveCount(0);
  expect(lobby).toBe(3);
  await page.unroute(entry);
  await page.route(/\/render\.js\?v=/, route => { battle++; return route.abort('connectionreset'); });
  await reconnect.click();
  const play = page.locator('[data-do=play]');
  await expect(play).toBeVisible();
  await play.click();
  await expect(page.locator('#notice')).toContainText('战场连接中断', { timeout: 12000 });
  await expect(page.locator('#loading')).toBeHidden();
  await expect(play).toBeEnabled();
  await expect(play).toBeVisible();
  expect(battle).toBe(3);
  await expect(page.locator('#app-recovery')).toHaveCount(0);
  const refresh = page.locator('#notice').getByRole('button', { name: '重新连接' });
  await expect(refresh).toBeVisible();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  await page.unroute(/\/render\.js\?v=/);
  await Promise.all([page.waitForEvent('domcontentloaded'), refresh.click()]);
  await expect(play).toBeVisible();
  await expect(page.locator('#field')).toBeHidden();
  expect(await page.evaluate(() => document.pointerLockElement === null)).toBe(true);
  expect(battle).toBe(3);
});

async function tapMix(page: Page) {
  // Tap the final mix, downstream of every gain. A play() event alone cannot
  // tell us whether the actual MP3 decoded into audible samples.
  await page.addInitScript(() => {
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, node: AudioNode, args) {
        if (args[0] === node.context.destination) {
          const meter = node.context.createAnalyser();
          Reflect.apply(connect, node, [meter]);
          const samples = new Float32Array(meter.fftSize);
          Object.assign(window, {
            scoreMix() {
              meter.getFloatTimeDomainData(samples);
              const peak = samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
              return { peak, time: meter.context.currentTime, span: samples.length / meter.context.sampleRate };
            },
          });
        }
        return Reflect.apply(connect, node, args);
      },
    });
  });
  return () => page.evaluate(() => (window as typeof window & {
    scoreMix: () => { peak: number, time: number, span: number }
  }).scoreMix());
}

test('lobby music reaches the Web Audio output, switches tracks and fades on leaving', async ({ page }) => {
  const mix = await tapMix(page);
  const peak = async () => (await mix()).peak;
  const music = page.locator('#scoreName');
  const audible = async (title: string) => {
    await expect(music).toHaveAttribute('aria-pressed', 'true', { timeout: 12000 });
    await expect(page.locator('#trackTitle')).toHaveText(title);
    await expect.poll(peak, { timeout: 10000 }).toBeGreaterThan(0.0002);
  };
  const silent = async () => {
    await expect(music).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(peak).toBeLessThan(0.00001);
  };
  await page.goto('/fps/');
  await music.click();
  await audible('雾港');
  await page.locator('#musicNext').click();
  await audible('潮痕');
  await music.click();
  await silent();
  await music.click();
  await audible('潮痕');
  await page.locator('#nav [data-do=record]').click();
  await silent();
  await page.locator('#nav [data-do=home]').click();
  await audible('潮痕');
});

for (const [index, title] of [[0, '突破'], [3, '占领']] as const) {
  test('enter a real AI round from the loadout lobby · ' + title, async ({ page }) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let attempts = 0;
    const stalled: Route[] = [];
    const assets: string[] = [];
    page.on('request', req => {
      const file = new URL(req.url()).pathname.split('/art/')[1];
      if (file) assets.push(file);
    });
    if (index === 0) {
      await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
        value: { saveData: false, effectiveType: '4g', downlink: 30 },
      }));
      await page.route(/\/art\/addons\.bin\?v=/, (route) => ++attempts === 1
        ? route.fulfill({ status: 503, body: 'Temporary failure' })
        : route.continue());
    } else {
      // Withhold the first byte until the round has drawn a frame and paused.
      await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
        value: { saveData: true },
      }));
      await page.route(/\/art\/mist-cue\.mp3\?v=/, (route) => { stalled.push(route); });
    }
    // Exercise a laptop-sized arena on headless software GL with the real default effects.
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/fps/');
    const mode = page.locator('#formats button').nth(index);
    await expect(mode).toContainText(title);
    await mode.click();
    await expect(mode).toHaveAttribute('aria-pressed', 'true');
    if (index !== 0) {
      await expect.poll(() => stalled.length).toBeGreaterThan(0);
      await expect(page.locator('#scoreName')).toHaveAttribute('aria-busy', 'true');
    }
    await page.locator('[data-do=play]').click();
    await expect(page.locator('#field')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('#loading')).toBeHidden({ timeout: 45000 });
    // Loading closes after the first actual draw. Pause before further browser round trips
    // so SwiftShader does not queue new battle frames while we inspect that frame.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
    await expect(page.locator('#scoreName')).toHaveAttribute('aria-pressed', 'false');
    if (index === 0) {
      expect(attempts).toBe(2);
      // A cold spawn with the default AK never fetches another gun's close-up.
      expect(assets.filter(file => /^portrait/.test(file) && file !== 'portrait0.bin')).toEqual([]);
    } else {
      expect(assets).toEqual(expect.arrayContaining(['lobby.webp', 'field-kit.bin', 'field-units.bin', 'field-gear.bin', 'field-surfaces.bin', 'field-bank.mp3']));
      expect(assets.filter(file => /^(kit\.|carrick-fps|portrait|harbor|addons|recon|ak47-|pier|mist\.)/.test(file))).toEqual([]);
      expect(assets.filter(file => file === 'field-bank.mp3')).toHaveLength(1);
    }
    await Promise.all(stalled.map((route) => route.abort()));
    await expect(page.locator('#view')).toBeVisible();
    expect(await page.evaluate(() => document.querySelector<HTMLCanvasElement>('#view')!.width)).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}

test('a delayed lobby on a nominal 10 Mbps link enters with the four field packs while audio is stalled', async ({ page }) => {
  test.setTimeout(100000);
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    value: { downlink: 10, effectiveType: '4g', saveData: false },
  }));
  const files: string[] = [], stalled: Route[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/art/')) files.push(path.split('/').at(-1)!);
  });
  // Reproduce a slow first network round trip despite the fast browser estimate.
  await page.route(/\/app\.js\?v=/, async route => {
    await new Promise(done => setTimeout(done, 800));
    await route.continue();
  });
  await page.route(/\/art\/field-bank\.mp3\?v=/, route => { stalled.push(route); });
  await page.setViewportSize({ width: 960, height: 540 });
  try {
    await page.goto('/fps/');
    await expect(page.locator('#loading')).toHaveClass(/compact/);
    await page.keyboard.press('Enter');
    await expect(page.locator('#field')).toBeVisible();
    await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
    expect(stalled).toHaveLength(1);
    expect(files.filter(f => /^field-.*\.bin$/.test(f)).sort()).toEqual([
      'field-gear.bin', 'field-kit.bin', 'field-surfaces.bin', 'field-units.bin',
    ]);
    expect(files.filter(f => /^(arms|addons|recon|flight|atlas)\.bin$|^harbor\.mp3$/.test(f))).toEqual([]);
  } finally {
    await Promise.all(stalled.map(route => route.abort()));
  }
});

test('3G combat sounds play before the full bank and the selected portrait arrive', async ({ page }) => {
  test.setTimeout(110000);
  const files: string[] = [], errors: string[] = [], stalled: Route[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    const file = new URL(request.url()).pathname.split('/art/')[1];
    if (file) files.push(file);
  });
  let hold = true;
  await page.route(/\/art\/(field-bank\.mp3|portrait0\.bin)\?v=/, route => {
    if (!hold) return route.continue();
    stalled.push(route);
  });
  await page.setViewportSize({ width: 720, height: 405 });
  await page.addInitScript(() => {
    // Keep real rendering and Web Audio. Use the game's software renderer
    // so a driver compiling WebGL shaders cannot consume the audio timeout.
    // The adjacent delayed-portrait test exercises the WebGL upgrade.
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(fn, canvas, args) { return args[0] === 'webgl2' ? null : Reflect.apply(fn, canvas, args); },
    });
    localStorage.setItem('breakwater-settings-v1', JSON.stringify({
      format: 0, quality: 2, kit: 0, mute: false, volume: 60,
    }));
    Object.defineProperty(navigator, 'connection', {
      value: { downlink: 1.45, effectiveType: '3g', saveData: false },
    });
  });
  type Early = {
    step: boolean; fire: boolean; duration?: number; audible?: number;
    installed?: number; fullShot?: number; order: string[];
  };
  const read = () => page.evaluate(() => (window as typeof window & { early: Early }).early);
  try {
    await page.goto('/fps/');
    await page.evaluate(async () => {
      const src = document.querySelector<HTMLLinkElement>('link[rel="modulepreload"][href^="app.js?"]')!.href;
      const { AudioEngine } = await import(src.replace('app.js?', 'sound.js?'));
      const { fieldCues } = await import(src.replace('app.js?', 'field-cues.js?'));
      const voice = AudioEngine.prototype.voice;
      const state: Early = { step: false, fire: false, order: [] };
      Object.assign(window, { early: state });
      const install = AudioEngine.prototype.setBank;
      AudioEngine.prototype.setBank = function (bank: AudioBuffer, partial = false) {
        install.call(this, bank, partial);
        if (!this.partial) state.installed = this.bank.duration;
      };
      // An optional portrait can time out before the first shot.
      const request = window.fetch.bind(window);
      window.fetch = (input, options) => {
        const path = new URL(input instanceof Request ? input.url : String(input), location.href).pathname;
        if (path.endsWith('/portrait0.bin')) {
          state.order.push('portrait');
          options?.signal?.addEventListener('abort', () => state.order.push('aborted'), { once: true });
        }
        if (path.includes('/art/ak47-')) state.order.push('texture');
        return request(input, options);
      };
      AudioEngine.prototype.voice = function (key: string, ...args: unknown[]) {
        const node = voice.call(this, key, ...args);
        if (!node) return;
        const bank: AudioBuffer = node.src.buffer;
        if (!this.partial) {
          if (key === 'fire0' && node.bus === 'self' && bank === this.bank) state.fullShot = bank.duration;
        } else {
          if (!state.duration) {
            state.duration = bank.duration;
            const data = bank.getChannelData(0), rate = bank.sampleRate;
            state.audible = Object.keys(fieldCues).filter(name => {
              const [[at, length]] = fieldCues[name];
              return data.subarray(at * rate, (at + length) * rate).some(v => Math.abs(v) > .001);
            }).length;
          }
          if (key === 'fire0' && node.bus === 'self') state.fire = true;
          if (key.startsWith('footstep-') && node.bus === 'props') state.step = true;
        }
        return node;
      };
    });
    await page.locator('[data-do=play]').click();
    await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
    await expect.poll(() => new Set(stalled.map(r => new URL(r.request().url()).pathname)).size).toBe(2);
    await page.keyboard.down('w');
    await page.mouse.click(360, 203);
    await expect.poll(read, { timeout: 15000 }).toMatchObject({ step: true, fire: true });
    await page.keyboard.press('Escape');
    await page.keyboard.up('w');
    const pause = page.getByRole('dialog', { name: '战斗暂停' });
    await expect(pause).toBeVisible();
    const first = await read();
    expect(first.audible).toBe(99);
    expect(first.installed).toBeUndefined();
    expect(first.duration).toBeCloseTo(48.232, 2);
    expect(first.order[0]).toBe('portrait');
    if (first.order.includes('texture')) expect(first.order[1]).toBe('aborted');
    expect(files).toContain('field-mips.bin');
    expect(files.filter(f => f === 'field-fx.mp3')).toHaveLength(1);
    expect(files.filter(f => /^(field-surfaces|harbor)/.test(f))).toEqual([]);
    hold = false;
    await Promise.all(stalled.splice(0).map(route => route.continue()));
    // Pause leaves downloads running. Prove the bank can replace the
    // starter without a movement event. Resume, then check the next shot.
    await expect.poll(async () => (await read()).installed ?? 0, { timeout: 15000 }).toBeCloseTo(60.4, 2);
    await pause.locator('[data-do=resume]').click();
    await page.mouse.down();
    try {
      await expect.poll(async () => (await read()).fullShot ?? 0, { timeout: 15000 }).toBeCloseTo(60.4, 2);
    } finally {
      await page.mouse.up();
    }
    await page.keyboard.press('Escape');
    expect(files.filter(f => f === 'field-bank.mp3')).toHaveLength(1);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(stalled.map(route => route.abort()));
  }
});

test('a delayed field portrait replaces the selected gun in place during play', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 720, height: 405 });
  await page.addInitScript(() => {
    localStorage.setItem('breakwater-settings-v1', JSON.stringify({ kit: 14, quality: 2, format: 0, mute: true }));
    Object.defineProperty(navigator, 'connection', { value: { downlink: 4, saveData: false } });
  });
  const pending: Route[] = [], portraits: string[] = [], errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    const file = new URL(req.url()).pathname.split('/art/')[1];
    if (/^portrait\d+\.bin$/.test(file)) portraits.push(file);
  });
  await page.route(/\/art\/portrait14\.bin\?v=/, route => { pending.push(route); });
  type Frame = { step: number; level: number; id: number; count: number; geometry: number[] };
  // Synchronous page.evaluate polling can sit behind several full software
  // WebGL frames while the portrait request is being held. Notify the test
  // on the actual draw transition and keep the last low pose for comparison.
  let observed: Frame[] = [];
  await page.exposeFunction('reportFieldFrames', (frames: Frame[]) => { observed = frames; });
  try {
    await page.goto('/fps/');
    await page.evaluate(async () => {
      const src = document.querySelector<HTMLLinkElement>('link[rel="modulepreload"][href^="app.js?"]')!.href;
      const { Display } = await import(src.replace('app.js?', 'render.js?'));
      const paint = Display.prototype.draw;
      const fieldFrames: Frame[] = [];
      const { reportFieldFrames } = window as typeof window & { reportFieldFrames: (poses: Frame[]) => Promise<void> };
      Display.prototype.draw = function (round: { time: number }, dt: number) {
        paint.call(this, round, dt);
        if (fieldFrames.length === 2 || round.time < .15) return;
        const { id, level, iron, baseLength, L } = this.held.userData;
        const count = [...this.guns.values()].filter(gun => gun.visible).length;
        const pose = { id, level, count, step: round.time, geometry: [iron, baseLength, L] };
        if (fieldFrames[0]?.level === level) fieldFrames[0] = pose;
        // A display refresh can occur twice in one 60 Hz simulation step.
        else if (!fieldFrames.length || round.time > fieldFrames[0].step) {
          fieldFrames.push(pose);
          void reportFieldFrames(fieldFrames);
        }
      };
    });
    await page.locator('[data-do=play]').click();
    await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
    await expect.poll(() => observed, { timeout: 15000 }).toHaveLength(1);
    expect(observed[0]).toMatchObject({ id: 14, level: 1, count: 1 });
    expect(pending).toHaveLength(1);
    await pending.shift()!.continue();
    await expect.poll(() => observed, { timeout: 30000 }).toHaveLength(2);
    await page.keyboard.press('Escape');
    const [low, high] = observed;
    expect(low).toMatchObject({ id: 14, level: 1, count: 1 });
    expect(high).toMatchObject({ id: 14, level: 2, count: 1, geometry: low.geometry });
    expect(high.step).toBeGreaterThan(low.step);
    expect(portraits).toEqual(['portrait14.bin']);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(pending.map(route => route.abort()));
  }
});

for (const scope of [false, true]) test(`fallen camera, loadout and frozen ${scope ? 'scope' : 'rifle'} before report`, async ({ page }) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/fps/');
  await page.evaluate(async scoped => {
    // Exercise the real DOM and simulation without depending on bot aim, GPU
    // scheduling or a test-only hook in the shipped game.
    const src = document.querySelector<HTMLLinkElement>('link[rel="modulepreload"][href^="app.js?"]')!.href;
    const { Round } = await import(src.replace('app.js?', 'sim.js?'));
    const { Display } = await import(src.replace('app.js?', 'render.js?'));
    const paint = Display.prototype.draw;
    let framed = false;
    Display.prototype.draw = function (r: InstanceType<typeof Round>, dt: number) {
      paint.call(this, r, dt);
      if (r.p.hp > 0 && r.p.deaths) framed = scoped ? r.scopeMix === 1 : !!this.held?.visible;
    };
    const update = Round.prototype.update;
    Round.prototype.update = function (...args: unknown[]) {
      if (framed) {
        const layers = ['view', 'hud'].map(id => document.querySelector<HTMLCanvasElement>('#' + id)!);
        const last = layers.map(c => c.toDataURL());
        const strip = document.querySelector<HTMLCanvasElement>('#matchBar')!;
        const hadScore = !strip.hidden && strip.width > 0;
        this.end(this.team);
        setTimeout(() => {
          // Observe the canvases and the overlay together. A sequence of
          // driver round trips can span the entire three-second verdict.
          const banner = document.querySelector<HTMLElement>('#verdict')!;
          const report = document.querySelector<HTMLElement>('#overlay')!;
          const visible = (el: HTMLElement) => el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length > 0;
          Object.assign(window, {
            frozenFrame: {
              victory: visible(banner) && banner.textContent!.includes('胜利'),
              reportHidden: report.hidden && !visible(report),
              scoreRetired: hadScore && strip.hidden && !visible(strip),
              visible: layers.map(visible),
              unchanged: layers.map((c, i) => c.toDataURL() === last[i]),
            },
          });
        }, 350);
        return;
      }
      if (!this.p.deaths) {
        this.p.immune = 0;
        this.damage(this.p, this.units[this.rules.size], 200);
        if (scoped) this.chooseKit(2);
        this.bot = () => {};
      }
      if (this.ready && this.p.dead > 0 && !document.querySelector('#deployment.held')) return;
      update.apply(this, args);
      if (scoped && this.p.hp > 0 && this.p.deaths) {
        this.slot = 1;
        this.ads = 1;
        this.aim = true;
      }
    };
    Object.defineProperty(HTMLCanvasElement.prototype, 'requestPointerLock', { value: undefined });
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(fn, canvas, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(fn, canvas, args);
      },
    });
  }, scope);
  await page.locator('#formats button').first().click();
  await page.locator('[data-do=play]').click();
  const panel = page.locator('#deployment');
  await expect(panel).toBeVisible({ timeout: 60000 });
  await expect(page.locator('#view')).toBeVisible();
  await expect(panel.locator('.deployTime')).toContainText('自动复活');
  await page.mouse.click(480, 240);
  await page.mouse.wheel(0, 80);
  await expect(panel.locator('.deployLoadout')).toBeHidden();
  await expect(page.locator('#deployStage')).toHaveCount(0);
  await panel.locator('[data-edit]').click();
  await expect(panel.locator('.deployLoadout')).toBeVisible();
  await expect(panel.locator('.deployTime')).toContainText('战斗进行中');
  const timer = panel.locator('.deployTime b');
  const initialTime = await timer.textContent();
  await expect(timer).not.toHaveText(initialTime!, { timeout: 8000 });
  await expect(panel.locator('.deployLoadout')).toBeVisible();
  await expect(page.locator('#deployStage')).toBeVisible();
  await page.keyboard.press('Digit3');
  await expect(panel.locator('.deployName')).toContainText('爪子刀');
  await page.keyboard.press('Enter');
  await expect(panel).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { frozenFrame?: unknown }).frozenFrame)).toEqual({
    victory: true, reportHidden: true, scoreRetired: true, visible: [true, true], unchanged: [true, true],
  });
  await expect(page.locator('#overlay[data-outcome=victory]')).toBeVisible({ timeout: 7000 });
  await expect(page.locator('#verdict')).toBeHidden();
  expect(errors).toEqual([]);
});

test.describe('touch pause', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 932, height: 430 } });
  test('a tap pauses on a ladder until the player resumes and releases their grip', async ({ page }) => {
    test.setTimeout(135000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
    await page.goto('/fps/');
    await page.evaluate(async () => {
      const src = document.querySelector<HTMLLinkElement>('link[rel="modulepreload"][href^="app.js?"]')!.href;
      const { Display } = await import(src.replace('app.js?', 'render.js?'));
      const { roofs } = await import(src.replace('app.js?', 'roofs.js?'));
      const { Round } = await import(src.replace('app.js?', 'sim.js?'));
      const draw = Display.prototype.draw;
      // Measure the fall on the game clock. Slow software frames can
      // contain many 60 Hz steps, including the entire release event.
      const move = Round.prototype.player;
      let placed = false, steps = 0, landed = false;
      Round.prototype.player = function (...args: unknown[]) {
        const held = !!this.p.climb, height = this.p.y;
        const result = move.apply(this, args);
        if (placed && !landed && (steps || (held && !this.p.climb))) {
          if (this.p.climb || this.p.y > height || this.p.y < 0 || args[0] !== 1 / 60) {
            throw Error('Invalid ladder descent on step ' + (steps + 1));
          }
          if (!steps) document.body.dataset.releaseHeight = String(height);
          steps++;
          if (this.p.y === 0) {
            landed = true;
            document.body.dataset.fallSteps = String(steps);
          }
        }
        return result;
      };
      Display.prototype.draw = function (r: InstanceType<typeof Round>, dt: number) {
        if (!placed && !r.pauseLeft) {
          placed = true;
          const { x, z, s } = roofs[0].ladder;
          Object.assign(r.p, { x, z: z + s * .84, yaw: 0, immune: Infinity });
          for (let i = 0; i < 60; i++) r.player(1 / 60, { forward: 1 });
        }
        draw.call(this, r, dt);
        document.body.dataset.grip = r.p.climb ? String(r.p.y) : r.p.y ? 'falling' : 'ground';
      };
    });
    await page.locator('[data-do=play]').tap();
    const body = page.locator('body');
    await expect(body).toHaveAttribute('data-grip', /^[1-5]/, { timeout: 60000 });
    const height = await body.getAttribute('data-grip');
    const dialog = page.getByRole('dialog', { name: '战斗暂停' });
    await page.locator('[data-key=pause]').tap();
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-do=resume]').tap();
    await expect(dialog).toBeHidden();
    await expect(body).toHaveAttribute('data-grip', height!);
    await page.locator('[data-key=jump]').tap();
    // Require the *drawn* ground pose as well as the release step.
    await expect(body).toHaveAttribute('data-grip', 'ground', { timeout: 30000 });
    await expect(body).toHaveAttribute('data-release-height', height!);
    expect(Number(height)).toBeCloseTo(1.92, 5);
    await expect(body).toHaveAttribute('data-fall-steps', '29');
    await page.locator('[data-key=pause]').tap();
    await expect(dialog).toBeVisible();
    await page.locator('#overlay').tap({ position: { x: 5, y: 5 } });
    await expect(dialog).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe('field pickup', () => {
  test.use({ hasTouch: true, viewport: { width: 920, height: 520 } });
  test('touch collects remaining rounds and X exchanges a gun from the field kit', async ({ page }) => {
    test.setTimeout(90000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
    await page.goto('/fps/');
    await page.evaluate(async () => {
      const src = document.querySelector<HTMLLinkElement>('link[rel="modulepreload"][href^="app.js?"]')!.href;
      const { Display } = await import(src.replace('app.js?', 'render.js?'));
      const draw = Display.prototype.draw;
      const { Round } = await import(src.replace('app.js?', 'sim.js?'));
      let added = false;
      Display.prototype.draw = function (r: InstanceType<typeof Round>, dt: number) {
        if (!added) {
          added = true;
          r.bot = () => {};
          r.dropGun(r.p, 0, 7);
          r.dropGun(r.p, 7, 13);
        }
        draw.call(this, r, dt);
        const visible = this.loot.filter((obj: { visible: boolean }) => obj.visible).length;
        document.body.dataset.gear = [r.activeKit, r.supply[0], r.reserve[0], visible].join('/');
      };
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = new Proxy(context, {
        apply(fn, canvas, args) { return args[0] === 'webgl2' ? null : Reflect.apply(fn, canvas, args); },
      });
    });
    await page.locator('#formats button').nth(1).click();
    await page.locator('[data-do=play]').tap();
    await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
    const body = page.locator('body');
    await expect(body).toHaveAttribute('data-gear', '0/30/150/2');
    await page.locator('[data-key="pickup"]').tap();
    await expect(body).toHaveAttribute('data-gear', '0/30/157/1');
    await page.keyboard.press('KeyX');
    await expect(body).toHaveAttribute('data-gear', '7/13/0/1');
    await expect(page.locator('[data-key="pickup"]')).toBeVisible();
    await page.locator('[data-key="pickup"]').tap();
    await expect(body).toHaveAttribute('data-gear', '0/30/157/1');
    expect(errors).toEqual([]);
  });
});

test('v2 export imports on confirmation and preserves prior modes after reload', async ({ page }) => {
  const settings = {
    volume: 31, music: 45, previousMusic: 82, feedback: 80, brightness: 75, mute: false, sens: 45,
    quality: 1, shake: 1, fps: 0, fov: 66, format: 2, team: 1, level: 1, kit: 0, sidearm: 3, alternate: 5, blade: 10,
  };
  const career = {
    played: 6, wins: 3, downs: 12, assists: 2, deaths: 4, seconds: 100,
    byMode: [0, 1, 2].map(() => ({ played: 2, wins: 1, downs: 4 })),
  };
  const file = { type: 'carrick-fps', version: 2, settings, career: { ...career, points: 5200 } };
  await page.goto('/fps/#export');
  const upload = () => page.locator('.profileTools input[type=file]').setInputFiles({
    name: 'profile.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)),
  });
  const saved = () => page.evaluate(() => localStorage.getItem('breakwater-career-v1'));
  // Navigation can finish before the lobby's dynamic import writes the
  // initial career. Snapshot exactly what the profile panel opened with.
  const picker = page.getByRole('button', { name: '导入存档' });
  await expect(picker).toBeVisible();
  const before = await saved();
  expect(before).not.toBeNull();
  expect(JSON.parse(before!)).toEqual({
    played: 0, wins: 0, downs: 0, assists: 0, deaths: 0, seconds: 0,
    byMode: Array.from({ length: 4 }, () => ({ played: 0, wins: 0, downs: 0 })),
  });
  await upload();
  await page.locator('.profileTools').getByRole('button', { name: '取消' }).click();
  expect(await saved()).toEqual(before);
  await upload();
  await page.getByRole('button', { name: '确认替换' }).click();
  await page.reload();
  await expect(picker).toBeVisible();
  expect(JSON.parse((await saved())!)).toEqual({
    ...career, byMode: [...career.byMode, { played: 0, wins: 0, downs: 0 }],
  });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!))).toMatchObject(settings);
});

test('armory swaps a single secondary and persists three slots', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/fps/');
  await page.locator('#kitBadge').click();
  const armed = page.locator('.pick[aria-pressed="true"]');
  const pick = (id: number) => page.locator('.pick[data-do=kit' + id + ']');
  for (const id of [5, 9, 2]) {
    await pick(id).click();
    await expect(armed).toHaveCount(3);
    await expect(pick(id)).toHaveAttribute('aria-pressed', 'true');
  }
  await pick(11).click();
  await expect(pick(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(pick(9)).toHaveAttribute('aria-pressed', 'false');
  await expect(pick(2)).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('#kitName > span')).toHaveText(['1AK47', '2AWP', '3爪子刀']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!)))
    .toMatchObject({ kit: 0, secondary: 2, sidearm: 9, blade: 11 });
});

test('QBZ-191 preview keeps the saved primary until selected and retains all six attachments', async ({ page }) => {
  await page.goto('/fps/#armory/qbz191');
  const pick = page.locator('.pick[data-do=kit13]');
  const stage = page.locator('.rack[data-model="13"] .stage:not([data-waiting]) #kitStage[title]');
  await expect(stage).toBeVisible();
  await expect(pick).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.pick[data-do=kit0]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.benchHead output')).toContainText('弧形弹匣 · 30 发');
  await pick.click();
  await expect(stage).toBeVisible();
  await page.locator('[data-mod="1"]').click();
  await expect(page.locator('.sightRail button')).toHaveText(['机瞄', 'EXPS3 1×', 'SLx 3×', 'VMX 无框 1×', 'Micro T-2 1×']);
  await page.locator('[data-sight="129"]').click();
  await page.locator('[data-apply]').click();
  await page.locator('[data-fit=fill]').click();
  await expect(page.locator('[data-pose=load]')).toHaveAttribute('title', '弧形弹匣 · 42 发');
  await page.reload();
  await expect(stage).toBeVisible();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-sight="129"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sockets [aria-pressed=true]')).toHaveCount(5);
  await expect(page.locator('.pick[aria-pressed=true]')).toHaveCount(3);
  await page.locator('[data-upgrade]').click();
  await page.locator('[data-fit=clear]').click();
  await expect(page.locator('[data-pose=load]')).toHaveAttribute('title', '弧形弹匣 · 30 发');
});

test('armory stays interactive during a delayed portrait and keeps custom builds across reloads', async ({ page }) => {
  const errors: string[] = [];
  const portraits = new Set<string>();
  const pending: Route[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    const name = new URL(request.url()).pathname.split('/').pop()!;
    if (/^portrait\d+\.bin$/.test(name)) portraits.add(name);
  });
  const url = /\/art\/portrait14\.bin\?v=/;
  await page.route(url, route => { pending.push(route); });
  try {
    await page.goto('/fps/#armory/m4a1', { waitUntil: 'domcontentloaded' });
    const stage = page.locator('.rack[data-model="14"] #kitStage');
    const feed = page.locator('[data-mod="16"]');
    const choose = page.locator('[data-part="extended"]');
    const caption = page.locator('[data-pose=load]');
    await expect(stage).toHaveAttribute('data-detail', 'field');
    await expect.poll(() => pending.length).toBe(1);
    await expect(page.locator('.pick[data-do=kit0]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-upgrade]').click();
    await page.locator('[data-fit="rush"]').click();
    await feed.click();
    await choose.click();
    await expect(caption).toHaveAttribute('title', /30 发/);
    await expect(page.locator('.compareFit div').filter({ hasText: '弹量' }).locator('dd')).toHaveText('56 +6');
    await page.locator('[data-apply]').click();
    await expect(caption).toHaveAttribute('title', /45 发/);
    const rect = (await stage.boundingBox())!;
    await page.mouse.move(rect.x + rect.width * .44, rect.y + rect.height * .5);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width * .59, rect.y + rect.height * .44, { steps: 3 });
    await page.mouse.up();
    await page.locator('[data-pose=aim]').click();
    const redDot = () => stage.evaluate((c: HTMLCanvasElement) => {
      const [r, g, b] = c.getContext('2d')!.getImageData(c.width / 2, c.height / 2, 1, 1).data;
      return r > 210 && r - g > 55 && r - b > 55;
    });
    await expect.poll(redDot).toBe(true);
    await pending.shift()!.continue();
    await page.unroute(url);
    await expect(stage).toHaveAttribute('data-detail', 'studio');
    await expect.poll(redDot).toBe(true);
    await expect(choose).toHaveAttribute('aria-pressed', 'true');
    expect([...portraits]).toEqual(['portrait14.bin']);
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!).mods['14']);
    const mask = await saved();
    expect(mask).toBeGreaterThan(255);
    await page.reload();
    await expect(stage).toHaveAttribute('data-detail', 'studio');
    await feed.click();
    await expect(choose).toHaveAttribute('aria-pressed', 'true');
    await expect(caption).toHaveAttribute('title', /45 发/);
    expect(await saved()).toBe(mask);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('#nav [data-do=inspect]').click();
    await expect(page.locator('#orbit')).toBeVisible();
    await page.locator('#choices button').filter({ hasText: 'QBU-88' }).click();
    await expect.poll(() => [...portraits]).toEqual(['portrait14.bin', 'portrait19.bin']);
    await expect(page.locator('#objectCode')).toHaveText('QBU-88');
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(pending.map(route => route.abort().catch(() => {})));
  }
});

test('workshop projects sockets, previews without saving and restores the equipped optic', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('/fps/#armory/m4a1');
  const stage = page.locator('#kitStage');
  const optics = page.locator('[data-mod="1"]');
  const vmx = page.locator('[data-sight="129"]');
  const scope = page.locator('[data-sight="65"]');
  const back = page.locator('[data-back]');
  const apply = page.locator('[data-apply]');
  const card = page.locator('dialog.performance');
  const scores = card.locator('.scoreRows dd b');
  const changes = card.locator('.scoreRows dd em');
  const trialScores = ['43', '72', '50', '60', '79', '43', '71'];
  const savedScores = ['43', '72', '50', '60', '79', '83', '50'];
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!).mods[14]);
  await expect(stage).toHaveAttribute('data-detail', 'studio');
  await page.locator('[data-upgrade]').click();
  await page.locator('[data-fit=rush]').click();
  const initial = await saved();
  await expect(page.locator('.weaponPicker')).toBeHidden();
  await expect(page.locator('.leaders path[d]')).toHaveCount(6);
  const pin = page.locator('[data-pin="1"] path');
  const anchor = await pin.getAttribute('d');
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(() => pin.getAttribute('d')).not.toEqual(anchor);
  await optics.click();
  await expect(page.locator('.sightRail canvas')).toHaveCount(4);
  await expect(vmx).toHaveAttribute('aria-pressed', 'true');
  await scope.hover();
  await expect(page.locator('.compareFit strong')).toContainText('ACOG');
  await expect(scope.locator('small')).toHaveAttribute('data-gain', '开镜速度 −40');
  await expect(page.locator('.compareFit .loss')).toHaveText('−40');
  await expect(page.locator('.compareFit .gain')).toHaveText('+21');
  await page.locator('.compareFit [data-performance]').click();
  await expect(card).toBeVisible();
  await expect(card.locator('canvas')).toBeVisible();
  await expect(card.locator('.scoreTabs [data-build=trial]')).toHaveAttribute('aria-pressed', 'true');
  await expect(card.locator('[data-base=saved]')).toHaveAttribute('aria-pressed', 'true');
  await expect(scores).toHaveText(trialScores);
  await expect(changes).toHaveText(['−40', '+21']);
  await card.locator('[data-base=stock]').click();
  await expect(card.locator('[data-base=stock]')).toHaveAttribute('aria-pressed', 'true');
  await expect(changes).toHaveText(['+6', '+18', '−7', '+21']);
  await card.locator('.scoreTabs [data-build=saved]').click();
  await expect(scores).toHaveText(savedScores);
  await card.locator('.scoreTabs [data-build=trial]').click();
  await card.locator('[data-base=saved]').click();
  await expect(scores).toHaveText(trialScores);
  await expect(changes).toHaveText(['−40', '+21']);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(apply).toBeEnabled();
  await expect(vmx).toHaveAttribute('aria-pressed', 'true');
  await expect(scope).toHaveAttribute('data-trial', '');
  await expect(scope).toHaveAttribute('aria-pressed', 'false');
  expect(await saved()).toBe(initial);
  await page.keyboard.press('KeyV');
  await expect(page.locator('[data-pose=aim]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(optics).toContainText('VMX');
  await expect(page.locator('[data-pose=aim]')).toHaveAttribute('aria-pressed', 'false');
  expect(await saved()).toBe(initial);
  await optics.click();
  await vmx.focus();
  await page.keyboard.press('ArrowUp');
  await expect(scope).toBeFocused();
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect(optics).toContainText('ACOG');
  const equipped = await saved();
  expect(equipped).not.toEqual(initial);
  await page.locator('.benchHead [data-performance]').click();
  await expect(scores).toHaveText(trialScores);
  await expect(card.locator('.scoreTabs button')).toHaveCount(0);
  await expect(changes).toHaveText(['+6', '+18', '−7', '+21']);
  await card.locator('[data-dismiss]').click();
  await expect(card).toBeHidden();
  await back.click();
  await expect(page.locator('.pick[data-do=kit0]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(optics).toContainText('ACOG');
  expect(await saved()).toBe(equipped);
  await page.locator('[data-mod="8"]').click();
  await page.locator('[data-rail="8"] [data-part=empty]').click();
  await expect(apply).toHaveText('确认拆下');
  await apply.click();
  await expect(page.locator('[data-mod="8"]')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('VMX remains independent per gun, fits narrow screens and draws a centred red dot', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/fps/');
  await page.locator('#kitBadge').click();
  const card = page.locator('dialog.performance');
  await page.locator('.benchHead [data-performance]').click();
  await expect(card).toBeInViewport({ ratio: 1 });
  await expect(card.locator('.scoreRows dd b')).toHaveCount(7);
  expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await card.locator('[data-dismiss]').click();
  await expect(card).toBeHidden();
  const vmx = page.locator('[data-sight="129"]');
  const sights = page.locator('[data-mod="1"]');
  const apply = page.locator('[data-apply]');
  const pick = (id: number) => page.locator('.pick[data-do=kit' + id + ']');
  for (const id of [0, 1, 2, 3, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20]) {
    if (id) await pick(id).click();
    await expect(vmx).toHaveAttribute('aria-pressed', 'false');
    await sights.click();
    await expect(page.getByRole('button', { name: 'VMX 无框 1×' })).toBeVisible();
    await vmx.click();
    await expect(vmx).toHaveAttribute('aria-pressed', 'false');
    expect(await page.locator('.sightRail button').evaluateAll(buttons =>
      buttons.every(button => button.scrollWidth <= button.clientWidth + 1))).toBe(true);
    await apply.click();
    await expect(vmx).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-back]').click();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await pick(2).click();
  await page.locator('[data-upgrade]').click();
  await page.locator('[data-fit=fill]').click();
  await expect(vmx).toHaveAttribute('aria-pressed', 'true');
  await sights.click();
  await page.locator('[data-sight="128"]').click();
  await apply.click();
  await expect(page.locator('[data-sight="128"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-mod="2"]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await page.locator('#kitBadge').click();
  await pick(0).click();
  await expect(vmx).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.stage:not([data-waiting]) #kitStage[title]')).toBeVisible();
  await page.locator('[data-pose=aim]').click();
  await expect.poll(() => page.locator('#kitStage').evaluate((c: HTMLCanvasElement) => {
    const [red, green, blue] = c.getContext('2d')!.getImageData(c.width / 2, c.height / 2, 1, 1).data;
    return red > 210 && red - green > 55 && red - blue > 55;
  })).toBe(true);
  await pick(2).click();
  await expect(page.locator('[data-sight="128"]')).toHaveAttribute('aria-pressed', 'true');
});

test('briefing draws the complete map before spawning and after switching teams', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (label, ...args) {
      if (this.canvas.id === 'chart' && label === 'N') {
        const state = this.canvas.dataset;
        state.draws = String(Number(state.draws || 0) + 1);
      }
      draw.call(this, label, ...args);
    };
  });
  await page.goto('/fps/');
  for (const mode of [0, 1, 2, 3]) {
    await page.locator('#formats button').nth(mode).click();
    await page.getByRole('button', { name: mode % 2 ? '东岬港' : '作战简报', exact: true }).click();
    const chart = page.locator('#chart');
    await expect(chart).toBeVisible();
    await expect(chart).toHaveAttribute('data-draws', '1');
    await page.locator('#dialogBody [data-config=team]:not(.on)').click();
    await expect(chart).toHaveAttribute('data-draws', '2');
    await page.keyboard.press('Escape');
    await expect(chart).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test('a slow connection gets one short welcome cue, then silence without a full track download', async ({ page }) => {
  test.setTimeout(50_000);
  const errors: string[] = [], audio: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (path.endsWith('.mp3')) audio.push(path.split('/').at(-1)!);
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { downlink: 1.5, effectiveType: '3g' } });
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof play>) {
      if (this.buffer && Math.abs(this.buffer.duration - 34.3) < .05 && args[2] === 10) {
        const meter = this.context.createAnalyser();
        this.connect(meter);
        const data = new Float32Array(meter.fftSize);
        Object.assign(window, {
          cueElapsed: () => meter.context.currentTime - (args[0] || 0),
          cuePlaying() {
            meter.getFloatTimeDomainData(data);
            return data.some(x => Math.abs(x) > .0002);
          },
        });
      }
      return play.apply(this, args);
    };
  });
  const signal = () => page.evaluate(() => (window as typeof window & { cuePlaying?: () => boolean }).cuePlaying?.() ?? false);
  await page.goto('/fps/');
  const music = page.locator('#scoreName');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => audio).toEqual(['intro.mp3']);
  await page.locator('#formats button').nth(2).click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(signal).toBe(true);
  // Headless audio may advance slower than wall time on a busy host.
  // The source must still play exactly ten seconds on its audio clock.
  const elapsed = () => page.evaluate(() => (window as typeof window & { cueElapsed: () => number }).cueElapsed());
  await expect.poll(elapsed, { timeout: 30000 }).toBeGreaterThanOrEqual(10);
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  expect(await elapsed()).toBeLessThan(15);
  await expect.poll(signal).toBe(false);
  await page.locator('#formats button').first().click();
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  expect(audio).toEqual(['intro.mp3']);
  expect(errors).toEqual([]);
});

test('Next bridges a long wait for the song, continues in time and can stop during a gap', async ({ page }) => {
  test.setTimeout(45000);
  const mix = await tapMix(page);
  const held: Route[] = [], errors: string[] = [], songs: string[] = [], other: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const file = new URL(request.url()).pathname.split('/').at(-1)!;
    if (/^(mist|tide|surge).*mp3$/.test(file)) songs.push(file);
    if (/\.bin$|^(field-bank|harbor)\.mp3$|^three\./.test(file)) other.push(file);
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    value: { saveData: false, effectiveType: '3g', downlink: 1.5 },
  }));
  await page.route(/\/art\/(tide|surge)\.mp3\?v=/, route => { held.push(route); });
  await page.addInitScript(() => {
    let sequence = 0;
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof play>) {
      const duration = this.buffer?.duration || 0;
      if (Math.abs(duration - 34.3) < .05 || Math.abs(duration - 108.54) < .05) {
        const id = ++sequence;
        let ended = false;
        this.addEventListener('ended', () => { ended = true; });
        const meter = this.context.createAnalyser();
        this.connect(meter);
        const data = new Float32Array(meter.fftSize);
        Object.assign(window, {
          sampleSong() {
            meter.getFloatTimeDomainData(data);
            return { id, ended, offset: args[1] || 0, duration, time: meter.context.currentTime - (args[0] || 0),
              audible: data.some(x => Math.abs(x) > .0002) };
          },
        });
      }
      return play.apply(this, args);
    };
  });
  const sample = () => page.evaluate(() => (window as typeof window & {
    sampleSong?: () => { id: number, ended: boolean, offset: number, duration: number, time: number, audible: boolean }
  }).sampleSong?.());
  const warm = page.waitForResponse(/\/art\/intro\.mp3\?v=/);
  await page.goto('/fps/');
  await (await warm).finished();
  const next = page.locator('#musicNext'), music = page.locator('#scoreName');
  await next.click();
  await expect.poll(() => held.length).toBe(1);
  await expect.poll(async () => (await sample())?.audible).toBe(true);
  expect((await sample())!.offset).toBeCloseTo(10.1, 2);
  await expect(page.locator('#trackTitle')).toHaveText('潮痕');
  await expect.poll(async () => (await sample())?.time, { timeout: 12000 }).toBeGreaterThan(8);
  await expect(music).toHaveAttribute('aria-busy', 'false');
  expect((await sample())!.audible).toBe(true);
  expect(other).toEqual([]);
  const cut = 230479;
  expect(await held[0].request().headerValue('range')).toBe(`bytes=${cut}-`);
  const original = await held[0].fetch({ headers: { range: 'bytes=0-' } });
  const body = await original.body();
  await held[0].fulfill({ status: 206, body: body.subarray(cut), contentType: 'audio/mpeg',
    headers: { 'Content-Range': `bytes ${cut}-${body.length-1}/${body.length}` } });
  await expect.poll(async () => (await sample())?.duration).toBeCloseTo(108.54, 1);
  const offset = (await sample())!.offset;
  expect(offset).toBeGreaterThan(.17);
  expect(offset).toBeLessThan(.64);
  await expect.poll(async () => (await sample())?.audible).toBe(true);
  await next.click();
  await expect.poll(() => held.length).toBe(2);
  await expect.poll(async () => (await sample())?.offset).toBeCloseTo(22.2, 2);
  await expect.poll(async () => (await sample())?.audible).toBe(true);
  await expect.poll(async () => (await mix()).peak).toBeGreaterThan(.0002);
  const last = (await sample())!.id;
  await expect(page.locator('#trackTitle')).toHaveText('破浪');
  await expect(music).toHaveAttribute('aria-busy', 'true', { timeout: 16000 });
  await music.click();
  await held[1].continue();
  await expect(music).toHaveAttribute('aria-busy', 'false');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  // The lead disconnects at its end. Its own analyser can still contain
  // the last samples before the fade. Read a fresh, complete audio window
  // at the destination after releasing the delayed response.
  const stopped = await mix();
  await expect.poll(async () => (await mix()).time).toBeGreaterThan(stopped.time + stopped.span);
  expect((await mix()).peak).toBeLessThan(.00001);
  expect(await sample()).toMatchObject({ id: last, ended: true });
  expect(songs).toEqual(['tide.mp3', 'surge.mp3']);
  expect(errors).toEqual([]);
});

test('a cold lobby can play an early slice while the rest of the opening pack is stalled', async ({ page }) => {
  const songs: string[] = [];
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (path.endsWith('.mp3')) songs.push(path.split('/').at(-1)!);
  });
  await page.addInitScript(() => {
    const request = window.fetch;
    window.fetch = async (...args) => {
      const res = await request(...args);
      if (!String(args[0]).includes('intro.mp3')) return res;
      const bytes = new Uint8Array(await res.arrayBuffer());
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 24576));
          Object.assign(window, {
            finishPack() { controller.enqueue(bytes.subarray(24576)); controller.close(); },
          });
        },
      }), { headers: res.headers });
    };
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof play>) {
      if (this.buffer && Math.abs(this.buffer.duration - 34.3) < .05) {
        Object.assign(window, { continuedAt: args[1] });
      }
      return play.apply(this, args);
    };
  });
  await page.goto('/fps/');
  const music = page.locator('#scoreName');
  await music.click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#trackTitle')).toHaveText('雾港');
  await page.evaluate(() => (window as typeof window & { finishPack: () => void }).finishPack());
  await expect.poll(() => page.evaluate(() => (window as typeof window & { continuedAt?: number }).continuedAt ?? 0))
    .toBeGreaterThan(0);
  expect(songs).toEqual(['intro.mp3']);
});

test('data saver plays real MP3 frames before EOF and resumes at the last buffered beat', async ({ page }) => {
  const errors: string[] = [], warmups: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => { if (req.url().includes('intro.mp3')) warmups.push(req.url()); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
    const request = window.fetch;
    window.fetch = async (...args) => {
      const res = await request(...args);
      if (!String(args[0]).includes('/tide.mp3')) return res;
      const bytes = new Uint8Array(await res.arrayBuffer());
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(bytes.subarray(0, 32768));
          Object.assign(window, {
            releaseRest() { controller.enqueue(bytes.subarray(32768)); controller.close(); },
          });
        },
      }), { headers: res.headers });
    };
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof play>) {
      const duration = this.buffer?.duration || 0;
      if (duration > 1.45 && duration < 1.75) Object.assign(window, { prefixEnd: args[2] });
      if (Math.abs(duration - 120) < .05) Object.assign(window, { resumed: args[1] });
      return play.apply(this, args);
    };
  });
  await page.goto('/fps/');
  const music = page.locator('#scoreName');
  await page.locator('#musicNext').click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await expect(music).toHaveAttribute('aria-busy', 'true');
  const end = await page.evaluate(() => {
    const probe = window as typeof window & { releaseRest: () => void, prefixEnd: number };
    probe.releaseRest();
    return probe.prefixEnd;
  });
  expect(end).toBeGreaterThan(1.3);
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => (window as typeof window & { resumed: number }).resumed)).toBeCloseTo(end, 3);
  expect(warmups).toEqual([]);
  expect(errors).toEqual([]);
});

test('a corrupt gear pack only downloads its two original models and the round still opens', async ({ page }) => {
  test.setTimeout(100000);
  const errors: string[] = [], files: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await page.setViewportSize({ width: 960, height: 540 });
  page.on('request', request => {
    const file = new URL(request.url()).pathname.split('/art/')[1];
    if (file && /\.(bin|jpg|webp)$/.test(file)) files.push(file);
  });
  await page.route(/\/art\/field-gear\.bin\?v=/, route => route.fulfill({
    status: 200, contentType: 'application/octet-stream', body: 'truncated',
  }));
  await page.goto('/fps/');
  await page.locator('#formats button').nth(2).click();
  await page.locator('[data-do=play]').click();
  await expect(page.locator('#field')).toBeVisible();
  await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
  expect(files.sort()).toEqual([
    'addons.bin', 'arms.bin', 'field-gear.bin', 'field-kit.bin', 'field-surfaces.bin', 'field-units.bin', 'lobby.webp',
  ]);
  expect(errors).toEqual([]);
});

test('compact textures can be upgraded after the first upload without invalidating materials', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await page.goto('/fps/');
  const result = await page.evaluate(async () => {
    const version = document.querySelector<HTMLMetaElement>('meta[name="version"]')!.content;
    const module = (name: string) => import(new URL(name, document.baseURI).href);
    const [T, { prepare, refineField }, { texImage }, { Raster }] = await Promise.all([
      module('vendor/three.module.js'), module('preparation.js?v=' + version), module('geo.js?v=' + version),
      module('raster.js?v=' + version),
    ]);
    const art = await prepare('field');
    const field = new Raster(document.createElement('canvas'), art);
    const preview = field.sky;
    const cap = () => new Set(field.sky.subarray(0, 2048)).size;
    const lowCap = cap();
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    const renderer = gl && new T.WebGLRenderer({ canvas, context: gl });
    const texture = texImage(art['ak47-base']);
    const errors: number[] = [];
    const check = () => {
      if (gl) {
        renderer.initTexture(texture);
        errors.push(gl.getError());
      }
      return texture.image.width;
    };
    const before = check();
    await refineField(0);
    const after = check();
    texture.dispose();
    const count = renderer?.info.memory.textures ?? 0;
    renderer?.dispose();
    return { before, after, count, errors, lowCap, highCap: cap(), replaced: preview !== field.sky };
  });
  expect(result.lowCap).toBe(1);
  expect(result.highCap).toBe(1);
  expect(result.replaced).toBe(true);
  expect(result.before).toBe(512);
  expect(result.after).toBeGreaterThan(result.before);
  expect(result.errors.every(error => error === 0)).toBe(true);
  expect(result.count).toBe(0);
});

test('a late lobby module cannot expose a non-responsive play button', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/app\.js\?v=/, async route => {
    await pending;
    await route.continue();
  });
  await page.goto('/fps/', { waitUntil: 'commit' });
  const play = page.locator('[data-do=play]');
  try {
    await expect(page.locator('#startup')).toBeVisible();
    await expect(page.locator('#lobby')).toHaveAttribute('inert', '');
    await expect(play).toBeHidden();
  } finally {
    release();
  }
  await expect(page.locator('#startup')).toBeHidden();
  await expect(play).toBeVisible();
  await expect(page.locator('#formats button')).toHaveCount(4);
});

async function enterFromPreview(page: Page, requests: string[], start: () => Promise<void>) {
  // Count requests across the same document, including any duplicate core import.
  const engine = () => requests.filter(file => file.startsWith('three.'));
  expect(engine()).toEqual(['three.core.js']);
  await start();
  await expect(page.locator('#field')).toBeVisible();
  await expect(page.locator('#loading')).toBeHidden({ timeout: 60000 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
  expect(engine()).toEqual(['three.core.js', 'three.module.js']);
}

test('a slow armory shows the selected gun while the core loads and defers WebGL until battle', async ({ page }) => {
  test.setTimeout(100000);
  const errors: string[] = [], requests: string[] = [], blocked: Route[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => requests.push(new URL(r.url()).pathname.split('/').pop()!));
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await page.setViewportSize({ width: 390, height: 844 });
  const engine = /\/vendor\/three\.(module|core)\.js$/;
  await page.route(engine, route => { blocked.push(route); });
  try {
    await page.goto('/fps/#armory/m4a1', { waitUntil: 'domcontentloaded' });
    const stage = page.locator('#kitStage');
    const pending = page.locator('.stage .modelPending');
    await expect(pending.locator('img')).toHaveAttribute('src', /preview14\.webp/);
    await expect.poll(() => blocked.map(r => new URL(r.request().url()).pathname.split('/').pop())).toEqual(['three.core.js']);
    await page.locator('.pick[data-do=kit19]').click();
    await page.locator('[data-upgrade]').click();
    await page.locator('[data-fit=steady]').click();
    await expect(pending.locator('img')).toHaveAttribute('src', /preview19\.webp/);
    await expect(pending.locator('img')).toBeVisible();
    await expect(page.locator('[data-pose=aim]')).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('breakwater-settings-v1')!).mods['19']);
    const choice = await saved();
    expect(choice).toBeGreaterThan(0);
    expect(requests.filter(f => f.endsWith('.bin')).sort()).toEqual([
      'field-gear.bin', 'field-kit.bin', 'field-surfaces.bin',
    ]);
    expect(requests).not.toContain('field-bank.mp3');
    await page.locator('.benchHead [data-performance]').click();
    const card = page.locator('dialog.performance[open]');
    await expect(card.locator('.scoreRows b')).toHaveCount(7);
    const portrait = () => card.locator('canvas').evaluate((c: HTMLCanvasElement) => {
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      return data.some(value => value !== 0);
    });
    expect(await portrait()).toBe(false);
    await Promise.all(blocked.splice(0).map(r => r.continue()));
    await page.unroute(engine);
    await expect(pending).toHaveCount(0);
    await expect(stage).toHaveAttribute('data-detail', 'studio');
    await expect.poll(portrait).toBe(true);
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(page.locator('[data-pose=aim]')).toBeEnabled();
    expect(requests).not.toContain('portrait14.bin');
    expect(await saved()).toBe(choice);
    await page.locator('[data-back]').click();
    await enterFromPreview(page, requests, () => page.locator('.dispatch [data-do=play]').click());
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(blocked.map(r => r.abort()));
  }
});

test('the live catalog keeps the selected subject, motion and pause across a late upgrade', async ({ page }) => {
  test.setTimeout(100000);
  const errors: string[] = [], requests: string[] = [], blocked: Route[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => requests.push(new URL(r.url()).pathname.split('/').pop()!));
  await page.route(/\/art\/recon\.bin\?v=/, route => { blocked.push(route); });
  try {
    await page.goto('/fps/#models', { waitUntil: 'domcontentloaded' });
    const canvas = page.locator('#orbit');
    await expect(canvas).toBeVisible();
    await expect.poll(() => blocked.length).toBe(1);
    expect(requests).not.toContain('atlas.bin');
    expect(requests).not.toContain('flight.bin');
    for (const index of [1, 2, 0]) {
      const item = page.locator('[data-pick="' + index + '"]');
      await item.click();
      await expect(item).toHaveAttribute('aria-pressed', 'true');
    }
    const run = page.locator('[data-motion="2"]');
    await run.click();
    await page.locator('[data-toggle]').click();
    await page.locator('[data-step="2"]').click();
    const model = page.locator('[data-pick="0"]');
    await expect(model).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-toggle]')).toHaveText('播放');
    // Wait for a paused draw, then prove the higher detail actually replaced it.
    const stamp = () => canvas.evaluate((el: HTMLCanvasElement) => {
      const pixels = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
      let ink = 0;
      for (let i = 0; i < pixels.length; i += 296) ink += pixels[i];
      return ink;
    });
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const before = await stamp();
    expect(before).toBeGreaterThan(0);
    await blocked.shift()!.continue();
    await expect.poll(stamp).not.toBe(before);
    await expect(model).toHaveAttribute('aria-pressed', 'true');
    await expect(run).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-toggle]')).toHaveText('播放');
    expect(requests.filter(f => f === 'recon.bin')).toHaveLength(1);
    await enterFromPreview(page, requests, () => canvas.press('Enter'));
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(blocked.map(r => r.abort()));
  }
});

test('direct rack and battlefield retain a starter surface until the missing original returns', async ({ page }) => {
  test.setTimeout(100000);
  const errors: string[] = [], held: Route[] = [], assets: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    const name = new URL(req.url()).pathname.split('/art/')[1];
    if (name) assets.push(name);
  });
  const count = (name: string) => assets.filter(file => file === name).length;
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', {
    value: { saveData: false, effectiveType: '4g', downlink: 30 },
  }));
  // Delay the retry until the corresponding scene is already drawn. Each
  // failure is independent. Only the first may request a shared backup.
  const broken = new Set(['patina.webp', 'ground.webp']);
  await page.route(/\/art\/(patina|ground)\.webp\?v=/, route => {
    const file = new URL(route.request().url()).pathname.split('/').pop()!;
    if (broken.delete(file)) return route.fulfill({ contentType: 'image/webp', body: 'corrupt' });
    held.push(route);
  });
  const size = (rack: boolean) => page.evaluate(async rack => {
    const v = document.querySelector<HTMLMetaElement>('meta[name="version"]')!.content;
    const { prepare } = await import(new URL('preparation.js?v=' + v, document.baseURI).href);
    // Read the cached objects. These calls must never start a retry.
    const art = rack ? await prepare('rack', [14], undefined, { deferPortrait: true }) : await prepare('play');
    return (rack ? art.patina : art.ground).width;
  }, rack);
  try {
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/fps/#armory/m4a1', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.rack[data-model="14"] #kitStage')).toHaveAttribute('data-detail', 'studio', { timeout: 20000 });
    await expect.poll(() => held.length).toBe(1);
    const first = await size(true);
    expect(first).toBeGreaterThan(32);
    expect(first).toBeLessThan(2048);
    await held.shift()!.continue();
    await expect.poll(() => size(true)).toBe(2048);
    await page.locator('#nav [data-do=home]').click();
    await page.locator('[data-do=play]').click();
    await expect(page.locator('#field')).toBeVisible({ timeout: 60000 });
    await expect(page.locator('#loading')).toBeHidden({ timeout: 45000 });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: '战斗暂停' })).toBeVisible();
    await expect.poll(() => held.length).toBe(1);
    expect(await size(false)).toBe(384);
    const rejected = page.waitForEvent('console', message => message.text().startsWith('Using base finish ground'));
    await held.shift()!.fulfill({ contentType: 'image/webp', body: 'still corrupt' });
    await rejected;
    expect(await size(false)).toBe(384);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('online'));
    });
    await expect.poll(() => held.length).toBe(1);
    await held.shift()!.continue();
    await expect.poll(() => size(false)).toBe(2048);
    expect(count('patina.webp')).toBe(2);
    expect(count('ground.webp')).toBe(3);
    expect(count('field-surfaces.bin')).toBe(1);
    expect(count('field-mips.bin')).toBe(0);
    expect(count('field-gear.bin')).toBe(0);
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(held.map(route => route.abort().catch(() => {})));
  }
});

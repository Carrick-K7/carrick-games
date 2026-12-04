import { createHash } from 'node:crypto';
import { villaOutdoor, villaRegression } from './villaBrowserCases';
import { test, expect, type Page } from '@playwright/test';
import { gameModuleUrl } from '../../../tests/support/releases';
import { VILLA_SUV } from '../src/villaSuv.js';
import { villaStreamSectionAt } from '../src/villaStream.js';

async function fixture(page: Page, viewport?: { width: number; height: number }) {
  const { width, height } = viewport ?? { width: 960, height: 600 };
  // Playwright's Chromium page.evaluate(function) sets CDP userGesture:true.
  // Starting inside it falsely grants activation on a fast CI renderer (while a
  // slow software renderer used to let that activation expire). A real static
  // module boot has no input gesture, regardless of construction speed.
  const moduleUrl = JSON.stringify(gameModuleUrl('villa'));
  await page.route('**/__villa-renovation', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html>${viewport ? '<meta name="viewport" content="width=device-width,initial-scale=1">' : ''}<body style="margin:0"><main id="gameApp" style="position:relative;width:${width}px;height:${height}px"><canvas id="gameCanvas" tabindex="0"></canvas></main>
    <script type="module">
      import { VillaGame } from ${moduleUrl};
      window.__villaBootHadActivation = navigator.userActivation?.isActive === true;
      const canvas = document.querySelector('canvas');
      const game = new VillaGame({ canvas, logicalWidth: ${width}, logicalHeight: ${height}, isDarkTheme: () => false, isZhLang: () => true,
        isPixelMode: () => false, getRecord: () => null, reportScore() {}, requestShellRender() {} });
      game.prepare(); game.start(); cancelAnimationFrame(game.animationId);
      window.__villaRenovation = game;
    </script></body></html>` }));
  await page.goto('/__villa-renovation', { waitUntil: 'load' });
}

villaRegression('native audio activation, mute, pause and destroy follow the game lifecycle', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await fixture(page);
  expect(await page.evaluate(() => {
    const g = (window as any).__villaRenovation;
    for (let i = 0; i < 30; i++) g.update(.05);
    g.handleInput(new KeyboardEvent('keydown', { key: 'w' })); g.keys.clear();
    return { gestureAtBoot: (window as any).__villaBootHadActivation, contextAbsent: g.audio.ctx === null };
  })).toEqual({ gestureAtBoot: false, contextAbsent: true });
  await page.keyboard.press('w');
  await expect.poll(() => page.evaluate(() => (window as any).__villaRenovation.audio.ctx?.state)).toBe('running');
  await page.evaluate(() => { const g = (window as any).__villaRenovation; g.update(.05); g.setTerminal(true); });
  await page.locator('[data-villa-terminal-tab="settings"]').click();
  const sound = page.locator('[data-villa-sound]');
  await sound.click(); await expect(sound).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => {
    const a = (window as any).__villaRenovation.audio;
    return { master: a.master.gain.value, ambient: a.ambience, engine: a.engine, voices: a.voices.size };
  })).toEqual({ master: 0, ambient: null, engine: null, voices: 0 });
  await sound.click(); await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const g = (window as any).__villaRenovation; g.update(.05); g.setPresentationPaused(true); });
  expect(await page.evaluate(() => (window as any).__villaRenovation.audio.master.gain.value)).toBe(0);
  await page.evaluate(() => (window as any).__villaRenovation.setPresentationPaused(false));
  // Programmatic resume is silent until another trusted input.
  expect(await page.evaluate(() => (window as any).__villaRenovation.audio.master.gain.value)).toBe(0);
  await page.keyboard.press('w');
  await page.evaluate(() => { const g = (window as any).__villaRenovation; g.audio.elevatorArrive(); window.dispatchEvent(new Event('blur')); });
  expect(await page.evaluate(() => (window as any).__villaRenovation.audio.master.gain.value)).toBe(0);
  const closed = await page.evaluate(async () => {
    const g = (window as any).__villaRenovation, context = g.audio.ctx;
    g.stop(); const silent = g.audio.master.gain.value === 0;
    g.destroy(); await new Promise(resolve => setTimeout(resolve, 50));
    return { silent, state: context.state };
  });
  expect(closed).toEqual({ silent: true, state: 'closed' }); expect(errors).toEqual([]);
});

villaRegression('SUV boards by the real driver-door action, clears bay four, then exits safely', async ({ page }) => {
  test.setTimeout(90_000); const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await fixture(page);
  const result = await page.evaluate(exit => {
    const g = (window as any).__villaRenovation;
    g.position = { ...exit }; g.eyeY = exit.y; g.yaw = Math.PI / 2; g.pitch = -.1;
    const key = (key: string, type = 'keydown') => g.handleInput(new KeyboardEvent(type, { key }));
    const tick = (n: number) => { for (let i = 0; i < n; i++) g.update(.05); };
    const target = g.hotspot()?.id; key('e'); key('e', 'keyup'); tick(80);
    const seated = g.state.seated === 'suv' && !g.state.suvDoorOpen;
    const started = { ...g.state.suv };
    key('w'); tick(60); key('w', 'keyup'); key(' '); tick(45); key(' ', 'keyup');
    const cleared = g.state.suv.z > 5 && g.state.suv.collisions === started.collisions;
    key('e'); key('e', 'keyup'); tick(80);
    const safeExit = g.state.seated === null && g.canFit(1.75) && !g.state.suvDoorOpen;
    g.destroy(); return { target, seated, cleared, safeExit };
  }, VILLA_SUV.exit);
  expect(result).toEqual({ target: 'suv', seated: true, cleared: true, safeExit: true }); expect(errors).toEqual([]);
});

villaRegression('first real mobile tap unlocks audio only in an active touch gesture', async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 430, height: 780 } });
  try {
    const page = await context.newPage(); const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await fixture(page);
    expect(await page.evaluate(() => (window as any).__villaRenovation.audio.ctx === null)).toBe(true);
    await page.touchscreen.tap(300, 300);
    await expect.poll(() => page.evaluate(() => (window as any).__villaRenovation.audio.ctx?.state)).toBe('running');
    await page.evaluate(() => (window as any).__villaRenovation.destroy());
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

villaOutdoor('walks from the house across the north bridge, stops at water and plays local stream sound', async ({ page }) => {
  test.setTimeout(90_000); const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await fixture(page); await page.keyboard.press('w');
  await expect.poll(() => page.evaluate(() => (window as any).__villaRenovation.audio.ctx?.state)).toBe('running');
  const result = await page.evaluate(shore => {
    const g = (window as any).__villaRenovation;
    const key = (key: string, type = 'keydown') => g.handleInput(new KeyboardEvent(type, { key }));
    const walk = (x: number, z: number) => {
      for (const axis of ['x', 'z']) {
        const target = axis === 'x' ? x : z; let budget = 700;
        while (Math.abs(g.position[axis] - target) > .006 && budget-- > 0) {
          const diff = target - g.position[axis];
          g.yaw = axis === 'x' ? diff > 0 ? -Math.PI / 2 : Math.PI / 2 : diff > 0 ? Math.PI : 0;
          key('w'); g.update(Math.min(.05, Math.abs(diff) / 2.75)); key('w', 'keyup');
        }
        if (budget <= 0) throw new Error(`North walk blocked before ${x},${z}: ${JSON.stringify(g.position)}`);
      }
    };
    key('h'); walk(0, 1.4); walk(-1.5, 1.4); walk(-1.5, -10); walk(0, -10); walk(0, -31); walk(0, -38);
    const deckHeight = g.position.y, supported = g.canFit(1.75);
    const before = g.scene.renderer.info.render.frame; g.scene.softwareInputFrames = 0; g.scene.lastDrawAt = -Infinity; g.renderFrame();
    const rendered = g.scene.renderer.info.render.frame > before;
    walk(0, -50); walk(12, -50); walk(12, -41);
    g.yaw = Math.PI; key('w'); for (let i = 0; i < 100; i++) g.update(.05); key('w', 'keyup');
    return { deckHeight, supported, rendered, northReached: g.visited.has('stream'),
      blockedByWater: g.position.z < shore.z - shore.halfWidth,
      wetSupport: g.supportAt(12, shore.z, 0, 1.75), safeBank: g.canFit(1.75) };
  }, villaStreamSectionAt(12)!);
  expect(result).toEqual({ deckHeight: .08, supported: true, rendered: true, northReached: true, blockedByWater: true, wetSupport: null, safeBank: true });
  // Let the REAL audio clock advance; don't fake an AudioContext or claim a
  // manually advanced simulation clock proves native sound mixing.
  await page.waitForFunction(() => {
    const g = (window as any).__villaRenovation; g.update(.05);
    const loop = g.audio.localLoops.get('stream'); return loop && g.audio.targets.get(loop.gain.gain) > 0;
  }, undefined, { timeout: 5000 });
  expect(await page.evaluate(() => {
    const g = (window as any).__villaRenovation; g.stop(); const silent = g.audio.localLoops.size === 0 && g.audio.master.gain.value === 0; g.destroy(); return silent;
  })).toBe(true);
  expect(errors).toEqual([]);
});

villaRegression('bath doors block closed, open with Use from both sides and never close through the player; grill lids reset', async ({ browser }) => {
  // Four hardware approaches, real crossings, an obstruction and a restart in one software-GL visit.
  test.setTimeout(240_000);
  const viewport = { width: 780, height: 430 };
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage(), errors: string[] = [], receipt: unknown[] = [];
  page.on('pageerror', error => errors.push(error.message));
  type Side = 'west' | 'east';
  try {
    const path = new URL(gameModuleUrl('villa'), 'https://fixture.invalid').pathname;
    const [entry] = await Promise.all([page.waitForResponse(r => new URL(r.url()).pathname === path), fixture(page, viewport)]);
    receipt.push({ entry: entry.url(), sha256: createHash('sha256').update(await entry.body()).digest('hex'), viewport });
    const canvas = page.locator('#gameCanvas'), use = page.locator('button[data-villa-use]');
    // Only the starting floor/pose for each independent visit is placed. All
    // travel, including clearing an obstruction, goes through the game's input and collision.
    const place = (x: number, z: number, y = 3.6) => page.evaluate(({ x, y, z }) => {
      const g = (window as any).__villaRenovation;
      g.position = { x, y, z }; g.eyeY = y; g.yaw = -Math.PI / 2; g.pitch = -.35;
      g.update(.05);
      if (!g.canFit(1.75)) throw Error(`Unsupported visitor start: ${x},${y},${z}`);
    }, { x, y, z });
    let guardOccupant = false;
    const tick = (seconds: number) => page.evaluate(({ seconds, guardOccupant }) => {
      const g = (window as any).__villaRenovation;
      for (let left = seconds; left > 1e-7; left -= .05) {
        g.update(Math.min(.05, left));
        if (guardOccupant && !g.canFit(1.75)) throw Error(`Player intersected at ${JSON.stringify(g.position)}`);
      }
    }, { seconds, guardOccupant });
    const hold = async (key: string, seconds: number) => {
      await page.keyboard.down(key);
      try { await tick(seconds); } finally { await page.keyboard.up(key); }
    };
    const position = () => canvas.evaluate(c => JSON.parse(c.dataset.villaPosition!) as { x: number; y: number; z: number });
    const walk = async (key: string, axis: 'x' | 'z', to: number) => {
      await hold(key, Math.abs(to - (await position())[axis]) / 2.75);
      expect((await position())[axis], `walk ${key} to ${axis}=${to}`).toBeCloseTo(to, 2);
    };
    const state = (side: Side) => page.evaluate(side => {
      const g = (window as any).__villaRenovation, doors = JSON.parse(g.canvas.dataset.villaBathDoors);
      return { requestedOpen: doors[side], progress: side === 'west' ? doors.progressW : doors.progressE,
        panels: ['near', 'far'].map(end => {
          const mesh = g.scene.scene.getObjectByName(`bath-door-${side}-${end}`), { minZ, maxZ } = mesh.userData.collider;
          return { z: mesh.position.z as number, minZ: minZ as number, maxZ: maxZ as number };
        }) };
    }, side);
    // Keep *all* published intent edges, even two toggles within one touch task.
    // Checking only the final booleans would miss an extra close/reopen/close.
    await canvas.evaluate(c => {
      const read = (value: string) => { const { west, east } = JSON.parse(value); return `${+west}${+east}`; };
      const intents = [read(c.dataset.villaBathDoors!)];
      const collect = (records: MutationRecord[]) => {
        for (const value of [...records.map(r => r.oldValue!), c.dataset.villaBathDoors!]) {
          const next = read(value); if (intents[intents.length - 1] !== next) intents.push(next);
        }
      };
      const observer = new MutationObserver(collect);
      observer.observe(c, { attributeFilter: ['data-villa-bath-doors'], attributeOldValue: true });
      (window as any).__readDoorIntents = () => { collect(observer.takeRecords()); return [...intents]; };
      (window as any).__stopDoorObserver = () => observer.disconnect();
    });
    const frame = (fresh: boolean) => page.evaluate(fresh => {
      const g = (window as any).__villaRenovation, ctx: CanvasRenderingContext2D = g.ctx;
      const original = ctx.fillText, lines: string[] = [], badgeLines: string[] = [];
      // Observe the labels while actually painting them on the correctly posed world.
      ctx.fillText = function (...args) { lines.push(args[0]); if (this.textAlign === 'left') badgeLines.push(args[0]); original.apply(this, args); };
      try { if (fresh) g.scene.invalidateCameraFrame(); g.renderFrame(); } finally { ctx.fillText = original; }
      const d = g.canvas.dataset, b = document.querySelector<HTMLButtonElement>('button[data-villa-use]')!, r = b.getBoundingClientRect();
      return { position: JSON.parse(d.villaPosition), look: JSON.parse(d.villaLook), room: d.villaRoom, target: d.villaTarget,
        prompt: d.villaPrompt, badgeLines, lines, accessibleName: b.getAttribute('aria-label'), feedback: d.villaUseFeedback,
        reachable: r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b,
        image: fresh ? (g.canvas as HTMLCanvasElement).toDataURL('image/jpeg', .76) : undefined };
    }, fresh);
    const capture = async (id: string, side: Side, ui: Awaited<ReturnType<typeof frame>>) => {
      const { image, ...observation } = ui;
      receipt.push({ id, ...observation, ...await state(side) });
      await test.info().attach(id, { body: Buffer.from(image!.split(',')[1]!, 'base64'), contentType: 'image/jpeg' });
    };
    const expectedIntents = ['00'];
    const operate = async (side: Side, open: boolean, input: 'E' | 'tap', badge = false) => {
      await expect(canvas).toHaveAttribute('data-villa-target', `bath-door-${side}`);
      if (input === 'tap' || badge) {
        const action = `${open ? '打开' : '关闭'}浴室${side === 'west' ? '西' : '东'}门`, ui = await frame(badge);
        await expect(use).toHaveAccessibleName(new RegExp(`${action}$`));
        if (badge) {
          await capture(`${side}-${ui.room}-close-control`, side, ui);
          expect(ui.prompt).toBe(`bath-door-${side}`); expect(ui.badgeLines).toContain(action);
        }
        if (input === 'tap') expect(ui.reachable, 'native Use owns the touch point').toBe(true);
      }
      if (input === 'tap') await use.tap(); else await page.keyboard.press('e');
      expectedIntents.push(side === 'west' ? `${+open}0` : `0${+open}`);
      const intents = await page.evaluate(() => (window as any).__readDoorIntents());
      expect(intents, 'one input, one requested action').toEqual(expectedIntents);
      receipt.push({ side, input, requestedOpen: open, position: await position(), intents });
    };

    for (const side of ['west', 'east'] as const) await test.step(`${side}: follow the open panels, close and walk into the sealed door`, async () => {
      const west = side === 'west', mid = west ? -4.8 : -2, north = west ? -6.2 : -4, bathX = west ? 9 : 15.8;
      await place(west ? 6.8 : bathX, mid);
      const closed = await state(side), [near, far] = closed.panels;
      expect(closed.progress).toBe(0); expect(near.minZ).toBeLessThan(north);
      expect(near.maxZ).toBeGreaterThan(far.minZ); expect(far.maxZ).toBeGreaterThan(2 * mid - north);
      if (west) {
        await hold('w', 1.5); expect((await position()).x).toBeLessThan(8.2); // Original closed collision from the gallery.
        await walk('s', 'x', 6.8);
      }
      await operate(side, true, west ? 'E' : 'tap'); await tick(1.6);
      const parked = await state(side);
      expect(parked.progress).toBe(1); expect(parked.panels.every(p => p.maxZ < north)).toBe(true);
      if (west) await walk('w', 'x', bathX); // Actually cross the doorway before following the glass.
      await walk('a', 'z', west ? -6.75 : -4.55);
      if (west) await hold('ArrowLeft', Math.PI / 1.5); // Turn to face the cup, not the empty centre.
      await operate(side, false, west ? 'tap' : 'E', true); await tick(.3);
      const moving = await state(side);
      expect(moving.progress).toBeGreaterThan(0); expect(moving.progress).toBeLessThan(1);
      moving.panels.forEach((p, i) => { expect(p.z).toBeGreaterThan(parked.panels[i]!.z); expect(p.z).toBeLessThan(closed.panels[i]!.z); });
      if (west) {
        await operate(side, true, 'E'); await tick(1.6); expect(await state(side)).toEqual(parked);
        await operate(side, false, 'E'); // A second close from the same stationary handle stance.
      }
      await tick(1.6); expect(await state(side)).toEqual(closed);
      await walk(west ? 'a' : 'd', 'z', mid);
      await capture(`${side}-bath-sealed`, side, await frame(true));
      await hold('w', 1.3); const stop = (await position()).x;
      if (west) expect(stop).toBeGreaterThan(8.4); else expect(stop).toBeLessThan(16.6);
      await hold('w', .5); expect((await position()).x).toBeCloseTo(stop, 3);
      await walk('s', 'x', bathX);
      await operate(side, true, 'tap'); await tick(1.6);
      if (west) {
        guardOccupant = true; await walk('w', 'x', 8.18); const occupant = await position();
        await operate(side, false, 'tap'); await tick(1.8); const held = await state(side);
        expect(held.requestedOpen).toBe(false); expect(held.progress).toBeGreaterThan(0); expect(held.progress).toBeLessThan(1);
        await expect(canvas).toHaveAttribute('data-villa-use-feedback', /自动关上/);
        await capture('west-occupied-track', side, await frame(true));
        await tick(1.6); expect(await state(side)).toEqual(held); expect(await position()).toEqual(occupant);
        await walk('w', 'x', 6.8); await tick(1.6); expect(await state(side)).toEqual(closed); // No second command.
        guardOccupant = false;
        await expect(canvas).toHaveAttribute('data-villa-use-feedback', /继续关门/);
        receipt.push({ id: 'west-resumed', ...await frame(false), ...await state(side) });
        await operate(side, true, 'E'); await tick(1.6); // Retain the original centre approach from the gallery.
        await hold('ArrowRight', Math.PI / 1.5); await walk('a', 'z', -6.63);
      } else {
        await walk('w', 'x', 18.2); // After crossing into the reading hall, close from its original centre too.
        await hold('ArrowLeft', Math.PI / 1.5); await operate(side, false, 'E'); await tick(1.6);
        expect(await state(side)).toEqual(closed); await operate(side, true, 'E'); await tick(1.6);
        await walk('w', 'x', 17.70); await walk('d', 'z', -4.43); // Clear the sofa's x=17.95 flank and the 23cm body radius.
      }
      // The gallery cannot see through plaster to the hidden glass. Its own north return plate must work.
      await operate(side, false, west ? 'E' : 'tap', true); await tick(1.6);
      expect(await state(side)).toEqual(closed);
    });

    for (const [id, x, z] of [['grill-west', 10.4, -5.4], ['grill-centre', 13.4, -5.4], ['grill-east', 11.9, -8.2]] as const) {
      await place(x, z, 7.2); await expect(canvas).toHaveAttribute('data-villa-target', id); await page.keyboard.press('e'); await tick(1.8);
    }
    const reset = await page.evaluate(() => {
      const g = (window as any).__villaRenovation, lids = [1, 2, 3].map(i => g.scene.scene.getObjectByName(`roof-grill-lid-${i}`));
      const openedGrills = lids.every(lid => Math.abs(lid.rotation.x + 1.25) < .001);
      g.restart(); cancelAnimationFrame(g.animationId);
      return { openedGrills, grillsReset: lids.every(lid => lid.rotation.x === 0), doors: g.state.bathDoors };
    });
    expect(reset).toEqual({ openedGrills: true, grillsReset: true, doors: { west: false, east: false, progressW: 0, progressE: 0 } });
  } finally {
    await test.info().attach('door-walk.json', { body: JSON.stringify(receipt, null, 2), contentType: 'application/json' });
    if (!page.isClosed()) await page.evaluate(() => { (window as any).__stopDoorObserver?.(); (window as any).__villaRenovation?.destroy(); });
    await context.close();
  }
  expect(errors).toEqual([]);
});

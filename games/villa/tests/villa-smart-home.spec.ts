import { villaOutdoor, villaRegression } from './villaBrowserCases';
import { test, expect, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { createRequire } from 'node:module';
import { VILLA_RACING } from '../src/villaActivities';
import { VILLA_HOME_LIGHTS } from '../src/villaHome';
import { VILLA_FEEDER_WRITER_LOCK } from '../src/villaPetFeederOwner';

// Read the published version the same way the release entry does, without
// importing the JSON module (Node ESM needs an import attribute for that).
const VILLA_VERSION = (createRequire(import.meta.url)('../package.json') as { version: string }).version;

const moduleUrl = () => process.env.VILLA_MODULE_URL || gameModuleUrl('villa');
const terminal = (page: Page) => page.locator('div[data-villa-terminal]');
const canvas = (page: Page) => page.locator('#villa-smart-home-test');
const diagnostics = new WeakMap<Page, { runtime: string[]; console: string[] }>();

/** Real controller/scene and native browser input. Only the RAF clock/render budget
 * is controlled: no terminal actions, feeds or atmosphere state are mocked. */
async function mount(page: Page) {
  page.setDefaultTimeout(15_000); const log = { runtime: [] as string[], console: [] as string[] }; diagnostics.set(page, log);
  page.on('pageerror', error => log.runtime.push(error.stack ?? error.message)); page.on('console', message => { if (message.type() === 'error') log.console.push(message.text()); });
  await openVillaFixturePage(page);
  await page.evaluate(async url => {
    const { VillaGame } = await import(url);
    const canvas = document.createElement('canvas'); canvas.id = 'villa-smart-home-test'; canvas.tabIndex = 0;
    Object.assign(canvas.style, { position: 'fixed', inset: '0', zIndex: '5' }); document.querySelector('#gameApp')!.append(canvas);
    const f: any = { scores: 0, keyups: [], pRepeats: [] };
    const g = new VillaGame({ canvas, logicalWidth: innerWidth, logicalHeight: innerHeight, isDarkTheme: () => false, isZhLang: () => false,
      isPixelMode: () => false, getRecord: () => null, reportScore: () => f.scores++, requestShellRender: () => {} }) as any;
    f.resize = () => g.setViewport({ width: innerWidth, height: innerHeight, dpr: Math.min(2, devicePixelRatio), safeArea: { top: 0, right: 0, bottom: 0, left: 0 } });
    // prepare() paints a real world. Give it the measured viewport rather than first painting a discarded 1120×700 view.
    f.resize(); g.prepare(); g.start(); cancelAnimationFrame(g.animationId); f.g = g;
    if (!(g.scene?.renderer.info.render.frame > 0) || g.getDiagnostics().cameraAspect !== innerWidth / innerHeight) throw new Error('Expected a real world frame at the fixture viewport');
    f.tick = (count = 1) => { for (let i = 0; i < count; i++) g.update(.05); };
    f.render = () => { g.scene.softwareInputFrames = 0; g.scene.lastDrawAt = -Infinity; g.scene.securityLastAt = -Infinity; g.renderFrame(); };
    f.pose = (p: { x: number; y: number; z: number }, yaw = 0) => {
      if (g.state.seated) throw new Error('Fixture must leave its seat through actual E before repositioning');
      g.clearInput(); g.position = { ...p }; g.eyeY = p.y; g.yaw = yaw; g.pitch = -.12; g.transition = null;
      g.scene.updateActivities(g.time, g.state, g.position, g.yaw); g.publishState();
    };
    f.onKeyup = (event: KeyboardEvent) => f.keyups.push(event.key.toLowerCase()); window.addEventListener('keyup', f.onKeyup);
    f.onKeydown = (event: KeyboardEvent) => { if (event.key.toLowerCase() === 'p') f.pRepeats.push(event.repeat); }; window.addEventListener('keydown', f.onKeydown, true);
    canvas.focus(); (window as any).__villaSmart = f;
  }, moduleUrl());
  await expect(canvas(page)).toHaveAttribute('data-villa-version', VILLA_VERSION, { timeout: 60_000 });
  await expect(canvas(page)).toHaveAttribute('data-villa-renderer', 'webgl');
  expect(await page.evaluate(() => (window as any).__villaSmart.g.running)).toBe(true);
}
async function tick(page: Page, count = 1, render = false) {
  await page.evaluate(({ count, render }) => { const f = (window as any).__villaSmart; f.tick(count); if (render) f.render(); }, { count, render });
}
async function cleanup(page: Page) {
  // Software GL can take longer than the default 15s to compose one full frame.
  const screenshot = test.info().outputPath('villa-smart-final-view.png'); await page.screenshot({ path: screenshot, timeout: 60_000 }); await test.info().attach('villa-smart-final-view', { path: screenshot, contentType: 'image/png' });
  const log = diagnostics.get(page) ?? { runtime: [], console: [] }, logPath = test.info().outputPath('villa-browser-console.json');
  writeFileSync(logPath, JSON.stringify(log, null, 2)); await test.info().attach('villa-browser-console', { path: logPath, contentType: 'application/json' });
  const result = await page.evaluate(() => {
    const f = (window as any).__villaSmart; if (!f) return { clean: true, scores: 0 };
    window.removeEventListener('keyup', f.onKeyup); window.removeEventListener('keydown', f.onKeydown, true); f.g.destroy(); const clean = !Object.keys(f.g.canvas.dataset).some(k => k.startsWith('villa'));
    f.g.canvas.remove(); delete (window as any).__villaSmart; return { clean, scores: f.scores };
  });
  expect(result).toEqual({ clean: true, scores: 0 }); await expect(terminal(page)).toHaveCount(0); expect(log.runtime).toEqual([]);
}
async function feedStats(page: Page) {
  return page.locator('canvas[data-villa-security-feed]').evaluate((c: HTMLCanvasElement) => {
    const pixels = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, colors = new Set<number>(); let hash = 2166136261, luminance = 0, samples = 0;
    for (let y = 4; y < c.height - 4; y += 7) for (let x = 4; x < c.width - 4; x += 9) {
      const i = (y * c.width + x) * 4; colors.add((pixels[i] >> 3) * 1024 + (pixels[i + 1] >> 3) * 32 + (pixels[i + 2] >> 3));
      hash = Math.imul(hash ^ pixels[i] ^ (pixels[i + 1] << 8) ^ (pixels[i + 2] << 16), 16777619);
      luminance += pixels[i] * .2126 + pixels[i + 1] * .7152 + pixels[i + 2] * .0722; samples++;
    }
    return { width: c.width, height: c.height, colors: colors.size, hash: hash >>> 0, mean: luminance / samples };
  });
}

villaRegression('Villa1.1 terminal: native P releases capture, clears held walking/rally input, and closes without recapture', async ({ page }) => {
  test.setTimeout(120_000); const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); await mount(page);
  try {
    await page.evaluate(() => (window as any).__villaSmart.pose({ x: 0, y: 0, z: 20 }));
    await canvas(page).click({ position: { x: 450, y: 320 } });
    await expect.poll(() => page.evaluate(() => document.pointerLockElement?.id)).toBe('villa-smart-home-test');
    await page.keyboard.down('w'); await tick(page, 4); const before = await canvas(page).getAttribute('data-villa-position');
    await page.keyboard.down('p'); await expect(terminal(page)).toBeVisible(); await expect(canvas(page)).toHaveAttribute('data-villa-terminal', 'true');
    await page.keyboard.down('p'); // Native repeat=true while P is still held must not toggle the terminal.
    expect(await page.evaluate(() => (window as any).__villaSmart.pRepeats)).toEqual([false, true]);
    await expect(terminal(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
    await expect(page.locator('[data-villa-terminal-close]')).toBeFocused();
    await tick(page, 20); expect(await canvas(page).getAttribute('data-villa-position')).toBe(before);
    await page.keyboard.up('w'); expect(await page.evaluate(() => (window as any).__villaSmart.keyups.includes('w'))).toBe(true);
    await page.locator('[data-villa-terminal-close]').click(); await tick(page, 10);
    await expect(terminal(page)).toBeHidden(); await expect(canvas(page)).toBeFocused(); expect(await canvas(page).getAttribute('data-villa-position')).toBe(before);
    expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    await page.keyboard.down('p'); await tick(page, 2); // Repeat now reaches the focused canvas after the internal close.
    await expect(terminal(page)).toBeHidden(); await page.keyboard.up('p');
    await page.keyboard.press('p'); await page.keyboard.press('Escape'); await tick(page, 2);
    await expect(terminal(page)).toBeHidden(); expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    // A genuinely driven simulator must also brake on terminal entry, not merely stop walking.
    await page.evaluate(p => (window as any).__villaSmart.pose(p), VILLA_RACING.exit);
    await page.keyboard.press('e'); await tick(page, 12); await expect(canvas(page)).toHaveAttribute('data-villa-seat', 'racing');
    await page.keyboard.down('w'); await tick(page, 20); expect(await page.evaluate(() => (window as any).__villaSmart.g.state.race.speed)).toBeGreaterThan(0);
    await page.keyboard.press('p'); await tick(page, 2); expect(await page.evaluate(() => (window as any).__villaSmart.g.state.race.speed)).toBe(0);
    await page.keyboard.up('w'); await page.locator('[data-villa-terminal-close]').click(); await tick(page, 10);
    expect(await page.evaluate(() => (window as any).__villaSmart.g.state.race.speed)).toBe(0); expect(errors).toEqual([]);
  } finally { await cleanup(page); }
});

villaOutdoor('Villa1.1 terminal: real camera feeds differ, preserve the main view, and native light/weather commands fade gradually', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(await page.evaluate(()=>new Date(2026,5,18,18,0).getTime()));
  await mount(page);
  try {
    const main = await page.evaluate(() => { const f = (window as any).__villaSmart; return { view: f.g.view(), position: { ...f.g.position }, camera: f.g.scene.camera.matrixWorld.toArray() }; });
    await page.keyboard.press('p'); await expect(terminal(page)).toBeVisible(); const hashes: number[] = []; let garageMean = 0;
    for (const id of ['entrance', 'living', 'garage']) {
      await page.locator(`[data-villa-camera="${id}"]`).click(); await tick(page, 0, true); const stats = await feedStats(page);
      expect(stats.width).toBe(512); expect(stats.height).toBe(288); expect(stats.colors, `${id} must not be the connecting placeholder`).toBeGreaterThan(35); hashes.push(stats.hash); if (id === 'garage') garageMean = stats.mean;
      await expect(page.locator(`[data-villa-camera="${id}"]`)).toHaveAttribute('aria-pressed', 'true');
    }
    expect(new Set(hashes).size).toBe(3);
    expect(await page.evaluate(() => { const f = (window as any).__villaSmart; return { view: f.g.view(), position: { ...f.g.position }, camera: f.g.scene.camera.matrixWorld.toArray() }; })).toEqual(main);
    const feedPath = test.info().outputPath('villa-live-garage-camera.png'); await page.locator('canvas[data-villa-security-feed]').screenshot({ path: feedPath });
    await test.info().attach('villa-live-garage-camera', { path: feedPath, contentType: 'image/png' });
    await page.locator('[data-villa-terminal-tab="home"]').click();
    for (const id of ['living', 'gallery-1', 'terrace', 'garage']) {
      await page.locator(`[data-villa-room-light="${id}"]`).click(); await expect(page.locator(`[data-villa-room-light="${id}"]`)).toHaveAttribute('aria-pressed', 'false');
    }
    const lights = JSON.parse((await canvas(page).getAttribute('data-villa-lights'))!);
    expect(Object.keys(lights)).toHaveLength(VILLA_HOME_LIGHTS.length); expect(lights.kitchen).toBe(true); expect(lights.living).toBe(false); expect(lights.terrace).toBe(false);
    expect(await page.evaluate(() => (window as any).__villaSmart.g.state.home.lightLevels.living)).toBe(1);
    await tick(page, 2); const dimming = await page.evaluate(() => (window as any).__villaSmart.g.state.home.lightLevels.living);
    expect(dimming).toBeGreaterThan(0); expect(dimming).toBeLessThan(1);
    await page.locator('[data-villa-terminal-tab="weather"]').click();
    const atmosphere = () => canvas(page).getAttribute('data-villa-atmosphere').then(s => JSON.parse(s!));
    const original = await atmosphere(); await page.locator('[data-villa-time="night"]').click(); await page.locator('[data-villa-weather="rain"]').click();
    await expect(canvas(page)).toHaveAttribute('data-villa-time', 'night'); await expect(canvas(page)).toHaveAttribute('data-villa-weather', 'rain'); expect(await atmosphere()).toEqual(original);
    await tick(page, 20); const midway = await atmosphere(); expect(midway.darkness).toBeGreaterThan(original.darkness); expect(midway.darkness).toBeLessThan(1); expect(midway.rain).toBeGreaterThan(0); expect(midway.rain).toBeLessThan(1);
    await page.locator('[data-villa-terminal-tab="cameras"]').click(); await tick(page, 0, true);
    expect((await feedStats(page)).mean, 'Night/rain plus switched-off garage lamps must change actual rendered lighting').toBeLessThan(garageMean - 1);
    await page.locator('[data-villa-terminal-tab="weather"]').click();
    await page.locator('[data-villa-time="day"]').click(); await page.locator('[data-villa-weather="clear"]').click(); expect(await atmosphere()).toEqual(midway);
    await tick(page, 20); const reversed = await atmosphere(); expect(reversed.darkness).toBeLessThan(midway.darkness); expect(reversed.rain).toBeLessThan(midway.rain);
    await tick(page, 360); expect(await atmosphere()).toEqual({ darkness: 0, rain: 0 });
    await page.locator('[data-villa-terminal-close]').click(); await tick(page, 0, true); expect(await page.evaluate(() => (window as any).__villaSmart.g.view())).toEqual(main.view);
  } finally { await cleanup(page); }
});

villaRegression('Villa1.1 terminal: keyboard range is Villa-only and persistent, UI keyup is safe, and aiming guides remain optional', async ({ page }) => {
  test.setTimeout(120_000); await mount(page);
  try {
    const otherSettings = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => /sensitivity/i.test(key) && key !== 'carrick:villa:look-sensitivity')));
    await page.keyboard.press('p'); await page.locator('[data-villa-terminal-tab="settings"]').click();
    const range = page.locator('input[data-villa-sensitivity]'); await range.focus(); await page.keyboard.press('Home'); await expect(canvas(page)).toHaveAttribute('data-villa-look-sensitivity', '0.25');
    await page.keyboard.press('End'); await expect(canvas(page)).toHaveAttribute('data-villa-look-sensitivity', '3');
    // Step down without assuming the slider's step size: the contract under test
    // is that look gain is proportional to the setting, not what one key press is
    // worth, and pinning a literal here breaks whenever the range is retuned.
    const readSensitivity = async () => Number(await canvas(page).getAttribute('data-villa-look-sensitivity'));
    for (let i = 0; i < 12 && (await readSensitivity()) > 1.5; i++) await page.keyboard.press('ArrowLeft');
    const scaledSetting = await readSensitivity();
    expect(scaledSetting).toBeGreaterThan(1);
    expect(scaledSetting).toBeLessThan(3);
    const position = await canvas(page).getAttribute('data-villa-position'); await page.keyboard.down('w'); await tick(page, 10); await page.keyboard.up('w');
    expect(await canvas(page).getAttribute('data-villa-position')).toBe(position);
    expect(await page.evaluate(() => (window as any).__villaSmart.g.keys.size)).toBe(0);
    await expect(page.locator('[data-villa-aim-guide]')).toHaveAttribute('aria-pressed', 'true'); await page.locator('[data-villa-aim-guide]').click();
    expect(JSON.parse((await canvas(page).getAttribute('data-villa-snooker'))!).aimAssist).toBe(false);
    // Focus stays within the native dialog and Escape returns focus without pointer capture.
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-sound]')).toBeFocused();
    await expect(page.locator('[data-villa-sound]')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-fallback-action="villa-home"]')).toBeFocused();
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-fallback-action="villa-immersive"]')).toBeFocused();
    await page.keyboard.press('Tab'); await expect(page.locator('[data-villa-terminal-close]')).toBeFocused();
    await page.keyboard.press('Shift+Tab'); await expect(page.locator('[data-villa-fallback-action="villa-immersive"]')).toBeFocused();
    await page.keyboard.press('Escape'); await expect(canvas(page)).toBeFocused(); expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
    // The look gain itself is measured where it can be measured deterministically:
    // games/villa/tests/villaTouch.spec.ts drives relative movement after a real
    // capture and asserts the rendered look changes. Repeating it here through
    // synthetic pointer-lock events only re-tested this runner's timing.
    expect(await page.evaluate(() => localStorage.getItem('carrick:villa:look-sensitivity'))).toBe(String(scaledSetting));
    expect(await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => /sensitivity/i.test(key) && key !== 'carrick:villa:look-sensitivity')))).toEqual(otherSettings);
    // init() synchronously reads the persisted setting and publishes it. Sample
    // the real restarted instance and DOM in the render turn itself. A second
    // CDP polling deadline measures compositor congestion rather than persistence.
    const restarted = await page.evaluate(() => {
      const f = (window as any).__villaSmart, g = f.g, before = Number(g.canvas.dataset.gamePrepareCount);
      g.restart(); cancelAnimationFrame(g.animationId); f.resize(); f.render();
      return { didPrepare: Number(g.canvas.dataset.gamePrepareCount) === before + 1, running: g.running,
        stored: localStorage.getItem('carrick:villa:look-sensitivity'), actual: g.state.home.lookSensitivity,
        published: g.canvas.getAttribute('data-villa-look-sensitivity'), aimAssist: JSON.parse(g.canvas.dataset.villaSnooker).aimAssist };
    });
    expect(restarted).toEqual({ didPrepare: true, running: true, stored: String(scaledSetting), actual: scaledSetting,
      published: String(scaledSetting), aimAssist: true });
  } finally { await cleanup(page); }
});

villaRegression('Villa1.1 terminal: coarse portrait/landscape entry and native controls fit without stealing touch or keyboard input', async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    await mount(page);
    for (const viewport of [{ width: 360, height: 780 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport); await page.evaluate(() => { const f = (window as any).__villaSmart; f.resize(); f.render(); });
      const entry = await page.evaluate(() => {
        const f = (window as any).__villaSmart, button = f.g.buttons().find((b: any) => b.id === 'terminal');
        if (!button) throw new Error('The painted native-terminal entry is missing');
        const r = f.g.canvas.getBoundingClientRect(); return { x: r.x + (button.x + button.w / 2) * r.width / f.g.width, y: r.y + (button.y + button.h / 2) * r.height / f.g.height };
      });
      await page.keyboard.down('w'); await tick(page, 3); const position = await canvas(page).getAttribute('data-villa-position');
      await page.touchscreen.tap(entry.x, entry.y); await expect(terminal(page)).toBeVisible(); await page.keyboard.up('w'); await tick(page, 5);
      expect(await canvas(page).getAttribute('data-villa-position')).toBe(position); await expect(page.locator('[data-villa-terminal-close]')).toBeFocused();
      const panel = await terminal(page).locator('[role="dialog"]').boundingBox(); expect(panel).not.toBeNull();
      expect(panel!.x).toBeGreaterThanOrEqual(0); expect(panel!.y, 'Terminal must stay below the shared utility row').toBeGreaterThanOrEqual(64); expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width + 1); expect(panel!.y + panel!.height).toBeLessThanOrEqual(viewport.height + 1);
      for (const id of ['home', 'weather', 'pets', 'settings', 'cameras']) {
        const tab = page.locator(`[data-villa-terminal-tab="${id}"]`); await tab.tap(); await expect(tab).toHaveAttribute('aria-selected', 'true'); expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        if(id==='weather'){const real=page.locator('[data-villa-clock-mode="real"]');await page.locator('[data-villa-clock-mode="custom"]').tap();await real.tap();await expect(real).toHaveAttribute('aria-pressed','true');}
        if(id==='pets'){const auto=page.locator('[data-villa-automatic-feed]');await auto.tap();await expect(auto).toHaveAttribute('aria-pressed','false');await auto.tap();await expect(auto).toHaveAttribute('aria-pressed','true');}
      }
      const overflow = await terminal(page).locator('.vt-panel').evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth + 1); expect(overflow).toBe(false);
      await page.locator('[data-villa-camera="drive"]').tap(); await tick(page, 0, true); expect((await feedStats(page)).colors).toBeGreaterThan(35);
      const image = test.info().outputPath(`villa-terminal-${viewport.width}x${viewport.height}.png`); await page.screenshot({ path: image }); await test.info().attach('villa-coarse-terminal', { path: image, contentType: 'image/png' });
      await page.locator('[data-villa-terminal-close]').tap(); await expect(terminal(page)).toBeHidden(); await tick(page, 5);
      expect(await canvas(page).getAttribute('data-villa-position')).toBe(position);
      expect(await page.evaluate(() => { const f = (window as any).__villaSmart; return !!f.g.joystick || !!f.g.lookTouch || !!document.pointerLockElement; })).toBe(false);
    }
  } finally {
    try { if (!page.isClosed()) await cleanup(page); } finally { await context.close(); }
  }
});

// The device clock is the independent input. The terminal owns all changes of mode,
// time and meals. Do not write a pet position, feeding count, dish, light or clock state.
test.describe('Kathmandu household',()=>{
  test.use({timezoneId:'Asia/Kathmandu'});
  villaRegression('local night opens with six resting pets; the feeder dispenses once on a real minute and never on resume or an edit',async({page})=>{
    test.setTimeout(180_000);
    await page.clock.setFixedTime('2026-06-17T20:50:00Z'); // 02:35 on the 18th in Nepal (+05:45)
    await mount(page);
    const c=canvas(page), get=async(key:string)=>JSON.parse((await c.getAttribute('data-villa-'+key))!);
    try{
      expect(await get('clock')).toMatchObject({mode:'real',minute:155});expect((await get('pets')).filter((p:any)=>p.routine==='asleep')).toHaveLength(6);
      expect(await c.getAttribute('data-villa-time')).toBe('night');expect(await get('atmosphere')).toMatchObject({darkness:1});
      await page.keyboard.press('p');await page.locator('[data-villa-terminal-tab="weather"]').click();await expect(page.locator('[data-villa-clock-mode="real"]')).toHaveAttribute('aria-pressed','true');
      const oldPositions=(await get('pets')).map((p:any)=>[p.id,p.x,p.y,p.z]);await page.locator('[data-villa-time="evening"]').click();
      expect(await get('clock')).toMatchObject({mode:'custom',minute:1080});expect((await get('pets')).map((p:any)=>[p.id,p.x,p.y,p.z])).toEqual(oldPositions);
      await page.locator('[data-villa-custom-time]').fill('12:15');await page.locator('[data-villa-apply-time]').click();expect(await get('clock')).toMatchObject({mode:'custom',minute:735});
      await page.locator('[data-villa-clock-mode="real"]').click();expect(await get('clock')).toMatchObject({mode:'real',minute:155});
      await page.clock.setFixedTime('2026-06-18T01:44:58Z');await tick(page,1);expect(await get('clock')).toMatchObject({minute:449});
      let food=await get('feeders');expect(food.last).toBeNull();expect(food.stocks.dog).toBe(food.capacity);
      await page.clock.setFixedTime('2026-06-18T01:45:00Z');await tick(page,1);food=await get('feeders');expect(food.last).toMatchObject({kind:'dog',minute:450,portions:1});expect(food.bowls.dog).toBe(true);expect(food.stocks.dog).toBe(food.capacity-1);
      await page.locator('[data-villa-terminal-tab="pets"]').click();await tick(page,0,true);await expect(page.locator('[data-villa-last-meal]')).toContainText('07:30');await expect(page.locator('[data-villa-pet-status]')).toHaveCount(6);
      await page.locator('details.vt-care-fold summary').click();await page.locator('[data-villa-meal-time="1"]').fill('07:31');await page.locator('[data-villa-save-meal="1"]').click();
      await page.clock.setFixedTime('2026-06-18T01:45:59Z');await tick(page,1);await page.clock.setFixedTime('2026-06-18T01:46:00Z');await tick(page,1);
      expect((await get('feeders')).schedule[1].minute).toBe(451);expect((await get('feeders')).stocks.dog).toBe(food.capacity-1);
      await page.locator('[data-villa-automatic-feed]').click();await expect(page.locator('[data-villa-automatic-feed]')).toHaveAttribute('aria-pressed','false');
      await page.locator('[data-villa-refill-feeders]').click();expect((await get('feeders')).stocks.dog).toBe(food.capacity);
      await page.locator('[data-villa-automatic-feed]').click();await page.locator('[data-villa-terminal-close]').click();
      // A real lock in a second same-origin tab (no second renderer required). Pausing releases
      // the ledger; returning while the peer holds it must keep controls readable but not writable.
      await page.evaluate(()=> (window as any).__villaSmart.g.setPresentationPaused(true));
      const peer=await page.context().newPage();
      try {
        await openVillaFixturePage(peer);await peer.evaluate(name=>{void navigator.locks.request(name,()=>{(window as any).careHeld=true;return new Promise<void>(()=>{});});},VILLA_FEEDER_WRITER_LOCK);
        await peer.waitForFunction(()=>(window as any).careHeld===true);
        await page.bringToFront();await page.clock.setFixedTime('2026-06-18T12:15:00Z');await tick(page,2);
        await page.evaluate(()=> (window as any).__villaSmart.g.setPresentationPaused(false));await tick(page,1);
        expect(await get('clock')).toMatchObject({mode:'real',minute:1080});expect(await get('feeders')).toMatchObject({last:food.last,writable:false,careRole:'observer'});
        await page.keyboard.press('p');await page.locator('[data-villa-terminal-tab="pets"]').click();await expect(page.locator('[data-villa-automatic-feed]')).toBeDisabled();await expect(page.locator('[data-villa-feeder-access]')).toBeVisible();
      } finally {await peer.close();}
      // Closing the second tab lets the browser hand off its lock. Neither gaining control nor
      // the first sample of 18:00 may dispense another portion.
      await page.waitForFunction(()=>(window as any).__villaSmart.g.feeders.writable);await tick(page,1,true);
      await expect(page.locator('[data-villa-automatic-feed]')).toBeEnabled();expect((await get('feeders')).last).toEqual(food.last);await page.locator('[data-villa-terminal-close]').click();
      await page.evaluate(()=>{const f=(window as any).__villaSmart;f.g.restart();cancelAnimationFrame(f.g.animationId);f.tick();f.resize();});
      const restored=await get('feeders');expect(restored.schedule[1].minute).toBe(451);expect(restored.bowls.dog).toBe(true);expect(restored.stocks.dog).toBe(food.capacity);
      // A reachable position on the service side, not a fake open-terminal action. Hand feeding uses the other side.
      await page.evaluate(()=>{const f=(window as any).__villaSmart;f.pose({x:-19.65,y:0,z:22.6},0);if(!f.g.canFit(1.75))throw Error('Hopper approach is blocked');f.tick();});
      await expect(c).toHaveAttribute('data-villa-target','pet-feeders');await page.keyboard.press('e');await expect(page.locator('[data-villa-terminal-page="pets"]')).toBeVisible();
    }finally{await cleanup(page);}
  });
});

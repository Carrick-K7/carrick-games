import { villaCore, villaRegression } from './villaBrowserCases';
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { checkSoftwareFrames, shareSoftwareScene, softwareTitle } from './villaSoftwareFrames';

/** Villa 1.25.1 suspended the two optional residents (呼呼 Huhu, 啾啾 Jiujiu) that 1.25.0 shipped
 *  switched off. The terminal switch, the play-as controls, every runtime creation path and the
 *  `carrick:villa:residents:v1` storage key are gone, so this file now gates their ABSENCE in the
 *  real controller and the real scene.
 *
 *  The cases 1.25.0 shipped here - switching the feature on, taking a body over, releasing it,
 *  refusing a takeover from a seat, recovering from a broken resident chunk and walking both
 *  residents to their seats - cannot be inverted into a meaningful browser assertion, because the
 *  feature no longer has an entry point at all. They were removed rather than left failing; the
 *  behaviour they covered is still gated by the retained unit suite in `villaResidents.test.ts`
 *  (schedule, seat fit, routes, takeover and the stored preference), and restoring the feature means
 *  reviewing the 1.25.0 browser cases alongside the retained art in assets-sources/residents/. */

const VILLA_VERSION = (createRequire(import.meta.url)('../package.json') as { version: string }).version;
const moduleUrl = () => process.env.VILLA_MODULE_URL || gameModuleUrl('villa');
const CHUNK = '**/villaResidentData-*.js';
const RESIDENTS_KEY = 'carrick:villa:residents:v1', CLOCK_KEY = 'carrick:villa:house-clock:v1';
/** What 1.25.0 persisted: a saved "on" must not come back and must never be rewritten. */
const ON = '{"v":1,"enabled":true,"controlled":"huhu"}';
/** The published resident attributes of 1.25.0: none of them may exist any more. */
const ABSENT_ATTRIBUTES = ['data-villa-residents', 'data-villa-resident-control', 'data-villa-resident-meshes', 'data-villa-resident-state'];
/** The tea room at noon from its door side: the pose the 1.25.0 evidence frames used. */
const TEA_VIEW = { p: { x: -17.2, y: 0, z: -12.2 }, yaw: Math.atan2(-17.2 + 19.4, -12.2 + 14.9), pitch: -.1 };
interface Log { runtime: string[]; console: string[] }

const terminal = (page: Page) => page.locator('div[data-villa-terminal]');
const canvas = (page: Page) => page.locator('#villa-residents-test');
// The canvas publishes the same state under the same names, so every terminal control is scoped to the terminal.
const toggle = (page: Page) => page.locator('div[data-villa-terminal] [data-villa-residents]');
const playAs = (page: Page, id: string) => page.locator('div[data-villa-terminal] [data-villa-resident-control="' + id + '"]');
const toast = (page: Page) => page.evaluate(() => (window as any).__villaResidents.g.toast as string);
const stored = (page: Page) => page.evaluate(key => localStorage.getItem(key), RESIDENTS_KEY);
const objects = (page: Page) => page.evaluate(() => (window as any).__villaResidents.objects() as number);
const drawn = (page: Page) => page.evaluate(() => (window as any).__villaResidents.drawn() as string[]);
const residentsState = (page: Page) => page.evaluate(() => (window as any).__villaResidents.g.state.residents as unknown);

async function mount(page: Page, minute?: number) {
  page.setDefaultTimeout(20_000);
  const log: Log = { runtime: [], console: [] };
  page.on('pageerror', error => log.runtime.push(error.stack ?? error.message));
  page.on('console', message => { if (message.type() === 'error') log.console.push(message.text()); });
  await openVillaFixturePage(page);
  await page.evaluate(({ minute, key }) => { if (minute !== undefined) localStorage.setItem(key, JSON.stringify({ v: 1, mode: 'custom', minute })); }, { minute, key: CLOCK_KEY });
  await page.evaluate(async url => {
    const { VillaGame } = await import(url);
    const canvas = document.createElement('canvas'); canvas.id = 'villa-residents-test'; canvas.tabIndex = 0;
    Object.assign(canvas.style, { position: 'fixed', inset: '0', zIndex: '5' }); document.querySelector('#gameApp')!.append(canvas);
    const f: any = { zh: false, scores: 0 };
    const g = new VillaGame({ canvas, logicalWidth: innerWidth, logicalHeight: innerHeight, isDarkTheme: () => false, isZhLang: () => f.zh,
      isPixelMode: () => false, getRecord: () => null, reportScore: () => f.scores++, requestShellRender: () => {} }) as any;
    f.g = g;
    f.initialAudio = g.audio?.enabled;
    // prepare() paints a real world, so give it the measured viewport rather than a discarded default.
    g.setViewport({ width: innerWidth, height: innerHeight, dpr: Math.min(2, devicePixelRatio), safeArea: { top: 0, right: 0, bottom: 0, left: 0 } });
    g.prepare(); g.start(); cancelAnimationFrame(g.animationId); g.audio?.setEnabled(false);
    if (!(g.scene?.renderer.info.render.frame > 0) || g.getDiagnostics().cameraAspect !== innerWidth / innerHeight) throw new Error('Expected a real world frame at the fixture viewport');
    f.tick = (count = 1) => { for (let i = 0; i < count; i++) g.update(.05); };
    f.render = () => { g.scene.softwareInputFrames = 0; g.scene.lastDrawAt = -Infinity; g.scene.securityLastAt = -Infinity; g.renderFrame(); };
    f.pose = (p: { x: number; y: number; z: number }, yaw = 0, pitch = -.12) => {
      if (g.state.seated) throw new Error('Fixture must leave its seat through actual E before repositioning');
      g.clearInput(); g.position = { ...p }; g.eyeY = p.y; g.yaw = yaw; g.pitch = pitch; g.transition = null;
      g.scene.updateActivities(g.time, g.state, g.position, g.yaw); g.publishState();
    };
    f.objects = () => { let count = 0; g.scene.scene.traverse((o: any) => { if (typeof o.name === 'string' && o.name.startsWith('villa-resident')) count++; }); return count; };
    f.drawn = () => { const ids: string[] = []; g.scene.scene.traverse((o: any) => { const m = /^villa-resident-([a-z]+)\/body$/.exec(o.name ?? ''); if (m && o.visible) ids.push(m[1]); }); return ids.sort(); };
    /** One completed frame at a fixed game time: totals across every pass, forced to finish by a 1x1 read. */
    f.measure = (time: number) => {
      const s = g.scene, info = s.renderer.info, gl = s.renderer.getContext();
      g.time = time; info.autoReset = false; info.reset();
      const started = performance.now();
      f.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return { ms: performance.now() - started, calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures };
    };
    f.stats = (m: { calls: number; triangles: number; geometries: number; textures: number }) => ({ calls: m.calls, triangles: m.triangles, geometries: m.geometries, textures: m.textures });
    f.grab = () => {
      const src = g.scene.renderer.domElement, copy = document.createElement('canvas'); copy.width = src.width; copy.height = src.height;
      const ctx = copy.getContext('2d')!; ctx.drawImage(src, 0, 0); return ctx.getImageData(0, 0, copy.width, copy.height);
    };
    /** Share of pixels whose largest channel difference exceeds the largest sub-pixel antialiasing step. */
    f.diff = (a: ImageData, b: ImageData) => {
      let changed = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 40) changed++;
      }
      return changed / (a.width * a.height);
    };
    canvas.focus(); (window as any).__villaResidents = f;
  }, moduleUrl());
  await expect(canvas(page)).toHaveAttribute('data-villa-version', VILLA_VERSION, { timeout: 60_000 });
  await expect(canvas(page)).toHaveAttribute('data-villa-renderer', 'webgl');
  return log;
}

async function unmount(page: Page) {
  const result = await page.evaluate(() => {
    const f = (window as any).__villaResidents; if (!f) return { clean: true, scores: 0 };
    f.g.scene.renderer.info.autoReset = true;
    try {
      f.g.destroy();
      const clean = !Object.keys(f.g.canvas.dataset).some(k => k.startsWith('villa'));
      return { clean, scores: f.scores };
    } finally { f.g.canvas.remove(); delete (window as any).__villaResidents; }
  });
  expect(result).toEqual({ clean: true, scores: 0 });
  await expect(terminal(page)).toHaveCount(0);
}

async function recordVisit(page: Page, log: Log, name: string) {
  // Software GL can take longer than the default timeout to compose one full frame.
  const screenshot = test.info().outputPath(name + '-final-view.png');
  await page.screenshot({ path: screenshot, timeout: 60_000 });
  await test.info().attach(name + '-final-view', { path: screenshot, contentType: 'image/png' });
  const logPath = test.info().outputPath(name + '-console.json');
  writeFileSync(logPath, JSON.stringify(log, null, 2));
  await test.info().attach(name + '-console', { path: logPath, contentType: 'application/json' });
}
async function cleanup(page: Page, log: Log) {
  await recordVisit(page, log, 'villa-residents');
  await unmount(page);
  expect(log.runtime).toEqual([]);
}

async function tick(page: Page, count = 1, render = false) {
  await page.evaluate(({ count, render }) => { const f = (window as any).__villaResidents; f.tick(count); if (render) f.render(); }, { count, render });
}
async function openSettings(page: Page) {
  await page.keyboard.press('p'); await expect(terminal(page)).toBeVisible();
  await page.locator('[data-villa-terminal-tab="settings"]').click();
}
async function closeTerminal(page: Page) {
  await page.locator('[data-villa-terminal-close]').click(); await expect(terminal(page)).toBeHidden();
}
async function setClock(page: Page, time: string) {
  await page.locator('[data-villa-terminal-tab="weather"]').click();
  await page.locator('[data-villa-custom-time]').fill(time); await page.locator('[data-villa-apply-time]').click();
  await expect(page.locator('[data-villa-clock-readout]')).toContainText(time);
}
async function setLanguage(page: Page, zh: boolean) {
  await page.evaluate(zh => { const f = (window as any).__villaResidents; f.zh = zh; f.g.terminalChanged(); }, zh);
}

function entryState(page: Page) {
  return page.evaluate(() => {
    const { g, zh } = (window as any).__villaResidents;
    return { position: g.position, eye: g.eyeY, yaw: g.yaw, pitch: g.pitch, transition: g.transition,
      time: g.time, minute: g.state.home.clock.minute, zh, autoReset: g.scene.renderer.info.autoReset };
  });
}

const residentTitle = 'default visits keep residents out of the tea room, storage and both settings languages';
villaCore(shareSoftwareScene ? residentTitle + ' / ' + softwareTitle : residentTitle, async ({ page }) => {
  test.setTimeout(180_000 + 120_000 + (shareSoftwareScene ? 90_000 : 0));
  const chunk: string[] = [];
  page.on('request', request => { if (/villaResidentData/.test(request.url())) chunk.push(request.url()); });
  // Take the tea-room samples before any movement, setting change or clock tick.
  const log = await test.step('villa 1.25.1: consecutive tea-room frames are consistent in this build with no residents drawn',
    () => checkTeaRoom(page), { timeout: 180_000 });
  try {
    await test.step('default visits expose no residents in the scene, storage or either settings language',
      () => checkDefaultVisit(page, log, chunk), { timeout: 120_000 });
    if (shareSoftwareScene) await test.step(softwareTitle, () => checkSoftwareVisit(page), { timeout: 90_000 });
  } finally {
    await unmount(page);
    expect(log.runtime).toEqual([]);
    expect(chunk).toEqual([]);
  }
});

async function checkSoftwareVisit(page: Page) {
  const fixture = await page.evaluateHandle(key => {
    const f = (window as any).__villaResidents, game = f.g;
    const canvas: HTMLCanvasElement = game.canvas, scene = game.scene, renderer = scene.renderer;
    // Undo the fixture's clock, language and mute choices. prepare/start in
    // checkSoftwareFrames must reset gameplay on the original renderer.
    localStorage.removeItem(key);
    f.zh = true;
    game.audio.setEnabled(f.initialAudio);
    game.setViewport({ width: 400, height: 250, dpr: devicePixelRatio, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } });
    return { game, canvas, language: f, checkStart: () => {
      if (!game.running || game.scene !== scene || scene.renderer !== renderer || scene.readback?.pending)
        throw Error('Expected the same live scene with no earlier readback');
      if (game.width !== 400 || game.height !== 250 || game.getDiagnostics().cameraAspect !== 400 / 250)
        throw Error('Expected a 400 × 250 software-frame viewport');
      if (!game.host.isZhLang() || game.audio.enabled !== f.initialAudio || game.state.home.clock.mode !== 'real' ||
          !game.state.snooker.aimAssist || canvas.dataset.villaRenderer !== 'webgl' ||
          game.time !== 0 || game.presentationPaused || game.terminal.visible || game.keys.size || f.scores)
        throw Error('Resident settings or visit state leaked into the software-frame checks');
    } };
  }, CLOCK_KEY);
  try { await checkSoftwareFrames(fixture); }
  finally { await fixture.dispose(); }
}

async function checkDefaultVisit(page: Page, log: Log, chunk: string[]) {
  try {
    for (const key of ABSENT_ATTRIBUTES) await expect(canvas(page)).not.toHaveAttribute(key);
    const start = await canvas(page).getAttribute('data-villa-position');
    await page.keyboard.down('w'); await tick(page, 40); await page.keyboard.up('w');
    expect(await canvas(page).getAttribute('data-villa-position')).not.toBe(start);
    await openSettings(page);
    await test.step('no resident controls in either language', async () => {
      // The entry point of 1.25.0 is gone: no switch, no play-as buttons, no release button.
      await expect(toggle(page)).toHaveCount(0);
      for (const id of ['huhu', 'jiujiu', 'none']) await expect(playAs(page, id)).toHaveCount(0);
      await expect(page.locator('div[data-villa-terminal] [data-villa-resident-control]')).toHaveCount(0);
      // Neither language may bring them back.
      await setLanguage(page, true);
      await expect(toggle(page)).toHaveCount(0);
      await expect(page.locator('div[data-villa-terminal]')).not.toContainText('呼呼');
      await expect(page.locator('div[data-villa-terminal]')).not.toContainText('啾啾');
      await setLanguage(page, false);
      await expect(page.locator('div[data-villa-terminal]')).not.toContainText('Residents');
      // The rest of the settings page still works, so nothing was broken on the way out.
      await expect(page.locator('div[data-villa-terminal] [data-villa-aim-guide]')).toHaveCount(1);
      await expect(page.locator('div[data-villa-terminal] [data-villa-sound]')).toHaveCount(1);
    });
    await page.locator('[data-villa-aim-guide]').click();
    await setClock(page, '07:59');
    await tick(page, 20);
    await closeTerminal(page); await tick(page, 10, true);
    expect(chunk).toEqual([]);
    expect(await objects(page)).toBe(0);
    expect(await drawn(page)).toEqual([]);
    for (const key of ABSENT_ATTRIBUTES) await expect(canvas(page)).not.toHaveAttribute(key);
    expect(await residentsState(page)).toBeUndefined();
    expect(await stored(page)).toBeNull();
  } finally {
    await recordVisit(page, log, 'villa-residents');
    expect(log.runtime).toEqual([]);
  }
}

villaRegression('even a saved 1.25.0 opt-in cannot fetch a broken resident chunk or rewrite the preference', async ({ page }) => {
  test.setTimeout(180_000);
  const chunk: string[] = [];
  page.on('request', request => { if (/villaResidentData/.test(request.url())) chunk.push(request.url()); });
  await page.route(CHUNK, route => route.abort('failed'));
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: RESIDENTS_KEY, value: ON });
  const log = await mount(page, 720);
  try {
    await tick(page, 20, true);
    expect(await objects(page)).toBe(0);
    expect(await residentsState(page)).toBeUndefined();
    for (const key of ABSENT_ATTRIBUTES) await expect(canvas(page)).not.toHaveAttribute(key);
    await openSettings(page);
    await expect(toggle(page)).toHaveCount(0);
    await closeTerminal(page);
    expect(await toast(page)).not.toBe('Residents could not be loaded and stay switched off.');
    const start = await canvas(page).getAttribute('data-villa-position');
    await page.keyboard.down('w'); await tick(page, 40); await page.keyboard.up('w');
    expect(await canvas(page).getAttribute('data-villa-position')).not.toBe(start);
    await tick(page, 1, true);
    expect(await objects(page)).toBe(0);
    expect(chunk).toEqual([]);
    expect(await stored(page)).toBe(ON);
  } finally { await cleanup(page, log); }
});

async function checkTeaRoom(page: Page) {
  const log = await mount(page, 720);
  const samples = process.env.CG_EVIDENCE === '1' ? 8 : 0;
  try {
    const initial = await entryState(page);
    expect(initial.minute).toBe(720);
    for (const key of ABSENT_ATTRIBUTES) await expect(canvas(page)).not.toHaveAttribute(key);
    expect(await residentsState(page)).toBeUndefined();
    expect(await stored(page)).toBeNull();
    const base = await page.evaluate(async ({ view, samples }) => {
      const f = (window as any).__villaResidents;
      await f.g.scene.groundSwatches.ready;
      f.pose(view.p, view.yaw, view.pitch); f.measure(2); f.measure(2);
      // Same build, pose and game time: a consistency check, not a historical comparison.
      f.measure(2); const first = f.grab();
      f.measure(2); const control = f.diff(first, f.grab());
      const ms: number[] = [];
      for (let i = 0; i < samples; i++) ms.push(f.measure(2).ms);
      return { control, ms, stats: f.stats(f.measure(2)) };
    }, { view: TEA_VIEW, samples });
    expect(base.control, 'consecutive fixed-time frames differ in this build').toBe(0);
    expect(await objects(page)).toBe(0);
    expect(await drawn(page)).toEqual([]);
    expect(base.stats.geometries).toBeGreaterThan(0);
    if (samples) {
      const evidence = test.info().outputPath('villa-residents-frame-cost.json');
      writeFileSync(evidence, JSON.stringify({ view: TEA_VIEW, base }, null, 2));
      await test.info().attach('villa-residents-frame-cost', { path: evidence, contentType: 'application/json' });
    }
    await recordVisit(page, log, 'villa-residents-tea-room');
    expect(log.runtime).toEqual([]);
    // Restore all controller state through the real restart. The renderer's
    // statistics mode belongs to this fixture and must be restored separately.
    const reused = await page.evaluate(autoReset => {
      const { g } = (window as any).__villaResidents, scene = g.scene, renderer = scene.renderer;
      renderer.info.autoReset = autoReset;
      g.restart(); cancelAnimationFrame(g.animationId); g.audio?.setEnabled(false);
      g.canvas.focus();
      return g.running && g.scene === scene && g.scene.renderer === renderer;
    }, initial.autoReset);
    expect(reused).toBe(true);
    expect(await entryState(page)).toEqual(initial);
    return log;
  } catch (error) {
    await cleanup(page, log);
    throw error;
  }
}

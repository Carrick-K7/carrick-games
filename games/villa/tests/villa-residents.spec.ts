import { villaCore, villaRegression } from './villaBrowserCases';
import { expect, test, type Page, type Route } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { VILLA_RACING } from '../src/villaActivities';

/** Villa 1.25's two optional residents, in the real controller and scene with native input. Only the
 *  RAF clock is stopped, so each test drives game time itself. v1 ships switched off: the default path
 *  has to look exactly like 1.24.0, and every failure has to leave the house playable. */

const VILLA_VERSION = (createRequire(import.meta.url)('../package.json') as { version: string }).version;
const moduleUrl = () => process.env.VILLA_MODULE_URL || gameModuleUrl('villa');
const CHUNK = '**/villaResidentData-*.js';
const RESIDENTS_KEY = 'carrick:villa:residents:v1', CLOCK_KEY = 'carrick:villa:house-clock:v1';
const ON = '{"v":1,"enabled":true,"controlled":"none"}';
const OFF_ATTRIBUTES = [['data-villa-residents', 'off'], ['data-villa-resident-control', 'none'], ['data-villa-resident-meshes', '0'], ['data-villa-resident-state', 'off']] as const;
/** The tea room at noon from its door side: both residents sit in front of this pose. */
const TEA_VIEW = { p: { x: -17.2, y: 0, z: -12.2 }, yaw: Math.atan2(-17.2 + 19.4, -12.2 + 14.9), pitch: -.1 };
interface Published { id: string; phase: string; place: string; activity: string; clip: string; x: number; y: number; z: number; yaw: number }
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
const camera = (page: Page) => page.evaluate(() => (window as any).__villaResidents.g.scene.camera.position.toArray() as number[]);
const position = async (page: Page) => JSON.parse((await canvas(page).getAttribute('data-villa-position'))!) as { x: number; y: number; z: number };
const published = async (page: Page) => JSON.parse((await canvas(page).getAttribute('data-villa-resident-state'))!) as Published[];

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
    f.g.destroy(); const clean = !Object.keys(f.g.canvas.dataset).some(k => k.startsWith('villa'));
    f.g.canvas.remove(); delete (window as any).__villaResidents; return { clean, scores: f.scores };
  });
  expect(result).toEqual({ clean: true, scores: 0 });
  await expect(terminal(page)).toHaveCount(0);
}

async function cleanup(page: Page, log: Log) {
  // Software GL can take longer than the default timeout to compose one full frame.
  const screenshot = test.info().outputPath('villa-residents-final-view.png');
  await page.screenshot({ path: screenshot, timeout: 60_000 });
  await test.info().attach('villa-residents-final-view', { path: screenshot, contentType: 'image/png' });
  const logPath = test.info().outputPath('villa-residents-console.json');
  writeFileSync(logPath, JSON.stringify(log, null, 2));
  await test.info().attach('villa-residents-console', { path: logPath, contentType: 'application/json' });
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
async function switchOn(page: Page) {
  await toggle(page).click(); await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'on');
}
async function setClock(page: Page, time: string) {
  await page.locator('[data-villa-terminal-tab="weather"]').click();
  await page.locator('[data-villa-custom-time]').fill(time); await page.locator('[data-villa-apply-time]').click();
  await expect(page.locator('[data-villa-clock-readout]')).toContainText(time);
}
async function setLanguage(page: Page, zh: boolean) {
  await page.evaluate(zh => { const f = (window as any).__villaResidents; f.zh = zh; f.g.terminalChanged(); }, zh);
}
/** Let the software readback finish so a screenshot shows the frame that was just drawn. */
async function settleReadback(page: Page) {
  await page.evaluate(async () => {
    const f = (window as any).__villaResidents, s = f.g.scene;
    for (let i = 0; i < 40 && s.readback?.pending; i++) { await new Promise(resolve => requestAnimationFrame(resolve)); f.render(); }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}
/** Real game updates until every wanted resident is seated at its place; no teleport may hide in between. */
async function walk(page: Page, stop: { id: string; place: string }[], maxBlocks = 30) {
  let maxStep = 0, ticks = 0, last: any = null;
  for (let block = 0; block < maxBlocks; block++) {
    last = await page.evaluate(({ stop }) => {
      const f = (window as any).__villaResidents, g = f.g, rs = g.state.residents.residents;
      const previous = rs.map((r: any) => ({ x: r.x, y: r.y, z: r.z }));
      const reached = () => stop.every(w => rs.some((r: any) => r.id === w.id && r.phase === 'seated' && r.place === w.place));
      let maxStep = 0, ticks = 0;
      while (ticks < 300 && !reached()) {
        g.update(.05); ticks++;
        rs.forEach((r: any, i: number) => {
          maxStep = Math.max(maxStep, Math.hypot(r.x - previous[i].x, r.y - previous[i].y, r.z - previous[i].z));
          previous[i] = { x: r.x, y: r.y, z: r.z };
        });
      }
      return { maxStep, ticks, done: reached(), minute: g.state.home.clock.minute, failures: g.state.residents.failures,
        residents: rs.map((r: any) => ({ id: r.id, phase: r.phase, place: r.place, activity: r.activity, stuck: r.stuck, failures: r.failures, x: r.x, y: r.y, z: r.z })) };
    }, { stop });
    maxStep = Math.max(maxStep, last.maxStep); ticks += last.ticks;
    if (last.done) break;
  }
  return { ...last, maxStep, ticks };
}

villaCore('villa 1.25 residents: the default path never asks for the residents, builds none and publishes none', async ({ page }) => {
  test.setTimeout(120_000);
  const chunk: string[] = [];
  page.on('request', request => { if (/villaResidentData/.test(request.url())) chunk.push(request.url()); });
  const log = await mount(page, 720);
  try {
    for (const [key, value] of OFF_ATTRIBUTES) await expect(canvas(page)).toHaveAttribute(key, value);
    // An ordinary visit: walk, open the terminal, change an unrelated setting and the house clock, close it again.
    const start = await canvas(page).getAttribute('data-villa-position');
    await page.keyboard.down('w'); await tick(page, 40); await page.keyboard.up('w');
    expect(await canvas(page).getAttribute('data-villa-position')).not.toBe(start);
    await openSettings(page);
    await page.locator('[data-villa-aim-guide]').click();
    await setClock(page, '07:59');
    await tick(page, 20);
    await closeTerminal(page); await tick(page, 10, true);
    expect(chunk).toEqual([]);
    expect(await objects(page)).toBe(0);
    for (const [key, value] of OFF_ATTRIBUTES) await expect(canvas(page)).toHaveAttribute(key, value);
    expect(await stored(page)).toBeNull();
    expect(log.runtime).toEqual([]);
  } finally { await cleanup(page, log); }
});

villaCore('villa 1.25 residents: switching them on and off again leaves the default frame, its draw calls and its GPU memory identical', async ({ page }) => {
  test.setTimeout(180_000);
  const log = await mount(page, 720);
  try {
    const base = await page.evaluate(async view => {
      const f = (window as any).__villaResidents;
      await f.g.scene.groundSwatches.ready;
      f.pose(view.p, view.yaw, view.pitch); f.measure(2); f.measure(2);
      f.measure(2); f.baseline = f.grab();
      // A second default frame is what "unchanged" looks like on this machine.
      f.measure(2); const control = f.diff(f.baseline, f.grab());
      const ms: number[] = []; for (let i = 0; i < 8; i++) ms.push(f.measure(2).ms);
      return { control, ms, stats: f.stats(f.measure(2)) };
    }, TEA_VIEW);
    expect(base.control, 'two default frames differ, so the pixel gate would prove nothing').toBe(0);

    await openSettings(page); await switchOn(page); await closeTerminal(page);
    const on = await page.evaluate(view => {
      const f = (window as any).__villaResidents; f.pose(view.p, view.yaw, view.pitch);
      const ms: number[] = []; for (let i = 0; i < 8; i++) ms.push(f.measure(2).ms);
      return { ms, stats: f.stats(f.measure(2)) };
    }, TEA_VIEW);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '2');
    expect(on.stats.calls, 'the residents in front of this pose add no draw call').toBeGreaterThan(base.stats.calls);
    expect(on.stats.geometries).toBeGreaterThan(base.stats.geometries);

    const cycle = async () => {
      await openSettings(page); await toggle(page).click();
      await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'off'); await closeTerminal(page);
      return page.evaluate(view => {
        const f = (window as any).__villaResidents; f.pose(view.p, view.yaw, view.pitch);
        f.measure(2); const restored = f.diff(f.baseline, f.grab());
        const ms: number[] = []; for (let i = 0; i < 8; i++) ms.push(f.measure(2).ms);
        return { ms, restored, stats: f.stats(f.measure(2)) };
      }, TEA_VIEW);
    };
    const off = await cycle();
    expect(off.restored).toBe(0);
    expect(off.stats).toEqual(base.stats);
    expect(Math.min(...off.ms), 'a default frame costs more after the residents were used').toBeLessThanOrEqual(Math.min(...base.ms) * 1.5 + 5);

    // A second cycle proves nothing accumulated.
    await openSettings(page); await switchOn(page); await closeTerminal(page);
    await page.evaluate(view => { const f = (window as any).__villaResidents; f.pose(view.p, view.yaw, view.pitch); f.measure(2); }, TEA_VIEW);
    const again = await cycle();
    expect(again.restored).toBe(0);
    expect(again.stats).toEqual(base.stats);
    expect(await objects(page)).toBe(0);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '0');
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-state', 'off');
    const evidence = test.info().outputPath('villa-residents-frame-cost.json');
    writeFileSync(evidence, JSON.stringify({ view: TEA_VIEW, base, on, off, again }, null, 2));
    await test.info().attach('villa-residents-frame-cost', { path: evidence, contentType: 'application/json' });
    expect(log.runtime).toEqual([]);
  } finally { await cleanup(page, log); }
});

villaRegression('villa 1.25 residents: the terminal switch, the play-as buttons, the hidden body and release', async ({ page }) => {
  test.setTimeout(180_000);
  const log = await mount(page, 720);
  try {
    await openSettings(page);
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle(page)).toHaveText('Residents: Huhu & Jiujiu');
    for (const [id, label] of [['huhu', 'Play as Huhu'], ['jiujiu', 'Play as Jiujiu'], ['none', 'Release control']]) {
      await expect(playAs(page, id)).toHaveText(label); await expect(playAs(page, id)).toBeDisabled();
    }
    for (const box of await Promise.all([toggle(page), playAs(page, 'huhu'), playAs(page, 'jiujiu'), playAs(page, 'none')].map(item => item.boundingBox()))) {
      expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await setLanguage(page, true);
    await expect(toggle(page)).toHaveText('住客角色：呼呼与啾啾');
    await expect(playAs(page, 'huhu')).toHaveText('扮演呼呼');
    await expect(playAs(page, 'jiujiu')).toHaveText('扮演啾啾');
    await expect(playAs(page, 'none')).toHaveText('松开操控');
    await setLanguage(page, false);

    await switchOn(page);
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(playAs(page, 'huhu')).toBeEnabled();
    await expect(playAs(page, 'none')).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'none');
    expect(await stored(page)).toBe(ON);
    await tick(page, 1, true);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '2');
    expect(await drawn(page)).toEqual(['huhu', 'jiujiu']);

    // Play as Huhu: the camera glides to the free spot in front of his seat and his body stops being drawn.
    const seated = (await published(page)).find(r => r.id === 'huhu')!;
    const before = await camera(page);
    await playAs(page, 'huhu').click();
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'huhu');
    expect(await toast(page)).toBe('You are now Huhu.');
    expect(await stored(page)).toBe('{"v":1,"enabled":true,"controlled":"huhu"}');
    expect(await camera(page)).toEqual(before);
    // The open terminal only paints a backdrop, so the real camera starts gliding once it is closed.
    await closeTerminal(page);
    const ride = await page.evaluate(() => {
      const f = (window as any).__villaResidents, g = f.g, cam = g.scene.camera.position, steps: number[] = [];
      f.render(); const start = cam.toArray(); let previous = cam.clone();
      for (let i = 0; i < 12; i++) { f.tick(1); f.render(); steps.push(cam.distanceTo(previous)); previous = cam.clone(); }
      return { start, steps, camera: cam.toArray(), position: { ...g.position }, drawn: f.drawn() };
    });
    expect(ride.start, 'the first frame after the switch already left the old view').toEqual(before);
    const travelled = Math.hypot(ride.camera[0] - before[0], ride.camera[2] - before[2]);
    expect(travelled, 'the camera never left the entrance').toBeGreaterThan(1);
    expect(Math.max(...ride.steps), 'the camera jumped instead of gliding').toBeLessThanOrEqual(0.35 * travelled);
    expect(Math.abs(ride.camera[0] - ride.position.x)).toBeLessThan(1e-3);
    expect(Math.abs(ride.camera[2] - ride.position.z)).toBeLessThan(1e-3);
    expect(Math.abs(ride.camera[1] - before[1])).toBeLessThan(1e-3);
    const stand = Math.hypot(ride.position.x - seated.x, ride.position.z - seated.z);
    expect(stand, 'the walker was taken over inside the cushion').toBeGreaterThan(0.4);
    expect(stand).toBeLessThan(1.4);
    expect(Math.abs(ride.position.y - seated.y)).toBeLessThan(0.05);
    expect(ride.drawn).toEqual(['jiujiu']);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '1');

    // Release: an ordinary visitor again, and both bodies are drawn once the camera has walked away.
    await openSettings(page);
    await playAs(page, 'none').click();
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'none');
    expect(await toast(page)).toBe('Control released. You are an ordinary visitor again.');
    expect(await stored(page)).toBe(ON);
    await closeTerminal(page);
    await page.evaluate(() => (window as any).__villaResidents.pose({ x: 0, y: 0, z: 20 })); await tick(page, 1, true);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '2');

    // Switching the feature off removes both rigs and remembers the choice.
    await openSettings(page); await toggle(page).click();
    await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'off');
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '0');
    expect(await stored(page)).toBe('{"v":1,"enabled":false,"controlled":"none"}');
    expect(await objects(page)).toBe(0);
    expect(log.runtime).toEqual([]);
  } finally { await cleanup(page, log); }
});

villaRegression('villa 1.25 residents: a seated player is refused a takeover, and the same button works once they stand up', async ({ page }) => {
  test.setTimeout(180_000);
  const log = await mount(page, 720);
  try {
    await openSettings(page); await switchOn(page);
    await playAs(page, 'huhu').click();
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'huhu');
    await closeTerminal(page);
    await page.evaluate(p => (window as any).__villaResidents.pose(p), VILLA_RACING.exit);
    await page.keyboard.press('e'); await tick(page, 12);
    await expect(canvas(page)).toHaveAttribute('data-villa-seat', 'racing');
    await openSettings(page);
    await playAs(page, 'jiujiu').click();
    expect(await toast(page)).toBe('Cannot switch now. Leave your seat and close any open panel first.');
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'huhu');
    await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'on');
    expect(await stored(page)).toBe('{"v":1,"enabled":true,"controlled":"huhu"}');

    await closeTerminal(page);
    await page.keyboard.press('e'); await tick(page, 12);
    await expect(canvas(page)).not.toHaveAttribute('data-villa-seat', 'racing');
    await page.evaluate(p => (window as any).__villaResidents.pose(p), TEA_VIEW.p);
    await openSettings(page);
    await playAs(page, 'jiujiu').click();
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'jiujiu');
    expect(await toast(page)).toBe('You are now Jiujiu.');
    expect(await stored(page)).toBe('{"v":1,"enabled":true,"controlled":"jiujiu"}');
    expect(log.runtime).toEqual([]);
  } finally { await cleanup(page, log); }
});

const BROKEN: { name: string; handle: (route: Route) => Promise<unknown> }[] = [
  { name: 'a resident chunk that throws while it loads', handle: route => route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("resident chunk is broken");' }) },
  { name: 'a resident chunk that never arrives', handle: route => route.abort('failed') },
  { name: 'resident data that does not decode', handle: route => route.fulfill({ contentType: 'text/javascript', body: 'export const RESIDENTS = [{ id: "huhu" }];' }) },
];
for (const broken of BROKEN) {
  villaRegression('villa 1.25 residents: ' + broken.name + ' switches the feature off again and leaves the house playable', async ({ page }) => {
    test.setTimeout(120_000);
    const requested: string[] = [];
    await page.route(CHUNK, async route => { requested.push(route.request().url()); await broken.handle(route); });
    const log = await mount(page, 720);
    try {
      await openSettings(page); await toggle(page).click();
      // The chunk fails asynchronously, so wait for the game's own fallback notice rather than for the switch.
      await expect.poll(() => toast(page)).toBe('Residents could not be loaded and stay switched off.');
      await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'off');
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
      expect(requested).toHaveLength(1);
      expect(await stored(page)).toBe('{"v":1,"enabled":false,"controlled":"none"}');
      await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '0');
      expect(await objects(page)).toBe(0);
      await closeTerminal(page);
      const start = await canvas(page).getAttribute('data-villa-position');
      await page.keyboard.down('w'); await tick(page, 20); await page.keyboard.up('w');
      expect(await canvas(page).getAttribute('data-villa-position')).not.toBe(start);
      await tick(page, 1, true);
      expect(log.runtime).toEqual([]);
    } finally { await cleanup(page, log); }
  });
}

villaRegression('villa 1.25 residents: a restart restores the switch and the saved identity, and drops an identity saved by a player who has already moved', async ({ page }) => {
  test.setTimeout(240_000);
  const logs: Log[] = [];
  try {
    logs.push(await mount(page, 720));
    await openSettings(page); await switchOn(page);
    await playAs(page, 'jiujiu').click();
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'jiujiu');
    expect(await stored(page)).toBe('{"v":1,"enabled":true,"controlled":"jiujiu"}');
    await tick(page, 1, true);
    const saved = await position(page);
    await unmount(page);

    // A fresh game on the same device: the switch and the identity come back before the player has moved.
    logs.push(await mount(page, 720));
    await expect.poll(() => page.evaluate(() => (window as any).__villaResidents.g.state.residents.enabled)).toBe(true);
    await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'on');
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'jiujiu');
    await tick(page, 1, true);
    const restored = await position(page);
    expect(Math.hypot(restored.x - saved.x, restored.y - saved.y, restored.z - saved.z)).toBeLessThan(1e-3);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '1');
    expect(await drawn(page)).toEqual(['huhu']);
    await unmount(page);

    // The data arrives after the player is already playing: the switch stays, the identity does not.
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(CHUNK, async route => { const response = await route.fetch(); await held; await route.fulfill({ response }); });
    logs.push(await mount(page, 720));
    await tick(page, 20);
    release();
    await expect.poll(() => page.evaluate(() => (window as any).__villaResidents.g.state.residents.enabled)).toBe(true);
    await expect(canvas(page)).toHaveAttribute('data-villa-residents', 'on');
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-control', 'none');
    expect(await stored(page)).toBe(ON);
    await tick(page, 1, true);
    await expect(canvas(page)).toHaveAttribute('data-villa-resident-meshes', '2');
    for (const log of logs) expect(log.runtime).toEqual([]);
  } finally { await cleanup(page, logs[logs.length - 1] ?? { runtime: [], console: [] }); }
});

villaRegression('villa 1.25 residents: the house clock walks them down to breakfast and to the noon tea room in the real scene', async ({ page }) => {
  test.setTimeout(300_000);
  const log = await mount(page, 420);
  try {
    await openSettings(page); await switchOn(page); await setClock(page, '07:59'); await closeTerminal(page);
    await page.evaluate(() => (window as any).__villaResidents.pose({ x: 0, y: 0, z: 20 }));
    const breakfast = await walk(page, [{ id: 'huhu', place: 'dining' }]);
    expect(breakfast.done, 'huhu never reached the dining chair: ' + JSON.stringify(breakfast.residents)).toBe(true);
    expect(breakfast.failures).toBe(0);
    expect(breakfast.maxStep, 'a resident teleported on the way to breakfast').toBeLessThan(0.2);
    expect(breakfast.minute).toBeGreaterThanOrEqual(480);
    expect(breakfast.minute).toBeLessThan(510);
    const jiujiu = breakfast.residents.find((r: { id: string }) => r.id === 'jiujiu')!;
    expect(jiujiu).toMatchObject({ phase: 'seated', place: 'bedroom-chair', stuck: false });
    expect((await published(page)).find(r => r.id === 'huhu')).toMatchObject({ phase: 'seated', place: 'dining', activity: 'tea' });

    // Noon: an explicit clock jump still has to be walked, and both end up in the tea room.
    await openSettings(page); await setClock(page, '12:00'); await closeTerminal(page);
    const tea = await walk(page, [{ id: 'huhu', place: 'tea-south' }, { id: 'jiujiu', place: 'tea-west' }]);
    expect(tea.done, 'the residents never reached the tea room: ' + JSON.stringify(tea.residents)).toBe(true);
    expect(tea.failures).toBe(0);
    expect(tea.maxStep, 'a resident teleported on the way to the tea room').toBeLessThan(0.2);
    const both = await published(page);
    expect(both.map(r => r.id + ':' + r.place + ':' + r.phase).sort()).toEqual(['huhu:tea-south:seated', 'jiujiu:tea-west:seated']);

    await page.evaluate(({ eye, target }) => {
      const f = (window as any).__villaResidents, g = f.g;
      f.pose(eye, Math.atan2(eye.x - target.x, eye.z - target.z), -.1);
      g.toast = ''; g.toastUntil = 0; g.toastTarget = ''; g.hudHintShown = true; f.render();
    }, { eye: TEA_VIEW.p, target: { x: (both[0].x + both[1].x) / 2, z: (both[0].z + both[1].z) / 2 } });
    await settleReadback(page);
    const shot = test.info().outputPath('villa-residents-noon-tea-room.png');
    await page.screenshot({ path: shot, timeout: 60_000 });
    await test.info().attach('villa-residents-noon-tea-room', { path: shot, contentType: 'image/png' });
    expect(log.runtime).toEqual([]);
  } finally { await cleanup(page, log); }
});

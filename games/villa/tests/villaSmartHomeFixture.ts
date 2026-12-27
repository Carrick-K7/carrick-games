import { test, expect, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { gameModuleUrl } from '../../../tests/support/releases';
import { openVillaFixturePage } from './villaBrowserHost';
import { createRequire } from 'node:module';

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
async function captureSmartView(page: Page, name: string) {
  // Software GL can take longer than the default 15s to compose one full frame.
  const screenshot = test.info().outputPath(name+'.png');
  await page.screenshot({ path: screenshot, timeout: 60_000 });
  await test.info().attach(name, { path: screenshot, contentType: 'image/png' });
}
async function cleanup(page: Page) {
  await captureSmartView(page, 'villa-smart-final-view');
  const log = diagnostics.get(page) ?? { runtime: [], console: [] }, logPath = test.info().outputPath('villa-browser-console.json');
  writeFileSync(logPath, JSON.stringify(log, null, 2)); await test.info().attach('villa-browser-console', { path: logPath, contentType: 'application/json' });
  const result = await page.evaluate(() => {
    const f = (window as any).__villaSmart; if (!f) return { clean: true, scores: 0 };
    window.removeEventListener('keyup', f.onKeyup); window.removeEventListener('keydown', f.onKeydown, true); f.g.destroy(); const clean = !Object.keys(f.g.canvas.dataset).some(k => k.startsWith('villa'));
    f.g.canvas.remove(); delete (window as any).__villaSmart; return { clean, scores: f.scores };
  });
  expect(result).toEqual({ clean: true, scores: 0 }); await expect(terminal(page)).toHaveCount(0); expect(log.runtime).toEqual([]);
}

export { canvas, terminal, mount, tick, captureSmartView, cleanup };

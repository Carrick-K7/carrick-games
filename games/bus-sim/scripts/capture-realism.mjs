// Real-game frame capture for before/after comparison of the realism work.
//
//   node games/bus-sim/scripts/capture-realism.mjs --tag baseline --quality high
//   node games/bus-sim/scripts/capture-realism.mjs --tag p0 --variants default,facade,glb
//
// Needs a dev server on BUS_URL (default http://127.0.0.1:5188/bus).
// Output: test-results/realism-capture/<tag>/<variant>/NN-<pose>.png, ortho-*.png,
// interior.png and audit.json. test-results is git-ignored; copy the frames worth keeping
// into docs/ with the change that produced them.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const tag = option('--tag', 'baseline');
const quality = option('--quality', 'high');
const variants = option('--variants', 'default').split(',').filter(Boolean);
const base = process.env.BUS_URL ?? 'http://127.0.0.1:5188/bus';
const QUERY = { default: '', facade: '?facade=1', glb: '?shell=glb' };

// Orbit poses come last on purpose: setOrbit persists, so the earlier poses stay at the
// default follow camera.
const POSES = [
  { name: 'follow-terminal', view: 'follow', distance: 0 },
  { name: 'follow-1500', view: 'follow', distance: 1500 },
  { name: 'street-1500', view: 'street', distance: 1500 },
  { name: 'follow-3927', view: 'follow', distance: 3927 },
  { name: 'overview-1500', view: 'overview', distance: 1500 },
  { name: 'orbit-a', view: 'follow', distance: 1500, orbit: [2.3, 0.05, 0.55] },
  { name: 'orbit-b', view: 'follow', distance: 1500, orbit: [-1.9, 0.15, 0.5] }
];
const ORTHO = ['side', 'front', 'top'];

const root = resolve('test-results/realism-capture', tag);
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader']
});

function saveDataUrl(dir, name, result) {
  if (!result || typeof result.dataUrl !== 'string') {
    console.log('[capture] no dataUrl for', name);
    return;
  }
  writeFileSync(resolve(dir, name), Buffer.from(result.dataUrl.split(',')[1], 'base64'));
  console.log('[capture] wrote', name);
}

for (const variant of variants) {
  const url = base + (QUERY[variant] ?? '');
  const dir = resolve(root, variant);
  mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const handle = window.__CARRICK_BUS_SIM__;
    if (!handle || !handle.getState()) return false;
    return Number.isFinite(handle.loadingAudit()?.metrics?.firstRoadFrameAt);
  }, { timeout: 300_000 });
  const renderer = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    return extension && gl ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  console.log('[capture]', variant, url, renderer);

  await page.keyboard.press('Space'); // 发车
  await page.waitForTimeout(800);
  await page.evaluate(level => window.__CARRICK_BUS_SIM__.setQuality(level), quality);
  await page.keyboard.press('h'); // hide the HUD so frames compare cleanly

  for (const [index, pose] of POSES.entries()) {
    await page.evaluate(p => {
      const handle = window.__CARRICK_BUS_SIM__;
      handle.setView(p.view);
      handle.setDistance(p.distance);
      if (p.orbit) handle.setOrbit(p.orbit[0], p.orbit[1], p.orbit[2]);
    }, pose);
    await page.waitForTimeout(index === 0 ? 4000 : 2000);
    const name = String(index + 1).padStart(2, '0') + '-' + pose.name + '.png';
    await page.screenshot({ path: resolve(dir, name) });
    console.log('[capture]', variant, name);
  }

  for (const view of ORTHO) {
    saveDataUrl(dir, 'ortho-' + view + '.png', await page.evaluate(v => window.__CARRICK_BUS_SIM__.orthographicSnapshot(v), view));
  }
  saveDataUrl(dir, 'interior.png', await page.evaluate(() => window.__CARRICK_BUS_SIM__.interiorView()));

  const audit = await page.evaluate(() => {
    const handle = window.__CARRICK_BUS_SIM__;
    return { state: handle.getState(), model: handle.modelAudit(), orbit: handle.getOrbit(), loading: handle.loadingAudit() };
  });
  writeFileSync(resolve(dir, 'audit.json'), JSON.stringify({ variant, url, quality, renderer, errors, ...audit }, null, 2));
  console.log('[capture]', variant, 'errors:', errors.length);
  await page.close();
}

await browser.close();
console.log('[capture] done ->', root);
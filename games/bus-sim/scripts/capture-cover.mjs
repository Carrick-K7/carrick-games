// Real-frame cover capture for the library card (DESIGN.md "Cover Capture and Provenance":
// actual game frames, 640x400, no decorative text baked over the frame).
//
//   node games/bus-sim/scripts/capture-cover.mjs
//   node games/bus-sim/scripts/capture-cover.mjs --out some/other.webp --pose street
//
// Needs a dev server on BUS_URL (default http://127.0.0.1:5188/bus). The frame is the game's
// own high-quality render with the HUD hidden and the in-world landmark labels suppressed,
// clipped to the WebGL canvas so no page chrome is in the picture, then downscaled to
// 640x400 and written as WebP. Nothing is drawn over the frame.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(name);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const base = process.env.BUS_URL ?? 'http://127.0.0.1:5188/bus';
const out = resolve(option('--out', 'games/bus-sim/public/cover.webp'));
const quality = option('--quality', 'high');
// The M288 start: a three-quarter view of the bus on 坂雪岗大道 with the tower blocks behind.
const POSES = {
  orbit: { view: 'follow', distance: 1500, orbit: [2.3, 0.05, 0.65] },
  street: { view: 'street', distance: 1500 },
};
const pose = POSES[option('--pose', 'orbit')] ?? POSES.orbit;
const WIDTH = 1280, HEIGHT = 800; // 16:10 canvas at 1280 wide; the page chrome is added below

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: WIDTH, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push('pageerror: ' + error.message));
page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });

await page.goto(base, { waitUntil: 'domcontentloaded' });
// The standalone page only creates the simulation after 发车, so `getState()` stays null
// until Space is pressed and waiting for it here never resolves. Wait for the first road
// frame, press Space, then wait for the simulation to exist.
await page.waitForFunction(() => {
  const handle = window.__CARRICK_BUS_SIM__;
  return Boolean(handle && Number.isFinite(handle.loadingAudit()?.metrics?.firstRoadFrameAt));
}, undefined, { timeout: 300_000 });
await page.keyboard.press('Space'); // 发车
await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__?.getState()), undefined, { timeout: 60_000 });
await page.waitForTimeout(800);
await page.evaluate(level => window.__CARRICK_BUS_SIM__.setQuality(level), quality);
await page.keyboard.press('h'); // HUD 全隐
await page.addStyleTag({ content: '.landmark-layer { display: none !important; }' }); // 地标与路名标签不进货卡图

const canvasRect = () => page.evaluate(() => {
  const rect = document.querySelector('canvas').getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
});

// Grow the viewport until the canvas itself is 16:10, so the picture is the whole frame and
// not a centre crop.
let rect = await canvasRect();
for (let attempt = 0; attempt < 4 && Math.abs(rect.width / rect.height - WIDTH / HEIGHT) > 0.004; attempt++) {
  const chrome = 720 - rect.height;
  await page.setViewportSize({ width: WIDTH, height: Math.round(WIDTH * HEIGHT / WIDTH + chrome) });
  await page.waitForTimeout(600);
  rect = await canvasRect();
}
if (Math.abs(rect.width / rect.height - WIDTH / HEIGHT) > 0.004) throw new Error(`canvas is ${rect.width}x${rect.height}, not 16:10`);

await page.evaluate(p => {
  const handle = window.__CARRICK_BUS_SIM__;
  handle.setView(p.view);
  handle.setDistance(p.distance);
  if (p.orbit) handle.setOrbit(p.orbit[0], p.orbit[1], p.orbit[2]);
}, pose);
await page.waitForTimeout(2500);

const png = await page.screenshot({ clip: rect });
const webp = await page.evaluate(async ({ png, width, height }) => {
  const image = new Image();
  image.src = 'data:image/png;base64,' + png;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL('image/webp', 0.9);
}, { png: png.toString('base64'), width: 640, height: 400 });

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.from(webp.split(',')[1], 'base64'));
console.log('[cover] wrote', out, 'from', `${Math.round(rect.width)}x${Math.round(rect.height)}`, 'errors:', errors.length);
for (const error of errors) console.log('[cover]', error);
await browser.close();

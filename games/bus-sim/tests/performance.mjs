import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.BUS_URL || 'http://127.0.0.1:5188/bus';
const seconds = Number(process.env.BUS_PERF_SECONDS || 300);
if (!Number.isFinite(seconds) || seconds < 1 || seconds > 600) throw new Error('BUS_PERF_SECONDS must be 1–600');
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
try {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), { timeout: 30000 });
  const environment = await page.evaluate(() => {
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2');
    const extension = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      userAgent: navigator.userAgent,
      renderer: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : null,
      viewport: { width: innerWidth, height: innerHeight },
      devicePixelRatio,
    };
  });
  await page.locator('#toggle').click();
  await page.waitForTimeout(5000); // Warm-up is excluded from the measured window.
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.resetPerformance());
  const samples = [];
  for (let elapsed = 0; elapsed < seconds; elapsed++) {
    await page.waitForTimeout(1000);
    samples.push(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().performance));
  }
  const state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  const result = {
    schemaVersion: 1, measuredAt: new Date().toISOString(), durationSeconds: seconds,
    environment, ...state.performance,
    heapStartMB: samples[0]?.heapUsedMB ?? null,
    heapEndMB: samples.at(-1)?.heapUsedMB ?? null,
    loadedChunks: state.loadedChunks.length,
    currentStop: state.currentStop.sequence,
    travelledMeters: state.travelledMeters,
    target60FpsMet: state.performance.averageFps >= 58 && state.performance.onePercentLowFps >= 45,
    note: 'First playable skeleton. Measurements are reported without claiming the second-version 60fps target.',
  };
  mkdirSync(resolve('test-results'), { recursive: true });
  writeFileSync(resolve('test-results/performance.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}

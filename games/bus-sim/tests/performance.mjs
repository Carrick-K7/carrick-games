import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.env.BUS_URL || 'http://127.0.0.1:5188/bus';
const seconds = Number(process.env.BUS_PERF_SECONDS || 300);
const quality = process.env.BUS_QUALITY || 'low';
const viewport = { width: Number(process.env.BUS_PERF_WIDTH || 1920), height: Number(process.env.BUS_PERF_HEIGHT || 1080) };
if (!Number.isFinite(seconds) || seconds < 1 || seconds > 600) throw new Error('BUS_PERF_SECONDS must be 1–600');
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
try {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__CARRICK_BUS_SIM__), undefined, { timeout: 30000 });
  await page.evaluate(level => window.__CARRICK_BUS_SIM__.setQuality(level), quality);
  const environment = await page.evaluate(() => ({ userAgent: navigator.userAgent, renderer: window.__CARRICK_BUS_SIM__.getState().graphics?.renderer ?? null, viewport: { width: innerWidth, height: innerHeight }, devicePixelRatio }));
  await page.locator('[data-bus="toggle"]').click();
  await page.waitForTimeout(5000);
  await page.evaluate(() => window.__CARRICK_BUS_SIM__.resetPerformance());
  const samples = [];
  for (let elapsed = 0; elapsed < seconds; elapsed++) { await page.waitForTimeout(1000); samples.push(await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState().performance)); }
  const state = await page.evaluate(() => window.__CARRICK_BUS_SIM__.getState());
  const result = {
    schemaVersion: 2, measuredAt: new Date().toISOString(), durationSeconds: seconds, quality, viewport,
    environment, ...state.performance,
    heapStartMB: samples[0]?.heapUsedMB ?? null, heapEndMB: samples.at(-1)?.heapUsedMB ?? null,
    loadedChunks: state.loadedChunks.length, currentStop: state.currentStop.sequence, travelledMeters: state.travelledMeters,
    signal: state.signal, doors: state.doors,
    note: 'Server software-rendered floor value; not a GTX/RTX GPU measurement and not a claim against the 60 fps target.',
  };
  mkdirSync(resolve('test-results'), { recursive: true });
  writeFileSync(resolve('test-results/performance.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }

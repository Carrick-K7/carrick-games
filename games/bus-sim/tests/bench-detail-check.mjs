import { chromium } from '@playwright/test';
const PORT = 8093;
const { spawn } = await import('node:child_process');
const server = spawn('node_modules/.bin/vite', ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: process.cwd(), stdio: 'ignore' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (let run = 0; run < 2; run += 1) {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/?bench=1&build=worker#/bus-sim`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#gameCanvas[data-game-running="true"]', { timeout: 120000 });
  await page.waitForFunction(() => { const o = document.querySelector('[data-bus="bench-panel"] pre'); return o?.textContent?.length > 100; }, undefined, { timeout: 90000 });
  const report = JSON.parse(await page.evaluate(() => document.querySelector('[data-bus="bench-panel"] pre').textContent));
  const d = report.mainThread.buildDetail;
  console.log(`run ${run + 1}: extras ${d.extras.p50}ms stops ${d.stops.p50}ms wrap ${d.wrap.p50}ms | prepare p95 ${report.mainThread.frameSegments.prepare.p95} max ${report.mainThread.frameSegments.prepare.max}`);
  await page.close();
}
await browser.close(); server.kill('SIGTERM');

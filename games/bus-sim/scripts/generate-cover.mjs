import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
try {
  await page.setContent('<canvas id="cover" width="640" height="400"></canvas>');
  const data = await page.evaluate(() => {
    const canvas = document.getElementById('cover'), ctx = canvas.getContext('2d');
    ctx.fillStyle = '#b9d5df'; ctx.fillRect(0, 0, 640, 400);
    ctx.fillStyle = '#8fa9a5';
    for (const [x, w, h] of [[0, 68, 130], [72, 62, 180], [450, 58, 150], [512, 92, 190], [140, 58, 110]]) ctx.fillRect(x, 170 - h, w, h);
    ctx.fillStyle = '#7f9f78'; ctx.fillRect(0, 170, 640, 230);
    ctx.fillStyle = '#46545b'; ctx.beginPath(); ctx.moveTo(225, 400); ctx.lineTo(500, 400); ctx.lineTo(395, 170); ctx.lineTo(335, 170); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4; ctx.setLineDash([20, 16]); ctx.beginPath(); ctx.moveTo(374, 390); ctx.lineTo(367, 180); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#0d9488'; ctx.beginPath(); ctx.roundRect(242, 190, 160, 150, 18); ctx.fill();
    ctx.fillStyle = '#173b4b'; ctx.beginPath(); ctx.roundRect(260, 208, 124, 55, 7); ctx.fill();
    ctx.fillStyle = '#f4f7f5'; ctx.fillRect(250, 290, 144, 22);
    ctx.fillStyle = '#17252b'; ctx.fillRect(256, 328, 28, 15); ctx.fillRect(360, 328, 28, 15);
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(264, 278, 7, 0, Math.PI * 2); ctx.arc(380, 278, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '600 24px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('M288', 322, 284);
    ctx.textAlign = 'left'; ctx.fillStyle = '#102a36'; ctx.font = '650 32px sans-serif'; ctx.fillText('Carrick Bus Sim', 28, 48);
    ctx.font = '500 18px sans-serif'; ctx.fillText('深圳 M288 · 31 站去程', 30, 80);
    return canvas.toDataURL('image/webp', 0.9).split(',')[1];
  });
  const output = resolve(import.meta.dirname, '../public/cover.webp');
  writeFileSync(output, Buffer.from(data, 'base64'));
  console.log(output);
} finally { await browser.close(); }

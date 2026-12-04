#!/usr/bin/env node
/**
 * 0.6.0 质感门禁：同一机位、同一档位的图做差分，给出机器判据。
 *
 * - shadowRatio：rich 比对照暗 15% 以上的像素占比。对照优先用 `--control`
 *   （同观感、只关阴影通道的 `?shadows=0`），这样量到的就是阴影本身；
 *   没有对照时退回 flat。
 * - litShadowRatio：分析窗内最亮 10% / 最暗 10% 的平均亮度比（受光 / 背光代理量）。
 * - horizonEdge：跟车机位里天空与地面交界那一行的平均亮度跳变（地平线硬不硬）。
 * - rowBands：分析窗自上而下 5 条横带的亮度标准差（只报，不作门禁）。
 *
 * 分析窗避开 HUD：行 70..540，并挖掉右上角「下一站」卡片。
 *
 * 用法：node games/bus-sim/tests/quality-metrics.mjs <flatDir> <richDir> [--control dir] [--out file.json]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { decodePng, luminance } from './lib/png.mjs';

const args = process.argv.slice(2);
const flag = name => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : null; };
const flatDir = resolve(args[0]), richDir = resolve(args[1]);
const controlDir = flag('--control') ? resolve(flag('--control')) : null;
const outPath = flag('--out') ? resolve(flag('--out')) : resolve(richDir, '..', 'metrics.json');
if (!flatDir || !richDir) throw new Error('usage: quality-metrics.mjs <flatDir> <richDir> [--control dir] [--out file.json]');

const load = dir => JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'));
const flat = load(flatDir), rich = load(richDir), control = controlDir ? load(controlDir) : null;
const Y0 = 70, Y1 = 540;

function inWindow(width, x, y) {
  if (y < Y0 || y >= Y1) return false;
  if (x >= 1000 && y < 200) return false; // next-stop card
  return true;
}
function windowPixels(lum, width) {
  const out = [];
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < width; x++) if (inWindow(width, x, y)) out.push(lum[y * width + x]);
  return Float32Array.from(out);
}
function litShadowRatio(values) {
  const sorted = Float32Array.from(values).sort();
  const mean = list => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
  return mean(sorted.slice(Math.floor(sorted.length * 0.9))) / Math.max(1, mean(sorted.slice(0, Math.floor(sorted.length * 0.1))));
}
function horizonEdge(lum, width, height) {
  // Strongest mean vertical step inside the upper 45% of the window = the sky/ground line.
  let best = 0;
  const top = Y0, bottom = Y0 + Math.floor((Y1 - Y0) * 0.45);
  for (let y = top + 1; y < bottom; y++) {
    let sum = 0, count = 0;
    for (let x = 0; x < width; x++) {
      if (!inWindow(width, x, y) || !inWindow(width, x, y - 1)) continue;
      sum += Math.abs(lum[y * width + x] - lum[(y - 1) * width + x]); count++;
    }
    if (count) best = Math.max(best, sum / count);
  }
  return best;
}
function bandStats(lum, width) {
  const bands = 5, out = [];
  const span = Y1 - Y0;
  for (let band = 0; band < bands; band++) {
    const y0 = Y0 + Math.floor(span * band / bands), y1 = Y0 + Math.floor(span * (band + 1) / bands);
    let sum = 0, sumSq = 0, count = 0;
    for (let y = y0; y < y1; y++) for (let x = 0; x < width; x++) {
      if (!inWindow(width, x, y)) continue;
      const value = lum[y * width + x];
      sum += value; sumSq += value * value; count++;
    }
    const mean = sum / Math.max(1, count);
    out.push(Math.sqrt(Math.max(0, sumSq / Math.max(1, count) - mean * mean)));
  }
  return out;
}

const rows = [];
for (const [index, shot] of flat.shots.entries()) {
  const pair = rich.shots[index];
  if (!pair || pair.file !== shot.file) throw new Error(`camera mismatch at ${index}: ${shot.file} vs ${pair?.file}`);
  const a = decodePng(resolve(flatDir, shot.file)), b = decodePng(resolve(richDir, pair.file));
  const lumA = luminance(a), lumB = luminance(b);
  const reference = control ? luminance(decodePng(resolve(controlDir, control.shots[index].file))) : lumA;
  let darker = 0, count = 0, sumA = 0, sumB = 0;
  for (let y = Y0; y < Y1; y++) for (let x = 0; x < a.width; x++) {
    if (!inWindow(a.width, x, y)) continue;
    const pixel = y * a.width + x;
    count++; sumA += lumA[pixel]; sumB += lumB[pixel];
    if (lumB[pixel] < reference[pixel] * 0.85) darker++;
  }
  rows.push({
    file: shot.file,
    view: shot.view,
    identicalToFlat: shot.sha256 === pair.sha256,
    meanLumFlat: Number((sumA / count).toFixed(2)),
    meanLumRich: Number((sumB / count).toFixed(2)),
    shadowRatio: Number((darker / count).toFixed(4)),
    litShadowFlat: Number(litShadowRatio(windowPixels(lumA, a.width)).toFixed(2)),
    litShadowRich: Number(litShadowRatio(windowPixels(lumB, b.width)).toFixed(2)),
    horizonEdgeFlat: Number(horizonEdge(lumA, a.width, a.height).toFixed(2)),
    horizonEdgeRich: Number(horizonEdge(lumB, b.width, b.height).toFixed(2)),
    bandContrastRich: bandStats(lumB, b.width).map(value => Number(value.toFixed(1))),
    drawCalls: pair.drawCalls,
    shadows: pair.lighting?.shadows?.enabled ?? null,
  });
}

const average = (list, key) => Number((list.reduce((sum, row) => sum + row[key], 0) / Math.max(1, list.length)).toFixed(4));
const follow = rows.filter(row => row.view === 'follow');
const summary = {
  quality: rich.quality,
  shadowReference: control ? 'shadow-off control' : 'flat',
  cameras: rows.length,
  identicalToFlat: rows.filter(row => row.identicalToFlat).length,
  meanShadowRatio: average(rows, 'shadowRatio'),
  maxShadowRatio: Math.max(...rows.map(row => row.shadowRatio)),
  meanLitShadowFlat: average(rows, 'litShadowFlat'),
  meanLitShadowRich: average(rows, 'litShadowRich'),
  meanHorizonEdgeFlat: average(follow, 'horizonEdgeFlat'),
  meanHorizonEdgeRich: average(follow, 'horizonEdgeRich'),
  errors: [...(flat.errors ?? []), ...(rich.errors ?? []), ...(control?.errors ?? [])],
};
const report = { generatedAt: new Date().toISOString(), flatDir, richDir, controlDir, summary, rows };
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out: outPath, summary }, null, 1));

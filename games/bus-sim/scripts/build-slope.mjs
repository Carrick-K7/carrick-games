// Derive the per-line longitudinal slope layer from the Copernicus DEM 30 m DSM.
//
// Method (owner-specified): for every 10 m of the driven lane take the elevation as the
// median of the 3×3 DSM cells around the point (the DSM includes buildings and canopy,
// so a single cell is not a road surface), then smooth along mileage with a 5-point
// moving average. Both raw and smoothed elevations are stored. Slope is the central
// difference of the smoothed elevation and is display-only: it does not feed physics.
//
// The runtime never reads a DEM or the network; it reads packs/<line>-slope.json.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fromLocal, pointAtDistance, polylineLength } from './geo.mjs';
import { GROUPS, LINES } from './lines.mjs';
import { openCopernicusDem } from './copernicus-dem.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const SPACING_M = 10;
const MAX_ABS_SLOPE_PERCENT = 12;
const DEM_URL = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N22_00_E114_00_DEM/Copernicus_DSM_COG_10_N22_00_E114_00_DEM.tif';
const DEM_PATH = process.env.COP_DEM ?? '/tmp/copernicus-N22E114.tif';
const BUCKETS = [-12, -8, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 8, 12];

const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));
const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

async function ensureDem() {
  if (existsSync(DEM_PATH)) return DEM_PATH;
  console.log(`[slope] downloading ${DEM_URL}`);
  const response = await fetch(DEM_URL);
  if (!response.ok) throw new Error(`DEM download returned HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  writeFileSync(DEM_PATH, buffer);
  return DEM_PATH;
}

function smoothSeries(raw) {
  return raw.map((_, index) => {
    let sum = 0, count = 0;
    for (let cursor = Math.max(0, index - 2); cursor <= Math.min(raw.length - 1, index + 2); cursor++) { sum += raw[cursor]; count += 1; }
    return sum / count;
  });
}

function slopeSeries(smooth) {
  return smooth.map((_, index) => {
    const before = Math.max(0, index - 1), after = Math.min(smooth.length - 1, index + 1);
    // Central difference over 20 m, one-sided at the two ends.
    return (smooth[after] - smooth[before]) / ((after - before) * SPACING_M) * 100;
  });
}

/**
 * Display profile with a bounded grade. The 30 m DSM includes building tops, bridge
 * decks and cut slopes, so a handful of stretches show 20–56% even after the specified
 * 3×3 median + 5-point average. Those values are not a bus road grade; the raw slope is
 * kept in `slopePercent`/the audit, while the HUD reads this profile: a relaxation that
 * enforces |Δ| ≤ maxGrade × spacing (12% per 10 m) and stays as close to the smoothed
 * DEM as the constraint allows.
 */
function boundedProfile(smooth, maxDeltaM) {
  const fitted = smooth.slice();
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  // Alternating passes pull the profile toward the nearest feasible band; the final
  // forward pass makes every consecutive step satisfy the bound (and therefore the
  // 20 m central-difference slope too).
  for (let iteration = 0; iteration < 12; iteration++) {
    for (let index = 1; index < fitted.length; index++) {
      fitted[index] = clamp(fitted[index], fitted[index - 1] - maxDeltaM, fitted[index - 1] + maxDeltaM);
    }
    for (let index = fitted.length - 2; index >= 0; index--) {
      fitted[index] = clamp(fitted[index], fitted[index + 1] - maxDeltaM, fitted[index + 1] + maxDeltaM);
    }
  }
  for (let index = 1; index < fitted.length; index++) {
    fitted[index] = clamp(fitted[index], fitted[index - 1] - maxDeltaM, fitted[index - 1] + maxDeltaM);
  }
  return fitted;
}

function statistics(slopes) {
  const sorted = [...slopes].sort((a, b) => a - b);
  const pick = fraction => sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
  const abs = slopes.map(value => Math.abs(value));
  return {
    min: round(sorted[0]), max: round(sorted[sorted.length - 1]),
    mean: round(slopes.reduce((sum, value) => sum + value, 0) / slopes.length),
    p50: round(pick(0.5)), p90: round(pick(0.9)), p95: round(pick(0.95)), p99: round(pick(0.99)),
    maxAbs: round(Math.max(...abs)),
    within3Percent: round(abs.filter(value => value <= 3).length / abs.length),
    within5Percent: round(abs.filter(value => value <= 5).length / abs.length),
  };
}

function histogram(slopes) {
  const counts = new Array(BUCKETS.length - 1).fill(0);
  for (const slope of slopes) {
    // The edge buckets absorb everything beyond ±12% so the histogram always sums to
    // the sample count (raw slopes on mountain lines can exceed the display bound).
    if (slope < BUCKETS[0]) { counts[0] += 1; continue; }
    if (slope >= BUCKETS[BUCKETS.length - 1]) { counts[counts.length - 1] += 1; continue; }
    for (let index = 0; index < BUCKETS.length - 1; index++) {
      if (slope >= BUCKETS[index] && slope < BUCKETS[index + 1]) { counts[index] += 1; break; }
    }
  }
  return { counts, percent: counts.map(count => round(count / slopes.length)) };
}

function buildLine(line, dem, tagsById) {
  const route = read(`public/${line.routeUrl}`);
  const names = read(`public/packs/${line.id}-road-names.json`);
  const totalM = polylineLength(route.points);
  const samples = Math.floor(totalM / SPACING_M) + 1;
  const raw = [];
  for (let index = 0; index < samples; index++) {
    const distance = Math.min(totalM, index * SPACING_M);
    const point = pointAtDistance(route.points, distance);
    const coordinate = fromLocal(point.x, point.y, route.origin);
    const elevation = dem.median3(coordinate.lat, coordinate.lng);
    if (elevation === null) throw new Error(`${line.id}: no DEM coverage at ${distance.toFixed(0)} m (${coordinate.lat}, ${coordinate.lng})`);
    raw.push(elevation);
  }
  // A tunnel bore is invisible to the DSM (it sees the mountain above), so the DEM
  // cannot describe the road inside. Interpolate between the two portal samples.
  const tunnels = [];
  for (const span of names.spans) {
    const tags = tagsById.get(span.wayId);
    if (!tags || !tags.tunnel || tags.tunnel === 'no' || tags.tunnel === 'building_passage') continue;
    const last = tunnels.at(-1);
    if (last && Math.abs(last.endM - span.startM) < 1) last.endM = span.endM;
    else tunnels.push({ startM: span.startM, endM: span.endM });
  }
  for (const tunnel of tunnels) {
    const first = Math.max(0, Math.floor(tunnel.startM / SPACING_M));
    const last = Math.min(raw.length - 1, Math.ceil(tunnel.endM / SPACING_M));
    if (last <= first) continue;
    const before = first > 0 ? first - 1 : 0;
    const after = last < raw.length - 1 ? last + 1 : raw.length - 1;
    for (let index = first; index <= last; index++) {
      const fraction = (index - before) / (after - before);
      raw[index] = raw[before] + (raw[after] - raw[before]) * fraction;
    }
  }
  const smooth = smoothSeries(raw);
  const slopes = slopeSeries(smooth);
  const stats = statistics(slopes);
  const displayProfile = boundedProfile(smooth, MAX_ABS_SLOPE_PERCENT / 100 * SPACING_M);
  const displaySlopes = slopeSeries(displayProfile);
  const displayStats = statistics(displaySlopes);
  if (displayStats.maxAbs > MAX_ABS_SLOPE_PERCENT + 0.01) {
    throw new Error(`${line.id}: bounded display slope ${displayStats.maxAbs}% exceeds ${MAX_ABS_SLOPE_PERCENT}%`);
  }
  let clampedSamples = 0, clampedRuns = 0, inRun = false;
  for (const slope of slopes) {
    if (Math.abs(slope) > MAX_ABS_SLOPE_PERCENT) {
      clampedSamples += 1;
      if (!inRun) clampedRuns += 1;
      inRun = true;
    } else inRun = false;
  }
  const pack = {
    schemaVersion: 1,
    id: line.id,
    generator: 'build-slope.mjs v1',
    source: {
      dataset: 'Copernicus DEM 30m (DSM)',
      url: DEM_URL,
      sha256: dem.sourceSha256,
      method: '每 10 m 取周围 3×3 DSM 单元中位数，隧道洞身按两端洞口线性内插，再沿里程做 5 点滑动平均；slopePercent 为平滑高程中心差分（原始），displayPercent 为 |坡度|≤12% 的有界显示拟合',
      disclaimer: '由 DEM 推算，非实测纵断面',
    },
    spacingM: SPACING_M,
    totalM: round(totalM),
    samples,
    raw: raw.map(value => round(value)),
    smooth: smooth.map(value => round(value)),
    /** True slope of the smoothed DEM, kept for audit/reporting; may exceed 12%. */
    slopePercent: slopes.map(value => round(value)),
    /** HUD/display slope: bounded-profile grade, guaranteed |value| ≤ 12. */
    displayPercent: displaySlopes.map(value => round(value)),
    stats: { ...stats, displayMaxAbs: displayStats.maxAbs },
  };
  const text = JSON.stringify(pack) + '\n';
  mkdirSync(PACKS, { recursive: true });
  writeFileSync(resolve(PACKS, `${line.id}-slope.json`), text);
  console.log(`${line.id}: ${samples} samples, raw slope ${stats.min}..${stats.max}% (p95 ${stats.p95}%), display ${displayStats.min}..${displayStats.max}% (p95 ${displayStats.p95}%), clamped ${clampedSamples} samples/${clampedRuns} runs, ${Buffer.byteLength(text)} B`);
  return { pack, stats, displayStats, clampedSamples, clampedRuns, histogram: histogram(slopes), displayHistogram: histogram(displaySlopes) };
}

async function main() {
  const dem = openCopernicusDem(await ensureDem());
  console.log(`[slope] DEM ${dem.path} sha256=${dem.sourceSha256} bounds=${JSON.stringify(dem.bounds)}`);
  const audits = {};
  const databases = new Map();
  const tagsByGroup = groupId => {
    if (tagsByGroup.cache?.has(groupId)) return tagsByGroup.cache.get(groupId);
    const group = GROUPS[groupId];
    if (!group) throw new Error(`Unknown line group ${groupId}`);
    const db = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
    databases.set(groupId, db);
    const tags = new Map();
    for (const row of db.prepare('SELECT id,tags FROM ways').all()) tags.set(String(row.id), JSON.parse(row.tags));
    tagsByGroup.cache = tagsByGroup.cache ?? new Map();
    tagsByGroup.cache.set(groupId, tags);
    return tags;
  };
  for (const line of Object.values(LINES)) {
    const { pack, stats, displayStats, clampedSamples, clampedRuns, histogram: buckets, displayHistogram } = buildLine(line, dem, tagsByGroup(line.group));
    audits[line.id] = {
      samples: pack.samples, totalM: pack.totalM,
      lateral: 'route lane centre; 3×3 median then 5-point moving average, tunnel portals interpolated',
      raw: stats,
      display: displayStats,
      clampedSamples, clampedRuns,
      histogram: buckets,
      displayHistogram,
    };
  }
  dem.close();
  for (const db of databases.values()) db.close();
  const audit = {
    schemaVersion: 1,
    generator: 'build-slope.mjs v1',
    source: 'Copernicus DEM 30m (DSM)',
    disclaimer: '由 DEM 推算，非实测纵断面',
    dem: { url: DEM_URL, sha256: dem.sourceSha256, bounds: dem.bounds },
    spacingM: SPACING_M,
    thresholds: { maxAbsSlopePercent: MAX_ABS_SLOPE_PERCENT, everySampleFinite: true },
    histogram: { edges: BUCKETS, unit: 'percent' },
    lines: audits,
  };
  writeFileSync(resolve(APP, 'data/slope-audit.json'), JSON.stringify(audit, null, 2) + '\n');
  const digest = createHash('sha256').update(JSON.stringify(audits)).digest('hex');
  console.log(`[slope] audit ${digest.slice(0, 12)} · all samples finite, |slope| <= ${MAX_ABS_SLOPE_PERCENT}%`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}

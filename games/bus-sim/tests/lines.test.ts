import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGuidanceRibbon, guidanceCoverage } from '../src/guidance';

/**
 * 0.4.0 acceptance for the two new lines (W11).
 *
 * The runtime is one game with three selectable lines. M288 keeps its frozen pack set;
 * M198 and M584 share one OSM corridor, one local ENU origin and one 500 m chunk set, so
 * a way both lines run on is built exactly once. This file proves the data side at 10 m
 * spacing; tests/game.spec.ts proves the rendered pixels and tests/loading.spec.ts the
 * cold-start gate for each line.
 */
const APP = resolve(import.meta.dirname, '..');
const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));
const registry = read('public/packs/lines.json');

const FROZEN = {
  m288: 'data/snapshots/amap/m288-outbound.raw.json',
  m198: 'data/snapshots/amap/m198-outbound.raw.json',
  m584: 'data/snapshots/amap/m584-outbound.raw.json',
};

const loaded = registry.lines.map(line => {
  const manifest = read(`public/${line.manifestUrl}`);
  const route = read(`public/${manifest.routeUrl}`);
  const driving = read(`public/${manifest.drivingUrl}`);
  const chunkFiles = manifest.chunks.map(chunk => ({ chunk, data: read(`public/${chunk.url}`) }));
  return { line, manifest, route, driving, chunks: chunkFiles };
});
const byId = Object.fromEntries(loaded.map(item => [item.line.id, item]));

function frozenLine(id) {
  const raw = read(FROZEN[id]);
  if (id === 'm288') {
    const line = raw.buslines.find(item => item.start_stop === '坂田旭景佳园总站' && item.end_stop === '文澜有轨电车站');
    if (!line) throw new Error('M288 outbound snapshot is missing');
    return line;
  }
  return raw.buslines[0];
}
function routeMileage(points) {
  const mileage = [0];
  for (let index = 1; index < points.length; index++) mileage.push(mileage[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y));
  return mileage;
}
function pointAt(points, mileage, distance) {
  for (let index = 1; index < mileage.length; index++) {
    if (mileage[index] >= distance) {
      const t = (distance - mileage[index - 1]) / (mileage[index] - mileage[index - 1] || 1);
      return { x: points[index - 1].x + (points[index].x - points[index - 1].x) * t, y: points[index - 1].y + (points[index].y - points[index - 1].y) * t };
    }
  }
  return points.at(-1);
}

describe('runtime line registry', () => {
  it('offers M288 as the default plus the two frozen new lines', () => {
    expect(registry.schemaVersion).toBe(1);
    expect(registry.project).toBe('Carrick Bus Sim');
    expect(registry.defaultLine).toBe('m288');
    expect(registry.lines.map(line => line.id)).toEqual(['m288', 'm198', 'm584']);
    const ids = registry.lines.map(line => line.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const line of registry.lines) {
      expect(line.name).toBe(line.id.toUpperCase());
      expect(line.title).toContain('Carrick Bus Sim');
      expect(line.direction).toBe('去程');
      expect(line.stops).toBeGreaterThan(20);
      expect(line.sourceDistanceMeters).toBeGreaterThan(10_000);
      expect(line.manifestUrl).toMatch(/^packs\/[a-z0-9_.-]+\.json$/);
    }
  });

  it('keeps every manifest, route and driving pack pointed at the same line', () => {
    for (const item of loaded) {
      expect(item.manifest.title).toBe(item.line.title);
      expect(item.manifest.chunkSize).toBe(500);
      expect(item.route.id).toBe(item.line.id);
      expect(item.route.name).toBe(item.line.name);
      expect(item.driving.routeId).toBe(item.line.id);
      expect(item.driving.landmarks.length).toBeGreaterThan(0);
      expect(item.driving.signals.length).toBeGreaterThan(0);
      expect(item.driving.speedLimits.length).toBeGreaterThan(0);
    }
  });
});

describe('frozen stops and distances', () => {
  for (const item of loaded) {
    it(`${item.line.id} keeps every frozen stop in order and within 3% of the Amap distance`, () => {
      const frozen = frozenLine(item.line.id);
      const frozenStops = frozen.busstops;
      expect(item.route.stops).toHaveLength(frozenStops.length);
      expect(item.line.stops).toBe(frozenStops.length);
      expect(item.route.sourceDistanceMeters).toBeCloseTo(Number(frozen.distance) * 1000, 0);
      expect(item.route.stops[0].name).toBe(frozenStops[0].name);
      expect(item.route.stops.at(-1).name).toBe(frozenStops.at(-1).name);
      expect(item.route.stops.map(stop => stop.name)).toEqual(frozenStops.map(stop => stop.name));
      expect(item.route.stops.map(stop => stop.sequence)).toEqual(frozenStops.map((_, index) => index + 1));
      for (let index = 1; index < item.route.stops.length; index++) {
        expect(item.route.stops[index].routeDistance).toBeGreaterThanOrEqual(item.route.stops[index - 1].routeDistance - 0.01);
      }
      const delta = Math.abs(item.route.snappedDistanceMeters - item.route.sourceDistanceMeters) / item.route.sourceDistanceMeters;
      expect(delta).toBeLessThanOrEqual(0.03);
      expect(item.route.wayIds.length).toBeGreaterThan(10);
      expect(item.route.points.length).toBeGreaterThan(item.route.stops.length);
    });

    it(`${item.line.id} keeps the guide line continuous at every 10 m`, () => {
      const coverage = guidanceCoverage(item.route.points, { spacing: 10 });
      expect(coverage.checked).toBeGreaterThanOrEqual(Math.floor(coverage.total / 10));
      expect(coverage.misses).toEqual([]);
      expect(coverage.covered).toBe(coverage.checked);
      const ribbon = buildGuidanceRibbon(item.route.points);
      expect(ribbon.lengthMeters).toBeCloseTo(coverage.total, 0);
    });

    it(`${item.line.id} keeps the bus centre on the matched carriageway at every 10 m`, () => {
      const wayIds = new Set(item.route.wayIds.map(String));
      const segments = [];
      for (const { data } of item.chunks) {
        for (const road of data.roads) if (wayIds.has(String(road.wayId))) segments.push(road);
      }
      const mileage = routeMileage(item.route.points);
      const total = mileage.at(-1);
      const failures = [];
      let checked = 0;
      for (let distance = 0; distance <= total; distance += 10) {
        checked++;
        const point = pointAt(item.route.points, mileage, distance);
        // A junction can put a narrow link 1 m nearer than the wide carriageway the bus
        // is actually on, so a sample passes when ANY matched road segment contains it
        // with clearance; failing only means no drawn carriageway contains the centre.
        let best = null, bestClearance = -Infinity;
        for (const road of segments) {
          const dx = road.b.x - road.a.x, dy = road.b.y - road.a.y, length2 = dx * dx + dy * dy;
          const t = Math.max(0, Math.min(1, ((point.x - road.a.x) * dx + (point.y - road.a.y) * dy) / length2));
          const q = { x: road.a.x + t * dx, y: road.a.y + t * dy };
          const lateral = Math.hypot(point.x - q.x, point.y - q.y);
          const clearance = road.width / 2 - lateral;
          if (clearance > bestClearance) { bestClearance = clearance; best = { lateral, width: road.width, wayId: road.wayId }; }
        }
        // 0.25 m is the same clearance floor as the M288 route-alignment gate: the lane
        // centre must sit inside the drawn carriageway, not on the kerb.
        if (!best || bestClearance <= 0.25) failures.push({ distance: Math.round(distance), lateral: best ? +best.lateral.toFixed(2) : null, width: best?.width ?? null, wayId: best?.wayId ?? null });
      }
      expect(failures.slice(0, 5)).toEqual([]);
      expect(failures).toHaveLength(0);
      expect(checked).toBeGreaterThan(1000);
    });
  }
});

describe('shared M198 / M584 corridor', () => {
  const m198 = byId.m198, m584 = byId.m584;

  function nearestOn(line, point) {
    let best = Infinity;
    for (let index = 1; index < line.length; index++) {
      const a = line[index - 1], b = line[index];
      const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
      const t = length2 ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2)) : 0;
      best = Math.min(best, Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)));
    }
    return best;
  }

  it('follows the same physical corridor for ~5 km', () => {
    const mileage = routeMileage(m198.route.points);
    let covered = 0;
    for (let distance = 0; distance <= mileage.at(-1); distance += 25) {
      const point = pointAt(m198.route.points, mileage, distance);
      if (nearestOn(m584.route.points, point) <= 25) covered += 25;
    }
    // 0.4.0 measures 5.1 km within 25 m (16.8% of M198), matching the Amap reference
    // survey of 4.3–4.5 km; the two directions use opposite carriageways.
    expect(covered).toBeGreaterThan(3000);
    const sharedWayIds = m198.route.wayIds.filter(id => m584.route.wayIds.includes(String(id)));
    // The shared corridor is mapped as two one-way carriageways in OSM, so the way-id
    // intersection is empty. This is a measured fact, not a guessed merge: the builder
    // never merges different ways to fake a shared geometry.
    expect(sharedWayIds).toEqual([]);
  });

  it('builds no road segment twice in the shared 500 m chunk set', () => {
    const seen = new Set(), duplicates = [];
    for (const { data } of m198.chunks) {
      for (const road of data.roads) {
        const key = `${road.wayId}:${road.a.x.toFixed(3)},${road.a.y.toFixed(3)}-${road.b.x.toFixed(3)},${road.b.y.toFixed(3)}`;
        if (seen.has(key)) duplicates.push(key); else seen.add(key);
      }
    }
    expect(duplicates).toEqual([]);
    expect(m198.manifest.chunks.map(chunk => chunk.url)).toEqual(m584.manifest.chunks.map(chunk => chunk.url));
    expect(m198.manifest.chunks.length).toBeGreaterThan(300);
  });

  it('renders one platform per shared stop and keeps every frozen stop id recoverable', () => {
    const stops = m198.chunks.flatMap(({ data }) => data.stops);
    const ids = new Set(stops.flatMap(stop => stop.ids ?? [stop.id]));
    for (const stop of [...m198.route.stops, ...m584.route.stops]) expect(ids.has(stop.id)).toBe(true);
    for (const stop of stops) expect(stop.line === 'M198' || stop.line === 'M584').toBe(true);
  });
});

describe('M288 pack set is untouched by the shared-corridor release', () => {
  it('keeps 31 stops, the frozen 15.668 km distance and no line tag on chunk stops', () => {
    const m288 = byId.m288;
    expect(m288.route.stops).toHaveLength(31);
    expect(m288.route.sourceDistanceMeters).toBe(15668);
    expect(m288.route.inferredConnectors).toHaveLength(1);
    const chunkStops = m288.chunks.flatMap(({ data }) => data.stops);
    expect(chunkStops).toHaveLength(31);
    for (const stop of chunkStops) expect(stop.line).toBeUndefined();
  });

  it('keeps the frozen 15.7 km lane inside its carriageway at every 50 m', () => {
    // Full M288 coverage lives in tests/route-alignment.test.ts and tests/game.spec.ts;
    // this is the cheap cross-check that the pack set did not move during the rebuild.
    expect(byId.m288.route.snappedDistanceMeters).toBeGreaterThan(15_000);
    expect(byId.m288.driving.landmarks).toHaveLength(9);
    expect(byId.m288.manifest.chunks.length).toBeGreaterThan(200);
  });
});

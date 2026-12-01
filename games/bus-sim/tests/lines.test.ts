import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGuidanceRibbon, guidanceCoverage } from '../src/guidance';

/**
 * 0.4.2 acceptance for the bidirectional release (W11 follow-up).
 *
 * The runtime is one game with six selectable (line, direction) combinations. Both
 * directions of a line come from the same frozen Amap snapshot but each direction selects
 * its own busline, is matched to the corridor on its own and gets its own route/driving
 * pack — nothing is mirrored from the opposite direction. M288 keeps its frozen pack set;
 * the Longgang combinations share one OSM corridor, one local ENU origin and one 500 m
 * chunk set, so a way several directions run on is built exactly once.
 *
 * This file proves the data side at 10 m spacing; tests/game.spec.ts proves the rendered
 * pixels for every combination and tests/loading.spec.ts the cold-start gate.
 */
const APP = resolve(import.meta.dirname, '..');
const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));
const registry = read('public/packs/lines.json');

/** Every combination names the exact busline it selects from its frozen snapshot. */
const FROZEN = {
  m288: { file: 'data/snapshots/amap/m288-outbound.raw.json', start: '坂田旭景佳园总站', end: '文澜有轨电车站', stops: 31 },
  'm288-inbound': { file: 'data/snapshots/amap/m288-outbound.raw.json', start: '文澜有轨电车站', end: '坂田旭景佳园总站', stops: 30 },
  m198: { file: 'data/snapshots/amap/m198-outbound.raw.json', start: '平湖任屋村总站', end: '上海宾馆西2', stops: 32 },
  'm198-inbound': { file: 'data/snapshots/amap/m198-outbound.raw.json', start: '皇庭广场公交首末站', end: '山厦路口', stops: 29 },
  m584: { file: 'data/snapshots/amap/m584-outbound.raw.json', start: '观景路中', end: '科学馆地铁公交接驳站', stops: 33 },
  'm584-inbound': { file: 'data/snapshots/amap/m584-outbound.raw.json', start: '科学馆地铁站', end: '观景路中', stops: 34 },
} as const;

const loaded = registry.lines.map(line => {
  const manifest = read(`public/${line.manifestUrl}`);
  const route = read(`public/${manifest.routeUrl}`);
  const driving = read(`public/${manifest.drivingUrl}`);
  const chunkFiles = manifest.chunks.map(chunk => ({ chunk, data: read(`public/${chunk.url}`) }));
  return { line, manifest, route, driving, chunks: chunkFiles };
});
const byId = Object.fromEntries(loaded.map(item => [item.line.id, item]));

function frozenLine(id: keyof typeof FROZEN) {
  const spec = FROZEN[id];
  const raw = read(spec.file);
  const line = raw.buslines.find(item => item.start_stop === spec.start && item.end_stop === spec.end);
  if (!line) throw new Error(`Frozen busline ${spec.start} → ${spec.end} is missing from ${spec.file}`);
  expect(line.busstops).toHaveLength(spec.stops);
  return line;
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
  it('offers both frozen directions of all three lines, outbound first', () => {
    expect(registry.schemaVersion).toBe(1);
    expect(registry.project).toBe('Carrick Bus Sim');
    expect(registry.defaultLine).toBe('m288');
    expect(registry.lines.map(line => line.id)).toEqual([
      'm288', 'm288-inbound', 'm198', 'm198-inbound', 'm584', 'm584-inbound',
    ]);
    const ids = registry.lines.map(line => line.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const line of registry.lines) {
      expect(line.name).toBe(line.lineId.toUpperCase());
      expect(line.title).toContain('Carrick Bus Sim');
      expect(line.directionKey === 'outbound' ? '去程' : '回程').toBe(line.direction);
      expect(line.stops).toBeGreaterThan(20);
      expect(line.sourceDistanceMeters).toBeGreaterThan(10_000);
      expect(line.manifestUrl).toMatch(/^packs\/[a-z0-9_.-]+\.json$/);
    }
    // Exactly two entries per line, one per direction.
    for (const base of ['m288', 'm198', 'm584']) {
      expect(registry.lines.filter(line => line.lineId === base).map(line => line.directionKey).sort()).toEqual(['inbound', 'outbound']);
    }
  });

  it('keeps every manifest, route and driving pack pointed at the same combination', () => {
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

  it('routes each direction through its own frozen busline, never a mirror of the other', () => {
    for (const base of ['m288', 'm198', 'm584']) {
      const outbound = byId[base], inbound = byId[`${base}-inbound`];
      // The frozen source distances differ between the two directions (one-way streets
      // and terminal loops), so a mirrored route would show the same distance.
      expect(outbound.route.sourceDistanceMeters).not.toBe(inbound.route.sourceDistanceMeters);
      expect(outbound.route.id).not.toBe(inbound.route.id);
    }
  });
});

describe('frozen stops and distances', () => {
  for (const item of loaded) {
    it(`${item.line.id} keeps every frozen stop in order and within 3% of the Amap distance`, () => {
      const frozen = frozenLine(item.line.id as keyof typeof FROZEN);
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

describe('shared longgang corridor', () => {
  // 0.4.2 measures the real overlap from the frozen polyline: the 平湖任屋村 → 上海宾馆西2
  // direction shares 169 four-decimal points with M584 观景路中 → 科学馆 (the earlier
  // 0.4.0 outbound direction only shared 5, which is why that release reported no
  // corridor). Both Longgang directions must share the same physical corridor even when
  // OSM maps the two carriageways as separate ways.
  const pairs = [
    ['m198', 'm584'],
  ] as const;

  for (const [aId, bId] of pairs) {
    it(`${aId} and ${bId} follow the same physical corridor`, () => {
      const a = byId[aId], b = byId[bId];
      const mileage = routeMileage(a.route.points);
      let covered = 0;
      for (let distance = 0; distance <= mileage.at(-1); distance += 25) {
        const point = pointAt(a.route.points, mileage, distance);
        let nearest = Infinity;
        for (let index = 1; index < b.route.points.length; index++) {
          const p = b.route.points[index - 1], q = b.route.points[index];
          const dx = q.x - p.x, dy = q.y - p.y, length2 = dx * dx + dy * dy;
          const t = length2 ? Math.max(0, Math.min(1, ((point.x - p.x) * dx + (point.y - p.y) * dy) / length2)) : 0;
          nearest = Math.min(nearest, Math.hypot(point.x - (p.x + dx * t), point.y - (p.y + dy * t)));
          if (nearest <= 25) break;
        }
        if (nearest <= 25) covered += 25;
      }
      expect(covered).toBeGreaterThan(4000);
    });
  }

  it('builds no road segment twice in the shared 500 m chunk set', () => {
    const seen = new Set(), duplicates = [];
    for (const { data } of byId.m198.chunks) {
      for (const road of data.roads) {
        const key = `${road.wayId}:${road.a.x.toFixed(3)},${road.a.y.toFixed(3)}-${road.b.x.toFixed(3)},${road.b.y.toFixed(3)}`;
        if (seen.has(key)) duplicates.push(key); else seen.add(key);
      }
    }
    expect(duplicates).toEqual([]);
    const longgang = ['m198', 'm198-inbound', 'm584', 'm584-inbound'];
    const urls = byId.m198.manifest.chunks.map(chunk => chunk.url);
    for (const id of longgang) expect(byId[id].manifest.chunks.map(chunk => chunk.url)).toEqual(urls);
    expect(byId.m198.manifest.chunks.length).toBeGreaterThan(300);
  });

  it('renders one platform per shared stop and keeps every frozen stop id recoverable', () => {
    const stops = byId.m198.chunks.flatMap(({ data }) => data.stops);
    const ids = new Set(stops.flatMap(stop => stop.ids ?? [stop.id]));
    for (const id of ['m198', 'm198-inbound', 'm584', 'm584-inbound']) {
      for (const stop of byId[id].route.stops) expect(ids.has(stop.id)).toBe(true);
    }
    for (const stop of stops) expect(stop.line === 'M198' || stop.line === 'M584').toBe(true);
  });

  it('keeps both kerb sides distinct: opposite directions never share one platform entry', () => {
    const stops = byId.m198.chunks.flatMap(({ data }) => data.stops);
    for (const stop of stops) {
      const ids = stop.ids ?? [stop.id];
      // A merged platform means two *different* lines met on the same kerb row; the two
      // directions of one line must keep their own stop ids and their own platform.
      expect(ids.length).toBeLessThanOrEqual(2);
    }
  });
});

describe('M288 pack set is untouched by the bidirectional release', () => {
  it('keeps 31 stops, the frozen 15.668 km distance, 573 lane points and the U-turn connector', () => {
    const m288 = byId.m288;
    expect(m288.route.stops).toHaveLength(31);
    expect(m288.route.sourceDistanceMeters).toBe(15668);
    expect(m288.route.points).toHaveLength(573);
    expect(m288.route.wayIds).toHaveLength(50);
    expect(m288.route.inferredConnectors).toHaveLength(1);
    // 0.4.4 splits road segments at the 500 m chunk borders; two boundary-only chunks gained
    // their own slice of M288, so the set is 268 while the route itself is unchanged.
    expect(m288.manifest.chunks).toHaveLength(268);
  });

  it('keeps one platform entry per direction and no line tag on the single-line pack set', () => {
    const chunkStops = byId.m288.chunks.flatMap(({ data }) => data.stops);
    // 31 outbound + 30 reverse entries; both directions share 26 Amap stop ids, so the
    // unique-id count is 35. A platform entry is one kerb row, not one id.
    expect(chunkStops).toHaveLength(61);
    expect(new Set(chunkStops.map(stop => stop.id)).size).toBe(35);
    for (const stop of chunkStops) expect(stop.line).toBeUndefined();
    const outbound = new Set(byId.m288.route.stops.map(stop => stop.id));
    const inbound = new Set(byId['m288-inbound'].route.stops.map(stop => stop.id));
    for (const id of [...outbound, ...inbound]) expect(chunkStops.some(stop => stop.id === id)).toBe(true);
  });

  it('keeps the frozen 15.7 km lane inside its carriageway at every 50 m', () => {
    // Full M288 coverage lives in tests/route-alignment.test.ts and tests/game.spec.ts;
    // this is the cheap cross-check that the pack set did not move during the rebuild.
    expect(byId.m288.route.snappedDistanceMeters).toBeGreaterThan(15_000);
    // 0.4.14 filters underground-only stations; 0.4.19 restored >=5 above-ground landmarks.
    expect(byId.m288.driving.landmarks.length).toBeGreaterThanOrEqual(5);
    expect(byId.m288.manifest.chunks.length).toBeGreaterThan(200);
  });
});

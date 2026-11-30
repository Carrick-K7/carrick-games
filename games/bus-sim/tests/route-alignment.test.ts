import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 0.3.1 acceptance, assertion ①: at every 50 m the bus centre must sit inside the
 * matched carriageway, not on the kerb/sidewalk. The second assertion (the road mesh
 * exists and the depth-tested render shows road, not ground) lives in
 * tests/game.spec.ts as `roadCoverageAudit`; this file covers the lateral half so a
 * future routing change cannot push the lane centre off the drawn carriageway.
 *
 * 0.4.0 runs the same gate for every selectable line (M288, M198, M584).
 */
const APP = resolve(import.meta.dirname, '..');
const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));
const registry = read('public/packs/lines.json');

function pointAt(points, distance) {
  let travelled = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (travelled + length >= distance) {
      const t = (distance - travelled) / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    travelled += length;
  }
  const a = points.at(-2), b = points.at(-1);
  return { x: b.x, y: b.y };
}

describe.each(registry.lines.map(line => [line.id, line]))('%s route-to-road geometry, every 50 m', (lineId, line) => {
  const manifest = read(`public/${line.manifestUrl}`);
  const route = read(`public/${manifest.routeUrl}`);
  const roads = manifest.chunks.flatMap(chunk => read(`public/${chunk.url}`).roads);
  const routeWays = new Set(route.wayIds.map(String));

  /**
   * The best-clearance matched carriageway, not the merely nearest one: a flyover ramp
   * or a 3.5 m link can pass 2 m from a 14 m-wide avenue the bus is actually on, and a
   * nearest-only rule then reports the lane as off-road even though it sits 5 m inside
   * the drawn avenue. The acceptance question is "is the centre on a drawn carriageway
   * of the matched way set", so the candidate with the largest clearance decides.
   */
  function nearestMatchedRoad(point) {
    let best = null;
    for (const road of roads) {
      if (!routeWays.has(String(road.wayId))) continue;
      const dx = road.b.x - road.a.x, dy = road.b.y - road.a.y;
      const length2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((point.x - road.a.x) * dx + (point.y - road.a.y) * dy) / length2));
      const q = { x: road.a.x + t * dx, y: road.a.y + t * dy };
      const distance = Math.hypot(point.x - q.x, point.y - q.y);
      const cross = (point.x - road.a.x) * dy - (point.y - road.a.y) * dx;
      const clearance = road.width / 2 - Math.abs(distance);
      if (!best || clearance > best.clearance) best = { road, distance, cross, clearance };
    }
    return best;
  }

  const samples = [];
  for (let distance = 0; distance <= route.snappedDistanceMeters; distance += 50) samples.push({ distance, point: pointAt(route.points, distance) });

  it('keeps the bus centre inside the matched carriageway at every 50 m sample', () => {
    const failures = [];
    for (const { distance, point } of samples) {
      const hit = nearestMatchedRoad(point);
      if (!hit) { failures.push({ distance, reason: 'no matched road' }); continue; }
      const lateral = Math.sign(hit.cross) * hit.distance;
      const clearance = hit.road.width / 2 - Math.abs(lateral);
      // 0.25 m is the acceptance floor: the centre is inside the drawn edge, not merely
      // within the OSM polygon's rounding noise. 0.3.1 measured 0/316 failures on M288.
      if (clearance <= 0.25) failures.push({ distance: Math.round(distance), lateral: +lateral.toFixed(2), width: hit.road.width, clearance: +clearance.toFixed(2), wayId: hit.road.wayId });
    }
    expect(failures).toEqual([]);
  });

  it('finds a matched carriageway for every 50 m sample', () => {
    const failures = [];
    for (const { distance, point } of samples) {
      const hit = nearestMatchedRoad(point);
      if (!hit || hit.distance > hit.road.width / 2 + 0.01) failures.push({ distance: Math.round(distance), distanceToRoadM: hit ? +hit.distance.toFixed(2) : null, wayId: hit?.road.wayId ?? null });
    }
    expect(failures).toEqual([]);
  });
});

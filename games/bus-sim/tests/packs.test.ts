import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chunkKey } from '../scripts/geo.mjs';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

describe('frozen M288 runtime packs', () => {
  it('preserves 31 ordered stops and the real 15.668km source distance', () => {
    const route = read('public/packs/m288-route.json');
    expect(route.id).toBe('m288'); expect(route.stops).toHaveLength(31);
    expect(route.sourceDistanceMeters).toBe(15668);
    expect(route.snappedDistanceMeters / 1000).toBeGreaterThan(0);
    expect(Math.abs(route.snappedDistanceMeters - route.sourceDistanceMeters) / route.sourceDistanceMeters).toBeLessThanOrEqual(0.01);
    expect(route.stops.map((stop: { sequence: number }) => stop.sequence)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    for (let i = 1; i < route.stops.length; i++) expect(route.stops[i].routeDistance).toBeGreaterThanOrEqual(route.stops[i - 1].routeDistance);
    expect(route.points.length).toBeGreaterThan(100);
    expect(route.wayIds.length).toBeGreaterThan(5);
  });

  it('keeps the Amap baseline, a right-hand lane path and the documented U-turn connector', () => {
    const route = read('public/packs/m288-route.json');
    expect(route.amapReference.length).toBeGreaterThan(300);
    expect(route.centerPoints.length).toBeGreaterThan(300);
    expect(route.inferredConnectors).toHaveLength(1);
    const connector = route.inferredConnectors[0];
    expect(connector.source).toBe('amap-inferred');
    expect(connector.lengthM).toBeGreaterThan(8); expect(connector.lengthM).toBeLessThan(20);
    // The connector must sit on the Amap U-turn, not at an arbitrary guessed point.
    const nearest = (p: { x: number; y: number }) => Math.min(...route.amapReference.map((q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y)));
    expect(Math.min(nearest(connector.from), nearest(connector.to))).toBeLessThan(3);
    // Lane path is offset from the OSM centreline but stays close to the Amap line.
    const nearestOn = (p: { x: number; y: number }, line: { x: number; y: number }[]) => {
      let best = Infinity;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
      }
      return best;
    };
    let max = 0, mean = 0, centreOffset = 0;
    for (let i = 0; i < route.amapReference.length; i++) {
      const distance = nearestOn(route.amapReference[i], route.points);
      max = Math.max(max, distance); mean += distance;
    }
    for (let i = 0; i < route.points.length; i++) centreOffset = Math.max(centreOffset, nearestOn(route.points[i], route.centerPoints));
    mean /= route.amapReference.length;
    expect(centreOffset).toBeGreaterThan(1);
    expect(mean).toBeLessThan(4.5); expect(max).toBeLessThan(20);
  });

  it('places every stop on an Amap coordinate with a lane anchor and a real lane width', () => {
    const route = read('public/packs/m288-route.json');
    const nearestOn = (p: { x: number; y: number }, line: { x: number; y: number }[]) => {
      let best = Infinity;
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
      }
      return best;
    };
    const distances = route.stops.map((stop: any) => {
      expect(typeof stop.anchorX).toBe('number'); expect(typeof stop.anchorY).toBe('number');
      expect(stop.laneWidth).toBeGreaterThanOrEqual(3); expect(stop.laneWidth).toBeLessThanOrEqual(3.75);
      const anchorDistance = nearestOn({ x: stop.anchorX, y: stop.anchorY }, route.points);
      expect(anchorDistance).toBeLessThan(0.5);
      return nearestOn(stop, route.points);
    });
    expect(Math.max(...distances)).toBeLessThan(20);
    expect(distances.reduce((sum: number, value: number) => sum + value, 0) / distances.length).toBeLessThan(4.5);
  });

  it('loads both directions of every stop from local 500m chunk files', () => {
    const manifest = read('public/packs/manifest.json');
    expect(manifest.project).toBe('Carrick Bus Sim');
    expect(manifest.title).toBe('Carrick Bus Sim · 深圳 M288');
    expect(manifest.chunkSize).toBe(500);
    const driving = read('public/packs/driving.json');
    expect(driving.routeId).toBe('m288');
    // 0.4.14 filtered five underground-only station ids; 0.4.19 keeps >=5 above-ground.
    expect(driving.landmarks.length).toBeGreaterThanOrEqual(5);
    expect(manifest.drivingSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.chunks.length).toBeGreaterThan(10);
    const stops = new Set<string>();
    const stopCounts = new Map<string, number>();
    let platformEntries = 0;
    for (const chunk of manifest.chunks) {
      expect(chunk.url).toMatch(/^packs\/[a-z0-9_.-]+\.json$/);
      const data = read(`public/${chunk.url}`);
      for (const road of data.roads) {
        expect(typeof road.oneway).toBe('boolean'); expect(road.lanes).toBeGreaterThanOrEqual(1);
        expect(road.laneWidth).toBeGreaterThanOrEqual(3); expect(road.width).toBeGreaterThan(0);
        expect(['osm-width', 'osm-lanes', 'inferred']).toContain(road.source);
      }
      platformEntries += data.stops.length;
      for (const stop of data.stops) {
        expect(chunkKey(stop)).toBe(chunk.key);
        expect(typeof stop.anchorX).toBe('number'); expect(typeof stop.anchorY).toBe('number');
        stops.add(stop.id);
        const count = (stopCounts.get(stop.id) ?? 0) + 1;
        stopCounts.set(stop.id, count);
        // One platform per kerb row: outbound + reverse is at most two, never three.
        expect(count).toBeLessThanOrEqual(2);
      }
    }
    const routeStops = read('public/packs/m288-route.json').stops as Array<{ id: string }>;
    for (const stop of routeStops) expect(stops.has(stop.id)).toBe(true);
    expect(platformEntries).toBe(61);
    expect(stops.size).toBe(35);
  });

  it('pins the China PBF and both source hashes in the version manifest', () => {
    const version = read('data/manifest.json');
    expect(version.sources.geofabrik.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(version.sources.amap.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(version.route.stops).toBe(31);
    expect(version.coordinateSystems.runtime).toBe('local ENU metres');
  });
});

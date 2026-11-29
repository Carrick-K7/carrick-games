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
    expect(Math.abs(route.snappedDistanceMeters - route.sourceDistanceMeters) / route.sourceDistanceMeters).toBeLessThanOrEqual(0.03);
    expect(route.stops.map((stop: { sequence: number }) => stop.sequence)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    for (let i = 1; i < route.stops.length; i++) expect(route.stops[i].routeDistance).toBeGreaterThanOrEqual(route.stops[i - 1].routeDistance);
    expect(route.points.length).toBeGreaterThan(100);
    expect(route.wayIds.length).toBeGreaterThan(5);
  });

  it('uses an offset lane path rather than copying the road centreline', () => {
    const route = read('public/packs/m288-route.json');
    expect(route.centerPoints.length).toBeGreaterThan(100);
    const count = Math.min(route.points.length, route.centerPoints.length);
    let offset = 0;
    for (let i = 0; i < count; i++) offset = Math.max(offset, Math.hypot(route.points[i].x - route.centerPoints[i].x, route.points[i].y - route.centerPoints[i].y));
    expect(offset).toBeGreaterThan(1);
  });

  it('loads every stop once from local 500m chunk files', () => {
    const manifest = read('public/packs/manifest.json');
    expect(manifest.project).toBe('Carrick Bus Sim');
    expect(manifest.title).toBe('Carrick Bus Sim · 深圳 M288');
    expect(manifest.chunkSize).toBe(500);
    const driving = read('public/packs/driving.json');
    expect(driving.routeId).toBe('m288');
    expect(driving.landmarks.length).toBe(9);
    expect(manifest.drivingSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(manifest.chunks.length).toBeGreaterThan(10);
    const stops = new Set<string>();
    for (const chunk of manifest.chunks) {
      expect(chunk.url).toMatch(/^packs\/[a-z0-9_.-]+\.json$/);
      const data = read(`public/${chunk.url}`);
      for (const stop of data.stops) {
        expect(chunkKey(stop)).toBe(chunk.key);
        expect(stops.has(stop.id)).toBe(false); stops.add(stop.id);
      }
    }
    expect(stops.size).toBe(31);
  });

  it('pins the China PBF and both source hashes in the version manifest', () => {
    const version = read('data/manifest.json');
    expect(version.sources.geofabrik.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(version.sources.amap.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(version.route.stops).toBe(31);
    expect(version.coordinateSystems.runtime).toBe('local ENU metres');
  });
});

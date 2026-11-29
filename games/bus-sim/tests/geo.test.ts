import { describe, expect, it } from 'vitest';
import { gcjToWgs, haversine, localReference, offsetPolyline, parseAmapLine, toLocal, wgsToGcj } from '../scripts/geo.mjs';
import { normalizeOsmNode } from '../scripts/prepare-data.mjs';

describe('M288 coordinate and source data', () => {
  it('round-trips Shenzhen GCJ-02 coordinates to WGS84 within a centimetre', () => {
    const original = { lng: 114.071117, lat: 22.619705 };
    const restored = gcjToWgs(wgsToGcj(original));
    expect(haversine(original, restored)).toBeLessThan(0.01);
  });

  it('uses a local metre coordinate system without an artistic scale', () => {
    const origin = { lng: 114.06, lat: 22.63 };
    expect(toLocal(origin, origin)).toEqual({ x: 0, y: 0 });
    const east = toLocal({ lng: origin.lng + 0.001, lat: origin.lat }, origin);
    expect(east.x).toBeGreaterThan(100); expect(Math.abs(east.y)).toBeLessThan(0.01);
    expect(haversine(origin, { lng: origin.lng + 0.001, lat: origin.lat })).toBeCloseTo(east.x, 0);
  });

  it('normalises the PBF parser lon field without dropping Shenzhen nodes', () => {
    const node = normalizeOsmNode({ id: 42, lon: 114.066, lat: 22.626, tags: { highway: 'bus_stop' } }, { lng: 114.06, lat: 22.63 });
    expect(node.lng).toBe(114.066); expect(node.lat).toBe(22.626);
    expect(Number.isFinite(node.x) && Number.isFinite(node.y)).toBe(true);
    expect(node.tags.highway).toBe('bus_stop');
  });

  it('offsets directed lanes to the geometric left/right in metres', () => {
    expect(offsetPolyline([{ x: 0, y: 0 }, { x: 100, y: 0 }], 3.5)).toEqual([{ x: 0, y: 3.5 }, { x: 100, y: 3.5 }]);
    expect(localReference([{ lng: 0, lat: 0 }, { lng: 2, lat: 2 }])).toEqual({ lng: 1, lat: 1 });
  });

  it('reads exactly the selected outbound M288 line and all 31 stops', async () => {
    const { readFileSync } = await import('node:fs');
    const raw = JSON.parse(readFileSync(new URL('../data/snapshots/amap/m288-outbound.raw.json', import.meta.url), 'utf8'));
    const line = parseAmapLine(raw);
    expect(line.distanceMeters).toBe(15668);
    expect(line.stops).toHaveLength(31);
    expect(line.stops[0].name).toBe('坂田旭景佳园总站');
    expect(line.stops.at(-1).name).toBe('文澜有轨电车站');
    expect(line.stops.map(stop => stop.sequence)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    expect(line.polyline).toHaveLength(325);
  });
});

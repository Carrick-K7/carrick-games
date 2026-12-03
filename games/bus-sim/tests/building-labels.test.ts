import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BuildingNameIndex, polygonAreaM2, polygonCentroid, summarizeNamedBuildings } from '../src/building-labels';
import type { BuildingBlock } from '../src/data';

/**
 * 0.4.25 building-label source. Labels may only use the `name` field copied into the
 * chunk by build-packs; carved pieces of one OSM building must produce one plate with
 * the summed footprint area, and a name-less building must never appear.
 */
const APP = new URL('..', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, APP), 'utf8'));

function block(id: string, x: number, y: number, width: number, height: number, name?: string): BuildingBlock {
  return {
    id, height: 30, source: 'osm', ...(name === undefined ? {} : { name }),
    polygon: [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }, { x, y }],
  };
}

describe('0.4.25 building labels', () => {
  it('computes footprint area and centroid from the chunk polygon', () => {
    expect(polygonAreaM2([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }])).toBe(200);
    expect(polygonAreaM2([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])).toBe(50);
    expect(polygonAreaM2([{ x: 0, y: 0 }, { x: 1, y: 1 }])).toBe(0);
    expect(polygonCentroid([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 0, y: 10 }])).toEqual({ x: 10, y: 5 });
  });

  it('merges carved pieces of one OSM building into one area-weighted label', () => {
    const buildings = summarizeNamedBuildings([
      block('way-1', 0, 0, 20, 10, '百瑞达大厦'),
      block('way-1', 20, 0, 10, 10, '百瑞达大厦'),
      block('way-2', 100, 0, 5, 5),
    ]);
    expect(buildings).toHaveLength(1);
    expect(buildings[0]).toMatchObject({ id: 'way-1', name: '百瑞达大厦', areaM2: 300, height: 30 });
    // Area-weighted centroid: the large piece (200 m²) at x=10 pulls more than the 100 m² piece at x=25.
    expect(buildings[0].x).toBeCloseTo((10 * 200 + 25 * 100) / 300, 6);
    expect(buildings[0].y).toBeCloseTo(5, 6);
  });

  it('never labels a building without a real OSM name and ignores degenerate rings', () => {
    expect(summarizeNamedBuildings([
      block('way-1', 0, 0, 20, 10),
      block('way-2', 0, 0, 20, 10, '   '),
      { id: 'way-3', height: 10, source: 'osm', name: '一字楼', polygon: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
    ])).toEqual([]);
  });

  it('keeps one name per building when pieces come from different chunks', () => {
    const index = new BuildingNameIndex();
    index.addChunk('0,0', [block('way-1', 0, 0, 20, 10, '皇庭广场')]);
    index.addChunk('1,0', [block('way-1', 20, 0, 10, 10, '皇庭广场')]);
    // Re-adding a chunk is a no-op: the scene may prefetch and then stream the same key.
    index.addChunk('1,0', [block('way-1', 20, 0, 10, 10, '皇庭广场')]);
    expect(index.size).toBe(1);
    expect(index.chunks).toBe(2);
    const merged = index.near(15, 5, 100);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: 'way-1', name: '皇庭广场', areaM2: 300 });
    expect(merged[0].distanceM).toBeCloseTo(0, 6);
  });

  it('filters by distance and orders nearest first, then by larger area', () => {
    const index = new BuildingNameIndex();
    index.addChunk('0,0', [
      block('near-small', 97.5, -2.5, 5, 5, '近处小楼'),
      block('far-large', 40, 0, 20, 20, '远处大楼'),
      block('far', 300, 0, 50, 50, '最远大楼'),
    ]);
    const near = index.near(100, 0, 100);
    expect(near.map(item => item.name)).toEqual(['近处小楼', '远处大楼']);
    expect(near[0].areaM2).toBe(25);
    expect(near[1].areaM2).toBe(400);
    expect(index.near(100, 50, 10)).toEqual([]);

    // Equal centroid distance: the larger footprint keeps the plate when they overlap.
    const sameCentre = new BuildingNameIndex();
    sameCentre.addChunk('0,0', [
      block('small', 97.5, -2.5, 5, 5, '小楼'),
      block('large', 90, -10, 20, 20, '大楼'),
    ]);
    expect(sameCentre.near(100, 0, 100).map(item => item.name)).toEqual(['大楼', '小楼']);
  });

  it('finds real named OSM buildings in every frozen chunk set', () => {
    const registry = read('public/packs/lines.json') as { lines: { id: string; manifestUrl: string }[] };
    for (const line of registry.lines) {
      const manifest = read(`public/${line.manifestUrl}`) as { chunks: { url: string }[] };
      const index = new BuildingNameIndex();
      const loaded: { key: string; buildings: BuildingBlock[] }[] = [];
      // The shared longgang chunk pool is ordered spatially; a line's first chunks can
      // legitimately sit in an unnamed terminal area, so scan until named buildings exist.
      for (const chunk of manifest.chunks) {
        const data = read(`public/${chunk.url}`) as { key: string; buildings: BuildingBlock[] };
        index.addChunk(data.key, data.buildings);
        loaded.push(data);
        for (const building of data.buildings) {
          if (building.name !== undefined) expect(building.name.trim().length, `${line.id} ${building.id} name`).toBeGreaterThan(0);
        }
        if (index.size >= 20) break;
      }
      expect(index.size, `${line.id} named buildings in sampled chunks`).toBeGreaterThan(0);
      // Every sampled chunk name survives grouping with the same OSM way id.
      for (const data of loaded) {
        for (const building of data.buildings) {
          if (!building.name) continue;
          expect(index.near(building.polygon[0].x, building.polygon[0].y, 2000).some(item => item.id === building.id)).toBe(true);
        }
      }
    }
  });
});

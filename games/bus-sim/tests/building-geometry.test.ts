/**
 * 0.9.x P0: building walls carry facade UVs measured in whole bays and whole storeys (one
 * texture tile = 4 bays × 4 storeys), and the roof is its own flat batch that never takes the
 * window texture. Before this the metre-based ExtrudeGeometry UVs with `repeat(2, 2)` put one
 * 4×4 window tile into 0.5 m and textured the roof with it as well.
 */
import { describe, expect, it } from 'vitest';
import type { BuildingBlock, ChunkData } from '../src/data';
import { buildChunkBuildingsInto, type MeshData } from '../src/road-details';

const BAY_M = 3.2, FLOOR_M = 3.0, TILE_CELLS = 4;

function chunk(buildings: BuildingBlock[]): ChunkData {
  return { key: '0,0', roads: [], stops: [], buildings } as ChunkData;
}

function build(buildings: BuildingBlock[]): MeshData[] {
  const meshes: MeshData[] = [];
  buildChunkBuildingsInto(chunk(buildings), 'low', new Set(), null, mesh => meshes.push(mesh));
  return meshes;
}

function square(id: string, size: number, height: number): BuildingBlock {
  return {
    id, height, source: 'osm',
    polygon: [{ x: 0, y: 0 }, { x: size, y: 0 }, { x: size, y: size }, { x: 0, y: size }],
  };
}

describe('building wall UVs and roof batch', () => {
  it('measures walls in whole bays and whole storeys', () => {
    const walls = build([square('a', 20, 12)]).find(mesh => mesh.name.startsWith('buildings '));
    expect(walls).toBeDefined();
    expect(walls!.uvs).toBeDefined();
    const us: number[] = [], vs: number[] = [];
    for (let index = 0; index < walls!.uvs!.length; index += 2) {
      us.push(walls!.uvs![index]);
      vs.push(walls!.uvs![index + 1]);
    }
    // 20 m / 3.2 m = 6.25 → 6 bays; 12 m / 3 m = 4 storeys; one tile holds 4 × 4 cells.
    expect(Math.min(...us)).toBeCloseTo(0, 5);
    expect(Math.max(...us)).toBeCloseTo(6 / TILE_CELLS, 5);
    expect(Math.min(...vs)).toBeCloseTo(0, 5);
    expect(Math.max(...vs)).toBeCloseTo(4 / TILE_CELLS, 5);
  });

  it('rounds a short wall up to one bay instead of dropping the window', () => {
    const walls = build([square('kiosk', 2, 3)]).find(mesh => mesh.name.startsWith('buildings '));
    const us: number[] = [];
    for (let index = 0; index < walls!.uvs!.length; index += 2) us.push(walls!.uvs![index]);
    expect(Math.max(...us)).toBeCloseTo(1 / TILE_CELLS, 5);
  });

  it('keeps the roof out of the window texture', () => {
    const roof = build([square('a', 20, 12)]).find(mesh => mesh.name === 'building roofs');
    expect(roof).toBeDefined();
    expect(roof!.kind).toBe('roof');
    expect(roof!.positions.length).toBeGreaterThan(0);
    for (let index = 0; index < roof!.positions.length; index += 3) {
      expect(roof!.positions[index + 1]).toBeCloseTo(12, 4);
      expect(roof!.normals[index + 1]).toBeCloseTo(1, 4);
    }
  });

  it('points every wall outward on either winding', () => {
    for (const polygon of [
      [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }],
      [{ x: 0, y: 20 }, { x: 20, y: 20 }, { x: 20, y: 0 }, { x: 0, y: 0 }],
    ]) {
      const walls = build([{ id: 'a', height: 12, source: 'osm', polygon }]).find(mesh => mesh.name.startsWith('buildings '))!;
      // Footprint centroid (10, 10) is world (10, 0, -10); every wall normal must point away from it.
      for (let index = 0; index < walls.positions.length; index += 3) {
        const px = walls.positions[index], pz = walls.positions[index + 2];
        const nx = walls.normals[index], nz = walls.normals[index + 2];
        expect((px - 10) * nx + (pz + 10) * nz).toBeGreaterThan(0);
      }
    }
  });
});
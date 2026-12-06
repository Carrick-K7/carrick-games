/**
 * Base / detail layer split. Since 0.9.x P0 the base chunk is the carriageway layers plus the
 * resident buildings, so the city exists beyond the near ring; the near detail layer still
 * re-draws the same footprints with the near material, and the scene skips a chunk's base
 * building pieces while its near layer is attached. This test measures the two builders
 * against a committed pack instead of restating their internals.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ChunkData } from '../src/data';
import { buildChunkBuildingsInto, buildChunkGeometryInto, type MeshData } from '../src/road-details';

const APP = resolve(import.meta.dirname, '..');
const read = (path: string) => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));

function firstChunkWithBuildings(): ChunkData {
  const registry = read('public/packs/lines.json') as { lines: Array<{ id: string; manifestUrl: string }> };
  const entry = registry.lines.find(item => item.id === 'm288');
  if (!entry) throw new Error('m288 line entry missing');
  const manifest = read(`public/${entry.manifestUrl}`) as { chunks: Array<{ url: string }> };
  for (const chunk of manifest.chunks) {
    const data = read(`public/${chunk.url}`) as ChunkData;
    if (data.buildings.length > 0) return data;
  }
  throw new Error('no chunk with buildings in the m288 pack');
}

describe('base / detail layer split', () => {
  const data = firstChunkWithBuildings();

  it('base geometry carries the carriageway layers and the resident buildings', () => {
    const meshes: MeshData[] = [];
    buildChunkGeometryInto(data, 'low', new Set(), 'medium', null, new Map(), mesh => meshes.push(mesh));
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.some(mesh => mesh.name === 'road surface')).toBe(true);
    expect(meshes.some(mesh => mesh.name === 'sidewalks')).toBe(true);
    expect(meshes.some(mesh => mesh.name.startsWith('buildings far '))).toBe(true);
    // The roof rides in the far building batch (draw gate), so there is no separate roof mesh.
    expect(meshes.some(mesh => mesh.name === 'building roofs far')).toBe(false);
    const far = meshes.find(mesh => mesh.name.startsWith('buildings far '))!;
    expect(far.positions.some((_, index) => index % 3 === 1 && far.normals[index] > 0.99)).toBe(true);
  });

  it('detail geometry is buildings only, with building materials', () => {
    const meshes: MeshData[] = [];
    buildChunkBuildingsInto(data, 'low', new Set(), null, mesh => meshes.push(mesh));
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.every(mesh => mesh.name.startsWith('buildings ') || mesh.name === 'building roofs')).toBe(true);
    expect(meshes.every(mesh => mesh.kind.startsWith('building-') || mesh.kind === 'roof')).toBe(true);
    for (const mesh of meshes) {
      expect(mesh.positions.length).toBeGreaterThan(0);
      expect(mesh.normals.length).toBe(mesh.positions.length);
      expect(mesh.positions.every(Number.isFinite)).toBe(true);
      expect(mesh.normals.every(Number.isFinite)).toBe(true);
    }
  });

  it('names the base and near building batches apart, so the base can be skipped under an attached near layer', () => {
    const base: MeshData[] = [];
    const detail: MeshData[] = [];
    buildChunkGeometryInto(data, 'low', new Set(), 'medium', null, new Map(), mesh => base.push(mesh));
    buildChunkBuildingsInto(data, 'low', new Set(), null, mesh => detail.push(mesh));
    const baseNames = new Set(base.map(mesh => mesh.name));
    expect(detail.some(mesh => baseNames.has(mesh.name))).toBe(false);
  });
});
import { describe, expect, it } from 'vitest';
import { categoryOfPixel, isCoverageFailure, isCoverageOccluded, missingRuns, sceneObjectCategory, surfaceMeshCategory, COVERAGE_COLORS, type CoverageSample } from '../src/road-coverage';

const sample = (distance: number, overrides: Partial<CoverageSample> = {}): CoverageSample => ({
  distance, mesh: 'road surface', meshPresent: true, category: 'road', onScreen: true, ...overrides,
});

describe('road coverage identity render', () => {
  it('classifies every identity colour and rejects anything blended', () => {
    for (const [category, [r, g, b]] of Object.entries(COVERAGE_COLORS)) {
      expect(categoryOfPixel(r, g, b)).toBe(category);
    }
    expect(categoryOfPixel(128, 0, 0)).toBe('unknown');
    expect(categoryOfPixel(0, 0, 0, 0)).toBe('unknown');
  });

  it('maps only real surface meshes, never the bus or props', () => {
    expect(surfaceMeshCategory('road surface')).toBe('road');
    expect(surfaceMeshCategory('M288 fallback lane ribbon')).toBe('road');
    expect(surfaceMeshCategory('lane markings')).toBe('paint');
    expect(surfaceMeshCategory('centre line')).toBe('paint');
    expect(surfaceMeshCategory('sidewalks')).toBe('sidewalk');
    expect(surfaceMeshCategory('ground plane')).toBe('ground');
    expect(surfaceMeshCategory('sky dome')).toBe('background');
    expect(surfaceMeshCategory('body')).toBeNull();
    expect(surfaceMeshCategory('buildings building-a')).toBeNull();
  });

  it('fails a sample on missing mesh or grass/sky, and reports other occluders separately', () => {
    expect(isCoverageFailure(sample(50))).toBe(false);
    expect(isCoverageFailure(sample(50, { category: 'paint' }))).toBe(false);
    for (const category of ['ground', 'background', 'unknown'] as const) {
      expect(isCoverageFailure(sample(50, { category }))).toBe(true);
      expect(isCoverageOccluded(sample(50, { category }))).toBe(false);
    }
    expect(isCoverageFailure(sample(50, { meshPresent: false, mesh: null, category: 'ground' }))).toBe(true);
    expect(isCoverageFailure(sample(50, { onScreen: false }))).toBe(true);
    for (const category of ['sidewalk', 'building', 'furniture', 'signal', 'landmark', 'other'] as const) {
      expect(isCoverageFailure(sample(50, { category }))).toBe(false);
      expect(isCoverageOccluded(sample(50, { category }))).toBe(true);
    }
  });

  it('names what owns the pixel by walking the scene parent chain', () => {
    expect(sceneObjectCategory({ name: 'road surface' })).toBe('road');
    expect(sceneObjectCategory({ name: 'terminal apron' })).toBe('road');
    expect(sceneObjectCategory({ name: 'buildings building-a', parent: { name: 'buildings' } })).toBe('building');
    expect(sceneObjectCategory({ name: '', parent: { name: 'bus stop 3' } })).toBe('furniture');
    expect(sceneObjectCategory({ name: 'tree crowns', parent: { name: 'street furniture' } })).toBe('furniture');
    expect(sceneObjectCategory({ name: 'signal head', parent: { name: 'traffic signals and crossings' } })).toBe('signal');
    expect(sceneObjectCategory({ name: 'sign', parent: { name: 'OSM named landmarks' } })).toBe('landmark');
    expect(sceneObjectCategory({ name: 'body', parent: { name: 'BYD K8 CK6100LGEV2' } })).toBe('other');
  });

  it('reports contiguous missing runs with their span and sample list', () => {
    const clean = [0, 50, 100, 150].map(distance => sample(distance));
    expect(missingRuns(clean, 50)).toEqual([]);

    const samples = [
      sample(25), sample(75), sample(125, { category: 'ground' }), sample(175, { category: 'ground' }),
      sample(225, { category: 'ground' }), sample(275), sample(325), sample(375, { meshPresent: false, mesh: null, category: 'ground' }),
    ];
    const runs = missingRuns(samples, 50);
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({ fromDistance: 100, toDistance: 250, lengthM: 150, samples: [125, 175, 225] });
    expect(runs[1]).toMatchObject({ fromDistance: 350, toDistance: 400, lengthM: 50, samples: [375] });
  });

  it('clamps a missing run that starts at the first sample', () => {
    const runs = missingRuns([sample(25, { category: 'ground' }), sample(75, { category: 'ground' }), sample(125)], 50);
    expect(runs[0].fromDistance).toBe(0);
    expect(runs[0].lengthM).toBe(100);
  });
});

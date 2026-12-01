import { describe, expect, it } from 'vitest';
import type { BuildingBlock } from '../src/data';
import { buildNearWindowBands, planWindowBands } from '../src/road-details';

/**
 * 0.4.20 W66-3: the flat beige walls beside the terminal get horizontal window bands, but
 * only within the terminal's near radius, so distant blocks keep their cheap flat walls.
 */
const near = { x: 0, y: 0, radiusM: 220 };

function building(id: string, x: number, y: number, height: number, size = 20): BuildingBlock {
  return {
    id, height, source: 'osm',
    polygon: [
      { x: x - size / 2, y: y - size / 2 }, { x: x + size / 2, y: y - size / 2 },
      { x: x + size / 2, y: y + size / 2 }, { x: x - size / 2, y: y + size / 2 },
    ],
  };
}

describe('0.4.20 near-building window bands', () => {
  it('bands every building inside the terminal near radius and none outside it', () => {
    const plan = planWindowBands([
      building('near-40m', 40, 0, 30),
      building('near-200m', 200, 0, 12),
      building('far-300m', 300, 0, 30),
      building('far-800m', 800, 0, 30),
    ], new Set(), near);
    expect(plan.map(item => item.buildingId)).toEqual(['near-40m', 'near-200m']);
    // 3 m spacing from 3 m to height−1.2 m: 30 m → 9 bands, 12 m → 3 bands.
    expect(plan[0].levels).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27]);
    expect(plan[1].levels).toEqual([3, 6, 9]);
  });

  it('always gives a near building at least one band, including a low kiosk', () => {
    const plan = planWindowBands([building('kiosk', 30, 30, 3, 6)], new Set(), near);
    expect(plan).toHaveLength(1);
    expect(plan[0].levels).toHaveLength(1);
    expect(plan[0].levels[0]).toBeGreaterThan(0);
  });

  it('skips landmark-owned and incomplete footprints', () => {
    const plan = planWindowBands([
      building('landmark', 40, 0, 30),
      { id: 'triangle', polygon: [{ x: 0, y: 0 }, { x: 10, y: 0 }], height: 20, source: 'osm' },
    ], new Set(['landmark']), near);
    expect(plan).toEqual([]);
  });

  it('returns a named, merged band mesh and honest counts', () => {
    const buildings = [building('near-40m', 40, 0, 30), building('far-300m', 300, 0, 30)];
    const result = buildNearWindowBands(buildings, new Set(), near);
    expect(result.nearBuildings).toBe(1);
    expect(result.banded).toBe(1);
    expect(result.bands).toBe(9);
    expect(result.mesh?.name).toBe('近景窗带');
    expect(result.mesh?.geometry.attributes.position.count).toBeGreaterThan(0);
    // Parallel faces are the window band slabs, not another solid extruded block.
    expect(result.mesh?.material).toBeTruthy();
  });

  it('disables the detail when the route has no terminal', () => {
    expect(planWindowBands([building('a', 10, 0, 20)], new Set(), null)).toEqual([]);
    expect(buildNearWindowBands([building('a', 10, 0, 20)], new Set(), null)).toMatchObject({ mesh: null, nearBuildings: 0, bands: 0 });
  });
});

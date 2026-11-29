import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildGuidanceRibbon, guidanceCoverage, guidanceSegmentAreas, GUIDANCE_HALF_WIDTH } from '../src/guidance';

/**
 * 0.3.4 acceptance: the ground guide line is one continuous band for the whole route.
 * 0.3.3 rebuilt 48 dashes inside a 78 m window every frame, so the line was broken by
 * design and moved with the bus. An intermediate mitered-strip draft passed this file's
 * old point-in-triangle check while its 106 m segment between two near-U-turns collapsed
 * into a ~1.5 m² sliver; the area gate below is what catches that class of bug.
 * tests/game.spec.ts proves the same pixels are actually rendered above the carriageway.
 */
const APP = resolve(import.meta.dirname, '..');
const route = JSON.parse(readFileSync(resolve(APP, 'public/packs/m288-route.json'), 'utf8')) as {
  points: { x: number; y: number }[];
  snappedDistanceMeters: number;
};

describe('continuous M288 guide line', () => {
  const ribbon = buildGuidanceRibbon(route.points);

  it('builds one watertight strip over every route point', () => {
    expect(ribbon.points).toBe(route.points.length);
    expect(ribbon.segments).toBe(route.points.length - 1);
    expect(ribbon.joins).toBeGreaterThan(0);
    expect(ribbon.joins).toBeLessThan(route.points.length);
    expect(ribbon.triangles).toBe(ribbon.segments * 2 + ribbon.joins * 2);
    expect(ribbon.indices.length).toBe(ribbon.triangles * 3);
    expect(ribbon.positions.length / 3).toBe(ribbon.segments * 4 + ribbon.joins * 4);
    expect(ribbon.halfWidth).toBe(GUIDANCE_HALF_WIDTH);
    expect(ribbon.lengthMeters).toBeGreaterThan(15_000);
    for (const value of ribbon.positions) expect(Number.isFinite(value)).toBe(true);
  });

  it('keeps the lane centre covered at every 10 m of the whole route, with no break points', () => {
    const coverage = guidanceCoverage(route.points, { spacing: 10 });
    expect(coverage.checked).toBeGreaterThanOrEqual(Math.floor(coverage.total / 10));
    expect(coverage.misses).toEqual([]);
    expect(coverage.covered).toBe(coverage.checked);
  });

  it('never degenerates a long segment into a sliver', () => {
    // The mitered draft failed exactly here: a 106 m segment between two near-U-turns
    // (route mileage 672.9–779.5) held only 1.55 m² instead of about 51 m².
    const areas = guidanceSegmentAreas(route.points);
    const points = route.points;
    for (let segment = 0; segment < areas.length; segment++) {
      const length = Math.hypot(points[segment + 1].x - points[segment].x, points[segment + 1].y - points[segment].y);
      if (length < 5) continue;
      const expected = length * GUIDANCE_HALF_WIDTH * 2 * 0.9;
      expect(areas[segment], `segment ${segment} length ${length.toFixed(1)} m`).toBeGreaterThan(expected);
    }
  });

  it('keeps the exact width on straight runs and stays continuous through sharp turns', () => {
    const straight = buildGuidanceRibbon([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }]);
    expect(straight.segments).toBe(2);
    expect(straight.joins).toBe(0);
    for (const segment of [0, 1]) {
      const left = segment * 4, right = left + 1;
      const width = Math.hypot(
        straight.positions[left * 3] - straight.positions[right * 3],
        straight.positions[left * 3 + 2] - straight.positions[right * 3 + 2],
      );
      expect(width).toBeCloseTo(GUIDANCE_HALF_WIDTH * 2, 4);
    }
    expect(guidanceCoverage([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }], { spacing: 10 }).misses).toEqual([]);

    for (const points of [
      [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 60 }, { x: 0, y: 60 }],
      [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 0, y: 0.4 }],
      [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 3 }, { x: 0, y: 3 }, { x: 0, y: 0.8 }],
    ]) {
      expect(guidanceCoverage(points, { spacing: 5 }).misses).toEqual([]);
      const built = buildGuidanceRibbon(points);
      for (const value of built.positions) expect(Number.isFinite(value)).toBe(true);
    }
  });
});

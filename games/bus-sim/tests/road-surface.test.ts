import { describe, expect, it } from 'vitest';
import { MARK_Y, ROAD_Y, roadSurfaceY } from '../src/road-details';

describe('road surface stack', () => {
  it('keeps flat paint above every road rank, never below the carriageway', () => {
    for (const highway of ['service', 'residential', 'tertiary', 'primary', 'secondary', 'trunk', 'motorway']) {
      expect(roadSurfaceY(highway)).toBeGreaterThanOrEqual(ROAD_Y);
      expect(MARK_Y).toBeGreaterThan(roadSurfaceY(highway) + 0.005);
    }
  });
});

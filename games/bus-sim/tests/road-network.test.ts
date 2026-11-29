import { describe, expect, it } from 'vitest';
import { buildRoadNetwork, matchPolyline, matchedRoutePoints, roadProfile } from '../scripts/road-network.mjs';

describe('directed OSM road network', () => {
  it('uses the documented primary/oneway fallback of 3 lanes and 10.50m', () => {
    const profile = roadProfile({ highway: 'primary', oneway: 'yes' });
    expect(profile.lanes).toBe(3); expect(profile.width).toBe(10.5); expect(profile.source).toBe('inferred');
    expect(profile.forward).toBe(3); expect(profile.backward).toBe(0);
  });

  it('honours explicit width/lanes and rejects bus-forbidden roads', () => {
    expect(roadProfile({ highway: 'secondary', lanes: '6', width: '18.5' }).width).toBe(18.5);
    expect(roadProfile({ highway: 'service', bus: 'no' })).toBeNull();
    expect(roadProfile({ highway: 'footway' })).toBeNull();
    const malformed = roadProfile({ highway: 'primary', lanes: '3;2', width: 'unknown' });
    expect(malformed.lanes).toBe(6); expect(malformed.width).toBe(21); expect(malformed.source).toBe('inferred');
  });

  it('matches a parallel road in the correct direction and offsets to its rightmost lane', () => {
    const nodes = [
      { id: 1, x: 0, y: 0 }, { id: 2, x: 1000, y: 0 },
      { id: 3, x: 1000, y: 20 }, { id: 4, x: 0, y: 20 },
      { id: 5, x: 400, y: 5 }, { id: 6, x: 600, y: 5 },
    ];
    const ways = [
      { id: 101, refs: [1, 2], tags: { highway: 'primary', oneway: 'yes' } },
      { id: 102, refs: [3, 4], tags: { highway: 'primary', oneway: 'yes' } },
      { id: 103, refs: [5, 6], tags: { highway: 'primary', oneway: 'yes' } },
    ];
    const network = buildRoadNetwork(ways, nodes);
    expect(network.edges).toHaveLength(3);
    const source = Array.from({ length: 21 }, (_, i) => ({ x: i * 50, y: 1 }));
    const match = matchPolyline(network, source);
    expect(match.selected.every(Boolean)).toBe(true);
    const route = matchedRoutePoints(match);
    expect(route.wayIds).toEqual(['101']);
    expect(route.lane.every(point => Math.abs(point.y + 3.5) < 1e-8)).toBe(true);
    expect(route.lane[0].y).not.toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { buildRoadNetwork, matchPolyline, matchedRoutePoints, roadProfile } from '../scripts/road-network.mjs';

describe('directed OSM road network', () => {
  it('uses the documented primary/oneway fallback of 3 lanes and 10.50m', () => {
    const profile = roadProfile({ highway: 'primary', oneway: 'yes' });
    expect(profile.lanes).toBe(3); expect(profile.width).toBe(10.5); expect(profile.source).toBe('inferred');
    expect(profile.forward).toBe(3); expect(profile.backward).toBe(0);
  });

  it('prefers OSM width, then OSM lanes, and only then the class fallback', () => {
    const width = roadProfile({ highway: 'primary', oneway: 'yes', lanes: '2', width: '8.2' });
    expect(width.width).toBe(8.2); expect(width.source).toBe('osm-width');
    const lanes = roadProfile({ highway: 'primary', oneway: 'yes', lanes: '2' });
    expect(lanes.width).toBe(7); expect(lanes.source).toBe('osm-lanes');
    const directional = roadProfile({ highway: 'primary', 'lanes:forward': '2', 'lanes:backward': '2' });
    expect(directional.width).toBe(14); expect(directional.source).toBe('osm-lanes');
    const fallback = roadProfile({ highway: 'primary', oneway: 'yes' });
    expect(fallback.width).toBe(10.5); expect(fallback.source).toBe('inferred');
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

  it('puts the rightmost lane on the right of a two-way road', () => {
    const nodes = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 1000, y: 0 }];
    const ways = [{ id: 201, refs: [1, 2], tags: { highway: 'primary', lanes: '4' } }];
    const network = buildRoadNetwork(ways, nodes);
    expect(network.edges).toHaveLength(2);
    const forward = network.edges.find(edge => edge.heading < 1)!;
    expect(forward.profile.oneway).toBe(0);
    expect(forward.laneOffset).toBeCloseTo(-5.25, 8);
    const source = Array.from({ length: 21 }, (_, i) => ({ x: i * 50, y: 0 }));
    const route = matchedRoutePoints(matchPolyline(network, source));
    expect(route.wayIds).toEqual(['201']);
    expect(route.lane.every(point => Math.abs(point.y + 5.25) < 1e-8)).toBe(true);
  });
});

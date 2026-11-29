import { describe, expect, it } from 'vitest';
import { MARK_Y, ROAD_Y, convexHull2D, roadSurfaceY } from '../src/road-details';
import { GROUND_LAYER, PAINT_CLEARANCE_M, PAINT_Y, ROAD_MAX_RANK, roadSurfaceY as stackedRoadSurfaceY, surfaceContract } from '../src/surfaces';

describe('road surface stack', () => {
  it('keeps flat paint above every road rank, never below the carriageway', () => {
    for (const highway of ['service', 'residential', 'tertiary', 'primary', 'secondary', 'trunk', 'motorway']) {
      expect(roadSurfaceY(highway)).toBeGreaterThanOrEqual(ROAD_Y);
      expect(MARK_Y).toBeGreaterThan(roadSurfaceY(highway) + 0.005);
    }
  });

  it('keeps the ground out of the depth competition entirely', () => {
    // This is the structural guarantee, not a Y offset: a 38 km background plane can
    // never occlude a carriageway because it is drawn first and writes no depth.
    expect(GROUND_LAYER.depthTest).toBe(false);
    expect(GROUND_LAYER.depthWrite).toBe(false);
    expect(GROUND_LAYER.renderOrder).toBeLessThan(0);
    expect(GROUND_LAYER.y).toBeLessThan(roadSurfaceY('service'));
    expect(surfaceContract().ground).toMatchObject({ renderOrder: GROUND_LAYER.renderOrder, depthTest: false, depthWrite: false });
  });

  it('keeps the highest carriageway below paint by the documented clearance', () => {
    expect(roadSurfaceY('motorway')).toBe(ROAD_Y + ROAD_MAX_RANK * 0.0015);
    expect(roadSurfaceY('motorway')).toBe(stackedRoadSurfaceY(ROAD_MAX_RANK));
    expect(PAINT_Y - roadSurfaceY('motorway')).toBeGreaterThanOrEqual(PAINT_CLEARANCE_M);
    expect(surfaceContract().paint.clearanceM).toBeGreaterThanOrEqual(PAINT_CLEARANCE_M);
  });

  it('orders the stack ground before road before paint', () => {
    const contract = surfaceContract();
    expect(contract.order.ground).toBeLessThan(contract.order.road);
    expect(contract.ground.renderOrder).toBeLessThan(contract.order.road);
  });
});

describe('junction hull fill', () => {
  const vec = (x: number, y: number) => ({ x, y, clone: () => vec(x, y), toArray: () => [x, y] }) as never;

  it('keeps only the outer corners and drops interior or duplicate points', () => {
    const hull = convexHull2D([vec(0, 0), vec(10, 0), vec(10, 10), vec(0, 10), vec(5, 5), vec(10, 0)]);
    expect(hull).toHaveLength(4);
    const xs = hull.map((point: { x: number }) => point.x).sort((a, b) => a - b);
    expect(xs).toEqual([0, 0, 10, 10]);
  });

  it('covers every junction corner, which is what removes the green wedges', () => {
    // The 8,075 m junction: a through road plus a short stub whose corner sits behind the
    // through road's cut edge. The old angular fan left this point outside its triangles.
    const corners = [vec(-7.2, -14.6), vec(-14.6, -7.1), vec(7.3, 14.5), vec(14.7, 6.9), vec(-1.8, -8.3), vec(-4.8, -7.1)];
    const hull = convexHull2D(corners);
    expect(hull.length).toBeGreaterThanOrEqual(4);
    for (const corner of corners) {
      // A point is inside the convex hull when it is not strictly to the right of any edge.
      const inside = hull.every((a: { x: number; y: number }, index: number) => {
        const b = hull[(index + 1) % hull.length];
        return (b.x - a.x) * (corner.y - a.y) - (b.y - a.y) * (corner.x - a.x) >= -1e-6;
      });
      expect(inside).toBe(true);
    }
  });

  it('returns the input when there is no area', () => {
    expect(convexHull2D([])).toHaveLength(0);
    expect(convexHull2D([vec(0, 0)])).toHaveLength(1);
    expect(convexHull2D([vec(0, 0), vec(5, 0), vec(10, 0)])).toHaveLength(2);
  });
});

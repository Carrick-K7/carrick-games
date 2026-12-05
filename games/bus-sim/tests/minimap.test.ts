import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MINIMAP_HEIGHT, MINIMAP_PADDING, MINIMAP_TOLERANCE, MINIMAP_WIDTH,
  distanceToRoute, pathAttribute, pathPoints, pointAt, projectRoute, routeProgress,
  type MapPoint, type RouteProjection,
} from '../src/minimap';

/**
 * 0.8.8: the captain rejected the 0.8.5 schematic S-curve — the minimap must draw the
 * frozen line's real shape. These checks are pure geometry (no browser): the same
 * frozen packs the simulation drives are projected into the 192x84 panel, and the
 * assertions read exactly what the SVG gets: three different shapes, mileage → point,
 * stops at real mileage.
 */
interface FrozenStop { id: string; name: string; routeDistance: number }
interface FrozenRoute {
  id: string; name: string;
  /** The polyline the simulation drives; minimap and simulation must share it. */
  points: MapPoint[];
  /** Road centreline shipped next to it; no longer used for the minimap. */
  centerPoints: MapPoint[];
  stops: FrozenStop[];
}

const readRoute = (file: string): FrozenRoute => JSON.parse(
  readFileSync(new URL(`../public/packs/${file}.json`, import.meta.url), 'utf8'),
);

/** One entry per selectable line+direction, matching packs/lines.json. */
const LINES = [
  { label: 'M288 去程', file: 'm288-route' },
  { label: 'M288 回程', file: 'm288-inbound-route' },
  { label: 'M198 去程', file: 'm198-route' },
  { label: 'M198 回程', file: 'm198-inbound-route' },
  { label: 'M584 去程', file: 'm584-route' },
  { label: 'M584 回程', file: 'm584-inbound-route' },
] as const;

/** The captain's three screenshots: three outbound lines, shapes must differ. */
const OUTBOUND = ['m288-route', 'm198-route', 'm584-route'] as const;

const lengthOf = (points: MapPoint[]): number => {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    total += Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y);
  }
  return total;
};

/** Samples a projection by world mileage so two lines can be compared at equal progress. */
const resampleByMileage = (projection: RouteProjection, count = 64): MapPoint[] =>
  Array.from({ length: count }, (_, index) => pointAt(projection, projection.length * index / (count - 1)));

const shapeGap = (a: MapPoint[], b: MapPoint[]): { mean: number; max: number } => {
  let mean = 0;
  let max = 0;
  for (let index = 0; index < a.length; index += 1) {
    const gap = Math.hypot(a[index].x - b[index].x, a[index].y - b[index].y);
    mean += gap;
    max = Math.max(max, gap);
  }
  return { mean: mean / a.length, max };
};

/** Max distance from a polyline to the straight chord between its endpoints. */
const maxBend = (points: MapPoint[]): number => {
  const a = points[0];
  const b = points[points.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const denominator = dx * dx + dy * dy;
  return points.reduce((worst, point) => {
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / denominator));
    return Math.max(worst, Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)));
  }, 0);
};

const bounds = (points: MapPoint[]) => ({
  minX: Math.min(...points.map(point => point.x)), maxX: Math.max(...points.map(point => point.x)),
  minY: Math.min(...points.map(point => point.y)), maxY: Math.max(...points.map(point => point.y)),
});

describe('bus-sim minimap geometry (pure, 192x84)', () => {
  it('projects all six frozen combinations into the panel without stretching them', () => {
    for (const line of LINES) {
      const route = readRoute(line.file);
      const projection = projectRoute(route.points, { tolerance: 0 })!;
      expect(projection, `${line.label} projection`).not.toBeNull();
      expect(projection.sourceCount, `${line.label} vertices`).toBe(route.points.length);
      expect(projection.points, `${line.label} undecimated points`).toHaveLength(route.points.length);
      expect(projection.length, `${line.label} route metres`).toBeCloseTo(lengthOf(route.points), 6);
      expect(projection.width).toBe(MINIMAP_WIDTH);
      expect(projection.height).toBe(MINIMAP_HEIGHT);

      // Uniform scale only: any two frozen vertices keep their real-world distance
      // times `scale` in the panel. A stretched or sheared projection fails here.
      for (let index = 0; index < route.points.length; index += 37) {
        const world = route.points[index];
        const map = projection.points[index];
        expect(Math.hypot(map.x - projection.points[0].x, map.y - projection.points[0].y))
          .toBeCloseTo(Math.hypot(world.x - route.points[0].x, world.y - route.points[0].y) * projection.scale, 6);
      }

      // Inside the padded box, and filling it on at least one axis (no tiny inset map).
      const box = bounds(projection.points);
      expect(box.minX).toBeGreaterThanOrEqual(MINIMAP_PADDING - 1e-6);
      expect(box.maxX).toBeLessThanOrEqual(MINIMAP_WIDTH - MINIMAP_PADDING + 1e-6);
      expect(box.minY).toBeGreaterThanOrEqual(MINIMAP_PADDING - 1e-6);
      expect(box.maxY).toBeLessThanOrEqual(MINIMAP_HEIGHT - MINIMAP_PADDING + 1e-6);
      const fill = Math.max(
        (box.maxX - box.minX) / (MINIMAP_WIDTH - MINIMAP_PADDING * 2),
        (box.maxY - box.minY) / (MINIMAP_HEIGHT - MINIMAP_PADDING * 2),
      );
      expect(fill, `${line.label} fills the panel`).toBeCloseTo(1, 6);
    }
  });

  it('decimates to a light polyline that stays within a third of a pixel of the real shape', () => {
    for (const line of LINES) {
      const route = readRoute(line.file);
      const full = projectRoute(route.points, { tolerance: 0 })!;
      const light = projectRoute(route.points)!;
      expect(light.points.length, `${line.label} decimated vertices`).toBeLessThan(full.points.length);
      expect(light.points.length, `${line.label} still shows every bend`).toBeGreaterThan(24);
      expect(light.points.length).toBeLessThanOrEqual(240);
      // Every dropped vertex stays within the declared tolerance of the drawn line.
      for (const point of full.points) {
        expect(distanceToRoute(light, point), `${line.label} shape deviation`).toBeLessThanOrEqual(MINIMAP_TOLERANCE + 1e-6);
      }
      // The terminals never move: the bus icon starts and ends on the real endpoints.
      expect(light.points[0].x).toBeCloseTo(full.points[0].x, 6);
      expect(light.points[0].y).toBeCloseTo(full.points[0].y, 6);
      expect(light.points.at(-1)!.x).toBeCloseTo(full.points.at(-1)!.x, 6);
      expect(light.points.at(-1)!.y).toBeCloseTo(full.points.at(-1)!.y, 6);
      expect(light.length).toBeCloseTo(full.length, 6);
    }
  });

  it('maps mileage directly to a point on the line, forward only', () => {
    for (const line of LINES) {
      const route = readRoute(line.file);
      const projection = projectRoute(route.points, { tolerance: 0 })!;
      const first = pointAt(projection, 0);
      expect(first.x).toBeCloseTo(projection.points[0].x, 6);
      expect(first.y).toBeCloseTo(projection.points[0].y, 6);
      const last = pointAt(projection, projection.length);
      expect(last.x).toBeCloseTo(projection.points.at(-1)!.x, 6);
      expect(last.y).toBeCloseTo(projection.points.at(-1)!.y, 6);

      let previous = -1;
      for (let step = 0; step <= 20; step += 1) {
        const distance = projection.length * step / 20;
        const point = pointAt(projection, distance);
        expect(distanceToRoute(projection, point), `${line.label} @${Math.round(distance)} m stays on the line`).toBeLessThan(1e-6);
        const progress = routeProgress(projection, point);
        // One uniform scale means panel arclength == driven metres * scale.
        expect(progress).toBeCloseTo(distance * projection.scale, 6);
        expect(progress, `${line.label} bus dot never goes backwards`).toBeGreaterThan(previous);
        previous = progress;
      }

      // Sub-polylines grow with the odometer, and the travelled line ends at the bus.
      const short = pathPoints(projection, 0, projection.length * 0.25);
      const long = pathPoints(projection, 0, projection.length * 0.5);
      expect(long.length).toBeGreaterThan(short.length);
      for (const points of [short, long]) {
        for (const point of points) expect(distanceToRoute(projection, point)).toBeLessThan(1e-6);
      }
      const attributes = pathAttribute(projection, 0, projection.length * 0.5).split(' ');
      expect(attributes.length).toBeGreaterThan(20);
      expect(attributes[0]).toBe(`${projection.points[0].x.toFixed(1)},${projection.points[0].y.toFixed(1)}`);
    }
  });

  it('places every stop at its frozen mileage on the real line', () => {
    for (const line of LINES) {
      const route = readRoute(line.file);
      // Exact mileage math on the full-resolution projection; the drawn, decimated one
      // is checked separately so a 0.4 px simplification cannot hide a drift.
      const projection = projectRoute(route.points, { tolerance: 0 })!;
      const drawn = projectRoute(route.points)!;
      const mileages = route.stops.map(stop => stop.routeDistance);
      mileages.forEach((mileage, index) => {
        if (index > 0) expect(mileage, `${line.label} stop ${index} mileage order`).toBeGreaterThan(mileages[index - 1]);
        expect(mileage).toBeLessThanOrEqual(projection.length + 1);
      });
      expect(route.stops[0].routeDistance).toBeLessThan(projection.length * 0.02);
      // The last stop sits at the end of the driven line, not at a resampled 100%.
      expect(projection.length - mileages.at(-1)!).toBeLessThan(projection.length * 0.02);

      let previous = -1;
      for (const mileage of mileages) {
        const point = pointAt(projection, mileage);
        expect(distanceToRoute(projection, point)).toBeLessThan(1e-6);
        expect(distanceToRoute(drawn, point), `${line.label} drawn dot stays on the line`).toBeLessThan(MINIMAP_TOLERANCE + 1e-6);
        const progress = routeProgress(projection, point);
        expect(progress).toBeCloseTo(mileage * projection.scale, 6);
        expect(progress, `${line.label} stop dots move forward`).toBeGreaterThan(previous);
        previous = progress;
      }
    }
  });

  it('gives M288 / M198 / M584 visibly different shapes at minimap scale', () => {
    const shapes = OUTBOUND.map(file => {
      const route = readRoute(file);
      const projection = projectRoute(route.points, { tolerance: 0 })!;
      return { file, projection, samples: resampleByMileage(projection) };
    });
    // Every line bends: none is the old straight-ish schematic, and none is a chord.
    for (const shape of shapes) {
      expect(maxBend(shape.projection.points), `${shape.file} bends`).toBeGreaterThan(6);
    }
    // The three outbound shapes are pairwise distinguishable (mean / worst gap in px).
    for (let i = 0; i < shapes.length; i += 1) {
      for (let j = i + 1; j < shapes.length; j += 1) {
        const gap = shapeGap(shapes[i].samples, shapes[j].samples);
        expect(gap.mean, `${shapes[i].file} vs ${shapes[j].file} mean gap`).toBeGreaterThan(8);
        expect(gap.max, `${shapes[i].file} vs ${shapes[j].file} worst gap`).toBeGreaterThan(20);
      }
    }
    // Terminal axis horizontal: the bus starts and ends on the same row, and the
    // destination is to the right of the origin, so 已行 / 剩余 read left to right.
    for (const shape of shapes) {
      const start = shape.projection.points[0];
      const end = shape.projection.points.at(-1)!;
      expect(start.y).toBeCloseTo(end.y, 6);
      expect(end.x).toBeGreaterThan(start.x);
      expect(start.x).toBeGreaterThanOrEqual(MINIMAP_PADDING - 1e-6);
      expect(end.x).toBeLessThanOrEqual(MINIMAP_WIDTH - MINIMAP_PADDING + 1e-6);
      // The panel is landscape and the line is 8-14 km long: the real shape must use it.
      expect(end.x - start.x).toBeGreaterThan((MINIMAP_WIDTH - MINIMAP_PADDING * 2) * 0.75);
    }
  });

  it('returns null instead of drawing a blank or NaN minimap', () => {
    expect(projectRoute([])).toBeNull();
    expect(projectRoute([{ x: 0, y: 0 }])).toBeNull();
    expect(projectRoute([{ x: 5, y: 5 }, { x: 5, y: 5 }])).toBeNull();
    expect(projectRoute([{ x: 0, y: 0 }, { x: Number.NaN, y: 4 }])).toBeNull();
  });

  it('is wired to the frozen driven polyline, not to a schematic', () => {
    const ui = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
    const game = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const simulation = readFileSync(new URL('../src/simulation.ts', import.meta.url), 'utf8');
    expect(ui).toContain('projectRoute(this.routePoints)');
    expect(ui).toContain('pathAttribute(this.mapProjection, 0, this.mapProjection.length)');
    expect(ui).toContain('pathAttribute(projection, 0, snapshot.distance)');
    expect(ui).toContain('pointAt(this.mapProjection, stop.routeDistance)');
    expect(ui, 'the 0.8.5 schematic curve must be gone').not.toContain('mapCurvePoints');
    expect(game).toContain('routePoints: data.route.points');
    expect(main).toContain('routePoints: next.route.points');
    // The panel and the bus both measure mileage along `route.points`; if this ever
    // changes to another polyline, the minimap dot would drift off the driven line.
    expect(simulation).toContain('sampleRoute(this.route.points, this.distance)');
  });
});

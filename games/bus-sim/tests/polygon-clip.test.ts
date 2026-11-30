/**
 * The offline building/road carve (`scripts/polygon-clip.mjs`) — unit tests.
 *
 * The corridor has 532 podium footprints standing on OSM service roads, and the map audit
 * fails any rendered footprint over drawn asphalt. These cases pin the exact behaviour the
 * pack builder depends on: a convex rectangle split cleanly, a courtyard that must survive
 * as a ring, a star-shaped junction fan (not convex!) that must lose its wedges too, and
 * degenerate inputs that must never produce garbage geometry.
 */
import { describe, expect, it } from 'vitest';
// @ts-ignore — plain build-pipeline module shared with scripts/build-packs.mjs on purpose.
import { convexParts, earClip, isConvex, pointInPolygon, polygonArea, subtractPolygons, subtractConvex } from '../scripts/polygon-clip.mjs';

const area = (pieces: Array<Array<{ x: number; y: number }>>) => pieces.reduce((sum, piece) => sum + polygonArea(piece), 0);
const square = (size = 10, offset = 0) => [
  { x: offset, y: offset }, { x: offset + size, y: offset }, { x: offset + size, y: offset + size }, { x: offset, y: offset + size },
];
const strip = (from: number, to: number, pad = 5) => [
  { x: from, y: -pad }, { x: to, y: -pad }, { x: to, y: pad + 10 }, { x: from, y: pad + 10 },
];

describe('polygon subtraction', () => {
  it('splits a square by a crossing strip and keeps the exact area', () => {
    const pieces = subtractPolygons(square(10), [strip(4, 6)]);
    expect(pieces).toHaveLength(2);
    expect(area(pieces)).toBeCloseTo(80, 6);
    // Inside the strip nothing survives; well outside it nothing was lost.
    for (let x = 0.5; x < 10; x += 0.5) {
      // Samples exactly on the cut edges are shared boundaries, not area; skip them.
      if (Math.abs(x - 4) < 0.2 || Math.abs(x - 6) < 0.2) continue;
      for (let y = 0.5; y < 10; y += 0.5) {
        const inStrip = x > 4 && x < 6;
        const covered = pieces.some(piece => pointInPolygon(piece, x, y));
        expect(covered, `(${x}, ${y}) ${inStrip ? 'must be cut' : 'must stay'}`).toBe(!inStrip);
      }
    }
  });

  it('turns a fully enclosed cut into a ring of pieces (courtyard)', () => {
    const pieces = subtractPolygons(square(10), [[{ x: 2, y: 2 }, { x: 8, y: 2 }, { x: 8, y: 8 }, { x: 2, y: 8 }]]);
    expect(pieces.length).toBeGreaterThanOrEqual(4);
    expect(area(pieces)).toBeCloseTo(64, 6);
    expect(pointInPolygon(pieces[0], 5, 5)).toBe(false);
  });

  it('leaves a footprint untouched when nothing overlaps', () => {
    const pieces = subtractPolygons(square(10), [[{ x: 30, y: 30 }, { x: 40, y: 30 }, { x: 40, y: 40 }, { x: 30, y: 40 }]]);
    expect(pieces).toHaveLength(1);
    expect(area(pieces)).toBeCloseTo(100, 6);
  });

  it('keeps the full area when the cut only touches an edge', () => {
    const pieces = subtractPolygons(square(10), [[{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 10, y: 10 }]]);
    expect(area(pieces)).toBeCloseTo(100, 6);
  });

  it('subtracts a star-shaped junction fan exactly, not just its kernel', () => {
    const fan = [
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 7, y: 7 }, { x: 0, y: 10 },
      { x: -7, y: 7 }, { x: -10, y: 0 }, { x: -7, y: -7 }, { x: 0, y: -10 }, { x: 7, y: -7 },
    ];
    expect(isConvex(fan)).toBe(false);
    expect(convexParts(fan).length).toBeGreaterThan(1);
    const pieces = subtractPolygons(square(24, -12), [fan]);
    expect(area(pieces)).toBeCloseTo(24 * 24 - polygonArea(fan), 4);
    // The old half-plane-only subtraction left the fan's outer wedges behind. Sample the
    // fan interior (including the wedge tips between boundary spokes): no piece may cover it.
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 12) {
      for (const radius of [2, 4, 6]) {
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
        if (!pointInPolygon(fan, x, y)) continue;
        for (const piece of pieces) expect(pointInPolygon(piece, x, y), `(${x.toFixed(2)}, ${y.toFixed(2)}) is inside the fan`).toBe(false);
      }
    }
  });

  it('handles a concave subject (L shape)', () => {
    const L = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 10 }, { x: 0, y: 10 }];
    expect(isConvex(L)).toBe(false);
    expect(area(earClip(L))).toBeCloseTo(64, 6);
    const pieces = subtractPolygons(L, [strip(4, 6)]);
    expect(area(pieces)).toBeCloseTo(56, 6);
  });

  it('is idempotent: subtracting the same cutter twice changes nothing', () => {
    const once = subtractPolygons(square(10), [strip(4, 6)]);
    const twice = subtractPolygons(square(10), [strip(4, 6), strip(4, 6)]);
    expect(area(twice)).toBeCloseTo(area(once), 6);
  });

  it('drops degenerate rings instead of emitting them', () => {
    expect(subtractConvex([{ x: 0, y: 0 }, { x: 1, y: 0 }], square(4))).toHaveLength(0);
    expect(subtractPolygons([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }], [square(1)])).toHaveLength(0);
    const sliver = subtractPolygons(square(10), [[{ x: 0.1, y: -5 }, { x: 0.12, y: -5 }, { x: 0.12, y: 15 }, { x: 0.1, y: 15 }]]);
    // 0.02 m x 10 m = 0.2 m² split over the square; nothing degenerate survives.
    for (const piece of sliver) expect(polygonArea(piece)).toBeGreaterThan(0.01);
  });

  it('never leaves a building area above drawn asphalt (randomised property)', () => {
    let seed = 20261201;
    const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let round = 0; round < 120; round++) {
      const width = 3 + random() * 30, height = 3 + random() * 30;
      const subject = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];
      const clips = [];
      for (let index = 0; index < 3; index++) {
        const x = random() * width, y = random() * height;
        clips.push([{ x, y }, { x: x + 2, y }, { x: x + 2, y: y + 16 }, { x, y: y + 16 }]);
      }
      const pieces = subtractPolygons(subject, clips, { minAreaM2: 0.01 });
      let overlap = 0;
      const step = 0.5;
      for (const piece of pieces) {
        const box = piece.reduce((box, point) => ({
          minX: Math.min(box.minX, point.x), maxX: Math.max(box.maxX, point.x),
          minY: Math.min(box.minY, point.y), maxY: Math.max(box.maxY, point.y),
        }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
        for (let x = box.minX + step / 2; x < box.maxX; x += step) {
          for (let y = box.minY + step / 2; y < box.maxY; y += step) {
            if (!pointInPolygon(piece, x, y)) continue;
            if (clips.some(clip => pointInPolygon(clip, x, y))) overlap += step * step;
          }
        }
      }
      expect(overlap).toBeLessThan(0.25);
      expect(area(pieces)).toBeLessThanOrEqual(polygonArea(subject) + 1e-6);
    }
  });
});

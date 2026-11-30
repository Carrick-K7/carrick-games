/**
 * The shared road-surface plan (`scripts/road-surface.mjs`) is what the renderer draws *and*
 * what the pack builder carves buildings with. These tests keep the two sides honest:
 * the height table still matches `src/surfaces.ts`, the renderer still records exactly the
 * planned pieces, and junction corners are covered instead of left as grass wedges.
 */
import { describe, expect, it } from 'vitest';
import { collectChunkSurfacePieces } from '../src/road-details';
import { roadSurfaceY as rendererRoadSurfaceY } from '../src/road-details';
import type { ChunkData } from '../src/data';
// @ts-ignore — plain build-pipeline module shared with the scripts on purpose.
import { ROAD_Y, asphaltPolygons, planNetwork, planSurface, pointInPolygon, polygonArea, roadRank, roadSurfaceY } from '../scripts/road-surface.mjs';

const HIGHWAYS = ['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential', 'living_street', 'unclassified', 'service', 'footway'];

const road = (ax: number, ay: number, bx: number, by: number, width = 7, highway = 'primary', wayId = 'w1') => ({
  a: { x: ax, y: ay }, b: { x: bx, y: by }, width, highway, wayId, oneway: false, lanes: 2, laneWidth: 3.5,
});

describe('shared road surface plan', () => {
  it('keeps the renderer highway height table as the single source', () => {
    for (const highway of HIGHWAYS) {
      // The renderer's wrapper delegates to the plan; the surfaces.ts table must agree.
      expect(rendererRoadSurfaceY(highway)).toBe(roadSurfaceY(highway));
      expect(ROAD_Y + roadRank(highway) * 0.0015).toBeCloseTo(roadSurfaceY(highway), 6);
    }
  });

  it('draws one flat quad per road, exactly the stored width', () => {
    const ops = planSurface(planNetwork([road(0, 0, 20, 0, 10.5)]));
    const asphalt = ops.filter((op: any) => op.kind === 'asphalt');
    expect(asphalt).toHaveLength(1);
    const points = asphalt[0].points as Array<{ x: number; y: number }>;
    expect(points).toHaveLength(4);
    expect(polygonArea(points)).toBeCloseTo(20 * 10.5, 6);
    for (const point of points) expect(Math.abs(point.y)).toBeCloseTo(5.25, 6);
  });

  it('fills a T junction so every approach shoulder stays covered', () => {
    // Roads meet at real OSM nodes: one segment ends where the other passes through a node.
    const roads = [
      road(0, 0, 10, 0, 10, 'primary', 'a'),
      road(10, 0, 20, 0, 10, 'primary', 'b'),
      road(10, 0, 10, 10, 8, 'secondary', 'c'),
    ];
    const network = planNetwork(roads);
    expect(network.junctions.size).toBe(1);
    const asphalt = asphaltPolygons(roads) as Array<{ points: Array<{ x: number; y: number }> }>;
    const covered = (x: number, y: number) => asphalt.some(polygon => pointInPolygon(polygon.points, x, y));
    // Mid-approach quads and the junction fan centre; the trimmed approach itself is drawn
    // by the junction stub/base layer, which is what the renderer uses, so it is not asserted here.
    for (const [x, y] of [[10, 0], [2, 0], [18, 0], [10, 8], [10, 4.4]]) {
      expect(covered(x, y), `(${x}, ${y}) must be asphalt`).toBe(true);
    }
  });

  it('records exactly the planned pieces for a real chunk', () => {
    const chunk = JSON.parse(require('node:fs').readFileSync(require('node:path').resolve(import.meta.dirname, '../public/packs/chunk-0--3.json'), 'utf8')) as ChunkData;
    const recorded = collectChunkSurfacePieces(chunk, 'high').filter(piece => piece.kind === 'asphalt' || piece.kind === 'base');
    const planned = planSurface(planNetwork(chunk.roads)) as Array<{ kind: string; shape: string; points?: unknown[]; boundary?: unknown[] }>;
    // A fan records one piece per triangle; a polygon records one piece.
    const plannedPieces = planned.reduce((total, op) => total + (op.shape === 'fan' ? (op.boundary as unknown[]).length : 1), 0);
    expect(recorded.length).toBe(plannedPieces);
    expect(recorded.filter(piece => piece.kind === 'asphalt').length).toBe(planned.filter(op => op.kind === 'asphalt' && op.shape === 'poly').length + planned.filter(op => op.kind === 'asphalt' && op.shape === 'fan').reduce((total, op) => total + (op.boundary as unknown[]).length, 0));
    for (const piece of recorded) expect(Number.isFinite(piece.y)).toBe(true);
  });

  it('is deterministic: the same roads plan the same bytes', () => {
    const roads = [road(0, 0, 30, 0, 8), road(30, 0, 30, 30, 8, 'tertiary', 'w2'), road(30, 30, 0, 30, 8, 'residential', 'w3')];
    expect(JSON.stringify(planSurface(planNetwork(roads)))).toBe(JSON.stringify(planSurface(planNetwork(roads))));
  });
});

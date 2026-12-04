import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildNetwork, buildRuns, collectTerminalServicePieces, serviceRunsNearTerminal,
  TERMINAL_SERVICE_RADIUS_M, type RecordedPiece, type TerminalServiceZone,
} from '../src/road-details';
import type { ChunkData } from '../src/data';

/**
 * 0.7.2 terminal service apron gate.
 *
 * The captain saw a black slab meeting the grass at the 皇庭广场 bay mouth: the OSM service
 * ways around the terminal had asphalt only (service is not in SIDEWALK_HIGHWAYS). This
 * gate pins the three new surfaces to the real 6 m way geometry:
 *   - only service runs inside 200 m are selected;
 *   - kerb inner/outer at half width + 0.02 / + 0.17;
 *   - narrow pavement from +0.17 to +0.17 + 1.25;
 *   - edge lines at half width − 0.32 with the 0.12 m paint width.
 */

const PACKS = resolve(import.meta.dirname, '../public/packs');
const read = (name: string) => JSON.parse(readFileSync(resolve(PACKS, name), 'utf8'));
const chunk = read('lg-chunk--5--20.json') as ChunkData;
const route = read('m198-inbound-route.json') as { stops: Array<{ anchorX?: number; anchorY?: number; x: number; y: number }> };
const stop = route.stops[0];
const zone: TerminalServiceZone = { x: stop.anchorX ?? stop.x, y: stop.anchorY ?? stop.y };

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const length2 = dx * dx + dy * dy;
  let t = length2 ? ((px - ax) * dx + (py - ay) * dy) / length2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/** Distance to the nearest point of the selected service runs (their centreline). */
function centrelineDistance(polyline: Array<{ x: number; y: number }>, x: number, y: number) {
  let best = Infinity;
  for (let index = 0; index < polyline.length - 1; index++) {
    const a = polyline[index], b = polyline[index + 1];
    best = Math.min(best, segmentDistance(x, y, a.x, a.y, b.x, b.y));
  }
  return best;
}

function distanceRange(pieces: RecordedPiece[], runs: ReturnType<typeof buildRuns>) {
  const lines = runs.map(run => run.points.map(point => ({ x: point.x, y: point.y })));
  let min = Infinity, max = -Infinity;
  for (const piece of pieces) {
    for (const point of piece.points) {
      let best = Infinity;
      for (const line of lines) best = Math.min(best, centrelineDistance(line, point.x, point.y));
      min = Math.min(min, best);
      max = Math.max(max, best);
    }
  }
  return { min, max };
}

describe('0.7.2 场站 200 m 内 service 段铺装', () => {
  const runs = buildRuns(buildNetwork(chunk.roads));
  const near = serviceRunsNearTerminal(runs, zone);
  const pieces = collectTerminalServicePieces(chunk, 'high', zone);

  it('只选场站 200 m 内的 service run', () => {
    expect(near.length).toBeGreaterThan(0);
    expect(near.every(run => run.highway === 'service')).toBe(true);
    expect(near.some(run => Math.max(...run.widths) === 6)).toBe(true);
    const far = serviceRunsNearTerminal(runs, { x: zone.x + 5000, y: zone.y });
    expect(far).toEqual([]);
    expect(serviceRunsNearTerminal(runs, null)).toEqual([]);
    expect(TERMINAL_SERVICE_RADIUS_M).toBe(200);
  });

  it('铺装、路缘、边线三样都真的生成，且按 6 m 路宽定位', () => {
    const byKind = (kind: string) => pieces.filter(piece => piece.kind === kind);
    const sidewalks = byKind('sidewalk');
    const kerbs = byKind('curb');
    const edges = byKind('white');
    expect(sidewalks.length).toBeGreaterThan(0);
    expect(kerbs.length).toBeGreaterThan(0);
    expect(edges.length).toBeGreaterThan(0);

    // Curb: inner edge halfWidth+0.02 = 3.02, outer halfWidth+0.17 = 3.17.
    const kerbRange = distanceRange(kerbs, near);
    expect(kerbRange.min).toBeGreaterThan(2.95);
    expect(kerbRange.max).toBeLessThan(3.25);

    // Pavement: 3.17 → 4.42 (1.25 m wide).
    const walkRange = distanceRange(sidewalks, near);
    expect(walkRange.min).toBeGreaterThan(3.1);
    expect(walkRange.max).toBeLessThan(4.5);

    // Edge lines: 6/2 − 0.32 = 2.68, paint width 0.12.
    const edgeRange = distanceRange(edges, near);
    expect(edgeRange.min).toBeGreaterThan(2.55);
    expect(edgeRange.max).toBeLessThan(2.82);
  });

  it('200 m 外不给铺装，场站外的 service 保持原样', () => {
    const farPieces = collectTerminalServicePieces(chunk, 'high', { x: zone.x + 5000, y: zone.y });
    expect(farPieces).toEqual([]);
    expect(collectTerminalServicePieces(chunk, 'high', null)).toEqual([]);
  });
});

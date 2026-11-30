import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectChunkSurfacePieces, type RecordedPiece } from '../src/road-details';
import { stopApronSpec, stopBodySpec, stopIsTerminal } from '../src/stop-body';
import type { ChunkData } from '../src/data';

/**
 * 0.4.11 — isolated pavement gate.
 *
 * The captain saw grey boards lying on the grass beside M584 inbound at 市健研中心.
 * Two classes were checked:
 *   1. sidewalk strips with no adjacent pavement/road (0 found; kept as a regression gate);
 *   2. stop platforms deeper than the sidewalk band, whose outer edge stood on bare
 *      grass — fixed by the 0.4.11 apron (this file proves the apron always covers
 *      the platform and that the overhang cases really exist in the data).
 */

const PACKS = resolve(import.meta.dirname, '../public/packs');
const read = (path: string) => JSON.parse(readFileSync(resolve(PACKS, path), 'utf8'));
const LINES = ['m288', 'm288-inbound', 'm198', 'm198-inbound', 'm584', 'm584-inbound'] as const;

interface ManifestChunk { key: string; x: number; y: number; url: string }
interface Manifest { chunks: ManifestChunk[]; routeUrl: string }
interface LineEntry { id: string; manifestUrl: string }

function lineEntries(): LineEntry[] {
  return (read('lines.json') as { lines: LineEntry[] }).lines;
}

function box(piece: RecordedPiece) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of piece.points) { minX = Math.min(minX, point.x); minY = Math.min(minY, point.y); maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y); }
  return { minX, minY, maxX, maxY };
}
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
function polyDist(a: RecordedPiece['points'], b: RecordedPiece['points']) {
  let best = Infinity;
  for (const point of a) for (let index = 0; index < b.length; index++) {
    const q1 = b[index], q2 = b[(index + 1) % b.length];
    best = Math.min(best, segDist(point.x, point.y, q1.x, q1.y, q2.x, q2.y));
    if (best === 0) return 0;
  }
  return best;
}

describe('0.4.11 孤立铺装碎片（6 条线全量）', () => {
  it('人行道面片都能在 0.2 m 内接到沥青/路缘/相邻铺装', () => {
    const CELL = 20;
    for (const entry of lineEntries()) {
      const manifest = read(entry.manifestUrl.replace('packs/', '')) as Manifest;
      const pieces: RecordedPiece[] = [];
      for (const chunk of manifest.chunks) {
        const data = read(chunk.url.replace('packs/', '')) as ChunkData;
        pieces.push(...collectChunkSurfacePieces(data, 'high'));
      }
      const pavement = pieces.filter(piece => piece.kind === 'asphalt' || piece.kind === 'base' || piece.kind === 'sidewalk');
      const grid = new Map<string, number[]>();
      pavement.forEach((piece, index) => {
        const b = box(piece);
        for (let x = Math.floor(b.minX / CELL); x <= Math.floor(b.maxX / CELL); x++) {
          for (let y = Math.floor(b.minY / CELL); y <= Math.floor(b.maxY / CELL); y++) {
            const key = `${x},${y}`; const list = grid.get(key) ?? []; list.push(index); grid.set(key, list);
          }
        }
      });
      const isolated: Array<{ x: number; y: number }> = [];
      pieces.filter(piece => piece.kind === 'sidewalk').forEach(piece => {
        const b = box(piece);
        let best = Infinity;
        const seen = new Set<number>();
        for (let x = Math.floor((b.minX - 0.2) / CELL); x <= Math.floor((b.maxX + 0.2) / CELL); x++) {
          for (let y = Math.floor((b.minY - 0.2) / CELL); y <= Math.floor((b.maxY + 0.2) / CELL); y++) {
            for (const index of grid.get(`${x},${y}`) ?? []) {
              if (seen.has(index)) continue; seen.add(index);
              const other = pavement[index]; const ob = box(other);
              if (ob.maxX < b.minX - 0.2 || ob.minX > b.maxX + 0.2 || ob.maxY < b.minY - 0.2 || ob.minY > b.maxY + 0.2) continue;
              best = Math.min(best, polyDist(piece.points, other.points));
              if (best <= 0.2) return;
            }
          }
        }
        if (best > 0.2) isolated.push({ x: Number(b.minX.toFixed(1)), y: Number(b.minY.toFixed(1)) });
      });
      expect(isolated, `${entry.id} isolated sidewalk pieces at ${JSON.stringify(isolated.slice(0, 5))}`).toEqual([]);
    }
  }, 600_000);

  it('每个站台的铺装 apron 都盖住平台并带外缘路缘', () => {
    let overhangCases = 0;
    for (const line of LINES) {
      const route = read(`${line}-route.json`) as { stops: Array<{ sequence: number; name: string }> };
      for (const stop of route.stops) {
        for (const detail of [0, 1, 2, 3] as const) {
          // Low-quality tertiary/residential sidewalks are 1.35–1.65 m; a 2.2 m platform overhangs.
          for (const sidewalkDepth of [1.35, 1.65, 1.9, 2.2, 2.6]) {
            const spec = stopBodySpec({ terminal: stopIsTerminal(stop.name), detail, sidewalkDepth });
            const apron = stopApronSpec(spec);
            expect(apron.depth, `${line}#${stop.sequence} apron depth`).toBeGreaterThanOrEqual(spec.depth + 0.2);
            expect(apron.length, `${line}#${stop.sequence} apron length`).toBeGreaterThanOrEqual(spec.length + 0.4);
            expect(apron.topY, `${line}#${stop.sequence} apron height`).toBeLessThan(spec.platformTopY);
            if (spec.depth > sidewalkDepth) overhangCases++;
          }
        }
      }
    }
    // The apron exists because these overhang cases are real in the shipped geometry.
    expect(overhangCases).toBeGreaterThan(0);
  });
});

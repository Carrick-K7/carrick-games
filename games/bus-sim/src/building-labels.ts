import type { BuildingBlock } from './data';

/**
 * 0.4.25 building labels come from the 500 m chunk data only.
 *
 * `build-packs.mjs` copies an OSM building's `name` (only when the way really has one)
 * into the chunk building record. A footprint may be carved into several pieces by the
 * road-surface subtraction, and a piece may land in a different chunk, so the runtime
 * cannot label raw records: the same OSM building would repeat. This module groups by
 * OSM way id, sums the piece areas, and keeps an area-weighted centroid. Nothing here
 * invents a name — an unnamed building is dropped.
 *
 * Pure (no DOM, no THREE) so the grouping/area rules can be unit-tested directly.
 */
export interface NamedBuilding {
  id: string;
  name: string;
  /** Area-weighted centroid of all loaded footprint pieces, local ENU metres. */
  x: number;
  y: number;
  /** Total loaded footprint area in square metres. */
  areaM2: number;
  height: number;
}

export interface NamedBuildingNear extends NamedBuilding {
  /** Straight-line distance from the queried point to the centroid, metres. */
  distanceM: number;
}

/** Unsigned area of a simple polygon via the shoelace formula; 0 for degenerate rings. */
export function polygonAreaM2(points: readonly { x: number; y: number }[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index], b = points[(index + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

/** Area-weighted centroid of a simple polygon; vertex mean for degenerate rings. */
export function polygonCentroid(points: readonly { x: number; y: number }[]): { x: number; y: number } {
  if (!points.length) return { x: 0, y: 0 };
  let twiceArea = 0, x = 0, y = 0;
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index], b = points[(index + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    twiceArea += cross;
    x += (a.x + b.x) * cross;
    y += (a.y + b.y) * cross;
  }
  if (Math.abs(twiceArea) < 1e-9) {
    return {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    };
  }
  return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
}

/**
 * Collapse the carved pieces of one chunk into one record per OSM building. The name is
 * taken from the largest piece (all pieces of a way carry the same tags; picking the
 * largest keeps a stray empty duplicate from erasing a real name) and the height is the
 * tallest piece. Pieces without a real `name` are skipped entirely.
 */
export function summarizeNamedBuildings(buildings: readonly BuildingBlock[]): NamedBuilding[] {
  const groups = new Map<string, NamedBuilding & { weightX: number; weightY: number; dominantArea: number }>();
  for (const building of buildings) {
    const name = typeof building.name === 'string' ? building.name.trim() : '';
    if (!name) continue;
    const area = polygonAreaM2(building.polygon);
    if (!(area > 0.01)) continue;
    const centroid = polygonCentroid(building.polygon);
    const existing = groups.get(building.id);
    if (!existing) {
      groups.set(building.id, {
        id: building.id, name, x: centroid.x, y: centroid.y, areaM2: area, height: building.height,
        weightX: centroid.x * area, weightY: centroid.y * area, dominantArea: area,
      });
      continue;
    }
    const weight = existing.areaM2 + area;
    existing.weightX += centroid.x * area;
    existing.weightY += centroid.y * area;
    existing.areaM2 = weight;
    existing.x = existing.weightX / weight;
    existing.y = existing.weightY / weight;
    existing.height = Math.max(existing.height, building.height);
    if (area > existing.dominantArea) { existing.name = name; existing.dominantArea = area; }
  }
  return [...groups.values()].map(({ weightX: _x, weightY: _y, dominantArea: _area, ...building }) => building);
}

/**
 * Runtime index over every loaded chunk of the active line. `addChunk` is called once per
 * fetched chunk (the scene dedupes fetches by chunk key); a building split across chunks
 * is merged by OSM way id so its label appears once with the summed footprint area.
 */
export class BuildingNameIndex {
  private readonly groups = new Map<string, NamedBuilding & { weightX: number; weightY: number; dominantArea: number }>();
  private readonly chunkKeys = new Set<string>();

  addChunk(key: string, buildings: readonly BuildingBlock[]): void {
    if (this.chunkKeys.has(key)) return;
    this.chunkKeys.add(key);
    for (const piece of summarizeNamedBuildings(buildings)) {
      const existing = this.groups.get(piece.id);
      if (!existing) {
        this.groups.set(piece.id, {
          ...piece, weightX: piece.x * piece.areaM2, weightY: piece.y * piece.areaM2, dominantArea: piece.areaM2,
        });
        continue;
      }
      const weight = existing.areaM2 + piece.areaM2;
      existing.weightX += piece.x * piece.areaM2;
      existing.weightY += piece.y * piece.areaM2;
      existing.areaM2 = weight;
      existing.x = existing.weightX / weight;
      existing.y = existing.weightY / weight;
      existing.height = Math.max(existing.height, piece.height);
      if (piece.areaM2 > existing.dominantArea) { existing.name = piece.name; existing.dominantArea = piece.areaM2; }
    }
  }

  /** Named buildings within `maxDistanceM` of the point, nearest first; never invents a name. */
  near(x: number, y: number, maxDistanceM = 400): NamedBuildingNear[] {
    const limit = Math.max(0, maxDistanceM);
    const found: NamedBuildingNear[] = [];
    for (const building of this.groups.values()) {
      const distanceM = Math.hypot(building.x - x, building.y - y);
      if (distanceM > limit) continue;
      found.push({
        id: building.id, name: building.name, x: building.x, y: building.y,
        areaM2: building.areaM2, height: building.height, distanceM,
      });
    }
    found.sort((a, b) => a.distanceM - b.distanceM || b.areaM2 - a.areaM2 || a.id.localeCompare(b.id));
    return found;
  }

  get size() { return this.groups.size; }
  get chunks() { return this.chunkKeys.size; }
}

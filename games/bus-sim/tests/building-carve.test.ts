/**
 * 0.4.14: nothing that exists only below ground may be drawn as a building, and no building
 * may stand on carriageway. Both are asserted against the committed packs (not the builder),
 * so a rebuild that forgets one of the two filters fails here before the audit numbers do.
 *
 * The underground rule is the same function the builders use (`scripts/geo.mjs`), and the
 * asphalt region comes from the same plan the renderer draws (`scripts/road-surface.mjs`),
 * so this test measures the two files against each other instead of restating one of them.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
// @ts-ignore — plain build-pipeline modules shared with the scripts on purpose.
import { asphaltPolygons, pointInPolygon as insideSurface, polygonBox } from '../scripts/road-surface.mjs';
// @ts-ignore — same.
import { isUndergroundBuilding } from '../scripts/geo.mjs';
// @ts-ignore — same.
import { pointInPolygon as insideBuilding } from '../scripts/polygon-clip.mjs';
import type { ChunkData } from '../src/data';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const read = (path: string) => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));

const GROUPS = [
  { id: 'm288', line: 'm288', database: 'data/snapshots/osm/m288-corridor.sqlite', driving: 'public/packs/driving.json' },
  { id: 'longgang', line: 'm198', database: 'data/snapshots/osm/longgang-corridor.sqlite', driving: 'public/packs/m198-driving.json' },
];

function chunkData(line: string): ChunkData[] {
  const registry = read('public/packs/lines.json') as { lines: Array<{ id: string; manifestUrl: string }> };
  const entry = registry.lines.find(item => item.id === line)!;
  const manifest = read(`public/${entry.manifestUrl}`) as { chunks: Array<{ url: string }> };
  return manifest.chunks.map(chunk => read(`public/${chunk.url}`) as ChunkData);
}

describe('0.4.14 building data invariants', () => {
  for (const group of GROUPS) {
    it(`${group.id}: no underground-only footprint is rendered as a building`, () => {
      const tags = new Map<string, Record<string, string>>();
      const db = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
      for (const row of db.prepare("SELECT id,tags FROM ways WHERE kind='building'").all() as Array<{ id: string; tags: string }>) tags.set(String(row.id), JSON.parse(row.tags));
      db.close();
      const offenders = new Set<string>();
      for (const data of chunkData(group.line)) {
        for (const building of data.buildings) if (isUndergroundBuilding(tags.get(building.id))) offenders.add(`${building.id} ${tags.get(building.id)?.name ?? ''}`);
      }
      expect([...offenders], 'underground-only footprints in the packs').toEqual([]);
    });

    it(`${group.id}: no rendered footprint overlaps drawn asphalt`, () => {
      const chunks = chunkData(group.line);
      const asphalt = chunks.flatMap(data => asphaltPolygons(data.roads).map(polygon => ({ points: polygon.points as Array<{ x: number; y: number }>, box: polygonBox(polygon.points) })));
      const offenders: string[] = [];
      let checked = 0;
      for (const data of chunks) {
        for (const building of data.buildings) {
          checked++;
          const box = polygonBox(building.polygon);
          for (const polygon of asphalt) {
            if (polygon.box.maxX < box.minX || polygon.box.minX > box.maxX || polygon.box.maxY < box.minY || polygon.box.minY > box.maxY) continue;
            // 1 m grid: the carve is analytic, so anything a whole square metre inside both is real.
            const step = 1;
            let hits = 0;
            for (let x = Math.max(box.minX, polygon.box.minX) + step / 2; x < Math.min(box.maxX, polygon.box.maxX); x += step) {
              for (let y = Math.max(box.minY, polygon.box.minY) + step / 2; y < Math.min(box.maxY, polygon.box.maxY); y += step) {
                if (insideBuilding(building.polygon, x, y) && insideSurface(polygon.points, x, y)) hits++;
              }
            }
            if (hits >= 1) offenders.push(`${building.id} @ chunk ${data.key} overlaps ${(hits * step * step).toFixed(0)} m²`);
            if (offenders.length > 8) break;
          }
          if (offenders.length > 8) break;
        }
        if (offenders.length > 8) break;
      }
      expect(checked).toBeGreaterThan(5_000);
      expect(offenders, offenders.join('; ')).toEqual([]);
    }, 180_000);
  }

  it('keeps every driving landmark above ground', () => {
    const db = new DatabaseSync(resolve(APP, 'data/snapshots/osm/m288-corridor.sqlite'), { readOnly: true });
    const tags = new Map<string, Record<string, string>>();
    for (const row of db.prepare("SELECT id,tags FROM ways WHERE kind='building'").all() as Array<{ id: string; tags: string }>) tags.set(String(row.id), JSON.parse(row.tags));
    db.close();
    const landmarks = (read('public/packs/driving.json') as { landmarks: Array<{ id: string; name: string }> }).landmarks;
    // 0.4.19 restored the >=5 contract with real above-ground additions.
    expect(landmarks.length, 'M288 named landmarks').toBeGreaterThanOrEqual(5);
    for (const landmark of landmarks) expect(isUndergroundBuilding(tags.get(landmark.id)), `${landmark.name} must be above ground`).toBe(false);
  });
});

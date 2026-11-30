import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { scanOsmPbf } from './osm-pbf.mjs';
import { gcjToWgs } from './geo.mjs';

const APP = resolve(import.meta.dirname, '..');
const PBF = process.env.BUS_OSM_PBF || '/root/projects/carrick-games-data/geofabrik/china/2026-11-29/china-latest.osm.pbf';
const lines = ['m288', 'm198', 'm584'].map(id => {
  const raw = JSON.parse(readFileSync(resolve(APP, `data/snapshots/amap/${id}-outbound.raw.json`), 'utf8'));
  return { id, buslines: raw.buslines.map(line => line.polyline.split(';').filter(Boolean).map(pair => {
    const [lng, lat] = pair.split(',').map(Number);
    return gcjToWgs({ lng, lat });
  })) };
});
const bbox = { south: 90, north: -90, west: 180, east: -180 };
for (const line of lines) for (const polyline of line.buslines) for (const point of polyline) {
  bbox.south = Math.min(bbox.south, point.lat); bbox.north = Math.max(bbox.north, point.lat);
  bbox.west = Math.min(bbox.west, point.lng); bbox.east = Math.max(bbox.east, point.lng);
}
const pad = 0.01;
bbox.south -= pad; bbox.north += pad; bbox.west -= pad; bbox.east += pad;
console.log('bbox', JSON.stringify(bbox));

function nearestMetres(point, polyline) {
  let best = Infinity;
  const scale = Math.cos(point.lat * Math.PI / 180);
  for (let i = 1; i < polyline.length; i += 1) {
    const a = polyline[i - 1], b = polyline[i];
    const ax = (a.lng - point.lng) * 111320 * scale, ay = (a.lat - point.lat) * 110540;
    const bx = (b.lng - point.lng) * 111320 * scale, by = (b.lat - point.lat) * 110540;
    const dx = bx - ax, dy = by - ay, length2 = dx * dx + dy * dy;
    let t = length2 ? -(ax * dx + ay * dy) / length2 : 0;
    t = Math.max(0, Math.min(1, t));
    best = Math.min(best, Math.hypot(ax + dx * t, ay + dy * t));
  }
  return best;
}

const trees = [], lamps = [];
const started = Date.now();
await scanOsmPbf(PBF, items => {
  for (const item of items) {
    if (item.type !== 'node' || !item.tags) continue;
    const lat = item.lat, lng = item.lon ?? item.lng;
    if (lat < bbox.south || lat > bbox.north || lng < bbox.west || lng > bbox.east) continue;
    const isTree = item.tags.natural === 'tree';
    const isLamp = item.tags.highway === 'street_lamp';
    if (!isTree && !isLamp) continue;
    const node = { id: String(item.id), lng, lat, tags: isTree ? { natural: 'tree' } : { highway: 'street_lamp' } };
    (isTree ? trees : lamps).push(node);
  }
});
console.log('scan seconds', ((Date.now() - started) / 1000).toFixed(1), 'trees', trees.length, 'lamps', lamps.length);

const byLine = {};
for (const line of lines) {
  const count = { trees: 0, lamps: 0, within30: 0, within50: 0 };
  const near = { trees: [], lamps: [] };
  for (const [kind, list] of [['trees', trees], ['lamps', lamps]]) {
    for (const node of list) {
      let best = Infinity;
      for (const polyline of line.buslines) best = Math.min(best, nearestMetres(node, polyline));
      if (best <= 50) { count[kind] += 1; count.within50 += 1; near[kind].push({ ...node, distance: +best.toFixed(1) }); }
      if (best <= 30) count.within30 += 1;
    }
  }
  byLine[line.id] = count;
  writeFileSync(resolve(APP, `data/snapshots/osm/${line.id}-furniture.gcj.json`), JSON.stringify({ line: line.id, trees: near.trees, lamps: near.lamps }, null, 1));
}
console.log(JSON.stringify(byLine));
writeFileSync(resolve(APP, 'data/snapshots/osm/furniture-scan-summary.json'), JSON.stringify({ fetchedAt: new Date().toISOString(), pbf: PBF, bbox, counts: byLine, totals: { trees: trees.length, lamps: lamps.length } }, null, 1));

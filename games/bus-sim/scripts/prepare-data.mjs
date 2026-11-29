import { createReadStream, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { scanOsmPbf } from './osm-pbf.mjs';
import { gcjToWgs, localReference, toLocal } from './geo.mjs';
import { GROUPS, LINES, linesOfGroup } from './lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const PBF = resolve(process.env.BUS_OSM_PBF || '/root/projects/carrick-games-data/geofabrik/china/2026-11-29/china-latest.osm.pbf');

/** Parse one frozen Amap busline into GCJ-02 and WGS84 coordinates. */
export function parseAmapLine(raw, select = {}) {
  let line;
  if (select.startStop && select.endStop) {
    line = raw.buslines?.find(item => item.start_stop === select.startStop && item.end_stop === select.endStop);
    if (!line) throw new Error(`Line ${select.startStop} → ${select.endStop} is missing from the Amap snapshot`);
  } else {
    line = raw.buslines?.[select.lineIndex ?? 0];
    if (!line) throw new Error(`Amap snapshot has no busline at index ${select.lineIndex ?? 0}`);
  }
  if (select.stops !== undefined && line.busstops?.length !== select.stops) throw new Error(`Expected ${select.stops} stops, got ${line.busstops?.length}`);
  const parse = value => {
    const [lng, lat] = value.split(',').map(Number);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) throw new Error('Invalid Amap coordinate');
    return { lng, lat };
  };
  const polylineGcj = line.polyline.split(';').map(parse);
  const stopsGcj = line.busstops.map(stop => ({ id: stop.id, name: stop.name, sequence: Number(stop.sequence), ...parse(stop.location) }));
  stopsGcj.forEach((stop, index) => { if (stop.sequence !== index + 1) throw new Error(`Non-contiguous stop order at ${index}`); });
  return {
    id: line.id, name: line.name, distanceMeters: Number(line.distance) * 1000,
    polylineGcj, stopsGcj,
    polyline: polylineGcj.map(gcjToWgs),
    stops: stopsGcj.map(stop => ({ ...stop, ...gcjToWgs(stop) })),
  };
}

export function corridorBounds(lines, padding = 0.005) {
  const points = lines.flatMap(line => [...line.polyline, ...line.stops]);
  return {
    south: Math.min(...points.map(p => p.lat)) - padding,
    north: Math.max(...points.map(p => p.lat)) + padding,
    west: Math.min(...points.map(p => p.lng)) - padding,
    east: Math.max(...points.map(p => p.lng)) + padding,
  };
}

function inside(node, bounds) {
  return node.lat >= bounds.south && node.lat <= bounds.north && node.lon >= bounds.west && node.lon <= bounds.east;
}

export function normalizeOsmNode(item, origin) {
  const local = toLocal({ lng: item.lon, lat: item.lat }, origin);
  return { id: String(item.id), lat: item.lat, lng: item.lon, ...local, tags: item.tags || {} };
}

/** 100 m cell set covering a buffer around the group's route polylines. */
export function corridorCells(lines, origin, { bufferM = 700, cellM = 100 } = {}) {
  const cells = new Set();
  const pad = bufferM + cellM;
  const markSegment = (a, b) => {
    const minX = Math.floor((Math.min(a.x, b.x) - pad) / cellM), maxX = Math.floor((Math.max(a.x, b.x) + pad) / cellM);
    const minY = Math.floor((Math.min(a.y, b.y) - pad) / cellM), maxY = Math.floor((Math.max(a.y, b.y) + pad) / cellM);
    const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
    for (let cx = minX; cx <= maxX; cx++) for (let cy = minY; cy <= maxY; cy++) {
      const px = (cx + 0.5) * cellM, py = (cy + 0.5) * cellM;
      const t = length2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / length2)) : 0;
      if (Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t)) <= bufferM + cellM * 0.7072) cells.add(`${cx},${cy}`);
    }
  };
  for (const line of lines) {
    const local = line.polyline.map(point => toLocal(point, origin));
    for (let index = 1; index < local.length; index++) markSegment(local[index - 1], local[index]);
  }
  return cells;
}

async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function scan(pbf, onItems) {
  let count = 0;
  await scanOsmPbf(pbf, items => {
    onItems(items); count += items.length;
    if (count % 5000000 < items.length) console.log(`Parsed ${count} OSM objects`);
  });
  return count;
}

function createDatabase(path, bounds, lines, metadata) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
    CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE nodes(id TEXT PRIMARY KEY, lat REAL NOT NULL, lng REAL NOT NULL, x REAL NOT NULL, y REAL NOT NULL, tags TEXT NOT NULL);
    CREATE TABLE ways(id TEXT PRIMARY KEY, refs TEXT NOT NULL, tags TEXT NOT NULL, kind TEXT NOT NULL);
    CREATE INDEX ways_kind ON ways(kind);
  `);
  const insert = db.prepare('INSERT INTO metadata(key,value) VALUES(?,?)');
  for (const [key, value] of Object.entries(metadata)) insert.run(key, String(value));
  return db;
}

/**
 * Build the OSM corridor database and the normalized Amap snapshots of one line group.
 * `bbox` groups keep the historical M288 selection (every way with a node in the
 * padded bounding box); `buffer` groups select by 100 m cells around the routes so a
 * 50 km two-line corridor stays the size of the 15 km M288 corridor.
 */
export async function prepareData(groupId = 'm288') {
  const group = GROUPS[groupId];
  if (!group) throw new Error(`Unknown line group ${groupId}`);
  const lines = linesOfGroup(groupId);
  const parsed = lines.map(line => ({ line, rawText: readFileSync(resolve(APP, line.raw), 'utf8') }));
  for (const item of parsed) item.value = parseAmapLine(JSON.parse(item.rawText), item.line.select);
  const originLine = lines.find(line => line.id === group.originFrom) ?? lines[0];
  const origin = localReference(parsed.find(item => item.line.id === originLine.id).value.polyline);
  const bounds = corridorBounds(parsed.map(item => item.value));
  const cells = group.corridor.mode === 'buffer' ? corridorCells(parsed.map(item => item.value), origin, group.corridor) : null;
  const sourceHashes = Object.fromEntries(parsed.map(item => [item.line.id, createHash('sha256').update(item.rawText).digest('hex')]));
  const pbfHash = await hashFile(PBF);
  const nodes = new Map(), ways = new Map();
  const selectNode = item => {
    if (!inside(item, bounds)) return false;
    if (!cells) return true;
    const local = toLocal({ lng: item.lon, lat: item.lat }, origin);
    return cells.has(`${Math.floor(local.x / group.corridor.cellM)},${Math.floor(local.y / group.corridor.cellM)}`);
  };
  console.log(`Pass 1: select corridor nodes and referenced ways (group=${groupId}, mode=${group.corridor.mode}, bounds=${JSON.stringify(bounds)})`);
  await scan(PBF, items => {
    for (const item of items) {
      if (item.type === 'node' && selectNode(item)) {
        const node = normalizeOsmNode(item, origin);
        nodes.set(node.id, node);
      } else if (item.type === 'way' && (item.tags?.highway || item.tags?.building || item.tags?.landuse || item.tags?.natural)) {
        if (item.refs.some(ref => nodes.has(String(ref)))) ways.set(String(item.id), { id: String(item.id), refs: item.refs.map(String), tags: item.tags, kind: item.tags.highway ? 'road' : item.tags.building ? 'building' : 'land' });
      }
    }
  });
  if (!nodes.size || !ways.size) throw new Error(`Corridor selection is empty: ${nodes.size} nodes, ${ways.size} ways`);
  const required = new Set();
  for (const way of ways.values()) for (const ref of way.refs) if (!nodes.has(ref)) required.add(ref);
  console.log(`Pass 2: fill ${required.size} nodes for ${ways.size} selected ways`);
  await scan(PBF, items => {
    for (const item of items) {
      const id = String(item.id);
      if (item.type === 'node' && required.has(id)) {
        nodes.set(id, normalizeOsmNode(item, origin));
        required.delete(id);
      }
    }
  });
  if (required.size) console.warn(`${required.size} referenced nodes lie outside the China extract and remain unresolved`);
  const databasePath = resolve(APP, group.database);
  const tempPath = `${databasePath}.tmp`;
  const metadata = {
    schemaVersion: 1, source: 'Geofabrik China extract', sourceUrl: 'https://download.geofabrik.de/asia/china.html',
    pbfPath: PBF, pbfSha256: pbfHash, bounds: JSON.stringify(bounds), origin: JSON.stringify(origin),
  };
  if (group.corridor.mode === 'bbox') {
    Object.assign(metadata, { amapSha256: sourceHashes[lines[0].id], lineId: parsed[0].value.id });
  } else {
    Object.assign(metadata, {
      group: groupId, lines: lines.map(line => line.id).join(','), amapSha256: JSON.stringify(sourceHashes),
      bufferM: String(group.corridor.bufferM), cellM: String(group.corridor.cellM),
    });
  }
  const db = createDatabase(tempPath, bounds, parsed.map(item => item.value), metadata);
  const insertNode = db.prepare('INSERT INTO nodes(id,lat,lng,x,y,tags) VALUES(?,?,?,?,?,?)');
  const insertWay = db.prepare('INSERT INTO ways(id,refs,tags,kind) VALUES(?,?,?,?)');
  db.exec('BEGIN');
  for (const node of nodes.values()) insertNode.run(node.id, node.lat, node.lng, node.x, node.y, JSON.stringify(node.tags));
  for (const way of ways.values()) insertWay.run(way.id, JSON.stringify(way.refs), JSON.stringify(way.tags), way.kind);
  db.exec('COMMIT'); db.close();
  if (!resolve(tempPath).startsWith(resolve(APP, 'data/snapshots/osm'))) throw new Error('Unsafe database output path');
  renameSync(tempPath, databasePath);
  for (const item of parsed) {
    const normalized = group.corridor.mode === 'bbox'
      ? { ...item.value, origin, bounds }
      : { ...item.value, origin, bounds, group: groupId };
    writeFileSync(resolve(APP, item.line.normalized), JSON.stringify(normalized, null, 2) + '\n');
    console.log(`Wrote ${item.line.normalized}`);
  }
  const summary = {
    group: groupId, database: databasePath, bytes: statSync(databasePath).size,
    nodes: nodes.size, ways: ways.size, lines: lines.map(line => line.id),
    sourceHashes, pbfSha256: pbfHash, bounds,
    ...(cells ? { cells: cells.size, bufferM: group.corridor.bufferM } : {}),
  };
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const index = process.argv.indexOf('--group');
  await prepareData(index >= 0 ? process.argv[index + 1] : 'm288');
}

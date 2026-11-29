import { createReadStream, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import osmPbfParser from 'osm-pbf-parser';
import { localReference, parseAmapLine, toLocal } from './geo.mjs';

const APP = resolve(import.meta.dirname, '..');
const AMAP = resolve(APP, 'data/snapshots/amap/m288-outbound.raw.json');
const PBF = resolve(process.env.BUS_OSM_PBF || '/root/projects/carrick-games-data/geofabrik/china/2026-11-29/china-latest.osm.pbf');
const OUT = resolve(APP, 'data/snapshots/osm/m288-corridor.sqlite');
const TEMP = resolve(APP, 'data/snapshots/osm/m288-corridor.sqlite.tmp');

export function corridorBounds(line, padding = 0.005) {
  const points = [...line.polyline, ...line.stops];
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

async function hashFile(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

async function scan(pbf, onItems) {
  const input = createReadStream(pbf), parser = osmPbfParser();
  let count = 0;
  await new Promise((resolve, reject) => {
    parser.on('data', items => {
      onItems(items); count += items.length;
      if (count % 5000000 < items.length) console.log(`Parsed ${count} OSM objects`);
    });
    parser.on('end', resolve); parser.on('error', reject); input.on('error', reject);
    input.pipe(parser);
  });
  return count;
}

function createDatabase(path, bounds, line, rawHash, pbfHash) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
    CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE nodes(id TEXT PRIMARY KEY, lat REAL NOT NULL, lng REAL NOT NULL, x REAL NOT NULL, y REAL NOT NULL, tags TEXT NOT NULL);
    CREATE TABLE ways(id TEXT PRIMARY KEY, refs TEXT NOT NULL, tags TEXT NOT NULL, kind TEXT NOT NULL);
    CREATE INDEX ways_kind ON ways(kind);
  `);
  const insert = db.prepare('INSERT INTO metadata(key,value) VALUES(?,?)');
  for (const [key, value] of Object.entries({
    schemaVersion: 1, source: 'Geofabrik China extract', sourceUrl: 'https://download.geofabrik.de/asia/china.html',
    pbfPath: PBF, pbfSha256: pbfHash, amapSha256: rawHash, bounds: JSON.stringify(bounds),
    lineId: line.id, origin: JSON.stringify(localReference(line.polyline)),
  })) insert.run(key, String(value));
  return db;
}

export async function prepareData() {
  const rawText = readFileSync(AMAP, 'utf8'), raw = JSON.parse(rawText), line = parseAmapLine(raw);
  const rawHash = createHash('sha256').update(rawText).digest('hex');
  const pbfHash = await hashFile(PBF);
  const bounds = corridorBounds(line), origin = localReference(line.polyline);
  const nodes = new Map(), ways = new Map();
  console.log('Pass 1: select corridor nodes and referenced ways', bounds);
  await scan(PBF, items => {
    for (const item of items) {
      if (item.type === 'node' && inside(item, bounds)) {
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
  const db = createDatabase(TEMP, bounds, line, rawHash, pbfHash);
  const insertNode = db.prepare('INSERT INTO nodes(id,lat,lng,x,y,tags) VALUES(?,?,?,?,?,?)');
  const insertWay = db.prepare('INSERT INTO ways(id,refs,tags,kind) VALUES(?,?,?,?)');
  db.exec('BEGIN');
  for (const node of nodes.values()) insertNode.run(node.id, node.lat, node.lng, node.x, node.y, JSON.stringify(node.tags));
  for (const way of ways.values()) insertWay.run(way.id, JSON.stringify(way.refs), JSON.stringify(way.tags), way.kind);
  db.exec('COMMIT'); db.close();
  if (!resolve(TEMP).startsWith(resolve(APP, 'data/snapshots/osm'))) throw new Error('Unsafe database output path');
  renameSync(TEMP, OUT);
  const normalized = { ...line, origin, bounds };
  writeFileSync(resolve(APP, 'data/snapshots/amap/m288-outbound.normalized.json'), JSON.stringify(normalized, null, 2) + '\n');
  console.log(JSON.stringify({ database: OUT, bytes: statSync(OUT).size, nodes: nodes.size, ways: ways.size, rawHash, pbfHash, bounds }, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  await prepareData();
}

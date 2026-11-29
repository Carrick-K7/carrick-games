import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { nearestOnPolyline, pointAtDistance, polylineLength } from './geo.mjs';
import { buildRoadNetwork, candidateEdges } from './road-network.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const route = JSON.parse(readFileSync(resolve(PACKS, 'm288-route.json'), 'utf8'));
const manifestPath = resolve(PACKS, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const db = new DatabaseSync(resolve(APP, 'data/snapshots/osm/m288-corridor.sqlite'), { readOnly: true });
const nodeRows = db.prepare('SELECT id,lat,lng,x,y,tags FROM nodes').all();
const wayRows = db.prepare('SELECT id,refs,tags,kind FROM ways').all();
const nodes = new Map(nodeRows.map(row => [String(row.id), { ...row, id: String(row.id), tags: JSON.parse(row.tags) }]));
const ways = wayRows.map(row => ({ ...row, id: String(row.id), refs: JSON.parse(row.refs), tags: JSON.parse(row.tags) }));
db.close();

const sha = text => createHash('sha256').update(text).digest('hex');
const save = (path, value) => {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  writeFileSync(path, text);
  return { bytes: Buffer.byteLength(text), sha256: sha(text) };
};
const total = polylineLength(route.points);
const totalDistanceLimit = total - 20;
const distanceOf = (x, y) => nearestOnPolyline({ x, y }, route.points).mileage;
const at = distance => pointAtDistance(route.points, distance);
const round = (value, digits = 1) => Number(value.toFixed(digits));
const closePolygon = points => {
  if (!points.length) return points;
  const first = points[0], last = points.at(-1);
  return Math.hypot(first.x - last.x, first.y - last.y) > 0.01 ? [...points, first] : points;
};

// These IDs are fixed from the corridor extract. Names are copied verbatim from
// OSM `name`/`name:zh`; the builder never invents a landmark name.
const LANDMARK_IDS = new Set([
  '1342039937', // 坂田站
  '1336774230', // 贝尔路站
  '1336774229', // 华为站
  '387362581',  // 维也纳酒店
  '387362587',  // 世纪华茂百货
  '1444974518', // 江南时代广场
  '1337933853', // 岗头站
  '1183516124', // 翰宇创新产业大楼
  '1343691271', // 竹村站
]);
const HEIGHT_BY_KIND = { train_station: 12, hotel: 42, office: 36, commercial: 24, retail: 18, apartments: 30, yes: 18 };
const landmarkHeight = tags => {
  const height = Number.parseFloat(tags.height);
  if (Number.isFinite(height) && height > 0) return { height: Math.min(300, height), source: 'OSM height' };
  const levels = Number.parseFloat(tags['building:levels']);
  if (Number.isFinite(levels) && levels > 0) return { height: Math.min(300, levels * 3), source: 'OSM building:levels × 3m 推定' };
  const kind = tags.tourism || tags.amenity || tags.office || tags.building;
  return { height: HEIGHT_BY_KIND[kind] ?? 18, source: 'OSM 无高度，按类型体块推定' };
};
const landmarks = [];
for (const way of ways) {
  if (way.kind !== 'building' || !LANDMARK_IDS.has(way.id)) continue;
  const points = way.refs.map(id => nodes.get(id)).filter(Boolean).map(point => ({ x: point.x, y: point.y }));
  if (points.length < 4) continue;
  const center = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }), { x: 0, y: 0 });
  const name = way.tags['name:zh'] || way.tags.name;
  if (!name) continue;
  const kind = way.tags.tourism || way.tags.amenity || way.tags.office || way.tags.building || 'yes';
  const measured = landmarkHeight(way.tags);
  landmarks.push({
    id: way.id, name, nameZh: way.tags['name:zh'] || null, kind,
    mileage: round(distanceOf(center.x, center.y), 1),
    x: round(center.x, 1), y: round(center.y, 1),
    height: round(measured.height, 1), heightSource: measured.source,
    polygon: closePolygon(points.map(point => ({ x: round(point.x, 1), y: round(point.y, 1) }))),
  });
}
landmarks.sort((a, b) => a.mileage - b.mileage);
if (landmarks.length !== LANDMARK_IDS.size) throw new Error(`Expected ${LANDMARK_IDS.size} landmarks, got ${landmarks.length}`);

// OSM traffic-signal nodes within 80 m of the bus lane. Nearby nodes are one
// intersection; their timing is not in OSM, so a documented fixed cycle is used.
const rawSignals = [];
for (const node of nodes.values()) {
  if (node.tags.highway !== 'traffic_signals') continue;
  const hit = nearestOnPolyline({ x: node.x, y: node.y }, route.points);
  if (hit.distance > 80) continue;
  rawSignals.push({ id: node.id, x: node.x, y: node.y, mileage: hit.mileage, distance: hit.distance });
}
rawSignals.sort((a, b) => a.mileage - b.mileage || a.id.localeCompare(b.id));
const groups = [];
for (const signal of rawSignals) {
  const current = groups.at(-1);
  if (!current || signal.mileage - current.mileage > 50 || Math.hypot(signal.x - current.x, signal.y - current.y) > 60) {
    groups.push({ ...signal, ids: [signal.id], count: 1 });
  } else {
    current.ids.push(signal.id);
    current.mileage = (current.mileage * current.count + signal.mileage) / (current.count + 1);
    current.x = (current.x * current.count + signal.x) / (current.count + 1);
    current.y = (current.y * current.count + signal.y) / (current.count + 1);
    current.count += 1;
  }
}
const signals = groups.filter(group => group.mileage < totalDistanceLimit).map((group, index) => {
  const point = at(group.mileage);
  return {
    id: group.ids.join('+'), routeDistance: round(group.mileage, 1),
    stopLineDistance: round(Math.max(0, group.mileage - 8), 1),
    x: round(point.x, 1), y: round(point.y, 1),
    heading: round(point.heading, 5),
    // Deterministic staggering only; not observed timing.
    offsetSeconds: (index * 11 + 7) % 60,
    source: 'OSM traffic_signals position; phase timing 推定',
  };
});
if (!signals.length) throw new Error('No traffic signals found near the M288 lane');

// Speed limits follow the actual matched road direction. OSM maxspeed is used
// where present; otherwise the existing highway-class profile is the fallback.
const network = buildRoadNetwork(ways.filter(way => way.kind === 'road'), nodeRows.map(row => ({
  id: row.id, x: row.x, y: row.y, tags: JSON.parse(row.tags),
})));
const speedLimits = [];
for (let distance = 0; distance < total; distance += 10) {
  const point = at(distance);
  const hit = candidateEdges(network, point, point.heading, 1)[0];
  if (!hit || hit.distance > 60) continue;
  const maxspeed = Number.parseFloat(hit.edge.wayTags.maxspeed);
  const limitKmh = Math.min(60, Number.isFinite(maxspeed) && maxspeed >= 10 ? maxspeed : hit.edge.profile.maxspeed);
  const source = Number.isFinite(maxspeed) && maxspeed >= 10 ? 'OSM maxspeed' : 'highway-class fallback';
  const previous = speedLimits.at(-1);
  if (previous && previous.limitKmh === limitKmh && previous.source === source) previous.end = Math.min(total, distance + 10);
  else speedLimits.push({ start: distance, end: Math.min(total, distance + 10), limitKmh, source });
}
if (!speedLimits.length) throw new Error('No speed limits found along the M288 lane');
for (const interval of speedLimits) {
  interval.start = round(interval.start, 1); interval.end = round(interval.end, 1); interval.limitKmh = round(interval.limitKmh, 1);
}
const signalTiming = {
  cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2,
  crossGreenSeconds: 25, crossAmberSeconds: 2,
  source: '推定：OSM 只有信号灯位置，没有配时；采用 60 秒固定周期（主路绿 28s / 黄 3s / 全红 2s / 横路绿 25s / 横路黄 2s），偏移按交叉口序号确定性分配',
};
const driving = {
  schemaVersion: 1, routeId: 'm288', totalDistanceMeters: round(total, 1),
  basis: {
    speedLimits: 'OSM maxspeed where tagged; otherwise highway-class fallback, capped at 60 km/h for the bus',
    signals: 'OSM traffic_signals positions grouped within 25 m along the lane; timing is an explicit default, not surveyed',
    landmarks: 'OSM named building polygons, fixed IDs; names copied from OSM; missing heights are inferred by kind',
  },
  signalTiming, signals, speedLimits, landmarks,
};
const receipt = save(resolve(PACKS, 'driving.json'), driving);
const updated = { ...manifest, drivingUrl: 'packs/driving.json', drivingBytes: receipt.bytes, drivingSha256: receipt.sha256 };
const manifestReceipt = save(manifestPath, updated);
// The version manifest is written by build-packs before the driving pack exists;
// keep its runtime receipt in sync with the final public manifest.
const versionPath = resolve(APP, 'data/manifest.json');
const version = JSON.parse(readFileSync(versionPath, 'utf8'));
version.runtime = { manifest: 'public/packs/manifest.json', bytes: manifestReceipt.bytes, sha256: manifestReceipt.sha256 };
writeFileSync(versionPath, `${JSON.stringify(version, null, 2)}\n`);
console.log(JSON.stringify({
  landmarks: landmarks.map(item => ({ name: item.name, mileage: item.mileage, height: item.height, heightSource: item.heightSource })),
  signals: signals.length, speedLimits: speedLimits.length, distanceMeters: driving.totalDistanceMeters,
  drivingBytes: receipt.bytes, drivingSha256: receipt.sha256,
}, null, 2));

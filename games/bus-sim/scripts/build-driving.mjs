import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isUndergroundBuilding, nearestOnPolyline, pointAtDistance, polylineLength } from './geo.mjs';
import { buildRoadNetwork, candidateEdges } from './road-network.mjs';
import { GROUPS, LINES } from './lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const sha = text => createHash('sha256').update(text).digest('hex');
const save = (path, value) => {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  writeFileSync(path, text);
  return { bytes: Buffer.byteLength(text), sha256: sha(text) };
};
const round = (value, digits = 1) => Number(value.toFixed(digits));
const closePolygon = points => {
  if (!points.length) return points;
  const first = points[0], last = points.at(-1);
  return Math.hypot(first.x - last.x, first.y - last.y) > 0.01 ? [...points, first] : points;
};
const HEIGHT_BY_KIND = { train_station: 12, hotel: 42, office: 36, commercial: 24, retail: 18, apartments: 30, yes: 18 };
const landmarkHeight = tags => {
  const height = Number.parseFloat(tags.height);
  if (Number.isFinite(height) && height > 0) return { height: Math.min(300, height), source: 'OSM height' };
  const levels = Number.parseFloat(tags['building:levels']);
  if (Number.isFinite(levels) && levels > 0) return { height: Math.min(300, levels * 3), source: 'OSM building:levels × 3m 推定' };
  const kind = tags.tourism || tags.amenity || tags.office || tags.building;
  return { height: HEIGHT_BY_KIND[kind] ?? 18, source: 'OSM 无高度，按类型体块推定' };
};

// M288 keeps its reviewed fixed landmark set. The two new lines have no reviewed list,
// so they take up to nine real named OSM buildings spread along the matched route;
// names are copied verbatim and missing heights stay explicitly inferred.
function fixedLandmarks(line, ways, nodes, distanceOf) {
  const landmarks = [];
  const skippedUnderground = [];
  let found = 0;
  for (const way of ways) {
    if (way.kind !== 'building' || !line.landmarkIds.includes(way.id)) continue;
    found++;
    // A metro station tagged `location=underground` has no above-ground volume to build:
    // it must not become a 12 m block (and a rooftop name plate) standing on the lane.
    if (isUndergroundBuilding(way.tags)) { skippedUnderground.push(way.tags['name:zh'] || way.tags.name || way.id); continue; }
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
  // Every reviewed id must still exist in OSM; underground-only ones are reported, not drawn.
  if (found !== line.landmarkIds.length) throw new Error(`Expected ${line.landmarkIds.length} reviewed landmark ids, found ${found}`);
  if (skippedUnderground.length) console.log(`Skipped underground-only landmarks: ${skippedUnderground.join(', ')}`);
  return landmarks;
}

// Generic OSM apartment blocks ("2座", "40栋", "A栋") are real names but useless as
// skyline landmarks; the derived set prefers named hotels/offices/malls/stations.
const GENERIC_BUILDING_NAME = /^(?:[0-9０-９一二三四五六七八九十百]+[栋座幢号]|[A-Za-z]\d*[栋座幢]?|\d+)$/u;
const LANDMARK_NAME = /(大厦|中心|广场|酒店|花园|学校|医院|公园|车站|站|城|园区|大楼|银行|公司|厅|馆|局|苑|阁|府|庭|湾|里|汇)/u;
const LANDMARK_KIND_PRIORITY = { hotel: 5, train_station: 5, office: 4, commercial: 3, retail: 2, yes: 2, apartments: 1, residential: 1 };

function derivedLandmarks(ways, nodes, routePoints, routeTotal, count = 9) {
  const candidates = [];
  for (const way of ways) {
    if (way.kind !== 'building') continue;
    const name = way.tags['name:zh'] || way.tags.name;
    if (!name || GENERIC_BUILDING_NAME.test(name) || /^[0-9０-９一二三四五六七八九十百]+[栋座幢]/u.test(name)) continue;
    if (way.tags.location === 'underground' || Number.parseFloat(way.tags.layer) < 0) continue;
    const kind = way.tags.tourism || way.tags.amenity || way.tags.office || way.tags.building || 'yes';
    if (!LANDMARK_NAME.test(name) && !(kind in LANDMARK_KIND_PRIORITY && kind !== 'apartments' && kind !== 'residential')) continue;
    const points = way.refs.map(id => nodes.get(id)).filter(Boolean).map(point => ({ x: point.x, y: point.y }));
    if (points.length < 4) continue;
    const center = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }), { x: 0, y: 0 });
    const hit = nearestOnPolyline(center, routePoints);
    if (hit.distance > 220 || hit.mileage > routeTotal - 10) continue;
    const measured = landmarkHeight(way.tags);
    candidates.push({
      id: way.id, name, nameZh: way.tags['name:zh'] || null, kind,
      mileage: round(hit.mileage, 1), distance: hit.distance,
      x: round(center.x, 1), y: round(center.y, 1),
      height: round(measured.height, 1), heightSource: measured.source,
      priority: LANDMARK_KIND_PRIORITY[kind] ?? 2,
      polygon: closePolygon(points.map(point => ({ x: round(point.x, 1), y: round(point.y, 1) }))),
    });
  }
  if (!candidates.length) throw new Error('No usable named OSM buildings near the route for landmarks');
  // One landmark per equal mileage bucket, best-known kind first, so the skyline is
  // spread along the whole line instead of clustering downtown.
  const buckets = Array.from({ length: count }, () => null);
  for (const candidate of candidates) {
    const bucket = Math.min(count - 1, Math.floor(candidate.mileage / routeTotal * count));
    const score = candidate.priority * 1000 + Math.min(candidate.height, 150) - candidate.distance * 0.1;
    if (!buckets[bucket] || score > buckets[bucket].score) buckets[bucket] = { ...candidate, score };
  }
  return buckets.filter(Boolean).map(({ score, priority, distance, ...item }) => item);
}

export function buildDriving(lineId = 'm288') {
  const line = LINES[lineId];
  if (!line) throw new Error(`Unknown line ${lineId}`);
  const group = GROUPS[line.group];
  const route = JSON.parse(readFileSync(resolve(APP, 'public', line.routeUrl), 'utf8'));
  const manifestPath = resolve(APP, 'public', line.manifestUrl);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const db = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
  const nodeRows = db.prepare('SELECT id,lat,lng,x,y,tags FROM nodes').all();
  const wayRows = db.prepare('SELECT id,refs,tags,kind FROM ways').all();
  const nodes = new Map(nodeRows.map(row => [String(row.id), { ...row, id: String(row.id), tags: JSON.parse(row.tags) }]));
  const ways = wayRows.map(row => ({ ...row, id: String(row.id), refs: JSON.parse(row.refs), tags: JSON.parse(row.tags) }));
  db.close();
  const total = polylineLength(route.points);
  const totalDistanceLimit = total - 20;
  const distanceOf = (x, y) => nearestOnPolyline({ x, y }, route.points).mileage;
  const at = distance => pointAtDistance(route.points, distance);

  const landmarks = line.landmarkIds?.length
    ? fixedLandmarks(line, ways, nodes, distanceOf)
    : derivedLandmarks(ways, nodes, route.points, total);

  // OSM traffic-signal nodes within 80 m of the bus lane. Nearby nodes are one
  // intersection; their timing is not in OSM, so a documented fixed cycle is used.
  const rawSignals = [];
  for (const node of nodes.values()) {
    if (node.tags.highway !== 'traffic_signals') continue;
    const hit = nearestOnPolyline({ x: node.x, y: node.y }, route.points);
    // A signal on the start line would make the bus wait before the first metre; keep
    // the gate meaningful and ignore the terminal-area signals (<30 m).
    if (hit.distance > 80 || hit.mileage < 30) continue;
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
  if (!signals.length) throw new Error(`No traffic signals found near the ${lineId} lane`);

  // Speed limits follow the actual matched road direction. OSM maxspeed is used
  // where present; otherwise the existing highway-class profile is the fallback.
  const network = buildRoadNetwork(ways.filter(way => way.kind === 'road'), nodeRows.map(row => ({
    id: row.id, x: row.x, y: row.y, tags: JSON.parse(row.tags),
  })));
  // 0.4.23：把每个路口处的车行道宽度写进信号记录，运行期停止线/斑马线按它裁横向范围。
  for (const signal of signals) {
    const hit = candidateEdges(network, { x: signal.x, y: signal.y }, signal.heading, 1)[0];
    const width = hit && hit.distance <= 40 && Number.isFinite(hit.edge.profile.width) ? hit.edge.profile.width : 11.4;
    signal.roadWidthM = round(Math.min(30, Math.max(6, width)), 1);
  }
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
  if (!speedLimits.length) throw new Error(`No speed limits found along the ${lineId} lane`);
  for (const interval of speedLimits) {
    interval.start = round(interval.start, 1); interval.end = round(interval.end, 1); interval.limitKmh = round(interval.limitKmh, 1);
  }
  const signalTiming = {
    cycleSeconds: 60, greenSeconds: 28, amberSeconds: 3, allRedSeconds: 2,
    crossGreenSeconds: 25, crossAmberSeconds: 2,
    source: '推定：OSM 只有信号灯位置，没有配时；采用 60 秒固定周期（主路绿 28s / 黄 3s / 全红 2s / 横路绿 25s / 横路黄 2s），偏移按交叉口序号确定性分配',
  };
  const driving = {
    schemaVersion: 1, routeId: line.id, totalDistanceMeters: round(total, 1),
    basis: {
      speedLimits: 'OSM maxspeed where tagged; otherwise highway-class fallback, capped at 60 km/h for the bus',
      signals: 'OSM traffic_signals positions grouped within 25 m along the lane; timing is an explicit default, not surveyed',
      landmarks: line.landmarkIds?.length
        ? 'OSM named building polygons, fixed IDs; names copied from OSM; missing heights are inferred by kind'
        : 'OSM named building polygons within 220 m, evenly spread along the route; names copied from OSM; missing heights are inferred by kind',
    },
    signalTiming, signals, speedLimits, landmarks,
  };
  const receipt = save(resolve(APP, 'public', line.drivingUrl), driving);
  const updated = { ...manifest, drivingUrl: line.drivingUrl, drivingBytes: receipt.bytes, drivingSha256: receipt.sha256 };
  const manifestReceipt = save(manifestPath, updated);
  if (group.versionManifest && line.id === group.originFrom) {
    // The version manifest is written by build-packs before the driving pack exists;
    // keep its runtime receipt in sync with the final public manifest.
    const versionPath = resolve(APP, 'data/manifest.json');
    const version = JSON.parse(readFileSync(versionPath, 'utf8'));
    version.runtime = { manifest: `public/${line.manifestUrl}`, bytes: manifestReceipt.bytes, sha256: manifestReceipt.sha256 };
    writeFileSync(versionPath, `${JSON.stringify(version, null, 2)}\n`);
  }
  const summary = {
    line: line.id, stops: route.stops.length, landmarks: landmarks.length, signals: signals.length,
    speedLimits: speedLimits.length, distanceMeters: driving.totalDistanceMeters,
    drivingBytes: receipt.bytes, drivingSha256: receipt.sha256,
  };
  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const index = process.argv.indexOf('--line');
  const requested = index >= 0 ? process.argv[index + 1] : 'm288';
  if (requested === 'all') for (const id of Object.keys(LINES)) buildDriving(id);
  else buildDriving(requested);
}

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { chunkKey, isUndergroundBuilding, localReference, pointAtDistance, toLocal } from './geo.mjs';
import { attachStops, buildRoadNetwork, candidateEdges, matchPolyline, matchedRoutePoints, roadProfile } from './road-network.mjs';
import { asphaltPolygons, polygonBox } from './road-surface.mjs';
import { convexParts, subtractPolygons } from './polygon-clip.mjs';
import { GROUPS, LINES, linesOfGroup } from './lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
/** 4 x 4 500 m chunks per network bundle = 2 km x 2 km (0.5.0 M2). */
export const BUNDLE_AXIS_CHUNKS = 4;

export function splitWayAtY(way, nodes, nodeById, y, nodeId) {
  for (let index = 1; index < way.refs.length; index++) {
    const a = nodeById.get(String(way.refs[index - 1])), b = nodeById.get(String(way.refs[index]));
    if (!a || !b || Math.abs(b.y - a.y) < 0.01) continue;
    if ((a.y - y) * (b.y - y) > 0) continue;
    const t = (y - a.y) / (b.y - a.y);
    if (t < 0 || t > 1) continue;
    const node = { id: nodeId, x: a.x + (b.x - a.x) * t, y, tags: {} };
    way.refs.splice(index, 0, nodeId);
    nodeById.set(nodeId, node); nodes.push(node);
    return node;
  }
  throw new Error(`Connector split failed on way ${way.id} at y=${y}`);
}

/**
 * Add the documented Amap-derived connectors of every line in the group. Each connector
 * is split into the OSM carriageways it joins and becomes a real 6 m service way, so the
 * matched lane and the rendered asphalt share one geometry instead of a hidden overlay.
 */
export function addInferredConnectors(lines, ways, nodes, nodeById) {
  const added = [];
  const seen = new Set();
  for (const line of lines) {
    for (const spec of line.connectors ?? []) {
      if (seen.has(spec.id)) continue;
      seen.add(spec.id);
      if (spec.fromNode && spec.toNode) {
        const a = nodeById.get(String(spec.fromNode)), b = nodeById.get(String(spec.toNode));
        if (!a || !b) throw new Error(`Connector nodes ${spec.fromNode}/${spec.toNode} are missing`);
        ways.push({
          id: spec.id, refs: [String(a.id), String(b.id)], kind: 'road',
          tags: {
            highway: spec.highway, width: String(spec.width), lanes: '1', oneway: 'yes',
            name: spec.name, [`${line.id}:source`]: 'amap-inferred',
          },
        });
        added.push({
          id: spec.id, note: spec.note, source: 'amap-inferred', lineId: line.id,
          from: { x: Number(a.x.toFixed(2)), y: Number(a.y.toFixed(2)) },
          to: { x: Number(b.x.toFixed(2)), y: Number(b.y.toFixed(2)) },
          lengthM: Number(Math.hypot(b.x - a.x, b.y - a.y).toFixed(2)),
        });
        continue;
      }
      const aWay = ways.find(way => String(way.id) === spec.aWay);
      const bWay = ways.find(way => String(way.id) === spec.bWay);
      if (!aWay || !bWay) throw new Error(`Connector ways ${spec.aWay}/${spec.bWay} are missing`);
      const a = splitWayAtY(aWay, nodes, nodeById, spec.y, `${spec.id}-a`);
      const b = splitWayAtY(bWay, nodes, nodeById, spec.y, `${spec.id}-b`);
      ways.push({
        id: spec.id, refs: [a.id, b.id], kind: 'road',
        tags: {
          highway: spec.highway, width: String(spec.width), lanes: '1', oneway: 'yes',
          name: spec.name, [`${line.id}:source`]: 'amap-inferred',
        },
      });
      added.push({
        id: spec.id, note: spec.note, source: 'amap-inferred', lineId: line.id,
        from: { x: Number(a.x.toFixed(2)), y: Number(a.y.toFixed(2)) },
        to: { x: Number(b.x.toFixed(2)), y: Number(b.y.toFixed(2)) },
        lengthM: Number(Math.hypot(b.x - a.x, b.y - a.y).toFixed(2)),
      });
    }
  }
  return added;
}

/**
 * The Amap schematic cuts corners at junctions. Matching with the raw per-point heading
 * lets a 10 m corner cut hug the side road it crosses (M288 inbound at 五和大道/清丽路,
 * which cost a ~1 km U-turn detour). A ±2-point moving average keeps the heading on the
 * carriageway the line actually follows without moving any snap point.
 */
export function smoothedHeadings(points, radius = 2) {
  return points.map((point, index) => {
    let x = 0, y = 0, count = 0;
    for (let cursor = Math.max(0, index - radius); cursor <= Math.min(points.length - 1, index + radius); cursor++) {
      x += points[cursor].x; y += points[cursor].y; count++;
    }
    return { x: x / count, y: y / count };
  });
}

function sha(text) { return createHash('sha256').update(text).digest('hex'); }
function save(path, value, pretty = false) {
  const text = JSON.stringify(value, null, pretty ? 2 : 0) + '\n';
  mkdirSync(resolve(path, '..'), { recursive: true }); writeFileSync(path, text);
  return { bytes: Buffer.byteLength(text), sha256: sha(text) };
}
/** Absolute ring area in m² (shoelace), used only for the carve log. */
function polygonAreaOf(points) {
  let total = 0;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    total += points[previous].x * points[index].y - points[index].x * points[previous].y;
  }
  return Math.abs(total) / 2;
}
function buildingHeight(tags) {
  if (Number.isFinite(Number.parseFloat(tags.height))) return Math.max(2, Math.min(300, Number.parseFloat(tags.height)));
  if (Number.isFinite(Number.parseFloat(tags['building:levels']))) return Math.max(3, Math.min(300, Number.parseFloat(tags['building:levels']) * 3));
  return tags.building === 'apartments' ? 18 : 9;
}

/**
 * Shared stop platforms: one platform per physical stop when two base lines name it the
 * same. Opposite directions never merge — a real stop pair has a kerb on each side of the
 * road, and the reverse row needs its own platform on its own side.
 */
function mergeStopEntries(entries) {
  const merged = [];
  for (const entry of entries) {
    const hit = merged.find(item => item.lineName !== entry.lineName
      && item.direction === entry.direction
      && item.name === entry.name
      && Math.hypot(item.x - entry.x, item.y - entry.y) < 40);
    if (hit) { hit.ids.push(entry.id); continue; }
    merged.push({ ...entry, ids: [entry.id] });
  }
  return merged;
}


/** Split a straight plan segment at 500 m chunk borders (Liang–Barsky per chunk). */
function chunkSplitSegment(a, b) {
  const pieces = [];
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
  const dx = b.x - a.x, dy = b.y - a.y;
  for (let gx = Math.floor(minX / 500); gx <= Math.floor((maxX - 1e-9) / 500); gx++) {
    for (let gy = Math.floor(minY / 500); gy <= Math.floor((maxY - 1e-9) / 500); gy++) {
      const x0 = gx * 500, x1 = x0 + 500, y0 = gy * 500, y1 = y0 + 500;
      let t0 = 0, t1 = 1, ok = true;
      const p = [-dx, dx, -dy, dy];
      const q = [a.x - x0, x1 - a.x, a.y - y0, y1 - a.y];
      for (let index = 0; index < 4; index++) {
        if (p[index] === 0) { if (q[index] < 0) { ok = false; break; } continue; }
        const r = q[index] / p[index];
        if (p[index] < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; }
        else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; }
      }
      if (!ok || t1 - t0 < 1e-9) continue;
      pieces.push({
        key: `${gx},${gy}`,
        a: { x: a.x + dx * t0, y: a.y + dy * t0 },
        b: { x: a.x + dx * t1, y: a.y + dy * t1 },
      });
    }
  }
  return pieces;
}
export function buildPacks(groupId = 'm288') {
  const group = GROUPS[groupId];
  if (!group) throw new Error(`Unknown line group ${groupId}`);
  const lines = linesOfGroup(groupId);
  // Several directions of one base line share the corridor but not the kerb side.
  const multiBaseLines = new Set(lines.map(line => line.lineId)).size > 1;
  const sources = lines.map(line => ({
    line,
    normalized: JSON.parse(readFileSync(resolve(APP, line.normalized), 'utf8')),
  }));
  const origin = sources[0].normalized.origin ?? localReference(sources[0].normalized.polyline);
  const db = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
  const nodeRows = db.prepare('SELECT id,lat,lng,x,y,tags FROM nodes').all();
  const nodes = nodeRows.map(row => ({ ...row, tags: JSON.parse(row.tags) }));
  const wayRows = db.prepare('SELECT id,refs,tags,kind FROM ways').all();
  const ways = wayRows.map(row => ({ ...row, refs: JSON.parse(row.refs), tags: JSON.parse(row.tags) }));
  const metadata = Object.fromEntries(db.prepare('SELECT key,value FROM metadata').all().map(row => [row.key, row.value]));
  db.close();
  const nodeById = new Map(nodes.map(node => [String(node.id), node]));
  const inferredConnectors = addInferredConnectors(lines, ways, nodes, nodeById);
  const nodeMap = new Map(nodes.map(node => [String(node.id), node]));
  const network = buildRoadNetwork(ways.filter(way => way.kind === 'road'), nodes);
  console.log(`Directed graph: ${network.edges.length} edges for group ${groupId} (${lines.map(line => line.id).join(', ')})`);
  const chunkMap = new Map();
  // Building footprints are collected first: every chunk's carriageway has to exist before a
  // footprint can be carved, because a building filed in one chunk can stand on a road that
  // another chunk draws (the 500 m split is not a building boundary).
  const buildingRecords = [];
  const chunk = key => {
    if (!chunkMap.has(key)) chunkMap.set(key, { key, roads: [], buildings: [], stops: [] });
    return chunkMap.get(key);
  };
  for (const way of ways) {
    const points = way.refs.map(id => nodeMap.get(id)).filter(Boolean);
    if (way.kind === 'road') {
      const profile = roadProfile(way.tags);
      if (!profile) continue;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        // Split every road segment at the 500 m chunk boundaries. Filing a segment under its
        // midpoint used to leave up to 250 m of carriageway inside a chunk whose own sidewalk
        // builder could not see it — the light "slab over the road" at M288 8,435 m and M584
        // 11,855 m. Per-chunk clipping keeps road and kerb data in the same chunk.
        for (const piece of chunkSplitSegment(a, b)) {
          chunk(piece.key).roads.push({
            wayId: String(way.id),
            a: piece.a, b: piece.b, width: profile.width,
            highway: profile.highway, source: profile.source,
            oneway: profile.oneway !== 0,
            lanes: profile.forward + profile.backward,
            laneWidth: profile.laneWidth,
          });
        }
      }
    } else if (way.kind === 'building' && points.length >= 4) {
      if (group.dataQuality?.skipUndergroundBuildings && isUndergroundBuilding(way.tags)) continue;
      buildingRecords.push({ wayId: String(way.id), points: points.map(point => ({ x: point.x, y: point.y })), height: buildingHeight(way.tags), name: typeof way.tags.name === 'string' && way.tags.name.trim() ? way.tags.name.trim() : undefined });
    }
  }
  // Building against carriageway: the corridor has 532 podium/service-road overlaps, and the
  // map audit fails any rendered footprint standing on drawn asphalt. The index holds every
  // chunk's visible carriageway polygon, so the subtraction is global, not chunk-local.
  const asphaltIndex = new Map();
  const indexCell = 20;
  const indexKey = (x, y) => `${Math.floor(x / indexCell)},${Math.floor(y / indexCell)}`;
  for (const value of chunkMap.values()) {
    for (const polygon of asphaltPolygons(value.roads)) {
      // Junction fans are star-shaped: index their convex pieces so the subtraction is exact.
      for (const piece of convexParts(polygon.points)) {
      const box = polygonBox(piece);
      const entry = { points: piece, box };
      for (let x = Math.floor(box.minX / indexCell); x <= Math.floor(box.maxX / indexCell); x++) {
        for (let y = Math.floor(box.minY / indexCell); y <= Math.floor(box.maxY / indexCell); y++) {
          const key = `${x},${y}`;
          const list = asphaltIndex.get(key);
          if (list) list.push(entry); else asphaltIndex.set(key, [entry]);
        }
      }
      }
    }
  }
  const overlappingAsphalt = box => {
    const found = [];
    const seen = new Set();
    for (let x = Math.floor(box.minX / indexCell); x <= Math.floor(box.maxX / indexCell); x++) {
      for (let y = Math.floor(box.minY / indexCell); y <= Math.floor(box.maxY / indexCell); y++) {
        for (const entry of asphaltIndex.get(`${x},${y}`) ?? []) {
          if (seen.has(entry)) continue;
          seen.add(entry);
          if (entry.box.maxX < box.minX || entry.box.minX > box.maxX || entry.box.maxY < box.minY || entry.box.minY > box.maxY) continue;
          found.push(entry.points);
        }
      }
    }
    return found;
  };
  let carvedBuildings = 0, carvedAreaM2 = 0, droppedBuildings = 0;
  for (const record of buildingRecords) {
    const closed = record.points.slice();
    const first = closed[0], last = closed.at(-1);
    if (Math.hypot(first.x - last.x, first.y - last.y) > 0.01) closed.push(first);
    const box = polygonBox(closed);
    const clips = overlappingAsphalt(box);
    if (!clips.length) {
      const center = closed.reduce((sum, point) => ({ x: sum.x + point.x / closed.length, y: sum.y + point.y / closed.length }), { x: 0, y: 0 });
      chunk(chunkKey(center)).buildings.push({ id: record.wayId, polygon: closed, height: record.height, source: 'osm', ...(record.name ? { name: record.name } : {}) });
      continue;
    }
    const pieces = subtractPolygons(closed, clips, { minAreaM2: 0.05 }).map(piece => {
      const ring = piece.slice();
      const px = ring[0], py = ring.at(-1);
      if (Math.hypot(px.x - py.x, px.y - py.y) > 0.01) ring.push({ x: px.x, y: px.y });
      return ring;
    });
    if (!pieces.length) { droppedBuildings++; continue; }
    const before = polygonAreaOf(closed), after = pieces.reduce((sum, piece) => sum + polygonAreaOf(piece), 0);
    carvedBuildings++; carvedAreaM2 += Math.max(0, before - after);
    for (const piece of pieces) {
      const center = piece.reduce((sum, point) => ({ x: sum.x + point.x / piece.length, y: sum.y + point.y / piece.length }), { x: 0, y: 0 });
      chunk(chunkKey(center)).buildings.push({ id: record.wayId, polygon: piece, height: record.height, source: 'osm', ...(record.name ? { name: record.name } : {}) });
    }
  }
  console.log(`Building/road carve: ${carvedBuildings} footprints trimmed by ${carvedAreaM2.toFixed(1)} m2, ${droppedBuildings} dropped entirely`);
  const routes = [];
  const allStopEntries = [];
  for (const { line, normalized } of sources) {
    const sourcePoints = normalized.polyline.map(point => toLocal(point, origin));
    const match = matchPolyline(network, sourcePoints, smoothedHeadings(sourcePoints), { maxDistance: group.matchRadiusM ?? 100, candidateLimit: group.matchCandidates ?? 4, perWayLimit: group.matchPerWay ?? 0, debug: Boolean(process.env.BUS_MATCH_DEBUG) });
    const route = matchedRoutePoints(match);
    const stops = attachStops(normalized, route.lane, origin).map(stop => {
      // The stop coordinate stays the Amap coordinate. The anchor is the bus-lane
      // point at the same mileage, so the rendered platform can sit on the right
      // kerb of the lane the bus actually uses instead of being re-snapped to an
      // arbitrary nearby road (a side street or the opposite carriageway).
      const anchor = pointAtDistance(route.lane, stop.routeDistance);
      const hit = candidateEdges(network, anchor, anchor.heading, 1)[0];
      return {
        ...stop,
        anchorX: Number(anchor.x.toFixed(3)), anchorY: Number(anchor.y.toFixed(3)),
        laneWidth: hit?.edge.profile.laneWidth ?? 3.5,
      };
    });
    const firstDistance = stops[0].routeDistance, lastDistance = stops.at(-1).routeDistance;
    const snappedDistanceMeters = lastDistance - firstDistance;
    const distanceDelta = Math.abs(snappedDistanceMeters - normalized.distanceMeters) / normalized.distanceMeters;
    if (distanceDelta > 0.03) throw new Error(`${line.id} snapped distance ${(snappedDistanceMeters / 1000).toFixed(3)}km differs from Amap by ${(distanceDelta * 100).toFixed(1)}%`);
    routes.push({ line, normalized, match, route, stops, snappedDistanceMeters, distanceDelta });
    for (const stop of stops) {
      const at = toLocal(stop, origin);
      allStopEntries.push({
        id: stop.id, name: stop.name, sequence: stop.sequence, x: at.x, y: at.y,
        lineName: line.name, direction: line.direction,
        routeDistance: stop.routeDistance, anchorX: stop.anchorX, anchorY: stop.anchorY, laneWidth: stop.laneWidth,
      });
    }
  }
  const chunkStops = multiBaseLines ? mergeStopEntries(allStopEntries) : allStopEntries;
  for (const stop of chunkStops) {
    const { lineName, direction, ids, ...rest } = stop;
    // Single-base-line groups keep the historical stop payload byte-for-byte; the reverse
    // direction only adds its own entries. Multi-line groups keep the shared `line`/`ids`
    // fields the runtime already reads.
    chunk(chunkKey(stop)).stops.push(multiBaseLines ? { ...rest, ids, line: lineName } : rest);
  }
  mkdirSync(PACKS, { recursive: true });
  const chunkEntries = [];
  const chunkValues = new Map();
  for (const [key, value] of [...chunkMap].sort()) {
    const prefix = lines[0].chunkPrefix;
    const name = `${prefix}-${key.replace(',', '-')}.json`, file = resolve(PACKS, name);
    const receipt = save(file, value);
    const [x, y] = key.split(',').map(Number);
    chunkEntries.push({ key, x, y, url: `packs/${name}`, ...receipt });
    chunkValues.set(key, value);
  }
  /**
   * 0.5.0 M2 bundles: a 2 km x 2 km network unit (4 x 4 500 m chunks) that carries the
   * unchanged chunk payloads. This is a transport change only — `packs/<chunk>.json`
   * stays byte-identical and remains the fallback path, and the runtime still streams
   * by 500 m chunk. Slots with no chunk are simply absent, so sparse edges get small packs.
   */
  const bundleEntries = [];
  const bundleMap = new Map();
  for (const entry of chunkEntries) {
    const gx = Math.floor(entry.x / BUNDLE_AXIS_CHUNKS), gy = Math.floor(entry.y / BUNDLE_AXIS_CHUNKS);
    const key = `${gx},${gy}`;
    if (!bundleMap.has(key)) bundleMap.set(key, []);
    bundleMap.get(key).push(entry);
  }
  for (const [key, entries] of [...bundleMap].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
    const prefix = lines[0].chunkPrefix;
    const name = `${prefix}-bundle-${key.replace(',', '-')}.json`, file = resolve(PACKS, name);
    const receipt = save(file, { schemaVersion: 1, key, chunkSize: 500, chunks: entries.map(entry => chunkValues.get(entry.key)) });
    bundleEntries.push({ key, url: `packs/${name}`, chunks: entries.map(entry => entry.key), ...receipt });
    for (const entry of entries) entry.bundle = key;
  }
  const routeFiles = [];
  for (const item of routes) {
    const { line, route, stops, normalized, snappedDistanceMeters } = item;
    const connectors = inferredConnectors
      .filter(connector => connector.lineId === line.id)
      // Single-line pack sets keep the historical route-JSON shape byte-for-byte.
      .map(({ lineId, ...connector }) => (multiBaseLines ? { ...connector, lineId } : connector));
    const routeValue = {
      schemaVersion: 1, id: line.id, name: line.name, origin,
      sourceDistanceMeters: normalized.distanceMeters, snappedDistanceMeters,
      points: route.lane, centerPoints: route.center, amapReference: item.normalized.polyline.map(point => toLocal(point, origin)),
      stops, wayIds: route.wayIds, inferredConnectors: connectors,
    };
    const routeReceipt = save(resolve(APP, 'public', line.routeUrl), routeValue);
    const manifest = {
      schemaVersion: 1, project: 'Carrick Bus Sim', line: line.name, direction: line.direction,
      title: line.title, routeUrl: line.routeUrl, routeBytes: routeReceipt.bytes, routeSha256: routeReceipt.sha256,
      chunkSize: 500, chunks: chunkEntries, bundles: bundleEntries,
      attribution: '© OpenStreetMap contributors · ODbL 1.0 | 线路与站点：高德地图',
    };
    const manifestReceipt = save(resolve(APP, 'public', line.manifestUrl), manifest, true);
    routeFiles.push({ line, route: routeValue, manifest, manifestReceipt });
  }
  if (group.versionManifest) {
    const item = routes.find(entry => entry.line.id === group.originFrom) ?? routes[0];
    const line = item.line, receipt = routeFiles.find(entry => entry.line.id === line.id)?.manifestReceipt;
    const version = {
      schemaVersion: 1, project: 'Carrick Bus Sim', line: line.name, direction: line.direction,
      sources: {
        amap: { file: line.raw, sha256: metadata.amapSha256 },
        geofabrik: { sourceUrl: 'https://download.geofabrik.de/asia/china.html', sha256: metadata.pbfSha256, database: group.database },
      },
      coordinateSystems: { amap: 'GCJ-02', osm: 'WGS84', runtime: 'local ENU metres' },
      generator: 'build-packs.mjs v2', routeMatching: 'global directed-road matching v2',
      route: { sourceDistanceMeters: item.normalized.distanceMeters, snappedDistanceMeters: item.snappedDistanceMeters, distanceDelta: item.distanceDelta, stops: item.stops.length, wayIds: item.route.wayIds },
      runtime: { manifest: `public/${line.manifestUrl}`, ...{ bytes: receipt.bytes, sha256: receipt.sha256 } },
    };
    save(resolve(APP, 'data/manifest.json'), version, true);
  }
  const summary = {
    group: groupId, lines: routes.map(item => ({
      id: item.line.id, stops: item.stops.length, sourceKm: Number((item.normalized.distanceMeters / 1000).toFixed(3)),
      snappedKm: Number((item.snappedDistanceMeters / 1000).toFixed(3)), distanceDelta: item.distanceDelta,
      routePoints: item.route.lane.length, wayIds: item.route.wayIds.length,
    })),
    chunks: chunkEntries.length, chunkBytes: chunkEntries.reduce((sum, item) => sum + item.bytes, 0),
    bundles: bundleEntries.length, bundleBytes: bundleEntries.reduce((sum, item) => sum + item.bytes, 0),
    graphEdges: network.edges.length, sharedStops: chunkStops.length,
    ...(lines.length > 1 ? { sharedWays: routes.reduce((acc, item, index) => index === 0 ? new Set(item.route.wayIds) : new Set([...acc].filter(id => item.route.wayIds.includes(id))), new Set()).size } : {}),
  };
  console.log(JSON.stringify(summary, null, 2));
  return { chunkEntries, routes: routeFiles, summary };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const index = process.argv.indexOf('--group');
  buildPacks(index >= 0 ? process.argv[index + 1] : 'm288');
}

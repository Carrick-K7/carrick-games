import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { chunkKey, localReference, pointAtDistance, polylineLength, toLocal } from './geo.mjs';
import { attachStops, buildRoadNetwork, candidateEdges, matchPolyline, matchedRoutePoints, roadProfile } from './road-network.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');

// The Amap M288 outbound polyline turns around on 坂雪岗大道 at local y=-5255
// (southbound carriageway to northbound carriageway). OSM maps the two
// carriageways but not the median opening, so a pure OSM match detours 80 m
// south to the roundabout and back. The connector below is derived from the
// Amap line; it is the only synthetic road byte in the frozen corridor.
const AMAP_INFERRED_CONNECTORS = [{
  id: 'm288-amap-uturn-1',
  aWay: '776892286',
  bWay: '797641303',
  y: -5255,
  highway: 'service',
  width: 6,
  note: '高德 M288 去程在此掉头；OSM 缺中央开口连接段，按高德线补 6 m 宽连接段',
}];

function splitWayAtY(way, nodes, nodeById, y, nodeId) {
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

function addInferredConnectors(ways, nodes, nodeById) {
  const added = [];
  for (const spec of AMAP_INFERRED_CONNECTORS) {
    const aWay = ways.find(way => String(way.id) === spec.aWay);
    const bWay = ways.find(way => String(way.id) === spec.bWay);
    if (!aWay || !bWay) throw new Error(`Connector ways ${spec.aWay}/${spec.bWay} are missing`);
    const a = splitWayAtY(aWay, nodes, nodeById, spec.y, `${spec.id}-a`);
    const b = splitWayAtY(bWay, nodes, nodeById, spec.y, `${spec.id}-b`);
    ways.push({
      id: spec.id, refs: [a.id, b.id], kind: 'road',
      tags: {
        highway: spec.highway, width: String(spec.width), lanes: '1', oneway: 'yes',
        name: '坂雪岗大道掉头（高德线补）', 'm288:source': 'amap-inferred',
      },
    });
    added.push({
      id: spec.id, note: spec.note, source: 'amap-inferred',
      from: { x: Number(a.x.toFixed(2)), y: Number(a.y.toFixed(2)) },
      to: { x: Number(b.x.toFixed(2)), y: Number(b.y.toFixed(2)) },
      lengthM: Number(Math.hypot(b.x - a.x, b.y - a.y).toFixed(2)),
    });
  }
  return added;
}

function sha(text) { return createHash('sha256').update(text).digest('hex'); }
function save(path, value, pretty = false) {
  const text = JSON.stringify(value, null, pretty ? 2 : 0) + '\n';
  mkdirSync(resolve(path, '..'), { recursive: true }); writeFileSync(path, text);
  return { bytes: Buffer.byteLength(text), sha256: sha(text) };
}
function buildingHeight(tags) {
  if (Number.isFinite(Number.parseFloat(tags.height))) return Math.max(2, Math.min(300, Number.parseFloat(tags.height)));
  if (Number.isFinite(Number.parseFloat(tags['building:levels']))) return Math.max(3, Math.min(300, Number.parseFloat(tags['building:levels']) * 3));
  return tags.building === 'apartments' ? 18 : 9;
}

export function buildPacks() {
  const line = JSON.parse(readFileSync(resolve(APP, 'data/snapshots/amap/m288-outbound.normalized.json'), 'utf8'));
  const db = new DatabaseSync(resolve(APP, 'data/snapshots/osm/m288-corridor.sqlite'), { readOnly: true });
  const nodeRows = db.prepare('SELECT id,lat,lng,x,y,tags FROM nodes').all();
  const nodes = nodeRows.map(row => ({ ...row, tags: JSON.parse(row.tags) }));
  const wayRows = db.prepare('SELECT id,refs,tags,kind FROM ways').all();
  const ways = wayRows.map(row => ({ ...row, refs: JSON.parse(row.refs), tags: JSON.parse(row.tags) }));
  const metadata = Object.fromEntries(db.prepare('SELECT key,value FROM metadata').all().map(row => [row.key, row.value]));
  db.close();
  const origin = line.origin || localReference(line.polyline);
  const nodeById = new Map(nodes.map(node => [String(node.id), node]));
  const inferredConnectors = addInferredConnectors(ways, nodes, nodeById);
  const nodeMap = new Map(nodes.map(node => [String(node.id), node]));
  const sourcePoints = line.polyline.map(point => toLocal(point, origin));
  const network = buildRoadNetwork(ways.filter(way => way.kind === 'road'), nodes);
  console.log(`Directed graph: ${network.edges.length} edges; matching ${sourcePoints.length} Amap points`);
  const match = matchPolyline(network, sourcePoints);
  const route = matchedRoutePoints(match);
  const stops = attachStops(line, route.lane, origin).map(stop => {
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
  const distanceDelta = Math.abs(snappedDistanceMeters - line.distanceMeters) / line.distanceMeters;
  if (distanceDelta > 0.03) throw new Error(`Snapped distance ${(snappedDistanceMeters / 1000).toFixed(3)}km differs from Amap by ${(distanceDelta * 100).toFixed(1)}%`);
  const chunkMap = new Map();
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
        const a = points[i - 1], b = points[i], mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        chunk(chunkKey(mid)).roads.push({
          wayId: String(way.id),
          a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, width: profile.width,
          highway: profile.highway, source: profile.source,
          oneway: profile.oneway !== 0,
          lanes: profile.forward + profile.backward,
          laneWidth: profile.laneWidth,
        });
      }
    } else if (way.kind === 'building' && points.length >= 4) {
      const polygon = points.map(point => ({ x: point.x, y: point.y }));
      const first = polygon[0], last = polygon.at(-1);
      if (Math.hypot(first.x - last.x, first.y - last.y) > 0.01) polygon.push(first);
      const center = polygon.reduce((sum, point) => ({ x: sum.x + point.x / polygon.length, y: sum.y + point.y / polygon.length }), { x: 0, y: 0 });
      chunk(chunkKey(center)).buildings.push({ id: way.id, polygon, height: buildingHeight(way.tags), source: 'osm' });
    }
  }
  for (const stop of stops) {
    const at = toLocal(stop, origin);
    chunk(chunkKey(at)).stops.push({
      id: stop.id, name: stop.name, sequence: stop.sequence, x: at.x, y: at.y,
      routeDistance: stop.routeDistance, anchorX: stop.anchorX, anchorY: stop.anchorY, laneWidth: stop.laneWidth,
    });
  }
  mkdirSync(PACKS, { recursive: true });
  const chunkEntries = [];
  for (const [key, value] of [...chunkMap].sort()) {
    const name = `chunk-${key.replace(',', '-')}.json`, file = resolve(PACKS, name);
    const receipt = save(file, value);
    const [x, y] = key.split(',').map(Number);
    chunkEntries.push({ key, x, y, url: `packs/${name}`, ...receipt });
  }
  const routeValue = {
    schemaVersion: 1, id: 'm288', name: 'M288', origin,
    sourceDistanceMeters: line.distanceMeters, snappedDistanceMeters,
    points: route.lane, centerPoints: route.center, amapReference: sourcePoints,
    stops, wayIds: route.wayIds, inferredConnectors,
  };
  const routeReceipt = save(resolve(PACKS, 'm288-route.json'), routeValue);
  const manifest = {
    schemaVersion: 1, project: 'Carrick Bus Sim', line: 'M288', direction: 'outbound',
    title: 'Carrick Bus Sim · 深圳 M288', routeUrl: 'packs/m288-route.json', routeBytes: routeReceipt.bytes,
    routeSha256: routeReceipt.sha256, chunkSize: 500, chunks: chunkEntries,
    attribution: '© OpenStreetMap contributors · ODbL 1.0 | 线路与站点：高德地图',
  };
  const manifestReceipt = save(resolve(PACKS, 'manifest.json'), manifest, true);
  const version = {
    schemaVersion: 1, project: 'Carrick Bus Sim', line: 'M288', direction: 'outbound',
    sources: {
      amap: { file: 'data/snapshots/amap/m288-outbound.raw.json', sha256: metadata.amapSha256 },
      geofabrik: { sourceUrl: 'https://download.geofabrik.de/asia/china.html', sha256: metadata.pbfSha256, database: 'data/snapshots/osm/m288-corridor.sqlite' },
    },
    coordinateSystems: { amap: 'GCJ-02', osm: 'WGS84', runtime: 'local ENU metres' },
    generator: 'build-packs.mjs v1', routeMatching: 'global directed-road matching v1',
    route: { sourceDistanceMeters: line.distanceMeters, snappedDistanceMeters, distanceDelta, stops: stops.length, wayIds: route.wayIds },
    runtime: { manifest: 'public/packs/manifest.json', ...manifestReceipt },
  };
  save(resolve(APP, 'data/manifest.json'), version, true);
  console.log(JSON.stringify({ stops: stops.length, sourceKm: line.distanceMeters / 1000, snappedKm: snappedDistanceMeters / 1000, distanceDelta, chunks: chunkEntries.length, graphEdges: network.edges.length, routePoints: route.lane.length }, null, 2));
  return { manifest, route: routeValue, version };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) buildPacks();

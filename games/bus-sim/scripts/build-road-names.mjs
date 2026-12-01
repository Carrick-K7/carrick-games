// Derive the road-name layer for every selectable line from the frozen route geometry:
// one mileage span per matched OSM way plus that way's OSM `name`. The runtime never
// touches OSM or the network; it only reads `packs/<line>-road-names.json`.
//
// The match is reproduced with the exact same network/connectors/options as
// build-packs.mjs, and the resulting lane is checked against the published route bytes
// before anything is written. A divergence is a hard error: road names must describe the
// road the bus actually drives, not a re-matched approximation.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { polylineLength, toLocal } from './geo.mjs';
import { buildRoadNetwork, matchPolyline, matchedRoute } from './road-network.mjs';
import { addInferredConnectors, smoothedHeadings } from './build-packs.mjs';
import { GROUPS, linesOfGroup } from './lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const ROUTE_PACK = 'public/packs';
const SAMPLE_SPACING_M = 10;
const NAMED_RATIO_FLOOR = 0.9;

const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));
const round = value => Math.round(value * 100) / 100;
const sha = text => createHash('sha256').update(text).digest('hex');

/** OSM name only. `name:zh` / `name:en` alone would not be the road's OSM `name` field. */
function osmName(tags) {
  const name = typeof tags.name === 'string' ? tags.name.trim() : '';
  return name.length ? name : null;
}

/** A stable priority for label selection: arterials first, links next, local roads last. */
function highwayRank(highway) {
  const base = String(highway ?? '').replace(/_link$/, '');
  if (base === 'primary') return 0;
  if (base === 'secondary') return 1;
  if (base === 'tertiary') return 2;
  if (base === 'trunk' || base === 'motorway') return 1;
  return 9;
}

function loadGroup(groupId) {
  const group = GROUPS[groupId];
  if (!group) throw new Error(`Unknown line group ${groupId}`);
  const lines = linesOfGroup(groupId);
  const sources = lines.map(line => ({ line, normalized: read(line.normalized) }));
  const origin = sources[0].normalized.origin;
  if (!origin || !Number.isFinite(origin.lng) || !Number.isFinite(origin.lat)) throw new Error(`${groupId}: normalized origin missing`);
  const db = new DatabaseSync(resolve(APP, group.database), { readOnly: true });
  const nodes = db.prepare('SELECT id,lat,lng,x,y,tags FROM nodes').all().map(row => ({ ...row, tags: JSON.parse(row.tags) }));
  const ways = db.prepare('SELECT id,refs,tags,kind FROM ways').all().map(row => ({ ...row, refs: JSON.parse(row.refs), tags: JSON.parse(row.tags) }));
  db.close();
  const nodeById = new Map(nodes.map(node => [String(node.id), node]));
  addInferredConnectors(lines, ways, nodes, nodeById);
  return { group, lines, sources, origin, ways, network: buildRoadNetwork(ways.filter(way => way.kind === 'road'), nodes) };
}

function pointDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Compare the re-derived lane with the published route before writing names. */
function assertSameGeometry(lineId, lane, route) {
  if (Math.abs(polylineLength(lane) - polylineLength(route.points)) > 0.5) {
    throw new Error(`${lineId}: re-matched lane length differs from the published route`);
  }
  if (lane.length !== route.points.length) throw new Error(`${lineId}: re-matched lane point count ${lane.length} != published ${route.points.length}`);
  let max = 0;
  for (let index = 0; index < lane.length; index++) max = Math.max(max, pointDistance(lane[index], route.points[index]));
  if (max > 0.01) throw new Error(`${lineId}: re-matched lane drifts ${max.toFixed(4)} m from the published route`);
}

function buildLineNames(line, normalized, origin, network, group, waysById) {
  const routeJson = read(`public/${line.routeUrl}`);
  const sourcePoints = normalized.polyline.map(point => toLocal(point, origin));
  const match = matchPolyline(network, sourcePoints, smoothedHeadings(sourcePoints), {
    maxDistance: group.matchRadiusM ?? 100,
    candidateLimit: group.matchCandidates ?? 4,
    perWayLimit: group.matchPerWay ?? 0,
  });
  const matched = matchedRoute(match);
  assertSameGeometry(line.id, matched.lane, routeJson);

  // One entry per contiguous run of the same OSM way. The match returns an entry per
  // directed edge; names and labels are per road, so 8 edges of one avenue must not
  // become 8 labels or 8 audit rows.
  const spans = [];
  for (const span of matched.spans) {
    const way = waysById.get(span.wayId);
    if (!way) throw new Error(`${line.id}: matched way ${span.wayId} is missing from the corridor database`);
    const highway = way.tags.highway ?? 'unknown';
    const entry = {
      wayId: span.wayId,
      name: osmName(way.tags),
      highway,
      rank: highwayRank(highway),
      startM: round(span.startM),
      endM: round(span.endM),
    };
    const last = spans.at(-1);
    if (last && last.wayId === entry.wayId && Math.abs(last.endM - entry.startM) < 0.02) last.endM = entry.endM;
    else spans.push(entry);
  }
  // Names are looked up by mileage; a gap or overlap would silently return the wrong way.
  for (let index = 0; index < spans.length; index++) {
    if (index === 0 && Math.abs(spans[index].startM) > 0.02) throw new Error(`${line.id}: first span starts at ${spans[index].startM} m`);
    if (index && Math.abs(spans[index].startM - spans[index - 1].endM) > 0.02) {
      throw new Error(`${line.id}: span ${index} starts at ${spans[index].startM} but the previous ends at ${spans[index - 1].endM}`);
    }
  }
  const totalM = round(polylineLength(matched.lane));
  if (Math.abs(spans.at(-1).endM - totalM) > 0.02) throw new Error(`${line.id}: spans end at ${spans.at(-1).endM} m, lane is ${totalM} m`);
  const pack = {
    schemaVersion: 1,
    id: line.id,
    generator: 'build-road-names.mjs v1',
    source: 'OSM `name` (Geofabrik China corridor), matched to the frozen Amap route',
    sampleSpacingM: SAMPLE_SPACING_M,
    totalM,
    spans: spans.map(({ wayId, name, highway, rank, startM, endM }) => ({ wayId, name, highway, rank, startM, endM })),
  };
  return { pack, spans, routeJson, lane: matched.lane };
}

/** The exact lookup the runtime uses; `null` means no OSM name for that way. */
function nameAt(spans, distance) {
  if (!spans.length) return null;
  let low = 0, high = spans.length - 1;
  const target = Math.max(0, Math.min(spans.at(-1).endM, distance));
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (spans[middle].startM <= target) low = middle; else high = middle - 1;
  }
  return spans[low];
}

function auditLine(line, routeJson, spans, lane) {
  const totalM = polylineLength(lane);
  const samples = Math.floor(totalM / SAMPLE_SPACING_M) + 1;
  let named = 0;
  const unnamedRuns = [];
  let current = null;
  const unnamedWay = new Map();
  for (let index = 0; index < samples; index++) {
    const distance = Math.min(totalM, index * SAMPLE_SPACING_M);
    const span = nameAt(spans, distance);
    if (span?.name) {
      named += 1;
      if (current) { unnamedRuns.push(current); current = null; }
    } else {
      if (!current) current = { startM: round(distance), endM: round(distance), wayIds: [] };
      current.endM = round(distance);
      if (span && !current.wayIds.includes(span.wayId)) current.wayIds.push(span.wayId);
      if (span) unnamedWay.set(span.wayId, span.highway);
    }
  }
  if (current) unnamedRuns.push(current);
  return {
    lineId: line.id,
    laneTotalM: round(totalM),
    playableM: round(routeJson.stops.at(-1).routeDistance),
    sampleSpacingM: SAMPLE_SPACING_M,
    samples,
    namedSamples: named,
    namedRatio: Math.round(named / samples * 10000) / 10000,
    spans: spans.length,
    wayCount: new Set(spans.map(span => span.wayId)).size,
    unnamedRuns: unnamedRuns.map(run => ({
      startM: run.startM, endM: run.endM, lengthM: round(run.endM - run.startM),
      wayIds: run.wayIds, highways: run.wayIds.map(id => unnamedWay.get(id) ?? 'unknown'),
    })),
  };
}

function main() {
  const requested = process.argv.indexOf('--group');
  const groups = requested >= 0 ? [process.argv[requested + 1]] : Object.keys(GROUPS);
  const audits = {};
  for (const groupId of groups) {
    const loaded = loadGroup(groupId);
    const waysById = new Map(loaded.ways.map(way => [String(way.id), way]));
    for (const source of loaded.sources) {
      const line = source.line;
      const { pack, spans, lane, routeJson } = buildLineNames(line, source.normalized, loaded.origin, loaded.network, loaded.group, waysById);
      const text = JSON.stringify(pack) + '\n';
      mkdirSync(PACKS, { recursive: true });
      writeFileSync(resolve(PACKS, `${line.id}-road-names.json`), text);
      const audit = auditLine(line, routeJson, spans, lane);
      audits[line.id] = audit;
      const unnamed = audit.unnamedRuns.length;
      console.log(`${line.id}: ${audit.spans} spans, ${audit.namedRatio * 100}% named over ${audit.samples} samples, ${unnamed} unnamed run(s), ${Buffer.byteLength(text)} B`);
      for (const run of audit.unnamedRuns) {
        console.log(`  unnamed ${run.startM}–${run.endM} m (${run.lengthM} m) wayIds=${run.wayIds.join(',')} highways=${run.highways.join(',')}`);
      }
    }
  }
  const auditPath = resolve(APP, 'data/road-name-audit.json');
  const previous = existsSync(auditPath) ? JSON.parse(readFileSync(auditPath, 'utf8')) : null;
  // Partial runs (--group) keep other groups' rows so the committed audit stays complete.
  const lines = previous ? { ...previous.lines, ...audits } : audits;
  const audit = {
    schemaVersion: 1,
    generator: 'build-road-names.mjs v1',
    source: 'OSM way `name` matched to frozen Amap route; the runtime reads public/packs/<line>-road-names.json',
    thresholds: { namedRatioFloor: NAMED_RATIO_FLOOR, sampleSpacingM: SAMPLE_SPACING_M },
    lines,
  };
  writeFileSync(auditPath, JSON.stringify(audit, null, 2) + '\n');
  const failed = Object.entries(lines).filter(([, auditLine]) => auditLine.namedRatio < NAMED_RATIO_FLOOR);
  if (failed.length) throw new Error(`named ratio below ${NAMED_RATIO_FLOOR}: ${failed.map(([id, audit]) => `${id}=${audit.namedRatio}`).join(', ')}`);
  const digest = sha(JSON.stringify(audits));
  console.log(`road-name audit ${digest.slice(0, 12)} · all lines >= ${NAMED_RATIO_FLOOR * 100}% named`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main();
}

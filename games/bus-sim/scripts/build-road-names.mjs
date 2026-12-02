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
import { nearestOnPolyline, pointAtDistance, polylineLength, toLocal } from './geo.mjs';
import { buildRoadNetwork, matchPolyline, matchedRoute, roadProfile } from './road-network.mjs';
import { addInferredConnectors, smoothedHeadings } from './build-packs.mjs';
import { GROUPS, linesOfGroup } from './lines.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const ROUTE_PACK = 'public/packs';
const SAMPLE_SPACING_M = 10;
const NAMED_RATIO_FLOOR = 0.9;
// 0.4.25 cross-road labels. A crossing must be a real junction (both ways share an OSM
// node at the intersection), must not be a bridge/tunnel fly-over, and must leave the
// main carriageway at a useful angle; shallower roads are ramps/forks, not cross streets.
export const CROSS_MIN_ANGLE_DEG = 30;
export const CROSS_EDGE_GAP_M = 7;
const CROSS_DEDUPE_WINDOW_M = 40;
const CROSS_CELL_M = 100;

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

/** True when the way is physically separated from the ground (fly-over / underpass). */
export function isGradeSeparated(tags) {
  const bridge = tags.bridge !== undefined && tags.bridge !== 'no';
  const tunnel = tags.tunnel !== undefined && tags.tunnel !== 'no';
  const layer = Number.parseFloat(tags.layer ?? '0');
  return bridge || tunnel || (Number.isFinite(layer) && layer !== 0);
}

/** Acute angle between two undirected headings, 0..π/2. */
export function acuteAngle(a, b) {
  let difference = Math.abs(a - b) % (Math.PI * 2);
  if (difference > Math.PI) difference = Math.PI * 2 - difference;
  return Math.min(difference, Math.PI - difference);
}

/** Segment intersection point, or null when the closed segments do not cross. */
export function segmentIntersection(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: a.x + rx * t, y: a.y + ry * t };
}

/**
 * Headings of every route leg that meets the junction node. At a sharp corner two legs
 * share the node with very different headings; the crossing angle is measured against
 * the leg it meets most squarely, and the anchor follows that same leg.
 */
function routeHeadingsAtNode(center, point) {
  const headings = [];
  for (let index = 0; index < center.length; index++) {
    const node = center[index];
    if (Math.hypot(node.x - point.x, node.y - point.y) > 0.5) continue;
    if (index > 0) headings.push(Math.atan2(node.y - center[index - 1].y, node.x - center[index - 1].x));
    if (index < center.length - 1) headings.push(Math.atan2(center[index + 1].y - node.y, center[index + 1].x - node.x));
  }
  return headings;
}

/** Binary search for the route span containing a mileage (spans are contiguous). */
function spanAtMileage(spans, distance) {
  if (!spans.length) return null;
  const target = Math.max(0, Math.min(spans.at(-1).endM, distance));
  let low = 0, high = spans.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (spans[middle].startM <= target) low = middle; else high = middle - 1;
  }
  return spans[low];
}

/** 100 m grid over the route centreline so candidate roads only test nearby segments. */
function centerSegmentIndex(center) {
  const segments = [];
  const cells = new Map();
  for (let index = 1; index < center.length; index++) {
    const a = center[index - 1], b = center[index];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 0.01) continue;
    const segment = { a, b, length, heading: Math.atan2(b.y - a.y, b.x - a.x) };
    segment.index = segments.length;
    segments.push(segment);
    const minX = Math.floor(Math.min(a.x, b.x) / CROSS_CELL_M), maxX = Math.floor(Math.max(a.x, b.x) / CROSS_CELL_M);
    const minY = Math.floor(Math.min(a.y, b.y) / CROSS_CELL_M), maxY = Math.floor(Math.max(a.y, b.y) / CROSS_CELL_M);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        const key = `${x},${y}`;
        const list = cells.get(key);
        if (list) list.push(segment); else cells.set(key, [segment]);
      }
    }
  }
  return { segments, cells };
}

/**
 * Find named OSM roads that meet the driven route at a real junction and plan one label
 * anchor per named crossing, 6–8 m outside the right-hand junction corner.
 *
 * The route centreline is the truth for the junction geometry (the driven lane is offset
 * from it); the crossing is only eligible when both ways share a node at the intersection,
 * so a bridge/tunnel fly-over and a merely-nearby road cannot become a label. The anchor
 * direction is the branch that points to the right of travel (right-hand traffic), which
 * is also where the street-name sign of a real junction sits.
 */
export function buildCrossings({ center, lane, spans, waysById, nodeById, mainWayIds }) {
  const { cells } = centerSegmentIndex(center);
  const totalM = polylineLength(lane);
  const candidates = [];
  const routeWayIds = new Set([...mainWayIds].map(String));
  for (const way of waysById.values()) {
    const wayId = String(way.id);
    if (way.kind !== 'road' || routeWayIds.has(wayId)) continue;
    const name = osmName(way.tags);
    if (!name) continue;
    const profile = roadProfile(way.tags);
    if (!profile || isGradeSeparated(way.tags)) continue;
    const points = way.refs.map(ref => nodeById.get(String(ref))).filter(Boolean).map(node => ({ x: node.x, y: node.y }));
    if (points.length < 2) continue;
    for (let index = 1; index < points.length; index++) {
      const a = points[index - 1], b = points[index];
      const minX = Math.floor(Math.min(a.x, b.x) / CROSS_CELL_M), maxX = Math.floor(Math.max(a.x, b.x) / CROSS_CELL_M);
      const minY = Math.floor(Math.min(a.y, b.y) / CROSS_CELL_M), maxY = Math.floor(Math.max(a.y, b.y) / CROSS_CELL_M);
      const tested = new Set();
      const candidateHeading = Math.atan2(b.y - a.y, b.x - a.x);
      for (let cellX = minX; cellX <= maxX; cellX++) {
        for (let cellY = minY; cellY <= maxY; cellY++) {
          for (const segment of cells.get(`${cellX},${cellY}`) ?? []) {
            if (tested.has(segment.index)) continue;
            tested.add(segment.index);
            const point = segmentIntersection(a, b, segment.a, segment.b);
            if (!point) continue;
            // The intersection must be on both OSM ways' node lists (shared junction).
            const nodeOn = nodes => nodes.some(node => Math.hypot(node.x - point.x, node.y - point.y) <= 0.5);
            if (!nodeOn(points)) continue;
            const hit = nearestOnPolyline(point, lane);
            if (hit.distance > 25) continue;
            const atM = hit.mileage;
            if (atM < 20 || atM > totalM - 20) continue;
            const span = spanAtMileage(spans, atM);
            // A road joining the route under its own name (a merge/Y-split) is not a
            // cross street: labelling it would just repeat the current-road plate.
            if (span?.name && span.name === name) continue;
            const mainWay = span ? waysById.get(String(span.wayId)) : null;
            if (!mainWay || isGradeSeparated(mainWay.tags)) continue;
            const mainNodes = mainWay.refs.map(ref => nodeById.get(String(ref))).filter(Boolean);
            if (!nodeOn(mainNodes)) continue;
            const mainProfile = roadProfile(mainWay.tags);
            const mainWidthM = mainProfile?.width ?? 21;
            const legHeadings = routeHeadingsAtNode(center, point);
            // Measure against the route leg at the junction. The fallback lane heading is
            // only for a mid-segment meeting: at a sharp corner the offset lane can turn
            // ~90° away from the centreline and would otherwise defeat the angle filter.
            const routeHeading = legHeadings.length
              ? legHeadings.reduce((best, heading) => (
                acuteAngle(heading, candidateHeading) > acuteAngle(best, candidateHeading) ? heading : best
              ))
              : pointAtDistance(lane, atM).heading;
            if (acuteAngle(routeHeading, candidateHeading) * 180 / Math.PI < CROSS_MIN_ANGLE_DEG) continue;
            const right = { x: Math.sin(routeHeading), y: -Math.cos(routeHeading) };
            let ux = Math.cos(candidateHeading), uy = Math.sin(candidateHeading);
            let heading = candidateHeading;
            // Put the plate on the corner where the crossing road actually continues. A
            // full crossroads extends both ways, so use the right-hand side (street-name
            // signs there); a T-junction that only comes from the left stays on the left.
            const extendsPlus = points.some(node => (node.x - point.x) * ux + (node.y - point.y) * uy > 3);
            const extendsMinus = points.some(node => (node.x - point.x) * ux + (node.y - point.y) * uy < -3);
            if (extendsPlus && !extendsMinus) {
              // Keep the direction the road actually leaves the junction.
            } else if (!extendsPlus && extendsMinus) {
              ux = -ux; uy = -uy; heading += Math.PI;
            } else if (extendsPlus && extendsMinus) {
              if (ux * right.x + uy * right.y < 0) { ux = -ux; uy = -uy; heading += Math.PI; }
            } else {
              continue; // A way that only touches the point without continuing is not a crossing.
            }
            const sinAngle = Math.abs(ux * right.x + uy * right.y);
            if (sinAngle < Math.sin(CROSS_MIN_ANGLE_DEG * Math.PI / 180)) continue;
            // Along the cross road: main-carriageway half width / sin(angle) reaches the
            // junction corner; +7 m puts the plate outside that corner. `edgeGapM` is the
            // distance from that corner to the anchor, not a perpendicular offset.
            const offsetM = mainWidthM / 2 / sinAngle + CROSS_EDGE_GAP_M;
            const anchor = { x: point.x + ux * offsetM, y: point.y + uy * offsetM };
            const anchorM = nearestOnPolyline(anchor, lane).mileage;
            candidates.push({
              wayId, name, highway: way.tags.highway, rank: highwayRank(way.tags.highway),
              atM: round(atM), anchorM: round(anchorM),
              headingDeg: round(((heading * 180 / Math.PI) % 360 + 360) % 360),
              mainHeadingDeg: round(((routeHeading * 180 / Math.PI) % 360 + 360) % 360),
              anchor: { x: round(anchor.x), y: round(anchor.y) },
              intersection: { x: round(point.x), y: round(point.y) },
              mainWidthM: round(mainWidthM, 1),
              edgeGapM: CROSS_EDGE_GAP_M,
              junctionDistanceM: hit.distance,
            });
          }
        }
      }
    }
  }
  candidates.sort((a, b) => a.atM - b.atM || a.rank - b.rank
    || a.junctionDistanceM - b.junctionDistanceM || a.wayId.localeCompare(b.wayId));
  // One label per named crossing: the same avenue is often split into several ways and
  // both carriageways meet the route a few metres apart. Keep the strongest nearest leg.
  const crossings = [];
  for (const candidate of candidates) {
    if (crossings.some(kept => kept.name === candidate.name && Math.abs(kept.atM - candidate.atM) <= CROSS_DEDUPE_WINDOW_M)) continue;
    const { junctionDistanceM: _distance, ...packed } = candidate;
    crossings.push(packed);
  }
  return crossings;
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
  return { group, lines, sources, origin, ways, nodeById, network: buildRoadNetwork(ways.filter(way => way.kind === 'road'), nodes) };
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

function buildLineNames(line, normalized, origin, network, group, waysById, nodeById) {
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
  const mainWayIds = new Set(matched.wayIds.map(String));
  const crossings = buildCrossings({
    center: matched.center, lane: matched.lane, spans, waysById, nodeById, mainWayIds,
  });
  const pack = {
    schemaVersion: 1,
    id: line.id,
    generator: 'build-road-names.mjs v2',
    source: 'OSM `name` (Geofabrik China corridor), matched to the frozen Amap route',
    sampleSpacingM: SAMPLE_SPACING_M,
    totalM,
    spans: spans.map(({ wayId, name, highway, rank, startM, endM }) => ({ wayId, name, highway, rank, startM, endM })),
    crossings,
  };
  return { pack, spans, routeJson, lane: matched.lane, crossings };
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
      const { pack, spans, lane, routeJson, crossings } = buildLineNames(line, source.normalized, loaded.origin, loaded.network, loaded.group, waysById, loaded.nodeById);
      const text = JSON.stringify(pack) + '\n';
      mkdirSync(PACKS, { recursive: true });
      writeFileSync(resolve(PACKS, `${line.id}-road-names.json`), text);
      const audit = auditLine(line, routeJson, spans, lane);
      audit.crossings = crossings.length;
      audit.namedCrossings = crossings.filter(crossing => crossing.name.trim().length > 0).length;
      audits[line.id] = audit;
      const unnamed = audit.unnamedRuns.length;
      console.log(`${line.id}: ${audit.spans} spans, ${audit.namedRatio * 100}% named over ${audit.samples} samples, ${unnamed} unnamed run(s), ${crossings.length} named crossings, ${Buffer.byteLength(text)} B`);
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
    generator: 'build-road-names.mjs v2',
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

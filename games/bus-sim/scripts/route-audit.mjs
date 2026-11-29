// Route authenticity audit for the frozen M288 corridor.
//
// It answers three questions with numbers instead of adjectives:
//   1. How far is the matched bus lane from the Amap baseline, and where is the worst point?
//   2. Is the length difference caused by lane offset, by Amap chord simplification, or by
//      a missing OSM connection? (The known one is the 坂雪岗大道 U-turn.)
//   3. Do the 31 stops and the rendered lane widths hold up against the source data?
//
// Usage: node scripts/route-audit.mjs [--overlay <file.svg>]
// Writes data/route-audit.json; an overlay is written only when --overlay is given.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { nearestOnPolyline, pointAtDistance, polylineLength, projectToSegment } from './geo.mjs';
import { attachStops, buildRoadNetwork, matchPolyline, matchedRoutePoints, nearestEdges, roadProfile } from './road-network.mjs';

const APP = resolve(import.meta.dirname, '..');
const PACKS = resolve(APP, 'public/packs');
const read = path => JSON.parse(readFileSync(resolve(APP, path), 'utf8'));
const round = (value, digits = 2) => Number(Number(value).toFixed(digits));

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[index], b = polygon[previous];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function distanceToPolygon(point, polygon) {
  let best = Infinity;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    best = Math.min(best, projectToSegment(point, polygon[previous], polygon[index]).distance);
  }
  return pointInPolygon(point, polygon) ? 0 : best;
}
function deviation(from, line) {
  const values = from.map(point => nearestOnPolyline(point, line).distance).sort((a, b) => a - b);
  const pick = fraction => values[Math.min(values.length - 1, Math.floor(values.length * fraction))];
  return {
    meanM: round(values.reduce((sum, value) => sum + value, 0) / values.length),
    p95M: round(pick(0.95)), maxM: round(values.at(-1)),
  };
}
function worstPoint(from, line, network) {
  let worst = { distance: -1 };
  for (const point of from) {
    const hit = nearestOnPolyline(point, line);
    if (hit.distance <= worst.distance) continue;
    const road = nearestEdges(network, point, 1, 150)[0];
    worst = {
      distance: hit.distance, point: { x: round(point.x, 1), y: round(point.y, 1) },
      routeMileage: round(hit.mileage, 1),
      nearRoad: road ? { name: road.edge.wayTags.name || null, highway: road.edge.profile.highway, distanceM: round(road.distance) } : null,
    };
  }
  return { distanceM: round(worst.distance), at: worst.point, routeMileage: worst.routeMileage, nearRoad: worst.nearRoad };
}
function tangentAt(points, distance) {
  const before = pointAtDistance(points, Math.max(0, distance - 2));
  const after = pointAtDistance(points, distance + 2);
  return Math.atan2(after.y - before.y, after.x - before.x);
}
function rightOf(heading) { return { x: Math.sin(heading), y: -Math.cos(heading) }; }
function signedOffset(point, wayPoint, wayHeading) {
  const dx = point.x - wayPoint.x, dy = point.y - wayPoint.y;
  const left = { x: -Math.sin(wayHeading), y: Math.cos(wayHeading) };
  return dx * left.x + dy * left.y;
}
function wayPoints(way, nodeMap) { return way.refs.map(id => nodeMap.get(String(id))).filter(Boolean); }
function matchedEdges(match) {
  const list = [];
  match.selected.forEach((hit, index) => {
    if (index) for (const edge of match.transitions[index - 1].edges) list.push(edge);
    list.push(hit.edge);
  });
  const unique = list.filter((edge, index) => index === 0 || edge.id !== list[index - 1].id);
  let mileage = 0;
  return unique.map(edge => {
    const item = { edge, wayId: String(edge.wayId), startM: mileage, endM: mileage + edge.length, lengthM: edge.length };
    mileage += edge.length;
    return item;
  });
}

function loadCorridor() {
  const db = new DatabaseSync(resolve(APP, 'data/snapshots/osm/m288-corridor.sqlite'), { readOnly: true });
  const nodes = db.prepare('SELECT id,x,y,tags FROM nodes').all();
  const ways = db.prepare('SELECT id,refs,tags,kind FROM ways').all().map(row => ({
    id: String(row.id), refs: JSON.parse(row.refs), tags: JSON.parse(row.tags), kind: row.kind,
  }));
  db.close();
  return { nodes, ways, nodeMap: new Map(nodes.map(node => [String(node.id), node])) };
}

function withoutConnector(route, sourcePoints, corridor, line) {
  const network = buildRoadNetwork(corridor.ways.filter(way => way.kind === 'road'), corridor.nodes);
  const match = matchPolyline(network, sourcePoints);
  const matched = matchedRoutePoints(match);
  const stops = attachStops(line, matched.lane, line.origin);
  return {
    network, matched, edges: matchedEdges(match),
    stops,
    stopSpanM: round(stops.at(-1).routeDistance - stops[0].routeDistance),
    centerM: round(polylineLength(matched.center)),
    laneM: round(polylineLength(matched.lane)),
  };
}

function stopAudit(route, corridor) {
  const buildings = corridor.ways.filter(way => way.kind === 'building').map(way => ({
    id: way.id, polygon: wayPoints(way, corridor.nodeMap),
  })).filter(building => building.polygon.length >= 3);
  const platformDepth = 2.4;
  return route.stops.map(stop => {
    const laneWidth = stop.laneWidth ?? 3.5;
    const heading = tangentAt(route.points, stop.routeDistance);
    const right = rightOf(heading);
    const anchor = { x: stop.anchorX ?? stop.x, y: stop.anchorY ?? stop.y };
    const offset = laneWidth / 2 + 0.17 + platformDepth / 2;
    const platform = { x: anchor.x + right.x * offset, y: anchor.y + right.y * offset };
    let buildingDistance = Infinity, buildingId = null;
    for (const building of buildings) {
      const distance = distanceToPolygon(platform, building.polygon);
      if (distance < buildingDistance) { buildingDistance = distance; buildingId = building.id; }
    }
    return {
      sequence: stop.sequence, name: stop.name,
      stopToRouteM: round(nearestOnPolyline(stop, route.points).distance),
      platformOffsetFromRouteM: round(offset),
      platformToAmapM: round(Math.hypot(platform.x - stop.x, platform.y - stop.y)),
      nearestBuildingM: round(buildingDistance), nearestBuildingId: buildingId,
      insideBuilding: buildingDistance <= 0,
      anchor: { x: round(anchor.x, 3), y: round(anchor.y, 3) },
    };
  });
}

function laneSections(route, corridor, manifest, edges) {
  const wayMap = new Map(corridor.ways.map(way => [String(way.id), way]));
  const byWay = new Map();
  for (const item of edges) {
    const way = wayMap.get(item.wayId);
    if (!way) continue;
    if (!byWay.has(item.wayId)) byWay.set(item.wayId, { way, edges: [], usedLengthM: 0 });
    const entry = byWay.get(item.wayId);
    entry.edges.push(item); entry.usedLengthM += item.lengthM;
  }
  const tagged = [...byWay.values()].filter(entry => {
    const tags = entry.way.tags;
    return tags.lanes !== undefined || tags.width !== undefined || tags['lanes:forward'] !== undefined || tags['lanes:backward'] !== undefined;
  }).sort((a, b) => b.usedLengthM - a.usedLengthM);
  const sections = [];
  const usedNames = new Set();
  for (const entry of tagged) {
    const name = entry.way.tags.name || entry.way.id;
    if (usedNames.has(name)) continue;
    usedNames.add(name); sections.push(entry);
    if (sections.length === 3) break;
  }
  const fallback = [...byWay.values()]
    .filter(entry => entry.way && entry.way.tags.lanes === undefined && entry.way.tags.width === undefined
      && entry.way.tags['lanes:forward'] === undefined && entry.way.tags['lanes:backward'] === undefined
      && entry.usedLengthM > 100)
    .sort((a, b) => b.usedLengthM - a.usedLengthM)[0] ?? null;
  const chunkFor = point => {
    const key = `${Math.floor(point.x / 500)},${Math.floor(point.y / 500)}`;
    const descriptor = manifest.chunks.find(chunk => chunk.key === key);
    return descriptor ? read(`public/${descriptor.url}`) : null;
  };
  const describe = (entry, tagKind) => {
    const tags = entry.way.tags;
    const profile = roadProfile(tags);
    const longest = entry.edges.slice().sort((a, b) => b.lengthM - a.lengthM)[0];
    const wayPoint = { x: (longest.edge.points[0].x + longest.edge.points[1].x) / 2, y: (longest.edge.points[0].y + longest.edge.points[1].y) / 2 };
    const routeMileage = nearestOnPolyline(wayPoint, route.points).mileage;
    const routePoint = pointAtDistance(route.points, routeMileage);
    const wayHeading = Math.atan2(longest.edge.points[1].y - longest.edge.points[0].y, longest.edge.points[1].x - longest.edge.points[0].x);
    const offset = signedOffset(routePoint, wayPoint, wayHeading);
    const chunk = chunkFor(wayPoint);
    const rendered = (chunk?.roads ?? []).filter(road => String(road.wayId) === String(entry.way.id))
      .map(road => {
        const mx = (road.a.x + road.b.x) / 2, my = (road.a.y + road.b.y) / 2;
        return { width: road.width, lanes: road.lanes, laneWidth: road.laneWidth, oneway: road.oneway, distance: Math.hypot(mx - wayPoint.x, my - wayPoint.y) };
      }).sort((a, b) => a.distance - b.distance)[0] ?? null;
    return {
      wayId: String(entry.way.id), name: tags.name || null, highway: profile.highway, tagKind,
      routeMileage: round(routeMileage, 1), usedLengthM: round(entry.usedLengthM, 1),
      osmTags: {
        lanes: tags.lanes ?? null, width: tags.width ?? null,
        'lanes:forward': tags['lanes:forward'] ?? null, 'lanes:backward': tags['lanes:backward'] ?? null,
        oneway: tags.oneway ?? null, maxspeed: tags.maxspeed ?? null,
      },
      mapped: {
        lanes: profile.lanes, laneWidthM: profile.laneWidth, widthM: profile.width,
        forwardLanes: profile.forward, backwardLanes: profile.backward, source: profile.source,
      },
      expectedBusLaneOffsetM: round(profile.oneway
        ? -(profile.lanes / 2 - 0.5) * profile.laneWidth * (profile.oneway === -1 ? -1 : 1)
        : -(profile.forward - 0.5) * profile.laneWidth, 2),
      measuredBusLaneOffsetM: round(offset, 2),
      rendered: rendered ? { widthM: rendered.width, lanes: rendered.lanes, laneWidthM: rendered.laneWidth, oneway: rendered.oneway } : null,
    };
  };
  return { sections: sections.map(entry => describe(entry, 'osm')), fallback: fallback ? describe(fallback, 'fallback') : null };
}

function causeSummary(route, corridor, before) {
  const amapPolylineM = round(polylineLength(route.amapReference));
  const officialM = route.sourceDistanceMeters;
  const wayMap = new Map(corridor.ways.map(way => [String(way.id), way]));
  const connectorIds = new Set((route.inferredConnectors ?? []).map(connector => connector.id));
  const byWay = new Map();
  for (const item of before.edges) {
    if (connectorIds.has(item.wayId)) continue;
    if (!byWay.has(item.wayId)) byWay.set(item.wayId, { way: wayMap.get(item.wayId), lengthM: 0 });
    byWay.get(item.wayId).lengthM += item.lengthM;
  }
  const wayCount = byWay.size;
  const wayLength = [...byWay.values()].reduce((sum, entry) => sum + entry.lengthM, 0);
  const tagged = [...byWay.values()].filter(entry => entry.way && (entry.way.tags.width !== undefined || entry.way.tags.lanes !== undefined || entry.way.tags['lanes:forward'] !== undefined || entry.way.tags['lanes:backward'] !== undefined));
  const widthTagged = [...byWay.values()].filter(entry => entry.way?.tags.width !== undefined);
  const lanesTagged = [...byWay.values()].filter(entry => entry.way && (entry.way.tags.lanes !== undefined || entry.way.tags['lanes:forward'] !== undefined || entry.way.tags['lanes:backward'] !== undefined));
  const taggedLength = tagged.reduce((sum, entry) => sum + entry.lengthM, 0);
  const widthTagLength = widthTagged.reduce((sum, entry) => sum + entry.lengthM, 0);
  const lanesTagLength = lanesTagged.reduce((sum, entry) => sum + entry.lengthM, 0);
  // Off-road Amap points: the Amap polyline is a ~48 m chord approximation, so it
  // cuts junction corners. A bus following those chords literally would drive off
  // the rendered carriageway, which is why the simulation follows OSM road geometry.
  const network = before.network;
  let offRoadPoints = 0, offRoadRunM = 0;
  const offRoadRuns = [];
  let currentRun = null;
  let mileage = 0;
  for (let index = 0; index < route.amapReference.length; index++) {
    const point = route.amapReference[index];
    if (index) mileage += Math.hypot(point.x - route.amapReference[index - 1].x, point.y - route.amapReference[index - 1].y);
    const nearest = nearestEdges(network, point, 1, 80)[0];
    const offRoad = !nearest || nearest.distance > nearest.edge.profile.width / 2;
    if (offRoad) {
      offRoadPoints += 1;
      if (!currentRun) currentRun = { startM: mileage, endM: mileage, worstM: nearest ? round(nearest.distance - nearest.edge.profile.width / 2) : 99 };
      currentRun.endM = mileage;
      if (nearest) currentRun.worstM = Math.max(currentRun.worstM, round(nearest.distance - nearest.edge.profile.width / 2));
    } else if (currentRun) {
      offRoadRunM += currentRun.endM - currentRun.startM;
      offRoadRuns.push({ startM: round(currentRun.startM, 1), endM: round(currentRun.endM, 1), worstOverEdgeM: round(currentRun.worstM) });
      currentRun = null;
    }
  }
  if (currentRun) {
    offRoadRunM += currentRun.endM - currentRun.startM;
    offRoadRuns.push({ startM: round(currentRun.startM, 1), endM: round(currentRun.endM, 1), worstOverEdgeM: round(currentRun.worstM) });
  }
  const connector = (route.inferredConnectors ?? [])[0] ?? null;
  const connectorPoints = connector ? [connector.from, connector.to] : [];
  const connectorToAmapM = connectorPoints.length ? round(Math.min(...connectorPoints.map(point => nearestOnPolyline(point, route.amapReference).distance))) : null;
  return {
    measured: {
      amapOfficialM: officialM,
      amapPolylineM,
      before: { stopSpanM: before.stopSpanM, centerM: before.centerM, laneM: before.laneM, amapToLane: deviation(route.amapReference, before.matched.lane) },
      after: { stopSpanM: round(route.snappedDistanceMeters), deltaFromOfficial: round((route.snappedDistanceMeters - officialM) / officialM, 6) },
    },
    beforeMatchWithoutConnector: { stopSpanM: before.stopSpanM, centerM: before.centerM, laneM: before.laneM },
    connector: connector ? {
      id: connector.id, lengthM: connector.lengthM, toAmapM: connectorToAmapM,
      savedStopSpanM: round(before.stopSpanM - route.snappedDistanceMeters),
    } : null,
    laneOffsetContributionM: round(polylineLength(route.points) - polylineLength(route.centerPoints)),
    chordSimplification: {
      officialVsPolylineM: round(officialM - amapPolylineM),
      note: '高德距离字段与高德折线本身相差约 54 m；折线约每 48 m 一个点，路口按弦切角，不是逐车道几何。',
    },
    osmCoverage: {
      routeWays: wayCount, routeWayLengthM: round(wayLength),
      withWidthTag: { ways: widthTagged.length, lengthM: round(widthTagLength) },
      withLanesTag: { ways: lanesTagged.length, lengthM: round(lanesTagLength) },
      taggedShareByLength: round(taggedLength / Math.max(1, wayLength), 4),
      note: '按实际驶过的 matched edge 长度统计；同一 OSM way 只计一次方向，不含反向图边。',
    },
    amapOffRoadRuns: { points: offRoadPoints, lengthM: round(offRoadRunM), runs: offRoadRuns.sort((a, b) => (b.endM - b.startM) - (a.endM - a.startM)).slice(0, 8) },
  };
}

export function auditRoute() {
  const route = read('public/packs/m288-route.json');
  const driving = read('public/packs/driving.json');
  const manifest = read('public/packs/manifest.json');
  const line = read('data/snapshots/amap/m288-outbound.normalized.json');
  const corridor = loadCorridor();
  const sourcePoints = route.amapReference;
  const before = withoutConnector(route, sourcePoints, corridor, line);
  const after = {
    stopSpanM: round(route.snappedDistanceMeters),
    centerM: round(polylineLength(route.centerPoints)),
    laneM: round(polylineLength(route.points)),
    amapToLane: deviation(route.amapReference, route.points),
    laneToAmap: deviation(route.points, route.amapReference),
    worstAmapToLane: worstPoint(route.amapReference, route.points, before.network),
  };
  const causes = causeSummary(route, corridor, before);
  const stops = stopAudit(route, corridor);
  const lane = laneSections(route, corridor, manifest, before.edges);
  const maxStop = stops.reduce((worst, stop) => stop.stopToRouteM > worst.stopToRouteM ? stop : worst, stops[0]);
  const inside = stops.filter(stop => stop.insideBuilding);
  return {
    schemaVersion: 1, line: 'M288 去程', generator: 'scripts/route-audit.mjs v1',
    sources: { amap: '高德 M288 去程折线（GCJ-02 → WGS84 → 局部 ENU）', osm: 'Geofabrik China 走廊库（WGS84）', drivingPack: 'packs/driving.json' },
    baseline: {
      officialDistanceM: route.sourceDistanceMeters,
      polylineM: causes.measured.amapPolylineM,
      matchedStopSpanM: after.stopSpanM,
      deltaFromOfficial: causes.measured.after.deltaFromOfficial,
      connector: route.inferredConnectors?.[0] ?? null,
    },
    deviation: {
      amapToLane: after.amapToLane,
      laneToAmap: after.laneToAmap,
      worst: after.worstAmapToLane,
      note: '车道线在 OSM 路面中心线右侧 1.75–3.5 m（最右车道），所以约 3.3 m 的平均横向偏差是设计值，不是走错路。laneToAmap 的最大值在路线末端：匹配到的最后一条 OSM 边比高德折线多出约 90 m 尾段，不在站点范围内。',
    },
    causes,
    stops: {
      count: stops.length,
      maxStopToRouteM: maxStop.stopToRouteM,
      maxStop: { sequence: maxStop.sequence, name: maxStop.name },
      meanStopToRouteM: round(stops.reduce((sum, stop) => sum + stop.stopToRouteM, 0) / stops.length),
      insideBuildingCount: inside.length,
      rows: stops,
      note: '站点纵向里程取高德坐标在路线上的投影；站台横向固定在公交车道右缘（半车道 + 路缘 + 半个站台），不再按最近道路二次吸附。',
    },
    laneSections: {
      checked: lane.sections.length,
      sections: lane.sections,
      fallbackSection: lane.fallback,
      coverage: causes.osmCoverage,
      note: '渲染宽度直接读取 500 m 分块中该 wayId 的 RoadSegment.width；OSM 有 width 先用 width，否则用 lanes × 车道宽，都没有才用等级回退。前三个为带 OSM 标签的断面，fallbackSection 为无标签的等级回退断面。',
    },
    overlay: null,
  };
}

function escapeXml(value) { return String(value).replace(/[<>&"]/g, character => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[character]); }

function overlay({ route, before, corridor, connector, output }) {
  const width = 1600, height = 1160;
  const routePoints = route.amapReference;
  const xs = routePoints.map(point => point.x), ys = routePoints.map(point => point.y);
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  const padding = 160;
  const panel = { x: 40, y: 92, w: 980, h: 880 };
  const scale = Math.min((panel.w - padding * 2) / (bounds.maxX - bounds.minX), (panel.h - padding * 2) / (bounds.maxY - bounds.minY));
  const project = point => ({ x: panel.x + (point.x - bounds.minX) * scale + padding, y: panel.y + (bounds.maxY - point.y) * scale + padding });
  const path = (points, close = false) => points.map((point, index) => `${index ? 'L' : 'M'}${project(point).x.toFixed(1)},${project(point).y.toFixed(1)}`).join(' ') + (close ? ' Z' : '');
  const wayPointsOf = way => way.refs.map(id => corridor.nodeMap.get(String(id))).filter(Boolean);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="background:#f7f8f5">`;
  svg += `<rect width="${width}" height="${height}" fill="#f7f8f5"/>`;
  svg += `<text x="40" y="40" font-family="sans-serif" font-size="26" font-weight="700" fill="#17222b">M288 去程：高德原线 vs OSM 吸附线</text>`;
  svg += `<text x="40" y="68" font-family="sans-serif" font-size="14" fill="#4b5b63">数值见 data/route-audit.json；绿色为补线后的行驶线，橙色虚线为未补线时的 OSM 匹配线，红色为高德折线。</text>`;
  svg += `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="8" fill="#ffffff" stroke="#d9dfe2"/>`;
  for (const way of corridor.ways) {
    if (!way.tags.highway) continue;
    const points = wayPointsOf(way);
    if (points.length < 2) continue;
    const inPanel = points.some(point => project(point).x > panel.x && project(point).x < panel.x + panel.w && project(point).y > panel.y && project(point).y < panel.y + panel.h);
    if (!inPanel) continue;
    svg += `<path d="${path(points)}" fill="none" stroke="#e1e6e8" stroke-width="1"/>`;
  }
  svg += `<path d="${path(before.matched.lane)}" fill="none" stroke="#f08c3a" stroke-width="2.2" stroke-dasharray="6 5"/>`;
  svg += `<path d="${path(route.amapReference)}" fill="none" stroke="#d9243d" stroke-width="2.6"/>`;
  svg += `<path d="${path(route.points)}" fill="none" stroke="#149b63" stroke-width="2.6"/>`;
  for (const stop of route.stops) {
    const point = project(stop.anchorX !== undefined ? { x: stop.anchorX, y: stop.anchorY } : stop);
    svg += `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3.4" fill="#0b4f96" stroke="#fff" stroke-width="1.2"/><text x="${(point.x + 7).toFixed(1)}" y="${(point.y + 4).toFixed(1)}" font-family="sans-serif" font-size="10" fill="#31424a">${escapeXml(stop.sequence)}</text>`;
  }
  if (connector) {
    svg += `<line x1="${project(connector.from).x.toFixed(1)}" y1="${project(connector.from).y.toFixed(1)}" x2="${project(connector.to).x.toFixed(1)}" y2="${project(connector.to).y.toFixed(1)}" stroke="#7c3aed" stroke-width="4"/>`;
  }
  const legend = [['#d9243d', '高德原折线', 'solid'], ['#149b63', '补线后 OSM 行驶线', 'solid'], ['#f08c3a', '未补线 OSM 匹配线', 'dash'], ['#7c3aed', '高德证据补的 13.7 m 掉头连接段', 'solid']];
  legend.forEach(([color, label, dash], index) => {
    const y = 1000 + index * 22;
    svg += `<line x1="46" y1="${y}" x2="86" y2="${y}" stroke="${color}" stroke-width="3" ${dash === 'dash' ? 'stroke-dasharray="6 5"' : ''}/><text x="94" y="${y + 4}" font-family="sans-serif" font-size="14" fill="#31424a">${escapeXml(label)}</text>`;
  });
  // Insets: the documented U-turn and the worst Amap-to-lane point.
  const inset = (x, y, title, center, half) => {
    const view = { x0: center.x - half, x1: center.x + half, y0: center.y - half, y1: center.y + half };
    const localScale = 500 / (half * 2);
    const localProject = point => ({ x: x + (point.x - view.x0) * localScale, y: y + (view.y1 - point.y) * localScale });
    const localPath = points => points.map((point, index) => `${index ? 'L' : 'M'}${localProject(point).x.toFixed(1)},${localProject(point).y.toFixed(1)}`).join(' ');
    let content = `<rect x="${x}" y="${y}" width="520" height="460" rx="8" fill="#fff" stroke="#d9dfe2"/>`;
    content += `<text x="${x + 14}" y="${y + 26}" font-family="sans-serif" font-size="16" font-weight="700" fill="#17222b">${escapeXml(title)}</text>`;
    for (const way of corridor.ways) {
      if (!way.tags.highway) continue;
      const points = wayPointsOf(way);
      if (points.length < 2) continue;
      if (!points.some(point => point.x > view.x0 && point.x < view.x1 && point.y > view.y0 && point.y < view.y1)) continue;
      content += `<path d="${localPath(points)}" fill="none" stroke="#e1e6e8" stroke-width="1"/>`;
    }
    content += `<path d="${localPath(before.matched.lane)}" fill="none" stroke="#f08c3a" stroke-width="2.4" stroke-dasharray="6 5"/>`;
    content += `<path d="${localPath(route.points)}" fill="none" stroke="#149b63" stroke-width="2.6"/>`;
    content += `<path d="${localPath(route.amapReference)}" fill="none" stroke="#d9243d" stroke-width="2.4"/>`;
    if (connector) content += `<line x1="${localProject(connector.from).x.toFixed(1)}" y1="${localProject(connector.from).y.toFixed(1)}" x2="${localProject(connector.to).x.toFixed(1)}" y2="${localProject(connector.to).y.toFixed(1)}" stroke="#7c3aed" stroke-width="5"/>`;
    const scaleBar = 100 * localScale;
    content += `<line x1="${x + 16}" y1="${y + 436}" x2="${x + 16 + scaleBar}" y2="${y + 436}" stroke="#17222b" stroke-width="2"/><text x="${x + 16}" y="${y + 426}" font-family="sans-serif" font-size="11" fill="#17222b">100 m</text>`;
    return content;
  };
  const worstPoint = route.amapReference.reduce((worst, point) => {
    const distance = nearestOnPolyline(point, route.points).distance;
    return distance > worst.distance ? { point, distance } : worst;
  }, { point: route.amapReference[0], distance: 0 }).point;
  svg += inset(1050, 92, 'A · 坂雪岗大道掉头：缺少 OSM 连接段', connector ? { x: (connector.from.x + connector.to.x) / 2, y: connector.from.y } : worstPoint, 260);
  svg += inset(1050, 572, 'B · 高德折线切角处（最大横向偏差）', worstPoint, 260);
  svg += `<text x="40" y="1130" font-family="sans-serif" font-size="12" fill="#5b6b73">底图：Geofabrik China 2026-11-29 走廊库（OSM，ODbL）；线路与站点：高德地图。合成连接段仅 13.7 m，source=amap-inferred。</text>`;
  svg += `</svg>`;
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, svg);
  return output;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const audit = auditRoute();
  const output = resolve(APP, 'data/route-audit.json');
  writeFileSync(output, `${JSON.stringify(audit, null, 2)}\n`);
  const overlayIndex = process.argv.indexOf('--overlay');
  let overlayPath = null;
  if (overlayIndex > 0) {
    const route = read('public/packs/m288-route.json');
    const line = read('data/snapshots/amap/m288-outbound.normalized.json');
    const corridor = loadCorridor();
    const before = withoutConnector(route, route.amapReference, corridor, line);
    overlayPath = overlay({
      route, before, corridor,
      connector: route.inferredConnectors?.[0] ?? null,
      output: resolve(process.argv[overlayIndex + 1]),
    });
  }
  console.log(JSON.stringify({
    output, overlay: overlayPath,
    baseline: audit.baseline,
    deviation: audit.deviation.amapToLane,
    worst: audit.deviation.worst,
    causes: audit.causes.connector,
    stops: { max: audit.stops.maxStopToRouteM, mean: audit.stops.meanStopToRouteM, inside: audit.stops.insideBuildingCount },
    lanes: audit.laneSections.sections.map(section => ({ name: section.name, osm: section.osmTags, mapped: section.mapped, rendered: section.rendered })),
    fallbackLane: audit.laneSections.fallbackSection && { name: audit.laneSections.fallbackSection.name, mapped: audit.laneSections.fallbackSection.mapped, rendered: audit.laneSections.fallbackSection.rendered },
  }, null, 2));
}

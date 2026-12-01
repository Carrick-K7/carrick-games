import { angleDifference, nearestOnPolyline, offsetPolyline, pointAtDistance, polylineLength, projectToSegment, toLocal } from './geo.mjs';

const PROFILES = {
  motorway: { lanes: 6, onewayLanes: 3, laneWidth: 3.75 },
  trunk: { lanes: 6, onewayLanes: 3, laneWidth: 3.5 },
  primary: { lanes: 6, onewayLanes: 3, laneWidth: 3.5 },
  secondary: { lanes: 4, onewayLanes: 2, laneWidth: 3.5 },
  tertiary: { lanes: 4, onewayLanes: 2, laneWidth: 3.25 },
  residential: { lanes: 2, onewayLanes: 1, laneWidth: 3.25 },
  unclassified: { lanes: 2, onewayLanes: 1, laneWidth: 3.25 },
  service: { lanes: 2, onewayLanes: 1, laneWidth: 3 },
  living_street: { lanes: 2, onewayLanes: 1, laneWidth: 3 },
};
for (const key of Object.keys(PROFILES)) PROFILES[`${key}_link`] = { lanes: 2, onewayLanes: 1, laneWidth: 3.5 };

function integer(value, fallback, min, max) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export function roadProfile(tags) {
  const highway = tags.highway, fallback = PROFILES[highway];
  if (!fallback) return null;
  if (['no', 'private'].includes(tags.access) && tags.bus !== 'yes') return null;
  if (tags.bus === 'no' || (tags.motor_vehicle === 'no' && tags.bus !== 'yes')) return null;
  const oneway = ['yes', 'true', '1'].includes(tags.oneway) || tags.junction === 'roundabout' ? 1 : tags.oneway === '-1' ? -1 : 0;
  const lanes = integer(tags.lanes, oneway ? fallback.onewayLanes : fallback.lanes, 1, 16);
  const laneWidth = fallback.laneWidth;
  let forward = oneway === 1 ? lanes : 0, backward = oneway === -1 ? lanes : 0;
  if (!oneway) {
    forward = integer(tags['lanes:forward'], Math.max(1, Math.floor(lanes / 2)), 1, 8);
    backward = integer(tags['lanes:backward'], Math.max(1, Math.floor(lanes / 2)), 1, 8);
  }
  const parsedWidth = Number.parseFloat(tags.width);
  const validWidth = Number.isFinite(parsedWidth) && parsedWidth >= 2 && parsedWidth <= 100;
  const width = validWidth ? parsedWidth : (forward + backward) * laneWidth;
  const validLanes = tags.lanes !== undefined
    ? integer(tags.lanes, 0, 1, 16) !== 0
    : tags['lanes:forward'] !== undefined || tags['lanes:backward'] !== undefined;
  return {
    highway, lanes, laneWidth, width, oneway, forward, backward,
    maxspeed: Number.parseFloat(tags.maxspeed) || 40,
    // width wins over lanes because it describes the carriageway actually drawn.
    source: validWidth ? 'osm-width' : validLanes ? 'osm-lanes' : 'inferred',
  };
}

export function buildRoadNetwork(wayRecords, nodeRecords) {
  const nodes = new Map(nodeRecords.map(node => [String(node.id), node]));
  const edges = [], adjacency = new Map(), positions = new Map([...nodes.values()].map(node => [String(node.id), { x: node.x, y: node.y }]));
  for (const way of wayRecords) {
    const profile = roadProfile(way.tags);
    if (!profile) continue;
    const refs = way.refs.map(String);
    for (let i = 1; i < refs.length; i++) {
      const a = nodes.get(refs[i - 1]), b = nodes.get(refs[i]);
      if (!a || !b) continue;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 0.01) continue;
      const directions = profile.oneway === 1 ? [1] : profile.oneway === -1 ? [-1] : [1, -1];
      for (const direction of directions) {
        const from = direction === 1 ? a : b, to = direction === 1 ? b : a;
        const lanes = direction === 1 ? profile.forward : profile.backward;
        // Right-hand traffic: positive offset is to the left of the directed way.
        // A one-way OSM way is one carriageway: pick its rightmost lane. A two-way
        // way is the whole road: the forward half lies to the right of its centreline.
        const laneOffset = profile.oneway
          ? -(profile.lanes / 2 - 0.5) * profile.laneWidth * direction
          : -(lanes - 0.5) * profile.laneWidth * direction;
        const edge = {
          id: `${way.id}:${i - 1}:${direction}`, wayId: String(way.id), wayTags: way.tags,
          from: String(from.id), to: String(to.id), points: [{ x: from.x, y: from.y }, { x: to.x, y: to.y }],
          length, heading: Math.atan2(to.y - from.y, to.x - from.x), profile, laneOffset,
        };
        edges.push(edge);
        if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
        adjacency.get(edge.from).push(edge);
      }
    }
  }
  if (!edges.length) throw new Error('OSM corridor contains no usable directed roads');
  return { edges, adjacency, positions };
}

export function nearestEdges(network, point, limit = 4, maxDistance = 100) {
  return network.edges.map(edge => {
    const hit = projectToSegment(point, edge.points[0], edge.points[1]);
    const angle = angleDifference(Math.atan2(point.y, point.x), edge.heading);
    return { edge, ...hit, angle };
  }).filter(hit => hit.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance || a.angle - b.angle)
    .slice(0, limit);
}

export function candidateEdges(network, point, heading, limit = 4, maxDistance = 100, perWayLimit = 0) {
  // Rank all nearby directed edges before limiting candidates; otherwise a dense
  // junction can discard the correct direction merely because it is 1m farther.
  // `maxDistance` is per-corridor: a long tunnel whose Amap schematic line is drawn
  // ~100 m off the OSM alignment still has to snap to the real tunnel.
  const ranked = network.edges.map(edge => {
    const hit = projectToSegment(point, edge.points[0], edge.points[1]);
    return { edge, ...hit, emission: hit.distance + angleDifference(heading, edge.heading) * 18 + (edge.profile.highway.includes('service') ? 3 : 0) };
  }).filter(hit => hit.distance <= maxDistance)
    .sort((a, b) => a.emission - b.emission);
  if (!perWayLimit) return ranked.slice(0, limit);
  // Keep candidates diverse when one way has many short segments: otherwise eight
  // segments of a nearby residential road can crowd the real arterial out of a layer.
  const diverse = [], perWay = new Map();
  for (const hit of ranked) {
    const count = perWay.get(hit.edge.wayId) ?? 0;
    if (count >= perWayLimit) continue;
    perWay.set(hit.edge.wayId, count + 1);
    diverse.push(hit);
    if (diverse.length >= limit) break;
  }
  return diverse;
}

function shortestNodes(network, start, target) {
  if (start === target) return { distance: 0, nodes: [start], edges: [] };
  const distances = new Map([[start, 0]]), previous = new Map(), heap = [];
  const push = (node, score) => {
    let i = heap.length; heap.push({ node, score });
    while (i) { const parent = (i - 1) >> 1; if (heap[parent].score <= score) break; heap[i] = heap[parent]; i = parent; }
    heap[i] = { node, score };
  };
  const pop = () => {
    const root = heap[0], tail = heap.pop();
    if (heap.length) {
      let i = 0;
      while (i * 2 + 1 < heap.length) {
        let child = i * 2 + 1;
        if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) child++;
        if (heap[child].score >= tail.score) break;
        heap[i] = heap[child]; i = child;
      }
      heap[i] = tail;
    }
    return root;
  };
  const heuristic = node => {
    const a = network.positions.get(node), b = network.positions.get(target);
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  push(start, heuristic(start));
  while (heap.length) {
    const { node: current, score } = pop(), best = distances.get(current);
    if (score > best + heuristic(current)) continue; // Stale heap entry
    if (current === target) break;
    for (const edge of network.adjacency.get(current) || []) {
      const next = best + edge.length;
      if (next < (distances.get(edge.to) ?? Infinity)) {
        distances.set(edge.to, next); previous.set(edge.to, { node: current, edge }); push(edge.to, next + heuristic(edge.to));
      }
    }
  }
  if (!distances.has(target)) return null;
  const nodes = [target], edges = [];
  let current = target;
  while (current !== start) {
    const step = previous.get(current);
    if (!step) return null;
    edges.unshift(step.edge); nodes.unshift(step.node); current = step.node;
  }
  return { distance: distances.get(target), nodes, edges };
}

export function connectEdges(network, from, to, cache = new Map(), maxEndpointDistance = 1200) {
  if (from.edge.id === to.edge.id && to.t >= from.t - 1e-6) {
    return { distance: (to.t - from.t) * from.edge.length, edges: [] };
  }
  const key = `${from.edge.id}->${to.edge.id}`;
  if (cache.has(key)) return cache.get(key);
  // Consecutive observations are metres apart; a connection whose endpoints are
  // kilometres apart cannot be the right transition and would force an exhaustive
  // Dijkstra over an unreachable part of the directed graph. Reject it cheaply.
  const a = network.positions.get(from.edge.to), b = network.positions.get(to.edge.from);
  if (a && b && Math.hypot(a.x - b.x, a.y - b.y) > maxEndpointDistance) {
    const infinite = { distance: Infinity, edges: [] };
    cache.set(key, infinite);
    return infinite;
  }
  const middle = shortestNodes(network, from.edge.to, to.edge.from);
  const distance = middle ? (1 - from.t) * from.edge.length + middle.distance + to.t * to.edge.length : Infinity;
  const result = { distance, edges: middle?.edges || [] };
  cache.set(key, result);
  return result;
}

export function matchPolyline(network, sourcePoints, headingPoints = sourcePoints, options = {}) {
  if (sourcePoints.length < 2) throw new Error('Route needs at least two points');
  const maxDistance = options.maxDistance ?? 100;
  const candidateLimit = options.candidateLimit ?? 4;
  const perWayLimit = options.perWayLimit ?? 0;
  const debug = options.debug ?? false;
  const slowMs = options.slowMs ?? 800;
  const started = Date.now();
  const layers = sourcePoints.map((point, index) => {
    const before = headingPoints[Math.max(0, index - 1)], after = headingPoints[Math.min(headingPoints.length - 1, index + 1)];
    const heading = Math.atan2(after.y - before.y, after.x - before.x);
    const candidates = candidateEdges(network, point, heading, candidateLimit, maxDistance, perWayLimit);
    if (!candidates.length) throw new Error(`No OSM candidate near route point ${index}`);
    return candidates;
  });
  let costs = layers[0].map(hit => hit.emission), back = [], cache = new Map();
  for (let i = 1; i < layers.length; i++) {
    const layerStarted = Date.now();
    const nextCosts = Array(layers[i].length).fill(Infinity), nextBack = Array(layers[i].length);
    for (let j = 0; j < layers[i].length; j++) {
      const hit = layers[i][j], direct = Math.hypot(sourcePoints[i].x - sourcePoints[i - 1].x, sourcePoints[i].y - sourcePoints[i - 1].y);
      for (let k = 0; k < layers[i - 1].length; k++) {
        const previous = layers[i - 1][k], connection = connectEdges(network, previous, hit, cache, options.maxConnectionM ?? 1200);
        if (!Number.isFinite(connection.distance)) continue;
        const detour = Math.max(0, connection.distance - direct);
        const score = costs[k] + hit.emission + connection.distance * 0.025 + detour * 2;
        if (score < nextCosts[j]) { nextCosts[j] = score; nextBack[j] = { index: k, connection }; }
      }
    }
    if (nextCosts.every(value => !Number.isFinite(value))) throw new Error(`Directed route is disconnected at point ${i}`);
    if (debug && (i % 10 === 0 || i === layers.length - 1)) console.log(`[match] layer ${i + 1}/${layers.length} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    if (debug && Date.now() - layerStarted > slowMs) console.log(`[match] slow layer ${i + 1}: ${Date.now() - layerStarted} ms (${layers[i].length} candidates)`);
    costs = nextCosts; back.push(nextBack);
  }
  let index = costs.indexOf(Math.min(...costs));
  if (!Number.isFinite(costs[index])) throw new Error('No complete directed route');
  const selected = Array(layers.length), transitions = Array(layers.length - 1);
  selected[layers.length - 1] = layers.at(-1)[index];
  for (let i = layers.length - 2; i >= 0; i--) {
    const step = back[i][index];
    if (!step) throw new Error(`Broken backtrack at ${i}`);
    index = step.index; // Restore the predecessor before indexing its layer.
    transitions[i] = step.connection; selected[i] = layers[i][index];
    if (!selected[i]) throw new Error(`Missing selected candidate at ${i}`);
  }
  return { selected, transitions, score: Math.min(...costs) };
}

function appendPoint(points, point) {
  const last = points.at(-1);
  if (!last || Math.hypot(last.x - point.x, last.y - point.y) > 0.01) points.push(point);
}

/**
 * Drop there-and-back spikes: an A→B→A reversal is never a legal bus movement, but the
 * per-point DP can accept one when a side spur happens to sit on the Amap schematic
 * (0.4.2 M584 inbound at 银湖: it walked a 12 m spur and back, which pushed the lane
 * centre 4.4 m outside the drawn carriageway). The reversal is removed together with the
 * outbound half of the spur; the rest of the route is untouched.
 */
function removeSpikes(edges) {
  let changed = true;
  while (changed) {
    changed = false;
    for (let index = 1; index < edges.length; index++) {
      if (edges[index].from === edges[index - 1].to && edges[index].to === edges[index - 1].from) {
        edges.splice(index - 1, 2);
        changed = true;
        break;
      }
    }
  }
  return edges;
}

/**
 * Matched geometry plus one mileage span per distinct OSM way. The lane is the same
 * offset polyline the bus drives; `spans` records where each way starts/ends on that
 * exact polyline (junction jogs included), so a mileage lookup and the rendered route
 * can never disagree. `matchedRoutePoints` remains the historical shape for builders.
 */
export function matchedRoute(match) {
  const edgeUses = [];
  match.selected.forEach((hit, index) => {
    if (index) for (const edge of match.transitions[index - 1].edges) edgeUses.push(edge);
    edgeUses.push(hit.edge);
  });
  const unique = removeSpikes(edgeUses.filter((edge, index) => index === 0 || edge.id !== edgeUses[index - 1].id));
  const center = [];
  for (const edge of unique) {
    appendPoint(center, edge.points[0]); appendPoint(center, edge.points[1]);
  }
  const lane = [], spans = [];
  let mileage = 0;
  for (const edge of unique) {
    const offset = offsetPolyline(edge.points, edge.laneOffset);
    const startM = mileage;
    for (const point of offset) {
      const last = lane.at(-1);
      if (!last) { lane.push(point); continue; }
      const step = Math.hypot(last.x - point.x, last.y - point.y);
      if (step <= 0.01) continue;
      lane.push(point);
      mileage += step;
    }
    spans.push({ wayId: String(edge.wayId), startM, endM: mileage });
  }
  return { center, lane, wayIds: [...new Set(unique.map(edge => edge.wayId))], spans };
}

export function matchedRoutePoints(match) {
  const { center, lane, wayIds } = matchedRoute(match);
  return { center, lane, wayIds };
}

export function attachStops(line, lanePoints, origin) {
  let previous = -1;
  return line.stops.map(stop => {
    const local = toLocal(stop, origin), hit = nearestOnPolyline(local, lanePoints);
    if (hit.mileage < previous - 1) throw new Error(`Stop order reverses at ${stop.name}`);
    if (hit.distance > 120) throw new Error(`Stop ${stop.name} is ${Math.round(hit.distance)}m from matched route`);
    previous = hit.mileage;
    return { id: stop.id, name: stop.name, sequence: stop.sequence, lng: stop.lng, lat: stop.lat, x: local.x, y: local.y, routeDistance: hit.mileage, snapDistance: hit.distance };
  });
}

export function routeAt(points, distance) {
  return pointAtDistance(points, distance);
}

export function routeLength(points) {
  return polylineLength(points);
}

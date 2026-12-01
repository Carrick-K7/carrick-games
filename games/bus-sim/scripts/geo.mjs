export const EARTH_RADIUS = 6378137;
export const CHUNK_SIZE = 500;

export function haversine(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Amap publishes GCJ-02. OSM is WGS84. Keep both directions of the transform
// here so source conversion and its regression test share the same constants.
const GCJ_A = 6378245, GCJ_EE = 0.00669342162296594323;
function gcjLat(x, y) {
  return -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
    + (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3
    + (20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI)) * 2 / 3
    + (160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3;
}
function gcjLng(x, y) {
  return 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
    + (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3
    + (20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI)) * 2 / 3
    + (150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3;
}
export function wgsToGcj(point) {
  const rad = Math.PI / 180, lat = point.lat * rad;
  const magic = 1 - GCJ_EE * Math.sin(lat) ** 2, sqrt = Math.sqrt(magic);
  const dLat = gcjLat(point.lng - 105, point.lat - 35) * 180 / (GCJ_A * (1 - GCJ_EE) / (magic * sqrt) * Math.PI);
  const dLng = gcjLng(point.lng - 105, point.lat - 35) * 180 / (GCJ_A / sqrt * Math.cos(lat) * Math.PI);
  return { lng: point.lng + dLng, lat: point.lat + dLat };
}
export function gcjToWgs(point) {
  // Fixed-point inversion converges in a few iterations at city scale.
  let wgs = { lng: point.lng, lat: point.lat };
  for (let i = 0; i < 8; i++) {
    const projected = wgsToGcj(wgs);
    wgs = { lng: wgs.lng + point.lng - projected.lng, lat: wgs.lat + point.lat - projected.lat };
  }
  return wgs;
}

function ecef(point) {
  const WGS84_EE = 0.0066943799901413165;
  const rad = Math.PI / 180, lat = point.lat * rad, lng = point.lng * rad;
  const sinLat = Math.sin(lat), n = EARTH_RADIUS / Math.sqrt(1 - WGS84_EE * sinLat * sinLat);
  return { x: n * Math.cos(lat) * Math.cos(lng), y: n * Math.cos(lat) * Math.sin(lng), z: n * (1 - WGS84_EE) * sinLat };
}
export function localReference(points) {
  return points.reduce((sum, point) => ({ lng: sum.lng + point.lng / points.length, lat: sum.lat + point.lat / points.length }), { lng: 0, lat: 0 });
}
export function toLocal(point, origin) {
  const p = ecef(point), o = ecef(origin), rad = Math.PI / 180;
  const lat = origin.lat * rad, lng = origin.lng * rad;
  const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z;
  const x = -Math.sin(lng) * dx + Math.cos(lng) * dy;
  const y = -Math.sin(lat) * Math.cos(lng) * dx - Math.sin(lat) * Math.sin(lng) * dy + Math.cos(lat) * dz;
  return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y };
}

/** Inverse of `toLocal` near one origin: local ENU metres back to WGS84. */
export function fromLocal(x, y, origin) {
  const rad = Math.PI / 180;
  let lat = origin.lat + y / 111320;
  let lng = origin.lng + x / (111320 * Math.cos(origin.lat * rad));
  for (let iteration = 0; iteration < 8; iteration++) {
    const back = toLocal({ lng, lat }, origin);
    const dx = x - back.x, dy = y - back.y;
    // WGS84 metres per degree at the current latitude.
    const metresLat = 111132.92 - 559.82 * Math.cos(2 * lat * rad) + 1.175 * Math.cos(4 * lat * rad) - 0.0023 * Math.cos(6 * lat * rad);
    const metresLng = 111412.84 * Math.cos(lat * rad) - 93.5 * Math.cos(3 * lat * rad) + 0.118 * Math.cos(5 * lat * rad);
    lat += dy / metresLat;
    lng += dx / metresLng;
  }
  return { lat, lng };
}

export function polylineLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return length;
}

export function projectToSegment(point, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2)) : 0;
  const projected = { x: a.x + dx * t, y: a.y + dy * t };
  return { t, point: projected, distance: Math.hypot(point.x - projected.x, point.y - projected.y) };
}

export function nearestOnPolyline(point, points) {
  let best = null, mileage = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    const hit = projectToSegment(point, a, b);
    if (!best || hit.distance < best.distance) best = { ...hit, segment: i - 1, mileage: mileage + hit.t * length };
    mileage += length;
  }
  if (!best) throw new Error('Cannot project onto an empty polyline');
  return best;
}

export function pointAtDistance(points, distance) {
  const total = polylineLength(points);
  const target = Math.max(0, Math.min(total, distance));
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    if (walked + length >= target && length > 0) {
      const t = (target - walked) / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, heading: Math.atan2(b.y - a.y, b.x - a.x), index: i - 1 };
    }
    walked += length;
  }
  const a = points.at(-2) || points[0], b = points.at(-1);
  return { x: b.x, y: b.y, heading: Math.atan2(b.y - a.y, b.x - a.x), index: Math.max(0, points.length - 2) };
}

export function offsetPolyline(points, offset) {
  return points.map((point, index) => {
    const before = points[Math.max(0, index - 1)], after = points[Math.min(points.length - 1, index + 1)];
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    const left = { x: -(after.y - before.y) / length, y: (after.x - before.x) / length };
    return { x: point.x + left.x * offset, y: point.y + left.y * offset };
  });
}

export function angleDifference(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

export function chunkKey(point) {
  return `${Math.floor(point.x / CHUNK_SIZE)},${Math.floor(point.y / CHUNK_SIZE)}`;
}

export function parseAmapLine(raw) {
  const line = raw.buslines?.find(item => item.start_stop === '坂田旭景佳园总站' && item.end_stop === '文澜有轨电车站');
  if (!line) throw new Error('M288 outbound line is missing');
  if (line.busstops?.length !== 31) throw new Error(`Expected 31 outbound stops, got ${line.busstops?.length}`);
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

/**
 * OSM buildings that exist only below ground. Rendering one as a surface block puts a
 * metro station on top of the road it serves (the 2026-12-01 audit found 12,017 m² of it
 * on the M288 lane alone), so the pack builder and the audit share this one test.
 */
export function isUndergroundBuilding(tags) {
  if (!tags) return false;
  return tags.location === 'underground'
    || Number.parseFloat(tags.layer ?? '') < 0
    || (Number.parseFloat(tags['building:levels'] ?? '') === 0 && Number.parseFloat(tags['building:levels:underground'] ?? '') > 0);
}

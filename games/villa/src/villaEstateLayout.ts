import { VILLA_STREAM_BOUNDS, villaStreamTerrainHeight, villaStreamBridgeHeight } from './villaStream.js';
import { villaAirportApproachContains, villaAirportFootprintFits, villaAirportRoadbedHeight, villaAirportRoadbedNear } from './villaAirportApproachLayout.js';
import { VILLA_SOUTH_GATE } from './villaSouthGateLayout.js';
import { VILLA_AIRFIELD, VILLA_APRON_SERVICE_Y, villaPrivateApronContains, villaPrivateApronFootprintFits, villaPrivateWalkContains } from './villaAirfieldLayout.js';
/** Authoritative metre-scale estate layout. +Z south/front, +X east.
 * Pure game-local datums: World, vehicles and scene all consume this file.
 */
export const VILLA_ESTATE_BOUNDS = { minX: -40, maxX: 62, minZ: -58, maxZ: 162 } as const;
export const VILLA_GARAGE_EXTENT = { minX: 28.2, maxX: 51, minZ: -12, maxZ: 2, roofY: 3.5 } as const;
/** Bays keep their 16.2 m setback from the house's east wall and their spacing,
 *  so the four doors, the pickup's own anchors and every approach stay valid. */
export const VILLA_GARAGE_BAYS = [
  { id: 'sedan', x: 32.4, z: -2.6, doorMinX: 30.2, doorMaxX: 34.7 },
  { id: 'pickup', x: 37.7, z: -2.6, doorMinX: 35.5, doorMaxX: 39.9 },
  { id: 'reserved-1', x: 42.2, z: -2.6, doorMinX: 40.3, doorMaxX: 44.2 },
  { id: 'reserved-2', x: 46.9, z: -2.6, doorMinX: 44.9, doorMaxX: 49 },
] as const;
export const VILLA_PICKUP_LIMITS = { halfWidth: 1.2, halfLength: 2.86, height: 1.98, wheelbase: 3.45, maxSpeed: 140 / 3.6, maxReverse: 3.5, maxSteer: .53 } as const;
const pickupBay = VILLA_GARAGE_BAYS[1];
export const VILLA_PICKUP = {
  center: { x: pickupBay.x, y: 0, z: pickupBay.z },
  seat: { x: pickupBay.x + .52, y: 0, z: pickupBay.z + .37 },
  door: { x: pickupBay.x + 1.1, y: 0, z: pickupBay.z + .42 },
  exit: { x: pickupBay.x + 2.75, y: 0, z: pickupBay.z - .30 },
  body: { minX: pickupBay.x - 1.2, maxX: pickupBay.x + 1.2, minZ: pickupBay.z - 2.86, maxZ: pickupBay.z + 2.86, minY: 0, maxY: 1.98 },
  eyeHeight: 1.58, yaw: Math.PI,
} as const;
export const VILLA_SUV_LIMITS = { halfWidth: .99, halfLength: 2.46, height: 1.72, wheelbase: 2.9, maxSpeed: 160 / 3.6, maxReverse: 4, maxSteer: .55 } as const;
// The coupe-SUV parks in the second reserved bay; the first reserved bay stays
// empty because the pets' shelter route crosses the sill there.
const suvBay = VILLA_GARAGE_BAYS[3];
export const VILLA_SUV = {
  center: { x: suvBay.x, y: 0, z: suvBay.z },
  // The hip sits at the middle of the driver's door: at +.37 the seated camera
  // ended up at the windshield base with the dashboard in the driver's lap.
  seat: { x: suvBay.x + .52, y: 0, z: suvBay.z - .30 },
  door: { x: suvBay.x + 1.08, y: 0, z: suvBay.z + .42 },
  exit: { x: suvBay.x + 2.7, y: 0, z: suvBay.z - .30 },
  body: { minX: suvBay.x - .99, maxX: suvBay.x + .99, minZ: suvBay.z - 2.46, maxZ: suvBay.z + 2.46, minY: 0, maxY: 1.72 },
  eyeHeight: 1.5, yaw: Math.PI,
} as const;
export const VILLA_SCOOTER_PARKING = { x: 54.2, y: 0, z: 7 } as const;
export const VILLA_ESTATE_BUILDINGS = [
  { id: 'house', minX: -24.2, maxX: 28.2, minZ: -18.2, maxZ: 9 },
  { id: 'garage', ...VILLA_GARAGE_EXTENT },
] as const;
/** House envelope as wall centre lines, with the slab and fascia overhang 0.2 m
 * outside. The interior doubled west, east and north in 1.3.0 while the stair
 * and lift core stayed exactly where it was, so the core now sits near the
 * middle of the plan instead of against the east side. Every wall, slab, room
 * and piece of decor is authored from these datums. */
export const VILLA_WEST_WALL = { inner: -24.2, outer: -24.4 } as const;
export const VILLA_EAST_WALL = { inner: 28.2, outer: 28.4 } as const;
export const VILLA_NORTH_WALL = { inner: -18.2, outer: -18.4 } as const;
export const VILLA_SOUTH_WALL = { inner: 9, outer: 9.2 } as const;
/** Subtract the actual union, not its bounding rectangle: the mango behind the garage
 * and the grass in front of its east bays sit outside both slabs. The shaft stays cut. */
export const VILLA_BUILDING_GROUND_CUTS = [
  { minX: VILLA_WEST_WALL.outer, maxX: VILLA_EAST_WALL.outer, minZ: VILLA_NORTH_WALL.outer, maxZ: VILLA_SOUTH_WALL.outer },
  VILLA_GARAGE_EXTENT,
] as const;
/** The pool rectangle. It lives with the layout datums because the seating and
 *  garden modules need it and villaWorld already imports them. */
export const POOL = { minX: -36.4, maxX: -27.7, minZ: -7.5, maxZ: 6.5 } as const;
/** Fence runs live just beyond support bounds, so they never bisect the old
 * garden or expanded garage. Parent samples rail/post Y with terrainHeight. */
const fenceWest = VILLA_ESTATE_BOUNDS.minX - .3, fenceEast = VILLA_ESTATE_BOUNDS.maxX + .3;
const fenceNorth = VILLA_ESTATE_BOUNDS.minZ - .3, fenceSouth = VILLA_ESTATE_BOUNDS.maxZ + .3;
export const VILLA_ESTATE_FENCE_SEGMENTS = [
  { from: { x: fenceWest, z: fenceNorth }, to: { x: fenceWest, z: fenceSouth } },
  { from: { x: fenceEast, z: fenceNorth }, to: { x: fenceEast, z: fenceSouth } },
  { from: { x: fenceWest, z: fenceNorth }, to: { x: fenceEast, z: fenceNorth } },
  // Terminate both the visible timber and its broad-phase chunks against the
  // masonry returns. There is no old invisible rail across the driving lane.
  { from: { x: fenceWest, z: fenceSouth }, to: { x: VILLA_SOUTH_GATE.x - VILLA_SOUTH_GATE.fenceHalf, z: fenceSouth } },
  { from: { x: fenceEast, z: fenceSouth }, to: { x: VILLA_SOUTH_GATE.x + VILLA_SOUTH_GATE.fenceHalf, z: fenceSouth } },
] as const;
export const VILLA_POND_BOUNDS = { minX: -20, maxX: -6, minZ: 67, maxZ: 88 } as const;
export const VILLA_POND = { x: -13, z: 77.5, radiusX: 7, radiusZ: 10.5, waterY: -.10 } as const;
/** Extra western beds sit clear of both the preserved early oval and its long
 * southern branch. No original house, pool or garden planting is replaced. */
export const VILLA_ESTATE_FIELDS = [
  { minX: -22.4, maxX: -15.4, minZ: 30, maxZ: 40.5, crop: 'cabbage' },
  { minX: -22.4, maxX: -15.4, minZ: 43, maxZ: 54.5, crop: 'corn' },
  { minX: -22.4, maxX: -15.4, minZ: 57, maxZ: 63, crop: 'lavender' },
] as const;
export const VILLA_ESTATE_VIEWPOINT = { x: 14, z: 127, radius: 4.2 } as const;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => { const t = clamp01(n); return t * t * t * (t * (t * 6 - 15) + 10); };
export function villaEstateContains(x: number, z: number, radius = 0): boolean {
  const b = VILLA_ESTATE_BOUNDS;
  return Number.isFinite(x) && Number.isFinite(z) && x - radius >= b.minX && x + radius <= b.maxX && z - radius >= b.minZ && z + radius <= b.maxZ;
}
/** Expanded ellipse is conservative for a circular player/tyre footprint. The
 * natural water edge is slightly inside it; no invisible walkable water patch. */
export function villaPondContains(x: number, z: number, padding = 0): boolean {
  const p = VILLA_POND, scale = 1 + Math.max(0, padding) / Math.min(p.radiusX, p.radiusZ);
  // Expanding normalized radius by padding/minRadius conservatively contains
  // the true circular offset even at diagonal ellipse tangents.
  return ((x - p.x) / (p.radiusX * scale)) ** 2 + ((z - p.z) / (p.radiusZ * scale)) ** 2 <= 1;
}
/** Exact polygon/ellipse contact (in ellipse-normalized coordinates), including
 * a pond wholly enclosed by a footprint and edge-only water crossings. */
export function villaPondIntersectsPolygon(points: readonly { x: number; z: number }[], padding = 0): boolean {
  const p = VILLA_POND, scale = 1 + Math.max(0, padding) / Math.min(p.radiusX, p.radiusZ);
  const vertices = points.map(v => ({ x: (v.x - p.x) / (p.radiusX * scale), z: (v.z - p.z) / (p.radiusZ * scale) }));
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[j]!, b = vertices[i]!, dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, -(a.x * dx + a.z * dz) / (dx * dx + dz * dz || 1)));
    if ((a.x + t * dx) ** 2 + (a.z + t * dz) ** 2 <= 1) return true;
    if ((a.z > 0) !== (b.z > 0) && 0 < a.x + (b.x - a.x) * -a.z / (b.z - a.z)) inside = !inside;
  }
  return inside;
}
/** C2-continuous positive rolls; exactly flat near every existing house/garden
 * object. Broad gaussian hills total <2.8m, never steep stair-like height bands.
 * A level pond shelf blends back into the meadow over a generous bank. */
export function villaTerrainGroundHeight(x: number, z: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
  if (z >= VILLA_STREAM_BOUNDS.minZ && z <= VILLA_STREAM_BOUNDS.maxZ) {
    const bank = villaStreamTerrainHeight(x, z); if (bank !== null) return bank;
  }
  if (z <= 35) return 0;
  const hill = (cx: number, cz: number, sx: number, sz: number) => Math.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2));
  const hills = 1.85 * hill(17, 122, 35, 34) + .65 * hill(-10, 151, 30, 26) + .30 * hill(29, 68, 30, 23);
  const pondDistance = Math.hypot((x - VILLA_POND.x) / 10, (z - VILLA_POND.z) / 14);
  return hills * smooth((z - 35) / 26) * smooth((pondDistance - 1) / .75);
}
/** Traversable surface includes timber, while the lawn mesh uses raw ground. */
export function villaTerrainHeight(x: number, z: number): number {
  if (z > VILLA_ESTATE_BOUNDS.maxZ || x > VILLA_ESTATE_BOUNDS.maxX) {
    if (villaPrivateApronContains(x,z)) return VILLA_APRON_SERVICE_Y;
    if (villaPrivateWalkContains(x,z)) return VILLA_AIRFIELD.pavementY;
    if (villaAirportRoadbedNear(x,z)) return villaAirportRoadbedHeight(x,z,villaTerrainGroundHeight);
  }
  return villaStreamBridgeHeight(x, z) ?? villaTerrainGroundHeight(x, z);
}
type XZ = { x:number; z:number };
/** Preserve the original transformed-box test on every estate update. Only
 * an actual boundary crossing needs the indexed swept-road footprint test. */
export function villaVehicleLandFits(pose:XZ & {yaw:number}, footprint:readonly XZ[], bounds:{ minX:number;maxX:number;minZ:number;maxZ:number }, halfWidth:number, halfLength:number, height:number) {
  const b=VILLA_ESTATE_BOUNDS;
  if(bounds.minX>=b.minX && bounds.maxX<=b.maxX && bounds.minZ>=b.minZ && bounds.maxZ<=b.maxZ)return true;
  if(villaPrivateApronFootprintFits(footprint))return true;
  const seam=bounds.minZ<b.maxZ && bounds.maxZ>b.maxZ && Math.abs(pose.x-VILLA_SOUTH_GATE.x)<VILLA_SOUTH_GATE.clearHalf+halfLength;
  if(!seam && !villaAirportApproachContains(pose.x,pose.z))return false;
  // One inscribed disc suffices on the open road. The 20 cm also encloses
  // the pickup's tilted roof even at the maximum designed grade.
  if(villaAirportApproachContains(pose.x,pose.z,Math.hypot(halfWidth,halfLength)+.20))return true;
  const t=villaTerrainOrientation(pose.x,pose.z,pose.yaw), cp=Math.cos(t.pitch),sp=Math.sin(t.pitch),cr=Math.cos(t.roll),sr=Math.sin(t.roll),c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
  const projected=[...footprint];
  for(const x of [-halfWidth,halfWidth])for(const y of [0,height])for(const z of [-halfLength,halfLength]){
    const rx=cr*x-sr*y,rz=sp*(sr*x+cr*y)+cp*z;
    projected.push({x:pose.x+c*rx+s*rz,z:pose.z-s*rx+c*rz});
  }
  return villaAirportFootprintFits(projected,seam?b.maxZ:undefined);
}
function normalAt(x: number, z: number, height: (x: number, z: number) => number) {
  const e = .025, dx = (height(x + e, z) - height(x - e, z)) / (2 * e);
  const dz = (height(x, z + e) - height(x, z - e)) / (2 * e), length = Math.hypot(dx, 1, dz);
  return { x: -dx / length, y: 1 / length, z: -dz / length };
}
export const villaTerrainNormal = (x: number, z: number) => normalAt(x, z, villaTerrainHeight);
export const villaTerrainGroundNormal = (x: number, z: number) => normalAt(x, z, villaTerrainGroundHeight);
/** Three Euler order YXZ: yaw stays the driver's heading; pitch/roll align the
 * chassis up axis to the common terrain normal. Never integrate vertical drift. */
export function villaTerrainOrientation(x: number, z: number, yaw = 0) {
  const n = villaTerrainNormal(x, z), dx = -n.x / n.y, dz = -n.z / n.y;
  const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw), lateral = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const pitch = -Math.atan(forward), roll = Math.atan(lateral * Math.cos(pitch));
  return { y: villaTerrainHeight(x, z), pitch: pitch || 0, roll: roll || 0, order: 'YXZ' as const };
}
export function villaTerrainLocalPoint(pose: { x: number; z: number; yaw: number }, x: number, y: number, z: number) {
  const terrain = villaTerrainOrientation(pose.x, pose.z, pose.yaw), cr = Math.cos(terrain.roll), sr = Math.sin(terrain.roll);
  const cp = Math.cos(terrain.pitch), sp = Math.sin(terrain.pitch), c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  const rx = cr * x - sr * y, ry = cp * (sr * x + cr * y) - sp * z, rz = sp * (sr * x + cr * y) + cp * z;
  return { x: pose.x + c * rx + s * rz, y: terrain.y + ry, z: pose.z - s * rx + c * rz };
}
/** Ground anchors retain the familiar yaw-only XZ coordinates; the walking and
 * seated camera base is the exact support at that anchor, not a baked zero. */
export function villaTerrainAnchor(pose: { x: number; z: number; yaw: number }, localX: number, localZ: number) {
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), x = pose.x + c * localX + s * localZ, z = pose.z - s * localX + c * localZ;
  return { x, y: villaTerrainHeight(x, z), z };
}
export function villaTerrainBounds(pose: { x: number; z: number; yaw: number }, halfWidth: number, halfLength: number, height: number) {
  // Analytic transformed-box extents: one terrain evaluation, not eight corner
  // evaluations for every obstacle during a 120Hz vehicle substep.
  const t = villaTerrainOrientation(pose.x, pose.z, pose.yaw), cr = Math.cos(t.roll), sr = Math.sin(t.roll), cp = Math.cos(t.pitch), sp = Math.sin(t.pitch), c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), h = height / 2;
  const xx = c * cr + s * sp * sr, xy = -c * sr + s * sp * cr, xz = s * cp;
  const yx = cp * sr, yy = cp * cr, yz = -sp;
  const zx = -s * cr + c * sp * sr, zy = s * sr + c * sp * cr, zz = c * cp;
  const cx = pose.x + xy * h, cy = t.y + yy * h, cz = pose.z + zy * h;
  const ex = halfWidth * Math.abs(xx) + h * Math.abs(xy) + halfLength * Math.abs(xz);
  const ey = halfWidth * Math.abs(yx) + h * Math.abs(yy) + halfLength * Math.abs(yz);
  const ez = halfWidth * Math.abs(zx) + h * Math.abs(zy) + halfLength * Math.abs(zz);
  return { minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: cy - ey, maxY: cy + ey };
}

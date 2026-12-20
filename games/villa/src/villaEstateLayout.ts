import { VILLA_STREAM_BOUNDS, villaStreamTerrainHeight, villaStreamBridgeHeight } from './villaStream.js';
import { villaAirportApproachContains, villaAirportFootprintFits, villaAirportRoadbedHeight, villaAirportRoadbedNear } from './villaAirportApproachLayout.js';
import { VILLA_SOUTH_GATE } from './villaSouthGateLayout.js';
import { VILLA_AIRFIELD, VILLA_APRON_SERVICE_Y, villaPrivateApronContains, villaPrivateApronFootprintFits, villaPrivateWalkContains } from './villaAirfieldLayout.js';
/** Authoritative metre-scale estate layout. +Z south/front, +X east.
 * Pure game-local datums: World, vehicles and scene all consume this file.
 */
export const VILLA_ESTATE_BOUNDS = { minX: -40, maxX: 62, minZ: -58, maxZ: 162 } as const;
export const VILLA_GARAGE_EXTENT = { minX: 28.2, maxX: 62, minZ: -26, maxZ: 2, roofY: 3.5 } as const;
/** The garage's own plan, derived from the shell so the walls and the bays can
 *  never drift apart. The shell walls are 0.22 m thick on their centre line. */
const garageInnerMaxZ = VILLA_GARAGE_EXTENT.maxZ - .11;
const garageInnerMinZ = VILLA_GARAGE_EXTENT.minZ + .11;
/** The plan is authored in whole centimetres, so every derived line is snapped
 *  back onto that grid. Two lines that are meant to meet must not differ by a
 *  2e-15 m float, which would read as a hairline gap in a painted parking bay
 *  and would refuse a 5.72 m pickup that is exactly as long as its bay. */
const mm = (n: number) => Math.round(n * 1000) / 1000;
/** The roller-door row: 7.5 m deep from the south wall inwards, so the
 *  longest vehicle in the fleet parks wholly inside its own bay. */
const southRowDepth = 7.5;
/** The central aisle: 6.4 m clear between the two rows. The pickup's own
 *  minimum turning radius is 3.45 / tan(0.53) = 5.894 m, so 6.4 m is the
 *  width that lets the longest vehicle in the fleet turn out of the aisle
 *  and into a gallery bay instead of only the sedan. */
const aisleWidth = 6.4;
/** The open gallery row: 5.9 m deep. The pickup is 5.72 m long, so it parks
 *  nose-in with 9 cm of air at each end instead of touching the painted line. */
const galleryRowDepth = 5.9;
const southRowBackZ = mm(garageInnerMaxZ - southRowDepth);
const northRowFrontZ = mm(garageInnerMaxZ - southRowDepth - aisleWidth);
const northRowBackZ = mm(garageInnerMaxZ - southRowDepth - aisleWidth - galleryRowDepth);
/** The drive line through the central aisle, clear of the columns and of
 *  the marked walkway band. */
const aisleZ = mm(garageInnerMaxZ - southRowDepth - aisleWidth / 2);
/** Where a vehicle stands in an open gallery bay: the middle of the row, so
 *  every vehicle in the fleet parks wholly inside every one of the eight. */
const galleryBayZ = mm((northRowFrontZ + northRowBackZ) / 2);
export const VILLA_GARAGE_PLAN = {
  innerMinX: VILLA_GARAGE_EXTENT.minX + .11,
  innerMaxX: VILLA_GARAGE_EXTENT.maxX - .11,
  innerMinZ: garageInnerMinZ,
  innerMaxZ: garageInnerMaxZ,
  southRowBackZ,
  aisleWidth,
  northRowFrontZ,
  northRowBackZ,
  aisleZ,
  /** The marked pedestrian band: 1.3 m wide, from the house's east door to the
   *  garage's east end, clear of every bay, column and roller door. It runs
   *  along the BACK of the roller-door row, where a parked car cannot reach
   *  it, so the aisle's own drive line and the band's north edge stay apart. */
  walk: {
    width: 1.3,
    bandSouthZ: southRowBackZ,
    bandNorthZ: mm(southRowBackZ - 1.3),
    legWestX: VILLA_GARAGE_EXTENT.minX + .11,
    legEastX: 29.95,
    legSouthZ: 1.8,
    legNorthZ: mm(southRowBackZ - 1.3),
    eastX: 61.2,
  },
} as const;
/** The eight roller-door bays along the garage's south wall. The south wall cuts
 *  one doorway per bay in THIS list, so the list must hold the row that has
 *  doors and nothing else: two overlapping doorways leave their timber jambs
 *  standing inside one another, and those jambs block the cars in the real
 *  doors. The first four keep the pickup's own anchors and every approach. */
export const VILLA_GARAGE_BAYS = [
  { id: 'sedan', row: 'south', x: 32.4, z: -2.6, doorMinX: 30.2, doorMaxX: 34.7 },
  { id: 'pickup', row: 'south', x: 37.7, z: -2.6, doorMinX: 35.5, doorMaxX: 39.9 },
  { id: 'reserved-1', row: 'south', x: 42.2, z: -2.6, doorMinX: 40.3, doorMaxX: 44.2 },
  { id: 'reserved-2', row: 'south', x: 46.9, z: -2.6, doorMinX: 44.9, doorMaxX: 49 },
  { id: 'bay-05', row: 'south', x: 50.65, z: -2.6, doorMinX: 49.2, doorMaxX: 52.1 },
  { id: 'bay-06', row: 'south', x: 53.75, z: -2.6, doorMinX: 52.3, doorMaxX: 55.2 },
  { id: 'bay-07', row: 'south', x: 56.85, z: -2.6, doorMinX: 55.4, doorMaxX: 58.3 },
  { id: 'bay-08', row: 'south', x: 59.95, z: -2.6, doorMinX: 58.5, doorMaxX: 61.4 },
] as const;
/** The eight open gallery bays on the north side of the central aisle. They face
 *  the aisle and carry no roller door, so the one south drive reaches every one.
 *  The row stops 1.09 m short of the shell's east wall: the pickup's own outer
 *  front corner sweeps 1.75 m east of a bay's centre line on the turn out of
 *  the aisle, so the easternmost bay's centre has to stand at x <= 60.14 for
 *  that corner to clear the wall at 61.89. */
export const VILLA_GARAGE_GALLERY_BAYS = [
  { id: 'north-01', row: 'north', x: 38.1, z: galleryBayZ, doorMinX: 36.65, doorMaxX: 39.55 },
  { id: 'north-02', row: 'north', x: 41.2, z: galleryBayZ, doorMinX: 39.75, doorMaxX: 42.65 },
  { id: 'north-03', row: 'north', x: 44.3, z: galleryBayZ, doorMinX: 42.85, doorMaxX: 45.75 },
  { id: 'north-04', row: 'north', x: 47.4, z: galleryBayZ, doorMinX: 45.95, doorMaxX: 48.85 },
  { id: 'north-05', row: 'north', x: 50.5, z: galleryBayZ, doorMinX: 49.05, doorMaxX: 51.95 },
  { id: 'north-06', row: 'north', x: 53.6, z: galleryBayZ, doorMinX: 52.15, doorMaxX: 55.05 },
  { id: 'north-07', row: 'north', x: 56.7, z: galleryBayZ, doorMinX: 55.25, doorMaxX: 58.15 },
  { id: 'north-08', row: 'north', x: 59.8, z: galleryBayZ, doorMinX: 58.35, doorMaxX: 61.25 },
] as const;
/** All sixteen bays, the roller-door row first. */
export const VILLA_GARAGE_ALL_BAYS = [...VILLA_GARAGE_BAYS, ...VILLA_GARAGE_GALLERY_BAYS] as const;
/** The workshop corner: the north-west strip the gallery row leaves free for
 *  the benches, the tool board and the charging pedestal. No bay reaches it. */
export const VILLA_GARAGE_WORKSHOP = {
  minX: VILLA_GARAGE_EXTENT.minX + .11,
  maxX: 36.55,
  minZ: VILLA_GARAGE_EXTENT.minZ + .11,
  maxZ: VILLA_GARAGE_PLAN.northRowFrontZ,
} as const;
/** The service hall behind the open gallery row: the benches, the stockroom
 *  and the tyre store, with the gallery's back line as its southern edge.
 *  The workshop strip above joins it, so the two form one L-shaped
 *  back-of-house around the parking rows. */
export const VILLA_GARAGE_SERVICE_HALL = {
  minX: VILLA_GARAGE_EXTENT.minX + .11,
  maxX: VILLA_GARAGE_EXTENT.maxX - .11,
  minZ: VILLA_GARAGE_EXTENT.minZ + .11,
  maxZ: VILLA_GARAGE_PLAN.northRowBackZ,
} as const;
/** Structural pilasters on the gallery's back wall, one in each gap between
 *  the open bays. They stand clear of every bay mouth and of the walkway
 *  band, and clear of the swing of a car turning in off the aisle. The
 *  roller-door row needs none: the masonry piers between its doors are that
 *  wall's own structure, and a column there would stand in the swinging
 *  envelope of the truck that reverses in. */
export const VILLA_GARAGE_COLUMNS = [
  { x: 36.55, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 39.65, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 42.75, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 45.85, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 48.95, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 52.05, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 55.15, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
  { x: 58.25, z: VILLA_GARAGE_PLAN.northRowBackZ, width: .12 },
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
/** The estate's OPEN structures: a roof carried on posts, with no walls and no
 * rain roof of its own. They are listed apart from VILLA_ESTATE_BUILDINGS,
 * which means a closed building that keeps the rain off an occupied room and
 * therefore carries a solid roof height. An open pavilion must never inherit
 * that 7.24 m solid roof, so the two lists stay apart. */
export const VILLA_ESTATE_OPEN_STRUCTURES = [
  { id: 'creek-pavilion', minX: 5.6, maxX: 12.4, minZ: -48.6, maxZ: -41.0, roofTop: 3.62 },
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
  // The east boundary steps around the enlarged garage: the garage's own east
  // wall is the boundary between its north and south walls, so no rail ever
  // crosses the shell or stands inside the shell.
  { from: { x: fenceEast, z: fenceNorth }, to: { x: fenceEast, z: VILLA_GARAGE_EXTENT.minZ - .2 } },
  { from: { x: fenceEast, z: VILLA_GARAGE_EXTENT.maxZ + .3 }, to: { x: fenceEast, z: 8 } },
  { from: { x: fenceEast, z: 18 }, to: { x: fenceEast, z: fenceSouth } },
  { from: { x: fenceWest, z: fenceNorth }, to: { x: fenceEast, z: fenceNorth } },
  // Terminate both the visible timber and its broad-phase chunks against the
  // masonry returns. There is no old invisible rail across the driving lane.
  { from: { x: fenceWest, z: fenceSouth }, to: { x: VILLA_SOUTH_GATE.x - VILLA_SOUTH_GATE.fenceHalf, z: fenceSouth } },
  { from: { x: fenceEast, z: fenceSouth }, to: { x: VILLA_SOUTH_GATE.x + VILLA_SOUTH_GATE.fenceHalf, z: fenceSouth } },
] as const;
/** The east boundary hedge, planted along the east fence. It never stands in
 *  the enlarged garage: it runs south of the garage's south wall and again
 *  north of its north wall, and the court approach runs between it and the
 *  badminton hall. */
export const VILLA_ESTATE_HEDGE_X = VILLA_ESTATE_BOUNDS.maxX - 1.15;
export const VILLA_ESTATE_HEDGE_SITES = [
  ...[3.6, 5.6].map(z => ({ x: VILLA_ESTATE_HEDGE_X, z })),
  ...[-28.4, -30.4, -32.4, -34.4].map(z => ({ x: VILLA_ESTATE_HEDGE_X, z })),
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
  const seam=bounds.minX<b.maxX && bounds.maxX>b.maxX && Math.abs(pose.z-13)<VILLA_SOUTH_GATE.clearHalf+halfLength;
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

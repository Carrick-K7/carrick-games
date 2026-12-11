import type { VillaCollider, VillaPosition } from './villaWorld.js';

// +X runs down the court; +Z is the house side. All physical input, rendered
// stock, floor/grass cuts and rain shelter use this one surveyed datum.
// The hall stands on the north lawn between the house's north wall and the
// stream's south bank, west of the brook walk, so the enlarged garage can take
// the whole north-east ground. The porch opens on the alley that runs along
// the house's north wall to the north door.
const bounds = { minX: -30.50, maxX: -11.10, minZ: -31.50, maxZ: -20.35 } as const;
const centre = { x: (bounds.minX + bounds.maxX) / 2, y: 0, z: (bounds.minZ + bounds.maxZ) / 2 };
const entrance = { x: centre.x + 7.60, y: 0, z: bounds.maxZ };
const point = (u: number, y: number, v: number) => ({ x: centre.x + u, y, z: centre.z + v });
export const VILLA_BADMINTON = {
  bounds, centre, entrance,
  // The covered threshold in front of the door: 3 m wide, 1.35 m deep, always
  // derived from the wall it stands against.
  landing: { minX: entrance.x - 1.5, maxX: entrance.x + 1.5, minZ: bounds.maxZ, maxZ: bounds.maxZ + 1.35 },
  wall: .24, doorWidth: 2.52, doorHeight: 2.84,
  roof: { minX: bounds.minX - .40, maxX: bounds.maxX + .40, minZ: bounds.minZ - .38, maxZ: bounds.maxZ + .38 },
  roofTop: 9.68, roofPitch: .13, clearHeight: 8.23,
  porch: { minX: entrance.x - 1.55, maxX: entrance.x + 1.55, minZ: bounds.maxZ - .10, maxZ: bounds.maxZ + .94, top: 3.16 },
  courtLength: 13.40, courtWidth: 6.10, singlesWidth: 5.18, shortService: 1.98, doublesLongInset: .76,
  line: .04, netPostHeight: 1.55, netCentreHeight: 1.524, netDepth: .76,
  rack: point(9.19, .88, 3.325), approach: point(8.50, 0, 3.325), rackRadius: .85, serve: point(4.60, 0, 1.20), meetingOffset: .47,
  trainer: point(-9.06, 1.38, 0), trainerTravel: 2.48,
  shuttleRestTilt: 1.32, shuttleRestY: .01442,
} as const;
const B = VILLA_BADMINTON;
export function villaBadmintonContains(x: number, z: number): boolean {
  return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
}
export function villaBadmintonRoofAt(x: number, z: number): number | null {
  const r = B.roof;
  if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return B.roofTop - B.roofPitch * Math.abs(z - centre.z);
  const p = B.porch;
  return x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ ? p.top : null;
}
export function villaBadmintonNetTop(z: number): number {
  const t = Math.min(1, Math.abs(z - centre.z) / (B.courtWidth / 2));
  return B.netCentreHeight + (B.netPostHeight - B.netCentreHeight) * t * t;
}
const box = (minX: number, maxX: number, minZ: number, maxZ: number, minY: number, maxY: number): VillaCollider => ({ minX, maxX, minZ, maxZ, minY, maxY });
const { minX: w, maxX: e, minZ: n, maxZ: s } = bounds, t = B.wall, d = B.doorWidth / 2;
const netZ1 = centre.z - B.courtWidth / 2, netZ2 = centre.z + B.courtWidth / 2;
export const VILLA_BADMINTON_COLLIDERS: readonly VillaCollider[] = [
  box(w, w + t, n, s, 0, B.roofTop), box(e - t, e, n, s, 0, B.roofTop), box(w + t, e - t, n, n + t, 0, 8.89),
  box(w + t, entrance.x - d, s - t, s, 0, 8.89), box(entrance.x + d, e - t, s - t, s, 0, 8.89),
  box(entrance.x - d, entrance.x + d, s - t, s, B.doorHeight, 8.89),
  // Flush slab; the capsule stands on the existing zero datum, not on a second floor a step higher.
  box(w, e, n, s, -.12, 0), box(B.landing.minX, B.landing.maxX, s, B.landing.maxZ, -.07, 0),
  box(centre.x - .012, centre.x + .012, netZ1, netZ2, B.netCentreHeight - B.netDepth, B.netPostHeight),
  ...[netZ1, netZ2].map(z => box(centre.x - .031, centre.x + .031, z - .031, z + .031, 0, B.netPostHeight)),
  box(e - .57, e - t, B.rack.z - .87, B.rack.z + .87, .08, 1.69),
  // Fixed cover and motor rail behind the travelling practice face; more than 2 m beyond the baseline.
  box(w + t, B.trainer.x - .04, centre.z - 2.79, centre.z + 2.79, 1.01, 1.46),
];
export const villaBadmintonNearRack = (p: VillaPosition) => villaBadmintonContains(p.x, p.z) && Math.abs(p.y) <= .4 && p.x < e - t && Math.hypot(p.x - B.approach.x, p.z - B.approach.z) <= B.rackRadius;
export const villaBadmintonServiceBox = (p: VillaPosition) => p.x >= centre.x + B.shortService && p.x <= centre.x + B.courtLength / 2 && Math.abs(p.z - centre.z) <= B.singlesWidth / 2 && Math.abs(p.y) < .34;

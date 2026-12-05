import { VILLA_GRAND_JET as jet } from './villaGrandJetModelDatums.js';

/** Metres in the AIRFRAME, not the camera or the world. Points on the walk are
 * feet. Points on the pilot transfer are eyes: never add the standing height. */
export interface GrandJetCabinFoot { x: number; z: number }
const standingEyeHeight = 1.50;
const foot = (x: number, z: number) => ({ x, y: jet.floorY, z });
const standing = (x: number, z: number) => ({ x, y: jet.floorY + standingEyeHeight, z });
const entry = foot(0, jet.door.z), pilotApproach = foot(0, -8.42);
const driverEye = { ...jet.eye, fov: 68 };
// The aisle bounds are the range a FOOT CENTRE may take, not the clear width
// of the aisle. A body of radius .19 either side of that range leaves
// 0.26 + 2 x 0.19 = 0.64 m of clear floor between the sideboards.
const aisle = { minX: -.13, maxX: .13, minZ: -8.42, maxZ: 5.02 };
// Only the port side branches off: a slight rightward stick while walking aft
// should slide along the aisle instead of entering a dead end by the galley.
const vestibule = { minX: -.70, maxX: aisle.maxX, minZ: jet.door.z - .28, maxZ: jet.door.z + .28 };
export const GRAND_JET_CABIN_LAYOUT = {
  floorY: jet.floorY, ceilingY: jet.finishedCeilingY, standingEyeHeight,
  entry, entryYaw: Math.PI, entryPitch: -.16, driverEye, pilotApproach,
  passengerEye: { ...standing(0, 3.60), yaw: 0, pitch: -.17 },
  walk: { aisle, vestibule, bodyRadius: .19 },
  skeleton: [[foot(-.70, jet.door.z), entry], [pilotApproach, entry, foot(0, 5.02)]],
  // Pass the seat back along its inboard side BEFORE moving across the cushion.
  // The aft edge of the pedestal and the captain's outboard arm rest leave this free.
  pilotPath: [standing(0, pilotApproach.z), standing(0, -9.78), { x: -.10, y: 2.95, z: -10.38 },
    { x: -.33, y: 2.87, z: -10.92 }, driverEye],
} as const;

type Rect = typeof aisle;
const inside = (x: number, z: number, r: Rect) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Slide on the T-shaped carpet, in LOCAL X/Z. Clamp the swept two axes rather
 * than projecting a destination to the nearest rail (which would cut a corner). */
export function stepGrandJetCabinWalk(from: GrandJetCabinFoot, dx: number, dz: number): GrandJetCabinFoot {
  let { x, z } = inside(from.x, from.z, aisle) || inside(from.x, from.z, vestibule) ? from : entry;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return { x, z };
  // A suspension or a mis-scaled stick cannot turn into a jump down the cabin.
  const distance = Math.hypot(dx, dz), scale = distance > 1 ? 1 / distance : 1;
  const steps = Math.max(1, Math.ceil(Math.min(distance, 1) / .065));
  for (let i = 0; i < steps; i++) {
    const cross = z >= vestibule.minZ && z <= vestibule.maxZ;
    x = clamp(x + dx * scale / steps, cross ? vestibule.minX : aisle.minX, cross ? vestibule.maxX : aisle.maxX);
    const along = x >= aisle.minX && x <= aisle.maxX;
    z = clamp(z + dz * scale / steps, along ? aisle.minZ : vestibule.minZ, along ? aisle.maxZ : vestibule.maxZ);
  }
  return { x, z };
}
export function grandJetCabinActionAt({ x, z }: GrandJetCabinFoot): 'door' | 'pilot' | null {
  if (inside(x, z, vestibule) && x < -.42) return 'door';
  if (inside(x, z, aisle) && z < -8.02) return 'pilot';
  return null;
}

// 1+1 abreast. Facing denotes the longitudinal direction in the aircraft:
// a positive facing row looks aft across the deployed starboard writing table.
export const GRAND_JET_CLUB_ROWS = [
  { z: -3.80, facing: 1 }, { z: -1.80, facing: -1 }, { z: .20, facing: 1 }, { z: 2.20, facing: -1 },
] as const;
export const GRAND_JET_CLUB_SEAT_X = .74;
/** Four 14 inch PlaneView II displays: the captain's pair on the left, the
 * copilot's pair on the right, the two navigation screens inboard. */
export const GRAND_JET_DISPLAYS = ([0, 1, 2, 3] as const).map(i => ({
  id: i === 0 ? 'pfd-left' : i === 1 ? 'nd-left' : i === 2 ? 'nd-right' : 'pfd-right',
  x: [-.60, -.28, .28, .60][i], y: jet.pilotPfd.y, z: jet.pilotPfd.z,
  width: .286, height: .215,
}));

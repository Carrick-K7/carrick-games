import { VILLA_EXECUTIVE_JET as jet } from './villaExecutiveJetModelDatums.js';

/** Metres in the AIRFRAME, not the camera or the world. Points on the walk are
 * feet. Points on the pilot transfer are eyes: never add the standing height. */
export interface ExecutiveCabinFoot { x: number; z: number }
const standingEyeHeight = 1.50;
const foot = (x: number, z: number) => ({ x, y: jet.floorY, z });
const standing = (x: number, z: number) => ({ x, y: jet.floorY + standingEyeHeight, z });
const entry = foot(0, jet.door.z), pilotApproach = foot(0, -4.54);
const driverEye = { ...jet.eye, fov: 68 };
const aisle = { minX: -.10, maxX: .10, minZ: -4.58, maxZ: 3.34 };
// Only the port side branches off: a slight rightward stick while walking aft
// should slide along the aisle instead of entering a dead end by the galley.
const vestibule = { minX: -.63, maxX: aisle.maxX, minZ: jet.door.z - .25, maxZ: jet.door.z + .25 };
export const EXECUTIVE_CABIN_LAYOUT = {
  floorY: jet.floorY, ceilingY: jet.finishedCeilingY, standingEyeHeight,
  entry, entryYaw: Math.PI, entryPitch: -.16, driverEye, pilotApproach,
  passengerEye: { ...standing(0, 3.10), yaw: 0, pitch: -.17 },
  walk: { aisle, vestibule, bodyRadius: .19 },
  skeleton: [ [foot(-.63, jet.door.z), entry], [pilotApproach, entry, foot(0, 3.34)] ],
  // Pass the seat back along its inboard side BEFORE moving across the cushion.
  // The aft edge of the pedestal and the captain's outboard arm rest leave this free.
  pilotPath: [standing(0, pilotApproach.z), standing(0, -4.91), { x: -.08, y: 2.82, z: -5.13 },
    { x: -.31, y: 2.73, z: -5.13 }, driverEye],
} as const;

type Rect = typeof aisle;
const inside = (x: number, z: number, r: Rect) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Slide on the T-shaped carpet, in LOCAL X/Z. Clamp the swept two axes rather
 * than projecting a destination to the nearest rail (which would cut a corner). */
export function stepExecutiveCabinWalk(from: ExecutiveCabinFoot, dx: number, dz: number): ExecutiveCabinFoot {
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
export function executiveCabinActionAt({ x, z }: ExecutiveCabinFoot): 'door' | 'pilot' | null {
  if (inside(x, z, vestibule) && x < -.39) return 'door';
  if (inside(x, z, aisle) && z < -4.39) return 'pilot';
  return null;
}

// 1+1 abreast. Facing denotes the longitudinal direction in the aircraft:
// a positive facing row looks aft across the deployed starboard writing table.
export const EXECUTIVE_CLUB_ROWS = [
  { z: -1.90, facing: 1 }, { z: .32, facing: -1 }, { z: 2.43, facing: -1 },
] as const;
export const EXECUTIVE_CLUB_SEAT_X = .66;
export const EXECUTIVE_DISPLAYS = ([-1, 0, 1] as const).map(side => ({
  id: side === -1 ? 'pfd-left' : side === 1 ? 'pfd-right' : 'map',
  x: side * Math.abs(jet.pilotPfd.x), y: jet.pilotPfd.y, z: jet.pilotPfd.z,
  width: .394, height: .225,
}));

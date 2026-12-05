import { VILLA_AIRFIELD as field, VILLA_AIRPORT_DROPOFF as court } from './villaAirfieldLayout.js';
import { villaAirportApproachEdgeDistance } from './villaAirportApproachLayout.js';
import { villaExecutiveObstacleFloor } from './villaExecutiveFlightClearance.js';
import { VILLA_EXECUTIVE_JET as jet } from './villaExecutiveJetModelDatums.js';

/** Independent south turning apron. +X east/+Z south. It joins the END of the
 * asphalt; not one metre of the original 450 m runway is reclassified or moved. */
const rw = field.runway, stand = { x: field.terminal.x + 14, y: field.pavementY, z: rw.maxZ + 25, heading: Math.PI / 2 };
const boarding = { x: stand.x - jet.door.foot.z, y: field.pavementY, z: stand.z + jet.door.foot.x };
const pad = { minX: stand.x - 13, maxX: stand.x + 30, minZ: rw.maxZ + 8, maxZ: stand.z + 19 };
export const VILLA_EXECUTIVE_APRON = { stand, boarding, pavementY: field.pavementY, pad,
  /** Clip away the NW corner facing the bend in the public road. */
  chamferX: 9, chamferZ: 12, neck: { minX: rw.minX, maxX: rw.maxX, minZ: rw.maxZ, maxZ: pad.minZ } } as const;
export const VILLA_EXECUTIVE_WALK = [ { x: court.x + court.radius - .4, z: court.z }, { x: boarding.x, z: court.z }, boarding ] as const;
export const VILLA_EXECUTIVE_WALK_HALF = 1.2;
const [lip, elbow] = VILLA_EXECUTIVE_WALK, w = VILLA_EXECUTIVE_WALK_HALF;
export const VILLA_EXECUTIVE_WALK_PANELS = [
  { minX: lip.x - .25, maxX: elbow.x + w, minZ: lip.z - w, maxZ: elbow.z + w },
  { minX: elbow.x - w, maxX: elbow.x + w, minZ: elbow.z + w, maxZ: boarding.z + .49 },
] as const;
const [entry, walk] = VILLA_EXECUTIVE_WALK_PANELS;
/** Inset the union, not each slab, so a standing circle rolls past the elbow
 * without finding an invisible wall. The landing ends BEFORE the first tread. */
export function villaExecutiveWalkContains(x: number, z: number, radius = 0): boolean {
  if (!(radius >= 0 && x >= entry.minX + radius && x <= walk.maxX - radius &&
    z >= entry.minZ + radius && z <= walk.maxZ - radius)) return false;
  if (x < walk.minX && z > entry.maxZ) return false;
  const dx = Math.max(0, x - walk.minX), dz = Math.max(0, entry.maxZ - z);
  return dx * dx + dz * dz >= radius * radius;
}
/** Wheel support is continuous across the neck and runway seams. This survey is
 * never used as a pedestrian or road-vehicle permit. Wings may overhang grass. */
export function villaExecutivePavementContains(x: number, z: number, inset = 0): boolean {
  if (!(inset >= 0)) return false;
  const strip = x >= rw.minX + inset && x <= rw.maxX - inset && z >= rw.minZ + inset && z <= pad.maxZ - inset;
  if (strip) return true;
  const { chamferX: dx, chamferZ: dz } = VILLA_EXECUTIVE_APRON;
  return x >= pad.minX + inset && x <= pad.maxX - inset && z >= pad.minZ + inset && z <= pad.maxZ - inset &&
    (x - pad.minX) * dz + (z - pad.minZ) * dx >= dx * dz + inset * Math.hypot(dx,dz);
}
/** A full tyre contact circle and a reserved wing corridor. In the working
 * strip the wings clear the retained terminal, windsock and hangars even on a
 * hand-flown turn. The terminal side of the strip is NOT a jet taxiway. */
export function villaExecutiveTaxiFits(x: number, z: number, heading: number): boolean {
  if (!villaExecutivePavementContains(x, z, .23)) return false;
  const cx = (rw.minX + rw.maxX) / 2;
  if (z < pad.minZ && Math.abs(x - cx) > 2.1) return false;
  const c = Math.cos(heading), s = Math.sin(heading);
  for (const g of jet.gear) {
    if (!villaExecutivePavementContains(x + c * g.x - s * g.z, z + s * g.x + c * g.z, .19)) return false;
  }
  // Keep even the tips and tail out of the PUBLIC road. Wing overhang above
  // unoccupied verge is fine. The slower exact road survey is only needed at
  // the clipped corner; there are no public roads along the rest of the strip.
  if (x < stand.x + 3 && z > 131 && z < 180 && villaAirportApproachEdgeDistance(x, z, 13) < 12.3) return false;
  return villaExecutiveObstacleFloor(x,z,heading,0,0,field.pavementY)<=field.pavementY;
}

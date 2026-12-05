import type { VillaDrivingPose, VILLA_CAR_LIMITS } from './villaDriving.js';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import type { VillaCollider } from './villaWorld.js';

type Shell = Pick<typeof VILLA_CAR_LIMITS, 'halfWidth' | 'halfLength' | 'height'>;
interface Section { width: number; length: number; bottom: number; roof: number }
export interface VillaTourSweepKnot extends VillaDrivingPose { metres: number; section?: Section; middle?: VillaTourSweepKnot }

/** Same level OBB and terrain-relative vertical interval as villaCarOverlaps.
 * Compute it once per queried pose, not once per prop. The lowest 7 cm of the
 * chassis clear flush tracks/floor surfaces in the actual drivetrain too. */
function section(p: VillaTourSweepKnot, shell: Shell): Section {
  if (p.section) return p.section;
  const t = villaTerrainOrientation(p.x, p.z, p.yaw), cp = Math.cos(t.pitch);
  const sp = Math.abs(Math.sin(t.pitch)), sr = Math.abs(Math.sin(t.roll));
  const rise = shell.halfWidth * cp * sr + shell.halfLength * sp;
  return p.section = {
    width: shell.halfWidth + shell.height * sr, length: shell.halfLength + shell.height * sp,
    bottom: t.y - rise + .07, roof: t.y + rise + shell.height * cp * Math.cos(t.roll),
  };
}

/** Halfway along the integrated circular arc, not halfway along its chord. */
function midpoint(a: VillaTourSweepKnot, b: VillaTourSweepKnot): VillaTourSweepKnot {
  const k = .5 * Math.tan((b.yaw - a.yaw) / 4);
  return { x: (a.x + b.x) / 2 - (b.z - a.z) * k, z: (a.z + b.z) / 2 + (b.x - a.x) * k,
    yaw: (a.yaw + b.yaw) / 2, metres: (a.metres + b.metres) / 2 };
}

/** First metres at which a whole translating, rotating body can touch this
 * thin/live AABB. Clip the centre chord against the four SAT slabs in time:
 * on a straight, even a diagonal pass has NO extra lateral/behind clearance.
 * Rotation and arc sag need a conservative bound; refine only that possible
 * contact, rather than reducing the entire route to centimetre samples. */
export function villaTourSweepContact(a: VillaTourSweepKnot, b: VillaTourSweepKnot, box: VillaCollider, shell: Shell, radius: number, whole = true): number {
  const span = b.metres - a.metres, angle = Math.abs(b.yaw - a.yaw), sag = span * angle / 8;
  const reach = radius + sag;
  if (box.minX > Math.max(a.x, b.x) + reach || box.maxX < Math.min(a.x, b.x) - reach ||
      box.minZ > Math.max(a.z, b.z) + reach || box.maxZ < Math.min(a.z, b.z) - reach) return Infinity;

  // Coarse spans are shared by all candidates in this query; recursive halves
  // are private and must never install their midpoint on a different interval.
  const m = whole ? (a.middle ??= midpoint(a, b)) : midpoint(a, b);
  const u = section(a, shell), v = section(b, shell), w = section(m, shell);
  const bottom = Math.min(u.bottom, v.bottom, w.bottom), roof = Math.max(u.roof, v.roof, w.roof);
  if (box.maxY <= bottom || box.minY >= roof) return Infinity;
  const width = Math.max(u.width, v.width, w.width), length = Math.max(u.length, v.length, w.length);
  const pad = sag + Math.hypot(width, length) * angle / 2;
  const c = Math.cos(m.yaw), s = Math.sin(m.yaw), ac = Math.abs(c), as = Math.abs(s);
  const x = a.x - (box.minX + box.maxX) / 2, z = a.z - (box.minZ + box.maxZ) / 2;
  const dx = b.x - a.x, dz = b.z - a.z, bx = (box.maxX - box.minX) / 2, bz = (box.maxZ - box.minZ) / 2;
  let lo = 0, hi = 1;
  const clip = (offset: number, velocity: number, extent: number) => {
    if (Math.abs(velocity) < 1e-12) return Math.abs(offset) <= extent;
    const a = (-extent - offset) / velocity, b = (extent - offset) / velocity;
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
    return lo <= hi;
  };
  if (!clip(x, dx, width * ac + length * as + bx + pad) || !clip(z, dz, width * as + length * ac + bz + pad) ||
      !clip(x*c-z*s, dx*c-dz*s, width + bx*ac + bz*as + pad) ||
      !clip(x*s+z*c, dx*s+dz*c, length + bx*as + bz*ac + pad)) return Infinity;

  // A curb or overhead prop must overlap at the same place the car reaches
  // its height; do not apply the lowest/highest Y of a whole hill to the car.
  const marginalY = box.maxY <= Math.max(u.bottom, v.bottom, w.bottom) || box.minY >= Math.min(u.roof, v.roof, w.roof);
  if (span > .025 && (pad > .004 || marginalY)) {
    const first = villaTourSweepContact(a, m, box, shell, radius, false);
    return first !== Infinity ? first : villaTourSweepContact(m, b, box, shell, radius, false);
  }
  // A bumper exactly touching BEHIND us at t=0, with no future overlap, is
  // not a reason to stay there. Positive overlap still goes to the drivetrain.
  return a.metres === 0 && hi * span <= 1e-9 ? Infinity : a.metres + lo * span;
}

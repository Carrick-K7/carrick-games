import { R, TABLE, type Pocket } from './table-spec';

// Meridional cross section of the revolved pot. Each interval is a frustum.
// Offset the profile by the *sphere*, not a diameter-wide vertical cylinder.
// Closest contact can be on an end ring rather than on a sloping face.
function wall(p: Pocket, height: number, leather: boolean) {
  const { linerDepth, linerRatio, leather: rings } = p.profile;
  let limit = Infinity;
  let z0 = -linerDepth,
    r0 = p.well * linerRatio;
  for (let n = 1; n < (leather ? rings.length : 2); n++) {
    const z1 = Math.min(rings[n][0], TABLE.railTop);
    const r1 = rings[n][1];
    const slope = (r1 - r0) / (z1 - z0);
    const z = Math.max(z0, Math.min(z1, height - (R * slope) / Math.sqrt(1 + slope * slope)));
    const dz = height - z;
    if (Math.abs(dz) < R) {
      const gap = r0 + slope * (z - z0) - Math.sqrt(R * R - dz * dz);
      limit = Math.min(limit, gap);
    }
    z0 = z1;
    r0 = r1;
  }
  return { limit };
}

export type FallingBall = { x: number; y: number; z: number; vx: number; vy: number; vz: number };

// Local normal points from the lip towards the sphere centre. Gravity is
// applied only once by World. The slate supplies a normal reaction, never
// a horizontal force on a resting ball whose centre is over supported cloth.
export function rimContact(b: FallingBall, p: Pocket, nx: number, ny: number, d: number) {
  const h = R + b.z;
  const depth = p.well - d;
  const front = nx * p.axis.x + ny * p.axis.y >= p.openCos;
  if (front && h > 0) {
    if (depth < R && h * h + depth * depth < R * R) {
      const up = Math.sqrt(R * R - depth * depth);
      b.z = up - R;
      const radial = depth / R,
        vertical = up / R;
      const into = b.vz * vertical - (b.vx * nx + b.vy * ny) * radial;
      if (into < 0) {
        b.vx += nx * into * radial;
        b.vy += ny * into * radial;
        b.vz -= vertical * into;
      }
    }
    return;
  }
  if (d < p.well * p.profile.linerRatio - R || h >= TABLE.railTop + R) return;
  const { limit } = wall(p, h, !front);
  if (d <= limit) return;
  // The leather is backed by the vertical iron, not a rigid ramp. Resolve
  // compression against the iron and dissipate sliding along the lining.
  const closing = b.vx * nx + b.vy * ny;
  b.x = p.x + nx * limit;
  b.y = p.y + ny * limit;
  if (closing <= 0) return;
  const impulse = (1 + (h > 0 ? 0.37 : 0.22)) * closing;
  const slide = b.vy * nx - b.vx * ny;
  const friction = Math.sign(slide) * Math.min(Math.abs(slide), impulse * 0.45);
  b.vx += ny * friction - nx * impulse;
  b.vy -= nx * friction + ny * impulse;
  return { speed: closing, normal: { x: nx, y: ny }, surface: h > 0 ? ('leather' as const) : ('liner' as const) };
}

import { VILLA_NORTH_WALL } from './villaEstateLayout.js';
import { VILLA_STREAM_BRIDGE as bridge, VILLA_STREAM_PATH as trail } from './villaStream.js';

/** The change of material sits on dry land BEFORE the original gravel fan.
 * Keep its full 2.2 → 4.8 m flare, then cross on the existing timber, not on a
 * second strip laid over the ramp. +Z goes towards the real north door sill. */
export const BROOK_WALK_GRAVEL_JOIN = bridge.approachMaxZ + 4;
export const BROOK_WALK_ROWS = [
  [BROOK_WALK_GRAVEL_JOIN, -trail.halfWidth, trail.halfWidth],
  [-27.58, -1.12, 1.12], [-27.05, -1.04, 1.23], [-26.14, -.88, 1.43],
  [-25.07, -.66, 1.60], [-24.06, -.49, 1.76], [-23.22, -.49, 1.82],
  [-22.19, -.64, 1.74], [-21.11, -.90, 1.56], [-20.04, -1.14, 1.41],
  [-19.18, -1.31, 1.38], [VILLA_NORTH_WALL.outer, -1.39, 1.39],
] as const; // [z, left turf edge, right turf edge], in ascending z
/** Plan of just the dressed walk; the bridge, its fans and north trail have their own map datums. */
export const VILLA_BROOK_WALK_LINE = BROOK_WALK_ROWS.map(([z,l,r])=>({x:(l+r)/2,z}));

export function brookWalkEdges(z: number) {
  const rows = BROOK_WALK_ROWS;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i-1]!, b = rows[i]!;
    if (z > b[0] && i < rows.length-1) continue;
    const t = Math.min(1, Math.max(0, (z-a[0])/(b[0]-a[0])));
    return { left: a[1]+(b[1]-a[1])*t, right: a[2]+(b[2]-a[2])*t };
  }
  throw new Error('Empty brook walk');
}
/** Same convex quads for the spade cut in the grass and the bed that fills it.
 * CCW in X/Z (the lawn clipper's convention). No overlapping turf at a seam. */
export const BROOK_WALK_CUTS = BROOK_WALK_ROWS.slice(1).map((b, i) => {
  const a = BROOK_WALK_ROWS[i]!;
  return { polygon: [{x:a[1],z:a[0]}, {x:a[2],z:a[0]}, {x:b[2],z:b[0]}, {x:b[1],z:b[0]}],
    bounds:{minX:Math.min(a[1], b[1]), maxX:Math.max(a[2], b[2]), minZ:a[0], maxZ:b[0]} };
});
export function brookWalkContains(x: number, z: number, margin = 0) {
  if (z < BROOK_WALK_GRAVEL_JOIN-margin || z > VILLA_NORTH_WALL.outer+margin || Math.abs(x) > 2+margin) return false;
  const {left,right} = brookWalkEdges(z); return x >= left-margin && x <= right+margin;
}

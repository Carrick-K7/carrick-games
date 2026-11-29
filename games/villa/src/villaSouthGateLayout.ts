/** Surveyed at the southernmost crest of the original estate loop (x=13.985,
 * z=150.779). The old drivable footprint stopped at z=162, 30 cm before this
 * fence centre. Local +Z leaves the estate; the road crosses normal to the gate. */
export const VILLA_SOUTH_GATE = {
  x:14, z:162.3, clearHalf:6.1, fenceHalf:14.1,
} as const;

// The parking planner can anticipate these two powered leaves opening at the
// approach sensor. Physical driving, walking, and all fixed piers still use
// the live collider positions, never this planning exemption.
const powered = new WeakSet<object>();
export function registerVillaPoweredGateLeaf(collider:object) { powered.add(collider); }
export function isVillaPoweredGateLeaf(collider:object) { return powered.has(collider); }

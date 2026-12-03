import { BATH_DOOR_IDS, BATH_PULL_BACK, BATH_PULL_HEIGHT, BATH_USE_REACH, bathHallPlate, VILLA_BATH_DOOR_DIMENSIONS as D, VILLA_BATH_OPENINGS } from './villaBathDoorLayout.js';
import { bathLeafZ, VILLA_BATH_SLIDING_LEAVES, type VillaBathDoorState } from './villaBathDoors.js';
import { villaWallOccludes, type VillaHotspot, type VillaPosition } from './villaWorld.js';

export type VillaUseTarget = VillaHotspot & { anchor?: VillaPosition };
type Leaf = (typeof VILLA_BATH_SLIDING_LEAVES)[number];
const pairs = BATH_DOOR_IDS.map(which => {
  const opening = VILLA_BATH_OPENINGS[which], plate = bathHallPlate(which);
  const leaves = VILLA_BATH_SLIDING_LEAVES.filter(l => l.which === which);
  const minZ = Math.min(plate.z, ...leaves.map(l => l.parkedZ + l.handleZ)) - BATH_USE_REACH;
  return { which, opening, plate, leaves, minZ };
});

/** Keep the old threshold approach. Elsewhere, only reachable hardware on the
 * visitor's side can operate the door. The actual leaf transform supplies the
 * pull position throughout the stroke, including while reversing or blocked. */
export function resolveBathDoorUse(p: VillaPosition, state: VillaBathDoorState, base: VillaHotspot | null,
  yaw: number, pitch: number, eyeHeight: number): VillaUseTarget | null {
  if (Math.abs(p.y - D.floorY) > .4) return base;
  for (const { which, opening, plate, leaves, minZ } of pairs) {
    if (Math.abs(p.x - opening.x) > BATH_USE_REACH + D.farTrackDepth + D.thickness / 2 ||
        p.z < minZ || p.z > opening.z1 + BATH_USE_REACH) continue;
    const id = `bath-door-${which}` as const, atThreshold = base?.id === id;
    const progress = which === 'west' ? state.progressW : state.progressE;
    const cosPitch = Math.cos(pitch), lookX = -Math.sin(yaw) * cosPitch, lookZ = -Math.cos(yaw) * cosPitch, lookY = Math.sin(pitch);
    const rival = base && !atThreshold ? Math.hypot(p.x - base.x, p.z - base.z) : Infinity;
    let best = Infinity, anchor: VillaPosition | undefined;

    function offer(x: number, z: number, other?: Leaf) {
      const dx = x - p.x, dz = z - p.z, distance = Math.hypot(dx, dz);
      if (!atThreshold && distance > BATH_USE_REACH) return;
      // A visitor facing the reading-hall sofa can still sit on it. If they
      // deliberately face the door control beside it, a tap operates the door.
      const dy = D.floorY + BATH_PULL_HEIGHT - p.y - eyeHeight;
      const facing = (dx * lookX + dy * lookY + dz * lookZ) / Math.max(.001, Math.hypot(distance, dy));
      const aimed = facing > .90 && distance <= BATH_USE_REACH;
      if (base && !atThreshold && (facing < .15 || (distance >= rival && !aimed))) return;
      const score = distance - (aimed ? .35 : 0);
      if (score >= best) return;
      // The other parallel pane, not just the wall, can conceal a finger cup.
      if (other && Math.abs(dx) > .00001) {
        const t = (other.x - Math.sign(dx) * D.thickness / 2 - p.x) / dx;
        if (t > 0 && t < 1 && Math.abs(p.z + t * dz - bathLeafZ(other, progress)) < other.width / 2) return;
      }
      if (villaWallOccludes(p, { x, y: D.floorY, z })) return;
      best = score; anchor = { x, y: D.floorY + BATH_PULL_HEIGHT, z };
    }

    for (const [i, leaf] of leaves.entries()) {
      const side = p.x < leaf.x ? -1 : 1;
      offer(leaf.x + side * BATH_PULL_BACK, bathLeafZ(leaf, progress) + leaf.handleZ, leaves[1 - i]);
    }
    if ((p.x - opening.x) * opening.swing < 0) offer(plate.x + plate.outward * plate.depth, plate.z);
    if (!anchor && !atThreshold) continue;
    const open = state[which], side = which === 'west' ? '西' : '东';
    return { id, x: anchor?.x ?? base!.x, y: D.floorY, z: anchor?.z ?? base!.z, radius: BATH_USE_REACH, anchor,
      name: `${open ? 'Close' : 'Open'} the ${which} bath door`, zh: `${open ? '关闭' : '打开'}浴室${side}门` };
  }
  return base;
}

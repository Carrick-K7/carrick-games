import * as THREE from 'three';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider } from './villaWorld.js';
import { grandJetSection, grandJetSkinX, VILLA_GRAND_JET as D, VILLA_GRAND_JET_GEAR as GEAR, VILLA_GRAND_JET_STEPS as STEPS } from './villaGrandJetModelDatums.js';
import { GRAND_JET_WING, GRAND_JET_TAIL } from './villaGrandJetModelFlyingSurfaces.js';
import { clamp, mix, type P3 } from './villaGrandJetModelStock.js';

type Kind = 'radome' | 'belly' | 'roof' | 'side-wall' | 'tail-cone' | 'wing' | 'stabiliser' | 'nacelle' | 'gear' | 'entry-door' | 'stair-rail';
type Motion = 'fixed' | 'door' | 'gear';
export interface GrandJetCollisionPart { kind: Kind; label: string; collider: VillaCollider; node: THREE.Object3D; mesh: THREE.Mesh }

/** Stable, typed broad-phase refs. The shared world also uses a local narrow
 * phase; turning a swept 14 m wing must not become a solid rectangle of apron. */
export function grandJetCollisions(root: THREE.Group, hull: THREE.Mesh, rig: THREE.SkinnedMesh, door: THREE.Bone, legs: THREE.Bone[],
  rails: { posts: THREE.Bone[]; bar: THREE.Bone; length: number }[]) {
  const parts: GrandJetCollisionPart[] = [], bounds: THREE.Box3[] = [], inverses: THREE.Matrix4[] = [], motions: Motion[] = [];
  const p = new THREE.Vector3(), local = new THREE.Vector3(), global = new THREE.Box3(), planeInv = new THREE.Matrix4();
  let opened = 0;
  const add = (kind: Kind, label: string, lo: P3, hi: P3, node: THREE.Object3D = root, motion: Motion = 'fixed',
    refine?: (x: number, y: number, z: number, height: number) => boolean) => {
    // Sorted corners: a reversed station pair must still give a real box, never
    // an empty one that would leave this collider stuck at the local origin.
    const box = new THREE.Box3().setFromPoints([new THREE.Vector3(...lo), new THREE.Vector3(...hi)]), inv = new THREE.Matrix4();
    const c: VillaCollider = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
    parts.push({ kind, label, collider: c, node, mesh: node === root ? hull : rig }); bounds.push(box); inverses.push(inv); motions.push(motion);
    setVillaColliderNarrowPhase(c, (point, height) => {
      const R = PLAYER_RADIUS;
      if (point.x < c.minX - R || point.x > c.maxX + R || point.z < c.minZ - R || point.z > c.maxZ + R) return false;
      if (kind === 'entry-door' && opened >= .999) {
        // Once deployed, the top of this leaf is a STAIR support. The lower
        // skin still obstructs someone underneath, and the two rails are solid.
        local.set(point.x, point.y, point.z).applyMatrix4(planeInv);
        if (Math.abs(local.z - D.door.z) < .39) {
          for (const step of STEPS) if (Math.abs(step.x - local.x) <= step.depth / 2 + .018 && local.y >= step.y - .028) return false;
          if (local.x >= D.door.sill.x - .125 && local.y >= D.floorY - .028) return false;
        }
      }
      p.set(point.x, point.y, point.z).applyMatrix4(inv);
      const dx = p.x - clamp(p.x, box.min.x, box.max.x), dz = p.z - clamp(p.z, box.min.z, box.max.z);
      return dx * dx + dz * dz < R * R && (!refine || refine(p.x, p.y, p.z, height));
    });
  };
  const longitudinal = [D.noseZ, -13.95, -13.10, -12.10, -11.05, -10.34, D.door.z - D.door.width / 2,
    D.door.z + D.door.width / 2, -6.10, -4.30, -2.20, -.10, 2.00, 4.10, 6.10, 8.10, 10.10, 12.10, 13.60, D.tailZ];
  for (let i = 1; i < longitudinal.length; i++) {
    const z0 = longitudinal[i - 1], z1 = longitudinal[i], za = grandJetSection(z0), zb = grandJetSection(z1);
    const w = Math.max(za.rx, zb.rx), bottom = Math.min(za.cy - za.ry, zb.cy - zb.ry), top = Math.max(za.cy + za.ry, zb.cy + zb.ry);
    if (z1 <= -12.10 || z0 >= 11.05) {
      const kind = z1 <= -12.10 ? 'radome' : 'tail-cone'; add(kind, `${kind}-${i}`, [-w, bottom, z0], [w, top, z1]); continue;
    }
    add('belly', `keel-${i}`, [-w * .66, bottom, z0], [w * .66, D.floorY - .026, z1]);
    add('roof', `crown-${i}`, [-w * .51, top - .14, z0], [w * .51, top, z1]);
    for (const sg of [-1, 1]) {
      if (sg < 0 && z0 >= D.door.z - D.door.width / 2 && z1 <= D.door.z + D.door.width / 2) continue;
      const x0 = Math.min(grandJetSkinX(1.60, z0), grandJetSkinX(1.60, z1)) - .014;
      add('side-wall', `cheek-${sg}-${i}`, [sg < 0 ? -w : x0, D.floorY - .06, z0], [sg < 0 ? -x0 : w, top - .16, z1]);
    }
  }
  for (const sg of [-1, 1]) {
    for (let i = 1; i < GRAND_JET_WING.length; i++) {
      const a = GRAND_JET_WING[i - 1], b = GRAND_JET_WING[i];
      add('wing', `wing-${sg}-${i}`, [sg < 0 ? -b[0] : a[0], a[1] - a[4] * .40, a[2]], [sg < 0 ? -a[0] : b[0], b[1] + Math.max(a[4], b[4]), b[3]], root, 'fixed',
        (x, y, z, height) => { const t = clamp((Math.abs(x) - a[0]) / (b[0] - a[0]));
          return z > mix(a[2], b[2], t) - PLAYER_RADIUS && z < mix(a[3], b[3], t) + PLAYER_RADIUS && y + height > mix(a[1] - .39 * a[4], b[1] - .39 * b[4], t); });
    }
    for (let i = 1; i < GRAND_JET_TAIL.length; i++) {
      const a = GRAND_JET_TAIL[i - 1], b = GRAND_JET_TAIL[i];
      add('stabiliser', `T-plane-${sg}-${i}`, [sg < 0 ? -b[0] : a[0], a[1] - a[4] * .60, a[2]], [sg < 0 ? -a[0] : b[0], b[1] + Math.max(a[4], b[4]), b[3]], root, 'fixed',
        (x, y, z) => { const t = clamp((Math.abs(x) - a[0]) / (b[0] - a[0]));
          return z > mix(a[2], b[2], t) - PLAYER_RADIUS && z < mix(a[3], b[3], t) + PLAYER_RADIUS && y > mix(a[1] - .39 * a[4], b[1] - .39 * b[4], t); });
    }
    const x = sg * 2.62; add('nacelle', `engine-${sg}`, [x - .822, 1.66, 8.695], [x + .822, 3.31, 14.455]);
  }
  add('stabiliser', 'fin', [-.246, 3.00, 11.55], [.246, 7.75, 16.215]);
  GEAR.forEach((g, i) => {
    const k = legs[i], p = k.position, w = i ? .172 : .208;
    add('gear', `tyre-${i}`, [g.x - w - p.x, -p.y, g.z - g.r - p.z], [g.x + w - p.x, g.r * 2 - p.y, g.z + g.r - p.z], k, 'gear');
    add('gear', `oleo-${i}`, [Math.min(0, g.x - p.x) - .060, g.r - p.y, -.08], [Math.max(0, g.x - p.x) + .06, .032, .30], k, 'gear');
  });
  for (let i = 0; i < 6; i++) {
    const d = D.door, ya = mix(d.bottom, d.top, i / 6), yb = mix(d.bottom, d.top, (i + 1) / 6), mid = (ya + yb) / 2;
    const xs = [ya, mid, yb].map(y => -grandJetSkinX(y, d.z) - d.sill.x);
    add('entry-door', `leaf-${i}`, [Math.min(...xs), ya - d.bottom, -.45], [Math.max(...xs) + .045, yb - d.bottom, .45], door, 'door');
  }
  for (const rail of rails) {
    for (const post of rail.posts) add('stair-rail', post.name, [-.026, -rail.length - .015, -.026], [.026, .026, .026], post, 'door');
    add('stair-rail', rail.bar.name, [-.025, -.068, -.025], [.035, .960, .025], rail.bar, 'door');
  }
  const update = (pose: boolean, doorChanged: boolean, gearChanged: boolean, open: number) => {
    opened = open;
    if (pose) planeInv.copy(root.matrixWorld).invert();
    for (let i = 0; i < parts.length; i++) {
      if (!pose && !(doorChanged && motions[i] === 'door') && !(gearChanged && motions[i] === 'gear')) continue;
      const part = parts[i], c = part.collider;
      const m = part.node.matrixWorld; inverses[i].copy(m).invert(); global.copy(bounds[i]).applyMatrix4(m);
      c.minX = global.min.x; c.minY = global.min.y; c.minZ = global.min.z;
      c.maxX = global.max.x; c.maxY = global.max.y; c.maxZ = global.max.z;
    }
  };
  return { parts, colliders: parts.map(p => p.collider), update };
}

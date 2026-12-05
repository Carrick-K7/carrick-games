import * as THREE from 'three';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider } from './villaWorld.js';
import { executiveJetSection, executiveJetSkinX, VILLA_EXECUTIVE_JET as D, VILLA_EXECUTIVE_JET_GEAR as GEAR, VILLA_EXECUTIVE_JET_STEPS as STEPS } from './villaExecutiveJetModelDatums.js';
import { EXECUTIVE_WING } from './villaExecutiveJetShellFlyingSurfaces.js';
import { clamp, mix, type P3 } from './villaExecutiveJetModelStock.js';

type Kind = 'radome' | 'belly' | 'roof' | 'side-wall' | 'tail-cone' | 'wing' | 'stabiliser' | 'nacelle' | 'gear' | 'entry-door' | 'stair-rail';
type Motion = 'fixed' | 'door' | 'gear';
export interface ExecutiveJetCollisionPart { kind: Kind; label: string; collider: VillaCollider; node: THREE.Object3D; mesh: THREE.Mesh }

/** Stable, typed broad-phase refs. The shared world also uses a local narrow
 * phase; turning a swept 10 m wing must not become a solid rectangle of apron. */
export function executiveJetCollisions(root: THREE.Group, hull: THREE.Mesh, rig: THREE.SkinnedMesh, door: THREE.Bone, legs: THREE.Bone[],
  rails: { posts: THREE.Bone[]; bar: THREE.Bone; length: number }[]) {
  const parts: ExecutiveJetCollisionPart[] = [], bounds: THREE.Box3[] = [], inverses: THREE.Matrix4[] = [], motions: Motion[] = [];
  const p = new THREE.Vector3(), local = new THREE.Vector3(), global = new THREE.Box3(), planeInv = new THREE.Matrix4();
  let opened = 0;
  const add = (kind: Kind, label: string, lo: P3, hi: P3, node: THREE.Object3D = root, motion: Motion = 'fixed',
    refine?: (x: number, y: number, z: number, height: number) => boolean) => {
    const box = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)), inv = new THREE.Matrix4();
    const c: VillaCollider = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
    parts.push({ kind, label, collider: c, node, mesh: node === root ? hull : rig }); bounds.push(box); inverses.push(inv); motions.push(motion);
    setVillaColliderNarrowPhase(c, (point, height) => {
      const R = PLAYER_RADIUS;
      if (point.x < c.minX - R || point.x > c.maxX + R || point.z < c.minZ - R || point.z > c.maxZ + R) return false;
      if (kind === 'entry-door' && opened >= .999) {
        // Once deployed, the top of this leaf is a STAIR support. The lower
        // skin still obstructs someone underneath, and the two rails are solid.
        local.set(point.x, point.y, point.z).applyMatrix4(planeInv);
        if (Math.abs(local.z - D.door.z) < .37) {
          for (const step of STEPS) if (Math.abs(step.x - local.x) <= step.depth / 2 + .018 && local.y >= step.y - .028) return false;
          if (local.x >= D.door.sill.x - .117 && local.y >= D.floorY - .028) return false;
        }
      }
      p.set(point.x, point.y, point.z).applyMatrix4(inv);
      const dx = p.x - clamp(p.x, box.min.x, box.max.x), dz = p.z - clamp(p.z, box.min.z, box.max.z);
      return dx * dx + dz * dz < R * R && (!refine || refine(p.x, p.y, p.z, height));
    });
  };
  const longitudinal = [-9.35, -8.33, -7.44, -6.40, -5.12, D.door.z - D.door.width / 2, D.door.z + D.door.width / 2, .45, 3.72, 4.55, 5.75, 7.25, 8.40, 9.35];
  for (let i = 1; i < longitudinal.length; i++) {
    const z0 = longitudinal[i - 1], z1 = longitudinal[i], za = executiveJetSection(z0), zb = executiveJetSection(z1);
    const w = Math.max(za.rx, zb.rx), bottom = Math.min(za.cy - za.ry, zb.cy - zb.ry), top = Math.max(za.cy + za.ry, zb.cy + zb.ry);
    if (z1 <= -6.4 || z0 >= 4.55) {
      const kind = z1 <= -6.4 ? 'radome' : 'tail-cone'; add(kind, `${kind}-${i}`, [-w, bottom, z0], [w, top, z1]); continue;
    }
    add('belly', `keel-${i}`, [-w * .66, bottom, z0], [w * .66, D.floorY - .026, z1]);
    add('roof', `crown-${i}`, [-w * .51, top - .14, z0], [w * .51, top, z1]);
    for (const sg of [-1, 1]) {
      if (sg < 0 && z0 >= D.door.z - D.door.width / 2 && z1 <= D.door.z + D.door.width / 2) continue;
      const x0 = Math.min(executiveJetSkinX(1.44, z0), executiveJetSkinX(1.44, z1)) - .014;
      add('side-wall', `cheek-${sg}-${i}`, [sg < 0 ? -w : x0, D.floorY - .06, z0], [sg < 0 ? -x0 : w, top - .16, z1]);
    }
  }
  for (const sg of [-1, 1]) {
    for (let i = 1; i < EXECUTIVE_WING.length; i++) {
      const a = EXECUTIVE_WING[i - 1], b = EXECUTIVE_WING[i];
      add('wing', `wing-${sg}-${i}`, [sg < 0 ? -b[0] : a[0], a[1] - a[4] * .40, a[2]], [sg < 0 ? -a[0] : b[0], b[1] + Math.max(a[4], b[4]), b[3]], root, 'fixed',
        (x, y, z, height) => { const t = clamp((Math.abs(x) - a[0]) / (b[0] - a[0]));
          return z > mix(a[2], b[2], t) - PLAYER_RADIUS && z < mix(a[3], b[3], t) + PLAYER_RADIUS && y + height > mix(a[1] - .39 * a[4], b[1] - .39 * b[4], t); });
    }
    const x = sg * 1.89; add('nacelle', `engine-${sg}`, [x - .603, 2.112, 3.93], [x + .603, 3.33, 6.85]);
    add('stabiliser', `T-plane-${sg}`, [sg < 0 ? -3.60 : 0, 5.55, 7.04], [sg < 0 ? 0 : 3.60, 5.87, 9.28]);
  }
  add('stabiliser', 'fin', [-.213, 2.62, 4.83], [.213, 5.77, 9.18]);
  GEAR.forEach((g, i) => {
    const k = legs[i], p = k.position, w = i ? .159 : .189;
    add('gear', `tyre-${i}`, [g.x - w - p.x, -p.y, g.z - g.r - p.z], [g.x + w - p.x, g.r * 2 - p.y, g.z + g.r - p.z], k, 'gear');
    add('gear', `oleo-${i}`, [Math.min(0, g.x - p.x) - .060, g.r - p.y, -.08], [Math.max(0, g.x - p.x) + .06, .032, .30], k, 'gear');
  });
  for (let i = 0; i < 6; i++) {
    const d = D.door, ya = mix(d.bottom, d.top, i / 6), yb = mix(d.bottom, d.top, (i + 1) / 6), mid = (ya + yb) / 2;
    const xs = [ya, mid, yb].map(y => -executiveJetSkinX(y, d.z) - d.sill.x);
    add('entry-door', `leaf-${i}`, [Math.min(...xs), ya - d.bottom, -.43], [Math.max(...xs) + .045, yb - d.bottom, .43], door, 'door');
  }
  for (const rail of rails) {
    for (const post of rail.posts) add('stair-rail', post.name, [-.024, -rail.length - .014, -.024], [.024, .024, .024], post, 'door');
    add('stair-rail', rail.bar.name, [-.023, -.063, -.023], [.033, .900, .023], rail.bar, 'door');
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

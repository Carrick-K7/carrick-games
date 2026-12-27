import * as THREE from 'three';
import type { VillaFinishStocks } from './villaCollectionBindings.js';
import type { villaFinishOptions } from './villaCollection.js';
import type { MotorTyre } from './villaMotorFinish.js';

type Wheel = ReturnType<typeof villaFinishOptions<'wheels'>>[number];
type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** The turned barrel shares a draw with its brake disk. The swept spokes
 * can share one with the recessed hub and bolts. Match the two sections
 * of coachWheels in hub coordinates, before the animated body moves. */
function cutWheel(mesh: Surface, tyre: MotorTyre, rim: number, utility: boolean, alloy: boolean) {
  const { x, y, z } = tyre.mesh.position, face = tyre.width * .405;
  const uv = mesh.geometry.getAttribute('uv');
  const p = mesh.geometry.getAttribute('position'), n = mesh.geometry.getAttribute('normal');
  const spoke: number[] = [], lip: number[] = [];
  const span = rim - .006 - .039;
  for (let i = 0; i < p.count; i++) {
    const a = (p.getX(i) - x) * Math.sign(x);
    if (a < -tyre.width * .391 || a > face + .0031 || Math.abs(p.getZ(i) - z) > rim + .007) continue;
    const r = Math.hypot(p.getY(i) - y, p.getZ(i) - z);
    const v = (r - .039) / span;
    const dish = face - .009 - (1 - v) ** 2 * (utility ? .012 : .025);
    if ((!alloy || utility) && v >= -.0001 && v <= 1.0001 &&
        a >= dish - .0121 && a <= dish + .0061 && Math.abs(v * 5 - Math.round(v * 5)) < .001) {
      spoke.push(i);
    } else if (alloy && r >= rim - .0181 && r <= rim + .0061) lip.push(i);
  }
  // Preserve only the spoke vertices. Every preview starts from the factory
  // cut, even after many edits. The bead, cap, bolts and track never move.
  const saved = new Float32Array(spoke.length * 5);
  for (let j = 0; j < spoke.length; j++) {
    const i = spoke[j], k = j * 5;
    saved[k] = p.getY(i); saved[k + 1] = p.getZ(i);
    saved[k + 2] = n.getX(i); saved[k + 3] = n.getY(i); saved[k + 4] = n.getZ(i);
  }
  const normal = new THREE.Vector3();
  return (rgb: THREE.BufferAttribute, blade: THREE.Color, edge: THREE.Color, option?: Wheel) => {
    for (const i of lip) rgb.setXYZ(i, edge.r, edge.g, edge.b);
    for (let j = 0; j < spoke.length; j++) {
      const i = spoke[j], k = j * 5;
      if (!option) {
        p.setXYZ(i, p.getX(i), saved[k], saved[k + 1]);
        n.setXYZ(i, saved[k + 2], saved[k + 3], saved[k + 4]);
        // Keep the turned face bright on one flank of a swept spoke.
        // The stock coating returns with its original geometry on reset.
        const facing = Math.max(0, saved[k+2] * Math.sign(x));
        const highlight = uv.getX(i) ** 3 * facing;
        const sheen = .55 + facing * .42 + highlight * (utility ? .71 : 1.58);
        rgb.setXYZ(i, sheen, sheen, sheen);
        continue;
      }
      const dy = saved[k] - y, dz = saved[k + 1] - z, r = Math.hypot(dy, dz);
      const v = (r - .039) / span, t = Math.PI * v;
      const angle = v * option.sweep + Math.sin(t) * option.bow;
      const c = Math.cos(angle), s = Math.sin(angle);
      p.setXYZ(i, p.getX(i), y + dy * c - dz * s, z + dy * s + dz * c);
      // Transform normals by the inverse transpose of the radial twist.
      const ny = saved[k + 3], nz = saved[k + 4];
      const shear = (option.sweep + Math.PI * Math.cos(t) * option.bow) * (dy * nz - dz * ny) / (span * r);
      const a = ny - shear * dy, b = nz - shear * dz;
      normal.set(saved[k + 2], a * c - b * s, a * s + b * c).normalize();
      n.setXYZ(i, normal.x, normal.y, normal.z);
      // Machined outer face, satin back and darker sides of the casting.
      const sheen = .52 + .62 * Math.max(0, normal.x * Math.sign(x));
      rgb.setXYZ(i, blade.r * sheen, blade.g * sheen, blade.b * sheen);
    }
    if (spoke.length) p.needsUpdate = n.needsUpdate = true;
  };
}

function surfaceFinish(mesh: Surface, stocks: VillaFinishStocks, rim: number, alloy: boolean) {
  const { geometry } = mesh;
  // Isolate the axle batch from other parts that use the same dark trim
  // without creating a second mesh or changing the number of draw calls.
  if (mesh.material === stocks.spokes) {
    mesh.material = mesh.material.clone();
    // The dark factory castings share a source colour with black door trim.
    // Give only this axle batch a brighter, machined graphite finish.
    if (mesh.material.color.r < .04) {
      mesh.material.color.setHex(stocks.tyres[0].width > .19 ? 0x393f46 : 0x434e57);
      mesh.material.roughness = .305;
      mesh.material.metalness = .575;
    }
  }
  const material = mesh.material;
  material.vertexColors = true;
  // The position/normal references below must survive a later scene-wide
  // compaction pass, including a scene built in a different authoring order.
  geometry.userData.animated = true;
  delete geometry.userData.villaRigidBatch;
  const color = geometry.getAttribute('color') as THREE.BufferAttribute
    ?? new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3);
  geometry.setAttribute('color', color);
  const cuts = stocks.tyres.map(tyre => cutWheel(mesh, tyre, rim, !stocks.spokes, alloy));
  const relative = (tint?: string) => {
    const c = new THREE.Color(tint ?? '#ffffff'), base = material.color;
    return tint ? c.setRGB(c.r / base.r, c.g / base.g, c.b / base.b) : c;
  };
  return (option?: Wheel) => {
    const blade = relative(option?.color), edge = relative(option?.lip);
    for (const apply of cuts) apply(color, blade, edge, option);
    color.needsUpdate = true;
  };
}

export function prepareVillaWheels(stocks: VillaFinishStocks) {
  const tyre = stocks.tyres[0];
  // Read the free top of the tread, excluding its lower-sidewall morph.
  const p = tyre.mesh.geometry.getAttribute('position');
  let radius = 0;
  for (let i = 0; i < p.count; i++) radius = Math.max(radius, p.getY(i));
  const finishes: ReturnType<typeof surfaceFinish>[] = [];
  for (const mesh of tyre.mesh.parent!.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    const alloy = mesh.material.name === 'wheel/turned-alloy';
    if (alloy || mesh.material === stocks.spokes) finishes.push(surfaceFinish(mesh, stocks, radius * .70, alloy));
  }
  const setFinish = (option?: Wheel) => { for (const apply of finishes) apply(option); };
  setFinish();
  return setFinish;
}

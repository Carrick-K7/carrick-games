import * as THREE from 'three';
import { bentRail, sectionLoft, type P3 } from './villaVehicleSections.js';

export type { P3 };
export const J = { ivory: 0xf0eadb, highlight: 0xf7f2e6, belly: 0x214740, green: 0x224f48,
  spruce: 0x406b60, mist: 0x9eb5aa, copper: 0xbd9167, shade: 0xc7c9be, seal: 0x293a3b,
  rubber: 0x30393a, steel: 0x7e9290, machined: 0xb8c2bb, graphite: 0x526365, lining: 0xccc7ba } as const;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
export type Pigment = number | ((x: number, y: number, z: number) => number);

/** Indexed, vertex-finished stock, written once per rigid/hinged/glazed batch.
 * The moving writer tags a rigid influence directly in bind (aircraft) space,
 * so nested wheels, folding treads etc. don't require their own GPU draw. */
export class JetStock {
  readonly positions: number[] = []; readonly normals: number[] = []; readonly colours: number[] = [];
  readonly indices: number[] = []; readonly joints: number[] = []; joint = 0;
  private readonly swatches = new Map<number, THREE.Color>();
  readonly ranges: Record<string, { firstVertex: number; vertexCount: number; firstTriangle: number; triangleCount: number }> = {};
  constructor(readonly skinned = false) {}
  mark(label: string, fromVertex: number, fromTriangle: number) {
    this.ranges[label] = { firstVertex: fromVertex, vertexCount: this.positions.length / 3 - fromVertex,
      firstTriangle: fromTriangle, triangleCount: this.indices.length / 3 - fromTriangle };
  }
  vertex(p: P3, n: P3, pigment: number): number {
    const i = this.positions.length / 3;
    let c = this.swatches.get(pigment); if (!c) { c = new THREE.Color(pigment); this.swatches.set(pigment, c); }
    this.positions.push(...p); this.normals.push(...n); this.colours.push(c.r, c.g, c.b);
    if (this.skinned) this.joints.push(this.joint); return i;
  }
  /** Correct outward winding even on a port-hand die. */
  triangle(a: number, b: number, c: number) {
    const p = this.positions, n = this.normals, i = a * 3, j = b * 3, k = c * 3;
    const x = p[j] - p[i], y = p[j + 1] - p[i + 1], z = p[j + 2] - p[i + 2];
    const u = p[k] - p[i], v = p[k + 1] - p[i + 1], w = p[k + 2] - p[i + 2];
    const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
    if (nx * nx + ny * ny + nz * nz < 1e-19) return;
    const outward = nx * (n[i] + n[j] + n[k]) + ny * (n[i + 1] + n[j + 1] + n[k + 1]) + nz * (n[i + 2] + n[j + 2] + n[k + 2]);
    this.indices.push(a, outward >= 0 ? b : c, outward >= 0 ? c : b);
  }
  polygon(points: P3[], col: number, normal: P3) {
    const ids = points.map(p => this.vertex(p, normal, col));
    for (let i = 2; i < ids.length; i++) this.triangle(ids[0], ids[i - 1], ids[i]);
  }
  put(g: THREE.BufferGeometry, col: Pigment, offset: P3 = [0, 0, 0]) {
    const pos = g.getAttribute('position'); if (!g.getAttribute('normal')) g.computeVertexNormals();
    const norm = g.getAttribute('normal'), base = this.positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + offset[0], y = pos.getY(i) + offset[1], z = pos.getZ(i) + offset[2];
      this.vertex([x, y, z], [norm.getX(i), norm.getY(i), norm.getZ(i)], typeof col === 'number' ? col : col(x, y, z));
    }
    if (g.index) for (const i of g.index.array) this.indices.push(base + i);
    else for (let i = 0; i < pos.count; i++) this.indices.push(base + i);
    g.dispose();
  }
  loft(rings: P3[][], colour: number, axis: P3, base = true, end = true) { this.put(sectionLoft(rings, base, end, axis), colour); }
  rod(a: P3, b: P3, r: number, col: number, r2 = r, sides = 8) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = new THREE.CylinderGeometry(r2, r, dir.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    this.put(g, col, [mix(a[0], b[0], .5), mix(a[1], b[1], .5), mix(a[2], b[2], .5)]);
  }
  rail(path: P3[], r: number, col: number, sides = 7) { this.put(bentRail(path, r, sides), col); }
  box(p: P3, size: P3, col: number) { this.put(new THREE.BoxGeometry(...size), col, p); }
  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    g.setIndex(this.indices);
    if (this.skinned) {
      const ids = new Uint16Array(this.joints.length * 4), weights = new Float32Array(ids.length);
      this.joints.forEach((id, i) => { ids[4 * i] = id; weights[4 * i] = 1; });
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ids, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    }
    g.userData.partRanges = this.ranges;
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
export class JetRig {
  readonly moving = new JetStock(true); readonly bones: THREE.Bone[] = []; readonly roots: THREE.Bone[] = [];
  private readonly pivots = new Map<THREE.Bone, P3>();
  hinge(name: string, pivot: P3, parent?: THREE.Bone) {
    const b = new THREE.Bone(); b.name = `skylark-${name}`;
    const p = parent ? this.pivots.get(parent)! : [0, 0, 0]; b.position.set(pivot[0] - p[0], pivot[1] - p[1], pivot[2] - p[2]);
    if (parent) parent.add(b); else this.roots.push(b);
    this.bones.push(b); this.pivots.set(b, pivot); return b;
  }
  stock(b: THREE.Bone) { this.moving.joint = this.bones.indexOf(b); return this.moving; }
}

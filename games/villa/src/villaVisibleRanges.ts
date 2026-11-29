import * as THREE from 'three';

type IndexData = Uint16Array | Uint32Array;
interface Chunk { start: number; end: number; box: THREE.Box3 }
interface RangeSlot {
  readonly previous: Uint8Array;
  readonly visible: IndexData;
  readonly proxy: THREE.BufferGeometry;
  readonly attribute: THREE.BufferAttribute;
  lastCount: number;
}

/** Render-only triangle ranges for a large, world-spanning rigid material batch. The
 * original mesh, order of triangles, UV seams, collision queries and material remain intact.
 * Authored nearby parts tend to be consecutive. Keeping that order avoids depth-tie changes
 * and allows whole runs to be copied, rather than sorting or visiting every triangle per RAF.
 * Separate primary (0) and secondary/CCTV (1) slots avoid GPU index thrashing during 2Hz feeds. */
export class VillaVisibleRanges {
  private readonly chunks: Chunk[] = [];
  private readonly current: Uint8Array;
  private readonly full: IndexData;
  private readonly Idx: Uint16ArrayConstructor | Uint32ArrayConstructor;
  private readonly primarySlot: RangeSlot;
  private secondarySlot: RangeSlot | null = null;
  get proxy(): THREE.BufferGeometry { return this.primarySlot.proxy; }

  static forMesh(mesh: THREE.Mesh, roomScale = false): VillaVisibleRanges | null {
    const g = mesh.geometry, p = g.getAttribute('position');
    if (!g.userData.villaRigidBatch || !p || (g.index?.count ?? p.count) < (roomScale ? 6144 : 24_576) || Array.isArray(mesh.material) || mesh.material.transparent || !mesh.material.depthWrite ||
      mesh instanceof THREE.InstancedMesh || mesh instanceof THREE.SkinnedMesh || mesh.morphTargetInfluences || Object.keys(g.morphAttributes).length ||
      g.drawRange.start !== 0 || g.drawRange.count !== Infinity || g.groups.length) return null;
    g.computeBoundingBox(); const box = g.boundingBox!;
    const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    if (span < (roomScale ? 2 : 12)) return null;
    return new VillaVisibleRanges(g, p, span >= 12 && (g.index?.count ?? p.count) >= 24_576);
  }

  private createSlot(): RangeSlot {
    const visible = new this.Idx(this.full.length);
    const proxy = new THREE.BufferGeometry(); proxy.name = 'villa/visible-triangle-ranges';
    for (const [key, attribute] of Object.entries(this.source.attributes)) proxy.setAttribute(key, attribute);
    const attribute = new THREE.BufferAttribute(visible, 1).setUsage(THREE.DynamicDrawUsage); proxy.setIndex(attribute);
    proxy.boundingBox = this.source.boundingBox; proxy.boundingSphere = this.source.boundingSphere;
    const previous = new Uint8Array(this.chunks.length); previous.fill(2);
    return { previous, visible, proxy, attribute, lastCount: -1 };
  }

  private constructor(private readonly source: THREE.BufferGeometry, p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, private readonly estateSpan: boolean) {
    const chunkTriangles = estateSpan ? 192 : 96;
    const n = source.index?.count ?? p.count;
    this.Idx = p.count <= 65535 ? Uint16Array : Uint32Array;
    if (source.index?.array instanceof Uint32Array || source.index?.array instanceof Uint16Array) this.full = source.index.array;
    else { this.full = new this.Idx(n); for (let i = 0; i < n; i++) this.full[i] = source.index ? source.index.getX(i) : i; }
    source.computeBoundingSphere();
    // Divide contiguous runs on geometric discontinuities. Upper and lower limits keep both
    // loose boxes (scattered items sharing a finish) and the per-camera tests bounded.
    let box = new THREE.Box3(), start = 0;
    const tri = new THREE.Box3(), pt = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      tri.makeEmpty(); for (let j = 0; j < 3; j++) tri.expandByPoint(pt.fromBufferAttribute(p, this.full[i + j]!));
      const size = i - start;
      if (size >= 3 * chunkTriangles || (size >= 3 * 32 && (tri.min.x > box.max.x + 2 || tri.min.z > box.max.z + 2 || tri.min.y > box.max.y + 1.1 ||
        tri.max.x < box.min.x - 2 || tri.max.z < box.min.z - 2 || tri.max.y < box.min.y - 1.1))) {
        this.chunks.push({ start, end: i, box: box.expandByScalar(.06) }); box = new THREE.Box3(); start = i;
      }
      box.union(tri);
    }
    if (start < n) this.chunks.push({ start, end: n, box: box.expandByScalar(.06) });
    this.current = new Uint8Array(this.chunks.length);
    this.primarySlot = this.createSlot();
  }

  /** null = no visible range; the actual immutable source is returned when nothing worthwhile
   * can be omitted. Only the index buffer changes, and only after the visible set changes. */
  select(
    frustum: THREE.Frustum,
    hidden?: (localBounds: THREE.Box3) => boolean,
    shadowFrustum?: THREE.Frustum | null,
    slotIndex: 0 | 1 = 0,
  ): THREE.BufferGeometry | null {
    // Room-sized continuous pieces keep their crossing faces as a whole for wall
    // depth; partition them only against the actual camera frustum.
    if (!this.estateSpan || shadowFrustum) hidden = undefined;
    const slot = slotIndex === 1 ? (this.secondarySlot ??= this.createSlot()) : this.primarySlot;
    let count = 0, changed = false;
    for (let k = 0; k < this.chunks.length; k++) {
      const q = this.chunks[k]!;
      const inCamera = frustum.intersectsBox(q.box) && !hidden?.(q.box);
      const v = inCamera || (shadowFrustum ? shadowFrustum.intersectsBox(q.box) : false) ? 1 : 0;
      this.current[k] = v; if (v) count += q.end - q.start;
      if (v !== slot.previous[k]) changed = true;
    }
    if (!count) return null;
    if (count > this.full.length * .90) return this.source;
    if (changed || count !== slot.lastCount) {
      let out = 0, first = -1;
      for (let i = 0; i <= this.chunks.length; i++) {
        if (i < this.chunks.length && this.current[i]) { if (first < 0) first = this.chunks[i]!.start; }
        else if (first >= 0) { const end = this.chunks[i - 1]!.end; slot.visible.set(this.full.subarray(first, end), out); out += end - first; first = -1; }
      }
      slot.previous.set(this.current); slot.lastCount = count;
      slot.attribute.clearUpdateRanges(); slot.attribute.addUpdateRange(0, count); slot.attribute.needsUpdate = true; slot.proxy.setDrawRange(0, count);
    }
    return slot.proxy;
  }

  dispose() {
    this.primarySlot.proxy.dispose();
    this.secondarySlot?.proxy.dispose();
    this.secondarySlot = null;
  }
}

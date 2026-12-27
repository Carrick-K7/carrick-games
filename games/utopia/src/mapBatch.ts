import { BufferGeometry, type Group, InstancedBufferAttribute, InstancedMesh, Sphere } from 'three'

type Tile = { kind: string; mesh?: InstancedMesh; controls?: Map<number, number> }

function join(kind: string, tiles: InstancedMesh[]) {
  // Own the vertex buffers as well. Disposing the batch must not invalidate
  // buffers still used by the lower levels of detail.
  const source = tiles[0].geometry
  const geometry = new BufferGeometry()
  geometry.name = kind
  if (source.index) geometry.setIndex(source.index.clone())
  for (const [name, attr] of Object.entries(source.attributes)) {
    if (name !== 'fx' && name !== 'tint') geometry.setAttribute(name, attr.clone())
  }
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
  geometry.setDrawRange(source.drawRange.start, source.drawRange.count)

  const count = tiles.reduce((n, m) => n + m.count, 0)
  const buffer = (size: number) => new InstancedBufferAttribute(new Float32Array(count * size), size)
  const tint = buffer(3), fx = buffer(4)
  geometry.setAttribute('tint', tint)
  geometry.setAttribute('fx', fx)
  // Start empty to avoid constructing an identity matrix for every instance.
  const batch = new InstancedMesh(geometry, tiles[0].material, 0)
  batch.instanceMatrix = buffer(16)
  batch.count = count
  batch.matrixAutoUpdate = batch.matrixWorldAutoUpdate = false
  // Kit matrices already carry the complete world transform. Reuse conservative
  // tile bounds and let Three clip this layer-0 mesh for each of the three views.
  batch.boundingSphere = new Sphere()
  let offset = 0
  for (const m of tiles) {
    batch.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0, m.count * 16), offset * 16)
    tint.array.set(m.geometry.attributes.tint.array.subarray(0, m.count * 3), offset * 3)
    fx.array.set(m.geometry.attributes.fx.array.subarray(0, m.count * 4), offset * 4)
    if (!m.boundingSphere) m.computeBoundingSphere()
    batch.boundingSphere.union(m.boundingSphere!)
    offset += m.count
  }
  return batch
}

// A snapshot of one static Kit at its last LOD. Switched windows remain live
// on their original tiles so there is no second lighting buffer to maintain.
export class MapBatch {
  private groups: { batch: InstancedMesh; tiles: InstancedMesh[] }[] = []
  private active = false
  constructor(private root: Group, buckets: Iterable<Tile>) {
    const byMaterial = new Map<InstancedMesh['material'], Map<string, InstancedMesh[]>>()
    for (const { mesh, kind, controls } of buckets) {
      if (!mesh?.visible || mesh.count <= 0 || controls) continue
      let byShape = byMaterial.get(mesh.material)
      if (!byShape) byMaterial.set(mesh.material, byShape = new Map())
      const name = mesh.geometry.name || kind
      let tiles = byShape.get(name)
      if (!tiles) byShape.set(name, tiles = [])
      tiles.push(mesh)
    }
    for (const byShape of byMaterial.values()) {
      for (const [name, tiles] of byShape) {
        if (tiles.length >= 4) this.groups.push({ batch: join(name, tiles), tiles })
      }
    }
  }

  show(on: boolean) {
    if (on === this.active) return
    this.active = on
    for (const { batch, tiles } of this.groups) {
      for (const tile of tiles) tile.visible = !on
      if (on) this.root.add(batch)
      else this.root.remove(batch)
    }
  }

  dispose() {
    this.show(false)
    for (const { batch } of this.groups) {
      batch.geometry.dispose()
      batch.dispose()
    }
    this.groups.length = 0
  }
}

import { Vector3, type BufferGeometry, type Frustum } from 'three'

// Local volumes for moving rigid details. For a turned profile the axis
// passes through the local origin. Read the actual vertices, including
// seams and end caps, once for each LOD.
export type PartVolume = 'box' | 'y' | 'z'
export class PartBounds {
  private readonly center = new Vector3()
  private readonly half = new Vector3()
  private readonly radius: number

  constructor(geometry: BufferGeometry, private readonly volume: PartVolume) {
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    box.getCenter(this.center)
    box.getSize(this.half).multiplyScalar(.5)
    let squared = 0
    if (volume !== 'box') {
      const p = geometry.getAttribute('position')
      if (volume === 'y') this.center.set(0, this.center.y, 0)
      else this.center.set(0, 0, this.center.z)
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        const other = volume === 'y' ? p.getZ(i) : p.getY(i)
        squared = Math.max(squared, x * x + other * other)
      }
    }
    this.radius = Math.sqrt(squared)
  }

  // Project each plane normal onto the instance's axes. This accounts
  // for nonuniform scales (wider cabins and thin inserts). Neither an
  // inverse matrix nor a temporary world-space box is needed per part.
  intersects(view: Frustum, m: ArrayLike<number>, i: number) {
    const c = this.center, h = this.half
    const x = m[i] * c.x + m[i+4] * c.y + m[i+8] * c.z + m[i+12]
    const y = m[i+1] * c.x + m[i+5] * c.y + m[i+9] * c.z + m[i+13]
    const z = m[i+2] * c.x + m[i+6] * c.y + m[i+10] * c.z + m[i+14]
    for (const plane of view.planes) {
      const n = plane.normal
      // Same world-space allowance as tileBounds, including at the annex.
      const d = n.x * x + n.y * y + n.z * z + plane.constant + .002
      if (d >= 0) continue
      const u = n.x * m[i] + n.y * m[i+1] + n.z * m[i+2]
      const v = n.x * m[i+4] + n.y * m[i+5] + n.z * m[i+6]
      const w = n.x * m[i+8] + n.y * m[i+9] + n.z * m[i+10]
      const span = this.volume === 'y'
        ? this.radius * Math.sqrt(u*u+w*w) + h.y * Math.abs(v)
        : this.volume === 'z'
          ? this.radius * Math.sqrt(u*u+v*v) + h.z * Math.abs(w)
          : h.x * Math.abs(u) + h.y * Math.abs(v) + h.z * Math.abs(w)
      if (d + span < 0) return false
    }
    return true
  }
}

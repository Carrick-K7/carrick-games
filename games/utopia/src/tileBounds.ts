import { Box3, Vector3, type BufferGeometry, type InstancedMesh } from 'three'

// Bounding spheres are useful for distance/LOD. On the other hand, a long
// row of houses can intersect all four cameras' spheres while its entire
// footprint lies outside a pass. Keep a second bound for rigid tiles only.
const local = new Box3(), centre = new Vector3(), half = new Vector3()

export function rigidBounds(
  mesh: InstancedMesh,
  effects: number[],
  variants: (BufferGeometry | undefined)[],
  reuse?: Box3,
  includeWind = false,
) {
  // Wind, escalator steps and the surf move vertices in the vertex shader.
  // Walls and the bed camera may use a swept envelope for wind.
  let retracts = false
  for (let i = 0; i < effects.length; i += 4) {
    const code = effects[i]
    if ((!includeWind && code === 4) || code === 22 || code === 27) return
    if (code === 4 && effects[i+1] === 0 && effects[i+3] === 1) retracts = true
  }
  local.makeEmpty()
  for (const geometry of variants) {
    if (!geometry) continue
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    local.union(geometry.boundingBox!)
    // movePlant retracts a spray along its local normal *before* the
    // instance transform. Bound both ends of that segment for every LOD.
    // An inclined tree can turn even a horizontal inset into a drop.
    if (retracts) {
      const { position, normal, uv } = geometry.attributes
      if (!normal || !uv) return
      for (let i = 0; i < position.count; i++) {
        const inset = uv.getX(i)
        if (inset > 0) local.expandByPoint(centre.fromBufferAttribute(position, i)
          .addScaledVector(half.fromBufferAttribute(normal, i), -inset))
      }
    }
  }
  local.getCenter(centre)
  local.getSize(half).multiplyScalar(.5)
  const box = (reuse ?? new Box3()).makeEmpty()
  const m = mesh.instanceMatrix.array
  // Project local half-widths onto each world axis. Use uploaded Float32
  // transforms, including tilted parts, reflected signs and nonuniform scale.
  for (let i = 0; i < mesh.count * 16; i += 16) {
    const x = m[i] * centre.x + m[i+4] * centre.y + m[i+8] * centre.z + m[i+12]
    const y = m[i+1] * centre.x + m[i+5] * centre.y + m[i+9] * centre.z + m[i+13]
    const z = m[i+2] * centre.x + m[i+6] * centre.y + m[i+10] * centre.z + m[i+14]
    const dx = Math.abs(m[i]) * half.x + Math.abs(m[i+4]) * half.y + Math.abs(m[i+8]) * half.z
    const dy = Math.abs(m[i+1]) * half.x + Math.abs(m[i+5]) * half.y + Math.abs(m[i+9]) * half.z
    const dz = Math.abs(m[i+2]) * half.x + Math.abs(m[i+6]) * half.y + Math.abs(m[i+10]) * half.z
    box.min.x = Math.min(box.min.x, x-dx)
    box.min.y = Math.min(box.min.y, y-dy)
    box.min.z = Math.min(box.min.z, z-dz)
    box.max.x = Math.max(box.max.x, x+dx)
    box.max.y = Math.max(box.max.y, y+dy)
    box.max.z = Math.max(box.max.z, z+dz)
  }
  // Exceed float roundoff across the full city, including the annex.
  // In the vertex shader wind affects world x/z after the transform.
  // Both rooted and unrooted plants stay within this displacement.
  const sway = includeWind ? .063 * (Math.max(Math.abs(local.min.y), Math.abs(local.max.y)) + .56) : 0
  return box.expandByScalar(.002 + sway)
}

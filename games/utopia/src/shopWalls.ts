import { Matrix4, Plane, Vector3, type Box3, type Camera, type PerspectiveCamera } from 'three'

// Only a complete shop can occlude other buildings. The forward (+Z)
// facade may be entirely open. The floor, roof, sides and back are solid.
export class ShopWalls {
  readonly inverse: Matrix4
  private readonly eye = new Vector3()
  private readonly planes = Array.from({ length: 5 }, () => new Plane())
  private readonly opaque: boolean

  constructor(frame: Matrix4, readonly x: number, readonly z: number, readonly height: number) {
    this.inverse = frame.clone().invert()
    // Stay inside the non-dithered part of both islands (see edgeFade).
    const px = frame.elements[12], pz = frame.elements[14]
    this.opaque = px > -430 && (px > 360 ? pz > -590 && pz < 390 : pz < 270)
      && Math.abs(frame.determinant() - 1) < .00001 && frame.getMaxScaleOnAxis() < 1.00001
  }

  // Transform a local inward-facing plane into world coordinates.
  private plane(i: number, x: number, y: number, z: number, k?: number) {
    const p = this.planes[i], m = this.inverse.elements, e = this.eye
    p.normal.set(x*m[0]+y*m[1]+z*m[2], x*m[4]+y*m[5]+z*m[6], x*m[8]+y*m[9]+z*m[10])
    p.constant = x*m[12]+y*m[13]+z*m[14]+(k ?? (-x*e.x-y*e.y-z*e.z))
    p.normalize()
  }

  prepare(camera: Camera, nearRadius: number) {
    if (!this.opaque) return Infinity
    const e = this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inverse)
    if (e.z > this.z+9 || e.z < -this.z+.5 || Math.abs(e.x) > this.x+2 ||
        e.y < .25 || e.y > this.height-.14) return Infinity
    // Place an inset rectangle strictly behind the entire near plane, even
    // when the observer is already inside. Continue the rays beyond the back
    // wall. Each must first exit through one of the five opaque faces.
    const aperture = Math.min(this.z-.105, e.z-nearRadius-.055)
    if (!(aperture > -this.z+.17)) return Infinity
    const d = e.z-aperture, width = this.x-.19
    this.plane(0, 0, 0, -1, -this.z-.18)
    this.plane(1, 1, 0, -(width+e.x)/d)
    this.plane(2, -1, 0, -(width-e.x)/d)
    this.plane(3, 0, 1, - (e.y-.265)/d)
    this.plane(4, 0, -1, -(this.height-.14-e.y)/d)
    return e.lengthSq()
  }

  hides(box: Box3) {
    const a = box.min, b = box.max
    for (const p of this.planes) {
      const n = p.normal
      if (n.x*(n.x<0?b.x:a.x) + n.y*(n.y<0?b.y:a.y) + n.z*(n.z<0?b.z:a.z) + p.constant <= .012)
        return false
    }
    return true
  }
}

type Group = { root: { visible: boolean }, walls: ShopWalls[] }

export function nearestShop(camera: Camera, kits: Group[], cutaway: number) {
  const c = camera as PerspectiveCamera
  // The follow camera can dissolve otherwise opaque walls around a subject.
  if (!c.isPerspectiveCamera || cutaway > 0) return
  const p = c.projectionMatrix.elements
  const radius = c.near*c.matrixWorld.getMaxScaleOnAxis()*
    Math.hypot(1, (1+Math.abs(p[8]))/p[0], (1+Math.abs(p[9]))/p[5])
  let distance = Infinity, nearest: ShopWalls | undefined
  for (const kit of kits) {
    if (!kit.root.visible) continue
    for (const wall of kit.walls) {
      const d = wall.prepare(c, radius)
      if (d < distance) {
        distance = d
        nearest = wall
      }
    }
  }
  return nearest
}

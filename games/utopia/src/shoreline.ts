import * as T from 'three'
import { custom, type Kit } from './kit.ts'
import { cos, pi, rand, sin, TAU } from './math.ts'
import { beachOutline } from './places.ts'

// Keep the entire walkable polygon flat at y=.02. Reshape only its outer
// bevel, ending beneath the waves at the radius used by coastTexture.
const sand = new T.ExtrudeGeometry(
  new T.Shape(beachOutline.map(([x, z]) => new T.Vector2(x, -z))),
  { depth: .9, bevelThickness: .59, bevelSize: 2.26, bevelSegments: 6 },
).rotateX(-pi / 2).translate(0, -1.47, 0)
const points = sand.getAttribute('position')
for (let i = 0; i < points.count; i++) {
  const y = points.getY(i)
  if (y < -.571 || y > .019) continue
  // The source bevel samples an ellipse. Recover its horizontal fraction.
  const u = Math.sqrt(Math.max(0, 1 - ((y + .57) / .59) ** 2))
  const ripple = sin(points.getX(i) * .58 + points.getZ(i) * .72)
  points.setY(i, .02 - u * (.38 + .67 * u) + .12 * ripple * u * (1 - u))
}
sand.computeVertexNormals()
export const strand = custom(sand)

// A shared fan of radial ribs, with hinge and fluted lip half buried.
function scallop() {
  const vertices = [-.44, -.025, 0], index: number[] = []
  const columns = 19
  for (const t of [.43, .81, 1]) {
    for (let j = 0; j < columns; j++) {
      const angle = (j / (columns - 1) - .5) * 1.94
      const radius = (.855 + .067 * cos(angle * 3) - (j % 2 ? 0 : .027)) * t
      const y = .22 * sin(t * pi) * cos(angle) + (j % 2 ? .044 : 0) * t - .034
      const i = vertices.length / 3
      vertices.push(radius * cos(angle) - .44, y, radius * .79 * sin(angle))
      if (!j) continue
      if (i <= columns) index.push(0, i, i - 1)
      else index.push(i - columns - 1, i - columns, i, i - columns - 1, i, i - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(index)
  const shell = g.toNonIndexed()
  shell.computeVertexNormals()
  return custom(shell)
}
const valve = scallop()
const tones = [0xffefe1, 0xf6aa82, 0xe8a497, 0xffdbb1]

export function shoreline(k: Kit) {
  k.at().add(strand, 0, 0, 0, 1, 1, 1, 0xf3dbab, 19)
  const shells: T.Sphere[] = []
  const was = k.near
  k.near = true
  const r = rand(31214), face = new T.Triangle(), centre = new T.Vector3()
  const normal = new T.Vector3(), up = new T.Vector3(0, 1, 0), align = new T.Quaternion()
  const place = (size: number, tone: number, yaw: number) => {
    k.base.makeRotationFromQuaternion(align).setPosition(centre.x + k.originX, centre.y, centre.z)
    shells.push(new T.Sphere(centre.clone(), size * .64))
    k.add(valve, 0, 0, 0, size, size, size, tone, 0, yaw)
  }
  // Seed from the actual triangles so the shells sit flush with the local
  // sand slope. This stream is independent of the parasols and palms.
  for (let i = 0; i < points.count; i += 3) {
    face.setFromAttributeAndIndices(points, i, i + 1, i + 2)
    face.getMidpoint(centre)
    if (centre.z < 97 || centre.y < -.47 || centre.y > -.15 || r() > .33) continue
    face.getNormal(normal)
    align.setFromUnitVectors(up, normal)
    const size = .09 + .075 * r(), tone = Math.floor(r() * tones.length), yaw = r() * TAU
    place(size, tones[tone], yaw)
    if (size > .125) {
      const end = face.a.distanceToSquared(centre) > face.b.distanceToSquared(centre) ? face.a : face.b
      centre.lerp(end, .18 / centre.distanceTo(end))
      place(size * .71, tones[(tone + 1) % tones.length], yaw + .87)
    }
  }
  k.near = was
  k.at()
  return shells
}

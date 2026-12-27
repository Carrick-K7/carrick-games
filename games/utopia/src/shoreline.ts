import * as T from 'three'
import { custom, type Kit } from './kit.ts'
import { cos, pi, rand, sin, TAU } from './math.ts'
import { beachOutline } from './places.ts'

// The water already carries foam. Run a broken edge up the sloping sand,
// then leave a darker high tide mark above the active swash.
export const tideShader = `
    if(P.y<.0){
      float nearSand=(1.-smoothstep(15.,44.,length(cameraPosition-P)))*(1.-smoothstep(-.15,.0,P.y));
      float grit=noise(P.xz*.873);
      float swash=sin(P.x*.71+P.z*.47+time*1.18)+.41*sin(P.x*1.25-P.z*.69-time*.86);
      float mark=P.y+.226+.069*sin(P.x*.8+P.z*.61)+.046*(speck-.5);
      float wave=P.y+.732+.079*swash+.062*(speck-.5);
      float edge=1.-smoothstep(.023,.125,abs(wave));
      float lace=smoothstep(.23,.69,.52*speck+.21*m+.27*grit);
      float shine=pow(max(0.,dot(sun,reflect(-eye,n))),42.);
      a*=1.+nearSand*(.162*(grit-.5)-.108-.17*(1.-smoothstep(.0,.065,abs(mark)))*lace);
      a=mix(a,vec3(.83,.95,.89),nearSand*edge*lace*.89);
      spec+=vec3(.26,.24,.19)*nearSand*shine*wetSand*day*(1.-rain);
    }`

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
const strand = custom(sand)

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
  const was = k.near
  k.near = true
  const r = rand(31214), face = new T.Triangle(), centre = new T.Vector3()
  const normal = new T.Vector3(), up = new T.Vector3(0, 1, 0), align = new T.Quaternion()
  const place = (size: number, tone: number, yaw: number) => {
    k.base.makeRotationFromQuaternion(align).setPosition(centre.x + k.originX, centre.y, centre.z)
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
}

import { BufferGeometry, Float32BufferAttribute } from 'three'
import { custom, fineFoliage, type Kit } from './kit.ts'
import { cos, rand, sin, TAU } from './math.ts'

// One shared mesh per planting style. UV.x grades a leaf from base to
// tip or a petal from the pollen outwards. UV.y chooses grass, cream or coral.
function patch(flowers: boolean, ring = false) {
  const p: number[] = [], n: number[] = [], uv: number[] = [], indices: number[] = []
  function point(x: number, y: number, z: number, nx: number, ny: number, nz: number, light: number, tone = 0) {
    p.push(x, y, z)
    n.push(nx, ny, nz)
    uv.push(light, tone)
    return p.length / 3 - 1
  }
  // Both sides share the same soft normal, even when backlit.
  const tri = (a: number, b: number, c: number) => indices.push(a, b, c, a, c, b)
  const r = rand(6714)
  for (let i = 0; i < (flowers ? 16 : 23); i++) {
    const a = i * 2.399 + .4 * r(), radius = ring ? .328 + .054 * r() : .05 + .232 * r()
    const angle = a + (r() - .5) * 1.8, dx = cos(angle), dz = sin(angle)
    const x = radius * cos(a), z = radius * sin(a)
    const reach = ring ? .015 + .063 * r() : .132 + .286 * r() - .84 * radius
    const h = (.64 + .438 * r()) * (1 - radius)
    const width = .023 + .019 * r()
    const edge = (t: number, side: number) => {
      const bend = reach * t * t, w = side * width * (1 - .42 * t)
      return point(x + dx * bend - dz * w, h * t - .052 * (1 - t), z + dz * bend + dx * w,
        dx - dz * side * .52, .32 + .54 * t, dz + dx * side * .52, t)
    }
    const l = edge(0, -1), b = edge(0, 1), u = edge(.59, -1), v = edge(.59, 1)
    tri(l, b, u)
    tri(u, b, v)
    tri(u, v, edge(1, 0))
  }

  // Stems and cups have coincident centres so the wind moves them together.
  function bloom(x: number, h: number, z: number, size: number, tone: number) {
    const cx = x * (ring ? 1.093 : 1.3), cz = z * (ring ? 1.093 : 1.3)
    for (const axis of [0, TAU / 4]) {
      const dx = cos(axis), dz = sin(axis)
      const stem = (t: number, w: number) =>
        point((t ? cx : x) + dx * w, t ? h : -.052, (t ? cz : z) + dz * w, -dz, .61, dx, t)
      const l = stem(0, -.009), b = stem(0, .009), u = stem(1, -.006), v = stem(1, .006)
      tri(l, b, u)
      tri(u, b, v)
    }
    const center = point(cx, h, cz, -x, 1, -z, 0, tone)
    for (let j = 0; j < 5; j++) {
      function petal(shift: number, extent: number) {
        const a = j * TAU / 5 + tone + shift
        const u = cos(a) * extent, v = sin(a) * extent
        const y = .37 * extent + (u * x + v * z) * 3.2
        return point(cx + size * u, h + size * y, cz + size * v,
          -.33 * u - x, 1, -.33 * v - z, extent, tone)
      }
      const tip = petal(0, 1)
      tri(center, petal(-.56, .738), tip)
      tri(center, tip, petal(.56, .738))
    }
  }
  if (ring) {
    bloom(.293, .932, -.143, .064, 1)
    bloom(-.277, .821, .176, .06, 2)
  } else if (flowers) {
    bloom(.213, .976, -.085, .079, 1)
    bloom(-.197, .855, .126, .071, 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(n, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  const name = custom(geometry)
  fineFoliage.add(name)
  return name
}

// Give the widest roadside trunk and its roots their own empty centre.
const border = patch(true, true)
export function treeBed(k: Kit, z: number, angle: number) {
  const near = k.near
  k.near = true
  k.add(border, 0, .372, z, .86, .28, .86, 0x77964c, [4, 1, 0, 2], angle)
  k.near = near
}

const plain = patch(false), flowering = patch(true), wind = [4, 1, 0, 1]
export function meadow(
  k: Kit,
  x: number,
  y: number,
  z: number,
  d: number,
  h: number,
  a: number,
  c = 0x708f46,
  flowers = false,
) {
  const near = k.near
  k.near = true
  k.add(flowers ? flowering : plain, x, y, z, d, h, d, c, wind, a)
  k.near = near
}

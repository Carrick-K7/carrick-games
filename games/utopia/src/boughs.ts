import * as T from 'three'
import { custom, shapes } from './kit.ts'
import { TAU, rand } from './math.ts'

type Species = 'petals' | 'maple' | 'leaves' | 'needles'
const sprays = { petals: 18, maple: 21, leaves: 7, needles: 6 }
const up = new T.Vector3(0, 1, 0)

// Fold the leaves in space, sharing their summer, autumn or blossom tint
// with the parent bough. The same normals shade both sides in transmitted light.
export function shoots(shape: string, kind: Species, seed: number) {
  const r = rand(seed), crown = shapes[shape]
  const p = crown.getAttribute('position'), n = crown.getAttribute('normal')
  const P: number[] = [], N: number[] = [], U: number[] = [], indices: number[] = []
  const point = (v: T.Vector3, normal: T.Vector3, light: number, core = 0) => {
    const ix = P.length / 3
    P.push(v.x, v.y, v.z)
    N.push(normal.x, normal.y, normal.z)
    U.push(light, core)
    return ix
  }
  const tri = (a: number, b: number, c: number) => indices.push(a, b, c, a, c, b)
  const read = (a: T.BufferAttribute | T.InterleavedBufferAttribute, i: number) =>
    new T.Vector3().fromBufferAttribute(a, i)
  function stalk(start: T.Vector3, root: number, tip: number, side: T.Vector3, normal: T.Vector3) {
    tri(root, point(start.clone().addScaledVector(side, .004), normal, .04), tip)
  }

  function blossom(base: T.Vector3, origin: number, axis: T.Vector3, side: T.Vector3, normal: T.Vector3) {
    const across = new T.Vector3().crossVectors(axis, side)
    const center = base.clone().addScaledVector(axis, .029 + r() * .029)
    const radius = .043 + r() * .023, turn = r() * TAU
    const middle = point(center, normal, .16, 1)
    stalk(base, origin, middle, side, normal)
    // Five cupped petals. A shallow notch and the turned-up shoulders
    // divide each petal into two lobes around a warm, recessed centre.
    for (let h = 0; h < 5; h++) {
      const angle = turn + h * TAU / 5, size = radius * (.86 + .14 * r())
      const petal = (offset: number, reach: number, lift: number) => {
        const a = angle + offset
        const v = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(across, Math.sin(a))
        const pos = center.clone().addScaledVector(v, size * reach).addScaledVector(axis, size * lift)
        return point(pos, normal.clone().addScaledVector(v, -.72 * lift).normalize(), .15 + .84 * reach, .14)
      }
      const left = petal(-.58, .38, .19), shoulder = petal(-.42, .84, .34)
      const lobe = petal(-.18, 1, .27), notch = petal(0, .83, .18)
      const right = petal(.19, 1, .27), rim = petal(.44, .82, .33), end = petal(.58, .38, .19)
      tri(middle, left, shoulder)
      tri(middle, shoulder, lobe)
      tri(middle, lobe, notch)
      tri(middle, notch, right)
      tri(middle, right, rim)
      tri(middle, rim, end)
    }
  }

  function leaf(base: T.Vector3, origin: number, axis: T.Vector3, side: T.Vector3, normal: T.Vector3) {
    const maple = kind === 'maple'
    const growth = maple ? 1 : T.MathUtils.clamp(1 + 2.2 * base.y, .62, 1)
    const len = (.085 + r() * .039) * growth, light = .49 + r() * .46
    const fold = new T.Vector3().crossVectors(side, axis)
    if (fold.y < 0) fold.negate()
    const ns = normal.clone().addScaledVector(fold, .52).normalize()
    let previous = -1
    const margin = (t: number, width: number, brightness: number) => {
      const pos = base.clone().addScaledVector(axis, t * len).addScaledVector(side, width * len)
      pos.addScaledVector(fold, -Math.abs(width) * len * .28)
      pos.y -= .114 * t * t * len
      const q = ns.clone().addScaledVector(side, width * 1.73).normalize()
      const id = point(pos, q, light * brightness, maple ? Math.abs(width) : 0)
      if (previous >= 0) tri(origin, previous, id)
      previous = id
    }
    if (maple) {
      for (let i = -7; i <= 7; i++) {
        const h = Math.abs(i)
        const length = (1 - .013 * h * h) * (h % 2 ? .46 : 1)
        margin(Math.cos(i * .242) * length, Math.sin(i * .242) * length, h % 2 ? .52 : 1)
      }
    } else {
      margin(.23, -.21, .67)
      margin(.55, -.279, .84)
      margin(.81, -.17, .89)
      margin(1, 0, 1)
      margin(.81, .17, .89)
      margin(.55, .279, .84)
      margin(.23, .21, .67)
    }
  }

  function needles(base: T.Vector3, origin: number, axis: T.Vector3, side: T.Vector3) {
    for (let i = -2; i <= 2; i++) {
      const t = i * .39
      const ray = axis.clone().multiplyScalar(Math.cos(t)).addScaledVector(side, Math.sin(t))
      const len = (.091 + r() * .016) * (1 - .095 * Math.abs(i))
      const tip = base.clone().addScaledVector(ray, len)
      tip.y -= .009 * Math.abs(i)
      const j = point(tip, ray, .93)
      for (const s of [-1, 1]) {
        const ridge = base.clone().lerp(tip, .42).addScaledVector(side, s * .009)
        const normal = ray.clone().addScaledVector(side, s * .57).normalize()
        tri(origin, point(ridge, normal, .55), j)
      }
    }
  }

  // One icosahedron per branch end. Draw each selected face once, weighting
  // the outside of the crown more heavily than the shaded interior.
  const step = shapes.soft.getAttribute('position').count
  for (let j = 0; j < p.count; j += step) {
    const branch = new T.Vector3(), faces = []
    for (let i = j; i < j + step; i += 3) {
      const base = read(p, i).add(read(p, i + 1)).add(read(p, i + 2)).multiplyScalar(1 / 3)
      const normal = read(n, i).add(read(n, i + 1)).add(read(n, i + 2)).normalize()
      branch.add(base)
      faces.push({ base, normal, score: base.dot(normal) + .68 * r() })
    }
    branch.divideScalar(faces.length)
    const root = point(branch, up, .08)
    faces.sort((a, b) => b.score - a.score)
    for (const { base, normal } of faces.slice(0, sprays[kind])) {
      // Seat the start of each sprig just inside its own spray.
      base.lerp(branch, .18)
      const turn = TAU * r()
      const tangent = new T.Vector3(Math.cos(turn), .26 * r(), Math.sin(turn))
      const side = new T.Vector3().crossVectors(normal, tangent).normalize()
      const origin = point(base, normal, .21)
      stalk(branch, root, origin, side, normal)
      if (kind === 'needles') {
        needles(base, origin, normal, side)
        continue
      }
      for (const s of [-1, 1]) {
        const axis = normal.clone().addScaledVector(side, s * (.69 + .36 * r())).normalize()
        // Low shoots reach back toward the sun, clear of the footpath.
        if (axis.y < 0) axis.setY(axis.y * .45).normalize()
        const across = new T.Vector3().crossVectors(axis, up).normalize().applyAxisAngle(axis, r() - .5)
        if (kind === 'petals') blossom(base, origin, axis, across, normal)
        else leaf(base, origin, axis, across, normal)
      }
    }
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(P, 3))
  mesh.setAttribute('normal', new T.Float32BufferAttribute(N, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(U, 2))
  mesh.setIndex(indices)
  return custom(mesh)
}

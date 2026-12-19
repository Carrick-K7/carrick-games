import * as T from 'three'
import { custom, shapes } from './kit.ts'
import { TAU, rand } from './math.ts'

// A flowering spur, a palmate maple leaf and a folded evergreen leaf have
// different profiles. Bend and light both sides of each blade, no camera cards.
export function shoots(shape: string, kind: 'petals' | 'maple' | 'leaves' | 'needles', seed: number) {
  const r = rand(seed),
    g = shapes[shape],
    p = g.getAttribute('position'),
    n = g.getAttribute('normal')
  const P: number[] = [],
    N: number[] = [],
    U: number[] = [],
    indices: number[] = []
  const point = (v: T.Vector3, norm: T.Vector3, light: number, core = 0) => {
    const ix = P.length / 3
    P.push(v.x, v.y, v.z)
    N.push(norm.x, norm.y, norm.z)
    U.push(light, core)
    return ix
  }
  const tri = (a: number, b: number, c: number) => indices.push(a, b, c, a, c, b)
  const read = (a: T.BufferAttribute | T.InterleavedBufferAttribute, i: number) =>
    new T.Vector3().fromBufferAttribute(a, i)
  const bloom = kind === 'petals',
    maple = kind === 'maple'
  const sprays = bloom ? 41 : maple ? 43 : 14
  const step = 240
  for (let j = 0; j < p.count; j += step) {
    for (let t = 0; t < sprays; t++) {
      const i = j + 3 * Math.floor((r() * step) / 3)
      const base = read(p, i)
        .add(read(p, i + 1))
        .add(read(p, i + 2))
        .multiplyScalar(1 / 3)
      const normal = read(n, i)
        .add(read(n, i + 1))
        .add(read(n, i + 2))
        .normalize()
      if (base.dot(normal) < (maple ? -0.067 : 0.04) && t % 3) continue
      const start = base.clone().addScaledVector(normal, -0.019)
      const shift = r() * TAU
      for (let k = 0; k < (bloom ? 3 : 2); k++) {
        const ang = shift + k * 2.397
        const axis = new T.Vector3(Math.cos(ang), r() * 1.36 - 0.712, Math.sin(ang))
          .addScaledVector(normal, 0.89)
          .normalize()
        if (maple && t % 2 === 0) axis.y -= 0.51
        axis.normalize()
        const side = new T.Vector3(-axis.z, 0.135, axis.x).normalize()
        const other = new T.Vector3().crossVectors(axis, side).normalize()
        const len = (0.067 + r() * 0.061) * (kind === 'needles' ? 0.86 : 1)
        const light = 0.25 + 0.68 * r()
        const ns = normal.clone().addScaledVector(axis, 0.487).normalize()
        if (bloom) {
          const ctr = start.clone().addScaledVector(axis, len * 0.62)
          const radius = 0.021 + r() * 0.025
          const center = point(ctr, ns, light, 1)
          for (let h = 0; h < 5; h++) {
            const a = ang + (h * TAU) / 5
            const petal = (offset: number, scale: number) => {
              const t = a + offset
              const u = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(other, Math.sin(t))
              return point(
                ctr
                  .clone()
                  .addScaledVector(u, radius * scale)
                  .addScaledVector(axis, radius * scale * 0.376),
                ns.clone().addScaledVector(u, 0.377),
                light,
                0,
              )
            }
            const l = petal(-0.62, 0.58),
              a0 = petal(-0.386, 0.863),
              tip = petal(0.026, 1),
              a1 = petal(0.401, 0.89),
              end = petal(0.62, 0.58)
            tri(center, l, a0)
            tri(center, a0, tip)
            tri(center, tip, a1)
            tri(center, a1, end)
          }
        } else if (maple) {
          const origin = point(start, normal, light * 0.5)
          let prev = -1
          for (let h = -5; h <= 5; h++) {
            const l = len * (0.94 - 0.052 * Math.abs(h)) * (h % 2 ? 0.556 : 1)
            const blade = axis
              .clone()
              .multiplyScalar(Math.cos(h * 0.318))
              .addScaledVector(side, Math.sin(h * 0.318))
            const tip = start.clone().addScaledVector(blade, l)
            tip.y -= 0.146 * l + 0.008 * (h % 2)
            const a = point(tip, ns.clone().addScaledVector(blade, 0.36), light, Math.abs(h) / 5)
            if (prev >= 0) tri(origin, prev, a)
            prev = a
          }
        } else {
          const wid = len * (kind === 'needles' ? 0.108 : 0.243)
          const c = start.clone().addScaledVector(axis, len * 0.48)
          const v = point(start, normal, 0.28)
          const left = point(
            c.clone().addScaledVector(side, -wid),
            ns.clone().addScaledVector(side, -0.31),
            light,
          )
          const mid = point(c.clone().addScaledVector(other, -wid * 0.42), ns, 0.71)
          const right = point(
            c.clone().addScaledVector(side, wid),
            ns.clone().addScaledVector(side, 0.31),
            light,
          )
          const tip = point(start.clone().addScaledVector(axis, len), ns, 0.94)
          tri(v, left, mid)
          tri(mid, left, tip)
          tri(v, mid, right)
          tri(right, mid, tip)
        }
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

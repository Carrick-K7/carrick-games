import { scatter, shelter } from './litter.ts'
import { hedge } from './hedges.ts'
import { bankGrass, meadow } from './meadow.ts'
import type { Ground } from './landform.ts'
import { palmStem, trunk } from './planting.ts'
import { feather } from './fronds.ts'
import { shoots } from './boughs.ts'
import { ramify } from './arbor.ts'
import * as T from 'three'
import { Kit, custom, shapes, horizonCanopies, mapCanopies, distantCanopies, fineFoliage, woodyDetail, forestGroups } from './kit.ts'
import { sin, cos, rand, pick, pi, TAU } from './math.ts'

// A whorl carries separate sprays. Forks share the exact endpoints of
// those sprays, so the negative spaces still read as connected branches.
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
function canopy(seed: number, column = false, far = false, habit = 0) {
  const r = rand(seed),
    p: number[] = [],
    n: number[] = []
  const pts = (far ? new T.IcosahedronGeometry(0.533, 0) : shapes.soft).getAttribute('position')
  for (let j = 0; j < (column ? 16 : 13); j++) {
    const a = j * 2.399 + 0.37 * r()
    const f = j / (column ? 15 : 12)
    const radius = column
      ? Math.sqrt(f) * (0.29 + 0.069 * r())
      : j
        ? (0.24 + 0.145 * r()) * Math.sqrt(1 - (f - 0.55) ** 2 * 2)
        : 0
    const x = cos(a) * radius * (habit === 1 ? 1.12 : 1),
      z = sin(a) * radius * (habit === 2 ? 1.055 : 1)
    const y = column
      ? 0.412 - f * 0.8
      : (habit === 1 ? 0.294 - f * 0.462 : 0.36 - f * 0.621) +
        (habit ? 0.156 : 0.102) * (r() - 0.5) +
        (habit === 1 ? 0.058 * cos(a * 2) : 0)
    const w = column ? 0.203 + f * 0.195 : 0.262 + r() * 0.14
    const h = column ? 0.175 + (1 - f) ** 5 * 0.16 : 0.22 + 0.15 * r()
    for (let i = 0; i < pts.count; i++) {
      const X = pts.getX(i),
        Y = pts.getY(i),
        Z = pts.getZ(i)
      const s =
        (habit === 2 ? 0.766 : habit === 1 ? 0.821 : 0.926) *
        (1 + 0.104 * sin(X * 11 + Y * 8 + Z * 13 + j) + 0.084 * sin(X * 4 + Z * 14 - Y * 9))
      const u = cos(a) * X + sin(a) * Z,
        v = -sin(a) * X + cos(a) * Z
      p.push(x + u * w * s, y + (Y + (column ? -0.39 : 0.18) * X) * h * s, z + v * w * 0.93 * s)
      n.push(1.5 * u + x * 0.8, 1.37 * Y + y * 0.72 + 0.12, 1.5 * v + z * 0.8)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2))
  const shape=custom(g)
  return [shape, far ? '' : ramify(shape,column,habit)]
}
// At skyline distance the spacing of adjacent sprays is smaller than a few
// pixels. Fit a smooth envelope to the *actual* outermost tips in each direction.
function envelope(name: string, overview = false) {
  const g = overview ? new T.SphereGeometry(1, 6, 4) : new T.SphereGeometry(1, 11, 6)
  const up = new T.Vector3(0, 1, 0)
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal')
  const branches = shapes[name].getAttribute('position')
  const v = new T.Vector3(),
    q = new T.Vector3(),
    tip = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    if (overview) {
      // Stagger the three hexagonal rings so the six sides don't line
      // up in plan. Conifers carry their widest branches near the base.
      const row = Math.floor(i / 7)
      const phase = name === column ? .5 : .82
      v.applyAxisAngle(up, (phase - .5 * (row - 2)) * TAU / 6)
      if (name === column) v.y -= .35 * (1 - v.y * v.y)
      v.normalize()
    }
    let best = -Infinity
    for (let j = 0; j < branches.count; j += 3) {
      q.fromBufferAttribute(branches, j)
      const d = q.dot(v)
      const edge = d - 0.937 * Math.sqrt(Math.max(0, q.lengthSq() - d * d))
      if (edge > best) {
        best = edge
        tip.copy(q)
      }
    }
    // The coarser silhouette loses a little area between sample rays.
    q.copy(v).multiplyScalar(tip.dot(v)).lerp(tip, 0.24).multiplyScalar(overview ? 1.172 : 1.092)
    p.setXYZ(i, q.x, q.y, q.z)
    v.addScaledVector(tip, -0.273).normalize()
    n.setXYZ(i, v.x, v.y + 0.087, v.z)
  }
  // Crown shading uses the local position, not the sphere's UV seam.
  // The coincident pole and seam normals can therefore share vertices.
  g.attributes.uv.array.fill(0)
  return custom(mergeVertices(g))
}
const [cloud, forks] = canopy(379),
  [column, spurs] = canopy(289, true),
  [cherry, cherryWood] = canopy(634, false, false, 1),
  [maple, mapleWood] = canopy(917, false, false, 2)
for (const [name, seed, style] of [
  [cloud, 379, 0],
  [column, 289, 0],
  [cherry, 634, 1],
  [maple, 917, 2],
] as const) {
  distantCanopies.set(name, canopy(seed, name === column, true, style)[0])
  horizonCanopies.set(name, envelope(name))
  mapCanopies.set(name, envelope(name, true))
}
const sprays = shoots(cloud, 'leaves', 891),
  needles = shoots(column, 'needles', 318),
  blossoms = shoots(cherry, 'petals', 129),
  lobes = shoots(maple, 'maple', 851)
// A small mass of leaves wraps each real branch tip at walking distance.
// The normal points out from the attachment. UV.x stores the inward
// travel along that normal, UV.y the relative light on that lobe. Shared
// corners derive their travel from position so they can never split apart.
// Finish the outer shoots before changing the source normals they sample.
function leafCore(name: string, pine = false) {
  const g = shapes[name]
  const {position, normal, uv} = g.attributes
  const count = shapes.soft.attributes.position.count
  const tip = new T.Vector3(), v = new T.Vector3()
  for (let start = 0; start < position.count; start += count) {
    tip.set(0, 0, 0)
    for (let j = start; j < start + count; j++) tip.add(v.fromBufferAttribute(position, j))
    tip.multiplyScalar(1 / count)
    const az = 1.47 * start / count
    for (let j = start; j < start + count; j++) {
      v.fromBufferAttribute(position, j).sub(tip)
      const radius = v.length()
      v.normalize()
      const flute = .5 + .25 * cos(v.x * 9.2 + v.z * 7.4 + az)
        + .25 * sin(v.z * 11.1 - v.x * 3.1 + v.y * (pine ? 1.3 : 8.7))
      const fraction = pine ? .068 + .077 * flute - .02 * v.y : .091 + .099 * flute
      normal.setXYZ(j, v.x, v.y, v.z)
      uv.setXY(j, radius * (1 - fraction), flute)
    }
  }
}
leafCore(cloud)
leafCore(column, true)
leafCore(cherry)
leafCore(maple)
function crown(
  k: Kit,
  shape: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: number,
  a: number,
) {
  const sakura = shape === cherry,
    fall = shape === maple,
    species = sakura ? 1 : fall ? 2 : shape === column ? 3 : 0
  k.add(shape, x, y, z, w, h, d, c, [4, 0, species, 1], a)
  const saved = k.near
  k.near = true
  k.add(
    sakura ? cherryWood : fall ? mapleWood : shape === cloud ? forks : spurs,
    x,
    y,
    z,
    w,
    h,
    d,
    0x73573c,
    [4,-1,0],
    a,
  )
  k.add(
    sakura ? blossoms : fall ? lobes : shape === cloud ? sprays : needles,
    x,
    y,
    z,
    w,
    h,
    d,
    c,
    [4, 2, species],
    a,
  )
  k.near = saved
}
export const wood = custom(trunk())
woodyDetail.add(wood)
distantCanopies.set(wood,custom(trunk(false)))
horizonCanopies.set(wood,custom(new T.CylinderGeometry(.304,.495,1,9,1,true)))
mapCanopies.set(wood, custom(new T.CylinderGeometry(.317, .516, 1, 5, 1, true)))

// Individual curved, tapered palm leaflets with visible gaps.
function blades(steps = 0) {
  const r = rand(6714),
    p: number[] = [],
    index: number[] = []
  function panel(a: number, b: number, c: number, d: number) {
    index.push(a, b, c, c, b, d, a, c, b, c, d, b)
  }
  if (steps) {
    // At street-block distance the gaps between leaflets are below a pixel.
    // Keep the arch, asymmetric droop and tapered end in paired strips.
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        d = 0.012 + 0.156 * sin(t * pi) ** 0.69,
        h = 0.95 * t - 1.07 * t * t
      p.push(t, h - d * 0.526, -d, t, h, 0, t, h - d * 0.632, d)
      if (i)
        for (let j = 0; j < 2; j++) {
          const v = 3 * i + j
          panel(v - 3, v - 2, v, v + 1)
        }
    }
  } else {
    const arc = (x: number) => 0.95 * x - 1.07 * x * x
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      p.push(t, arc(t), -0.016, t, arc(t), 0.016)
      if (i) panel(2 * i - 2, 2 * i - 1, 2 * i, 2 * i + 1)
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 18; i++) {
        const t = 0.018 + i * 0.051,
          a = t + 0.054,
          v = p.length / 3
        const size = (0.9 + r() * 0.23) * (0.28 + 0.72 * sin(t * pi) ** 0.69)
        const e = t + 0.047 * size,
          tip = t + 0.134 * size
        p.push(
          t,
          arc(t),
          0,
          a,
          arc(a),
          0,
          e,
          arc(e) - 0.028,
          side * 0.094 * size,
          e + 0.048,
          arc(e + 0.048) - 0.028,
          side * 0.094 * size,
          tip,
          arc(tip) - 0.158 * size,
          side * 0.174 * size,
          tip + 0.017,
          arc(tip + 0.017) - 0.158 * size,
          side * 0.174 * size,
        )
        panel(v, v + 1, v + 2, v + 3)
        panel(v + 2, v + 3, v + 4, v + 5)
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2))
  g.setIndex(index)
  // Two-sided foliage shares the same gently upward-facing normal.
  const n = p.map((v, i) => (i % 3 === 1 ? 1 : v * .6))
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
  return custom(g)
}
const frond = custom(feather()), stem = custom(palmStem(false,false,true)), tip = custom(palmStem(true,false,true))
for(const name of [frond,stem,tip]) woodyDetail.add(name)
distantCanopies.set(frond, blades())
horizonCanopies.set(frond, blades(8))
mapCanopies.set(frond, blades(3))
distantCanopies.set(stem, custom(palmStem(false)))
distantCanopies.set(tip, custom(palmStem(true)))
for(const [name,top] of [[stem,false],[tip,true]] as const){
  const horizon=custom(palmStem(top,true))
  horizonCanopies.set(name,horizon)
  mapCanopies.set(name,horizon)
}
// A branch and the leaves on it must cross the LOD boundary on the
// same frame. Enclose both meshes and both resolutions in one local
// sphere before the Kit forms the identical sets of instance tiles.
for (const pair of [[sprays,forks], [needles,spurs], [blossoms,cherryWood], [lobes,mapleWood]]) {
  const joint = new T.Sphere()
  for (const name of pair) {
    fineFoliage.add(name)
    for (const id of [name,distantCanopies.get(name)!]) {
      const g=shapes[id]
      g.computeBoundingSphere()
      joint.union(g.boundingSphere!)
    }
  }
  for (const name of pair) shapes[name].boundingSphere=joint.clone()
}
for (const shape of [cloud, column, wood, frond, stem, tip, cherry, maple]) forestGroups.add(shape)
const leaf = [0x577e46, 0x64944a, 0x729654, 0x458060, 0x839c58, 0x568952, 0x739350],
  flowers = [0xf7ac99, 0xee9e8a, 0xea99ad]
const evergreen = [0x396f50, 0x427f56, 0x43794a, 0x387255, 0x578951]
export const grass = meadow
export function tree(
  k: Kit,
  x: number,
  z: number,
  size: number,
  r: () => number,
  y = 0,
  pink = false,
  tint?: number,
  porch = false,
) {
  const c = pick(pink ? flowers : leaf, r),
    d = size * (0.53 + r() * 0.29),
    a = r() * TAU
  const narrow = !pink && !tint && a < 1.05
  // Pruned trees in the row-house strip lean away from the upper balcony.
  // Their clear stems and the low needles leave space for an open umbrella.
  const xx = x + cos(a) * size * 0.051,
    zz = porch ? 3.6 : z - sin(a) * size * 0.051
  const rise = porch ? (narrow ? 1.5 : 1) : 0
  const spread = porch ? d * 0.72 : d
  k.rod(x, y - (y > 0 && y < .15 ? .16 : .02), z, xx, y + 0.57 * size + rise, zz, 0.069 * size, 0x705541, 23, wood)
  crown(
    k,
    tint ? maple : pink ? cherry : narrow ? column : cloud,
    xx,
    y + size * (narrow ? 0.61 : 0.705) + rise,
    zz,
    narrow ? spread * 0.64 : spread,
    size * (narrow ? 0.85 : 0.64),
    d * (narrow ? 0.6 : 0.96) * (porch ? 0.56 : 1),
    tint ?? (narrow ? evergreen[Math.floor(4 * a)] : c),
    a,
  )
}
export function shrub(
  k: Kit, x: number, z: number, s: number, r: () => number, y = 0.09,
  site: 'planter' | 'promenade' = 'planter',
) {
  const c = pick(leaf, r),
    a = r() * TAU
  const soil=y===.09?0:y
  const front=soil===0?a:.124*sin(a)
  // Keep the six surveyed promenade addresses fixed. Those wider beds
  // have room behind the flowers for the whole crown.
  const lane=site==='promenade'
  hedge(k,x,soil,z,s,c,a,undefined,front,lane?.41:.14)
  grass(k,x,soil,z,s*.612,s*.49,front,0x718e46,lane?true:'planter',lane?0:s*.27)
}
export function palm(k: Kit, x: number, z: number, h: number, r: () => number) {
  const t = sin(x * 4 + z * 2.33),
    o = 0.36 * t
  k.rod(x, 0, z, x + 0.28, h * 0.58, z + o * 0.3, 0.215, 0x967451, [23, 10], stem)
  k.rod(x + .28, h * .575, z + o * .3, x + .33, h, z + o, .162, 0xb39466, [23, 8], tip)
  for (let j = 0; j < 9; j++) {
    const a = j * 2.4 + t,
      c = pick(j < 4 ? evergreen : leaf, r),
      d = (1.67 + r() * 0.46) * (1 - 0.019 * j)
    k.add(frond, x + 0.33, h, z + o, d, d * 1.1, d, c, [4,3], a, 0, -0.47 + 0.151 * j)
  }
  k.add('leaf', x + 0.33, h - 0.08, z + o, 0.43, 0.46, 0.43, 0x758032)
}
export function woodland(
  k: Kit,
  x: number,
  z: number,
  w: number,
  d: number,
  height: (a: number, b: number) => number,
  surface: Ground,
) {
  const r = rand((x + 147) * 371 + z)
  const rocks = [0x968d78, 0x7c7b6f, 0xab9d87, 0x686c63]
  for (let j = 0; j < Math.ceil(w * d * 0.69); j++) {
    const a = r() * 2 - 1,
      b = r() * 2 - 1,
      y = height(a, b),
      X = x + a * w,
      Z = z + b * d
    const ground=surface(X,Z)
    if (y < -0.62) {
      if (y > -0.88 && r() < 0.48) {
        for (let j = 0; j < 3; j++)
          k.add(
            'boulder',
            X + r() - 0.5,
            y - 0.13,
            Z + r() - 0.5,
            0.71 + r(),
            0.4 + r() * 0.64,
            0.6 + r(),
            pick(rocks, r),
            60,
            r() * 6,
            0.15,
            0.21,
          )
      }
      continue
    }
    const m = sin(X * 0.28 + sin(Z * 0.6)) + 0.7 * cos(Z * 0.54 + X * 0.39) + 0.57 * sin(X * 0.77)
    if (y < 0.29 || m > 1.67) {
      const l = 0.5 + r() ** 2 * 2.5
      if (y < 0.15 || r() < 0.24) {
        const c = pick(rocks, r)
        for (let m = 0; m < 4; m++) {
          const u = m === 0 ? l : l * (0.33 + r() * 0.44)
          k.add(
            'boulder',
            X + (m ? l * (r() - 0.5) : 0),
            y - 0.18,
            Z + (m ? l * (r() - 0.5) : 0),
            u,
            u * (0.42 + r() * 0.56),
            u * 0.86,
            c,
            60,
            r() * 6,
            0.12,
            0.2,
          )
        }
        if (y > -0.18) bankGrass(k,surface,X,Z,l,.63,r()*6)
      } else bankGrass(k,surface,X,Z,1.82,.97,r()*6)
      continue
    }
    if (m > 0.93 || r() < 0.18 || y < 0.86) {
      const l = 0.5 + r() * 1.86
      hedge(k,X,ground,Z,1.19*l,pick(leaf,r),r()*6,surface)
      bankGrass(k,surface,X,Z,1.42*l,.61*l,r()*6,0x708f46,m>.93)
      continue
    }
    const coverage=shelter(X,Z,y,m)
    scatter(k,surface,X,Z,coverage)
    const s = (2.1 + 2.7 * r()) * (1 - 0.15 * m)*(.626+.571*coverage),
      cyp = r() < 0.26 + 0.14 * sin(X * 0.42 + Z * 0.18)
    const width = s * (cyp ? 0.45 : 0.65 + r() * 0.31)
    k.add(wood, X, ground + s * 0.18, Z, 0.071 * s, s * 0.81, 0.071 * s, 0x624b39, 23)
    crown(
      k,
      cyp ? column : cloud,
      X,
      ground + s * (cyp ? 0.57 : 0.62),
      Z,
      width,
      s * (cyp ? 0.95 : 0.78),
      width,
      pick(cyp || m < -0.65 ? evergreen : leaf, r),
      r() * 6,
    )
  }
}

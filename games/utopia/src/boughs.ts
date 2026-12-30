import * as T from 'three'
import { custom, shapes, distantCanopies, woodyDetail } from './kit.ts'
import { TAU, rand } from './math.ts'

type Species = 'petals' | 'maple' | 'leaves' | 'needles'
const sprays = { petals: 18, maple: 21, leaves: 7, needles: 6 }
const up = new T.Vector3(0, 1, 0)

// Fold the leaves in space, sharing their summer, autumn or blossom tint
// with the parent bough. The same normals shade both sides in transmitted light.
export function shoots(shape: string, kind: Species, seed: number, detail = true) {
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

  // Four staggered pairs wrap the twig inside the crown. The same two
  // centreline indices form both the twig and the base of each leaflet.
  // Do not spend the random stream that locates the terminal leaves.
  function laterals(branch: T.Vector3, root: number, base: T.Vector3, origin: number, normal: T.Vector3, side: T.Vector3) {
    const pine = kind === 'needles'
    const axis = base.clone().sub(branch).normalize()
    const across = new T.Vector3().crossVectors(axis, side).normalize()
    const radial = new T.Vector3().crossVectors(across, axis).normalize()
    let from = root
    for (let row = 0; row < 4; row++) {
      const t = (row + 1) / 4
      const az = row * (pine ? .63 : 1.83) + 31 * branch.z + 6 * base.x
      const dir = radial.clone().multiplyScalar(Math.cos(az)).addScaledVector(across, Math.sin(az))
      const ridge = new T.Vector3().crossVectors(dir, axis)
      const start = branch.clone().lerp(base, t - .25)
      const stop = branch.clone().lerp(base, t)
      const to = row === 3 ? origin : point(stop, normal, .23 + .13 * t)
      for (const sign of [-1, 1]) {
        const length = (pine ? .102 : .118) * (1.14 - .351 * t + .12 * sign * Math.sin(az))
        const tip = stop.clone().addScaledVector(dir, sign * length * .791).addScaledVector(axis, .61 * length)
        tip.y -= (pine ? .738 : .251) * length
        const edge = start.clone().lerp(tip, .56).addScaledVector(ridge, sign * (pine ? .007 : .021))
        const sun = normal.clone().addScaledVector(dir, sign * .673).addScaledVector(up, .314).normalize()
        const mid = point(edge, sun, .47 + .13 * t)
        const end = point(tip, sun.clone().addScaledVector(ridge, sign * .57).normalize(), .736 + .169 * t, .31)
        tri(from, mid, to)
        tri(to, mid, end)
      }
      from = to
    }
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
      if (detail) {
        // The filament flares into a small pollen-bearing anther. The five
        // tips share the flower's stochastic orientation, not the camera.
        const v = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across, Math.sin(angle))
        const q = new T.Vector3().crossVectors(axis, v)
        const pin = (along: number, half: number, lift: number, light: number) =>
          point(center.clone().addScaledVector(v, size * along).addScaledVector(axis, size * lift)
            .addScaledVector(q, half * size), normal.clone().lerp(axis,.575).normalize(), light, .995)
        const stem = pin(.171, -.026, .326, .441)
        const lip = pin(.171, .026, .326, .441)
        const west = pin(.19, -.077, .418, .75), east = pin(.19, .077, .418, .75)
        const tip = pin(.241, 0, .506, .964)
        tri(middle, stem, lip)
        tri(stem, west, lip)
        tri(lip, west, east)
        tri(west, tip, east)
        if (h === 0 && turn < 2.43) {
          // New leaves emerge behind selected flowers. Keep the base
          // on the same stem and don't consume another growth sample.
          const blade = (u: number, s: number, f: number, c: number) =>
            point(base.clone().addScaledVector(v, size * u).addScaledVector(q, size * s)
              .addScaledVector(axis, size * f), axis, c)
          const a = blade(.74,-.326,.242,.52), b = blade(.785,.315,.256,.55)
          const spine = blade(.761,0,.36,.85), tip = blade(1.591,.049,.349,.907)
          tri(origin,a,spine)
          tri(origin,spine,b)
          tri(a,tip,spine)
          tri(b,spine,tip)
        }
      }
    }
  }

  function leaf(base: T.Vector3, origin: number, axis: T.Vector3, side: T.Vector3, normal: T.Vector3) {
    const maple = kind === 'maple'
    const growth = maple ? 1 : T.MathUtils.clamp(1 + 2.2 * base.y, .62, 1)
    const len = (.085 + r() * .039) * growth, light = .49 + r() * .46
    const fold = new T.Vector3().crossVectors(side, axis)
    if (fold.y < 0) fold.negate()
    const ns = normal.clone().addScaledVector(fold, .52).normalize()
    if (detail) {
      const node = (t: number, width: number, lift: number, brightness: number, vein = 0) => {
        const pos = base.clone().addScaledVector(axis, t * len).addScaledVector(side, width * len)
        pos.addScaledVector(fold, (lift - Math.abs(width) * .28) * len)
        pos.y -= .114 * t * t * len
        return point(pos, ns.clone().addScaledVector(side, width * 1.73)
          .addScaledVector(fold,.28*vein).normalize(), light * brightness, vein)
      }
      if (maple) {
        // Narrow folds radiate along seven primary veins. Use one point
        // at each sinus, so adjacent blades meet without depth fighting.
        let sinus = -1
        for (let j = -6; j <= 6; j += 2) {
          const blade = (a: number, len: number, rise: number, value: number, vein = 0) => {
            const scale = (1 - .013 * a * a) * len
            return node(Math.cos(a * .242) * scale, Math.sin(a * .242) * scale, rise, value, vein)
          }
          const left = sinus < 0 ? blade(j - 1, .46, -.019, .52) : sinus
          sinus = blade(j + 1, .46, -.019, .52)
          const stem = blade(j, .576, .064, .95, .91)
          const point = blade(j, 1, .003, 1, .43)
          for (const sign of [-1, 1]) {
            const valley = sign < 0 ? left : sinus
            const spur = blade(j + sign * .698, .773, .008, .868)
            const vee = blade(j + sign * .392, .721, .023, .694)
            tri(origin,valley,stem)
            tri(valley,spur,stem)
            tri(spur,vee,stem)
            tri(vee,point,stem)
          }
        }
      } else {
        let l = origin, m = origin, h = origin
        for (const [t,w,v] of [[.218,.213,.69],[.518,.306,.83],[.814,.172,.928]]) {
          const a = node(t,-w,.017*Math.sin(t*17),v), b = node(t,0,.062*Math.sin(t*Math.PI),v+.051,.915)
          const c = node(t,.963*w,.011*Math.cos(t*21),v)
          if (m !== origin) {
            tri(l,m,a)
            tri(m,h,c)
          }
          tri(a,m,b)
          tri(m,b,c)
          l = a
          m = b
          h = c
        }
        const tip = node(1,0,-.014,1,.37)
        tri(l,m,tip)
        tri(m,h,tip)
      }
      return
    }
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
    // Keep the same five samples as the street fan. Subsequent sprays
    // therefore use the same points and orientations in both meshes.
    if (detail) {
      const jitter = [r(), r(), r(), r(), r()]
      const lift = new T.Vector3().crossVectors(axis, side).normalize()
      if (lift.y < 0) lift.negate()
      let prev = origin, outer = origin
      for (let row = 0; row < 5; row++) {
        const t = row / 4
        const stem = base.clone().addScaledVector(axis, .068 * t)
        stem.y -= .017 * t * t
        const joint = row ? point(stem, lift, .36 + .12 * t) : origin
        if (row) {
          const rim = point(stem.clone().addScaledVector(side, .0047 - .0029 * t), lift, .28)
          if (prev !== origin) tri(prev, outer, rim)
          tri(prev, rim, joint)
          prev = joint
          outer = rim
        }
        for (const sign of row === 4 ? [0] : [-1, 1]) {
          const yaw = sign * (1.096 - .482 * t + (jitter[row] - .5) * .28)
          const ray = axis.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(side, Math.sin(yaw))
          const flank = new T.Vector3().crossVectors(lift, ray).normalize()
          const len = .073 - .035 * t + .009 * jitter[row]
          const tip = stem.clone().addScaledVector(ray, len)
          tip.y -= len * (.38 + .18 * jitter[(row + (sign < 0 ? 2 : 1)) % 5])
          const bend = stem.clone().lerp(tip, .47).addScaledVector(lift, .0085)
          const ridge = point(bend, lift, .751, .916), end = point(tip, ray, .974)
          if (row < 3) {
            const edge = point(bend.clone().addScaledVector(flank, .0078).addScaledVector(lift,-.002), ray, .526)
            tri(joint, edge, ridge)
            tri(ridge, edge, end)
            continue
          }
          for (const s of [-1, 1]) {
            const p = bend.clone().addScaledVector(flank, s * (.0048 - .0018 * t)).addScaledVector(lift, -.0028)
            const edge = point(p, lift.clone().addScaledVector(flank, s * .72).normalize(), .516)
            tri(joint, edge, ridge)
            tri(ridge, edge, end)
          }
        }
      }
      return
    }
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
      if (detail && (kind === 'leaves' || kind === 'needles')) laterals(branch, root, base, origin, normal, side)
      else stalk(branch, root, origin, side, normal)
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
  const name = custom(mesh)
  if (detail) {
    woodyDetail.add(name)
    distantCanopies.set(name,shoots(shape,kind,seed,false))
  }
  return name
}

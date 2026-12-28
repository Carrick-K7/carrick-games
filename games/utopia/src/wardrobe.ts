import { wear } from './woven.ts'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { type Kit, custom, cream, ink } from './kit.ts'
import type { Person } from './simulation.ts'

// Cut the panels over the coat's elliptical profile. Outer columns turn
// back into the fabric so that a lapel has an edge even in side views.
function tailoring(rows: number[][], pair = false) {
  const points: number[] = [], faces: number[] = []
  const arc = [0, .068, .31, .5, .69, .932, 1]
  for (const side of pair ? [-1, 1] : [1]) {
    for (const [i, [y, radius, left, right]] of rows.entries()) {
      for (const [j, t] of arc.entries()) {
        const z = side * (left + (right - left) * t)
        const edge = j === 0 || j === arc.length - 1
        const x = Math.sqrt(radius * radius - (z / 1.31) ** 2) - (edge ? .012 : 0)
        const n = points.length / 3, m = n - arc.length
        points.push(x, y, z)
        if (i && j) {
          if (side > 0) faces.push(m - 1, n - 1, m, m, n - 1, n)
          else faces.push(m, n - 1, m - 1, n, n - 1, m)
        }
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return custom(g)
}

const shirt = tailoring([
  [.384, .121, -.025, .025], [.408, .125, -.028, .028],
  [.518, .119, -.029, .029], [.583, .118, -.042, .042],
  [.62, .121, -.058, .058], [.644, .116, -.073, .073],
])
const lapels = tailoring([
  [.499, .124, .017, .022], [.567, .124, .027, .065],
  [.587, .125, .035, .082], [.593, .126, .036, .065],
  [.601, .127, .04, .085], [.626, .125, .05, .09], [.647, .115, .061, .076],
], true)
const ivory = 0xfaf2d9, navy = 0x273e55, brass = 0xf9c366

// A small motif on the breast follows a change of jobs. Leave room for
// apron badges, backpack straps and the moving upper arms.
function pin(k: Kit, p: Person, bob: number) {
  const y = .54 + bob
  if (/花艺|园艺|园丁|种植/.test(p.job)) {
    k.rod(.105, y - .027, -.079, .102, y + .023, -.09, .007, 0x3f8052, 0, 'b')
    k.add('soft', .11, y, -.073, .016, .017, .032, 0x85aa58, 0, 0, .6)
    k.add('soft', .105, y + .022, -.09, .022, .031, .034, brass)
  } else if (/面点|烘焙|甜品|咖啡|茶艺/.test(p.job)) {
    // White cup, curved handle and gold saucer.
    k.add('pole', .114, y, -.062, .032, .024, .032, cream)
    k.add('soft', .115, y, -.081, .017, .02, .02, cream)
    k.box(.116, y - .015, -.063, .013, .007, .049, brass, 0, .48)
  } else {
    k.box(.101, y, -.076, .01, .034, .052, ivory, 0, .46)
    if (/医生/.test(p.job)) {
      k.box(.108, y, -.073, .005, .022, .009, 0x378178, 0, .46)
      k.box(.108, y, -.073, .005, .009, .029, 0x378178, 0, .46)
    } else k.box(.107, y, -.073, .004, .008, .035, ink, 0, .46)
  }
}

export function outerwear(k: Kit, p: Person, jacket: number, cloth: number, accent: number, bob: number) {
  const light = cloth === 0xfff3e4 || cloth === 0xefe7e6 || cloth === 0xf7e7d4
  const trim = light ? navy : ivory, senior = p.age > 58
  const edge = senior ? brass : accent
  k.add('pole', 0, .384 + bob, 0, .244, .026, .32, senior ? trim : cloth)
  k.add('pole', 0, .392 + bob, 0, .246, .006, .323, jacket === 2 ? accent : trim)
  if (p.visit?.employee) return
  if (jacket === 0) {
    // Rolled scarf with a knot and two different length tails.
    k.add('c', .003, .604 + bob, 0, .25, .055, .287, accent)
    k.add('c', .002, .623 + bob, 0, .249, .011, .289, trim)
    k.add('soft', .118, .608 + bob, .042, .077, .07, .084, accent)
    k.add('round', .119, .533 + bob, .049, .033, .144, .056, accent, wear.cotton, .28, -.11)
    k.add('round', .13, .554 + bob, .009, .029, .101, .055, accent, wear.cotton, .08, .4)
    for (const h of [.472, .486]) k.box(.135, h + bob, .056, .004, .007, .055, ivory, 0, .28)
  } else if (jacket === 1 || jacket === 4) {
    // The slim opening and the folded revers are independent colour layers.
    const lining = light ? 0x618da3 : ivory
    k.add(shirt, 0, bob, 0, 1, 1, 1, lining, wear.cotton)
    k.add(lapels, 0, bob, 0, 1, 1, 1, jacket === 1 ? cloth : edge, wear.twill)
    const button = senior ? brass : light ? ivory : navy
    for (const y of [.434, .494, .554])
      k.add('pole', y < .45 ? .126 : .121, y + bob, 0, .018, .012, .018, button, 0, 0, 0, Math.PI / 2)
    for (const s of [-1, 1])
      k.add('b', .108, .454 + bob, .075 * s, .012, .014, .061, jacket === 1 ? edge : trim, 0, -.47 * s, .13 * s)
    pin(k, p, bob)
  } else if (jacket === 2) {
    k.add('c', 0, .617 + bob, 0, .244, .022, .299, trim)
    k.box(.117, .591 + bob, 0, .01, .077, .021, trim)
    for (const y of [.572, .604]) k.add('soft', .124, y + bob, 0, .011, .012, .013, edge)
    k.box(.106, .519 + bob, -.063, .012, .066, .066, accent, 0, .38)
    k.box(.112, .546 + bob, -.061, .012, .012, .07, trim, 0, .38)
    k.box(.09, .565 + bob, -.085, .011, .035, .011, navy, 0, .38)
  } else {
    for (const y of [.444, .511, .578]) {
      const fit = 1 - (y - .444) * .29
      k.add('c', 0, y + bob, 0, .248 * fit, .023, .324 * fit, trim)
      k.add('c', 0, y + .02 + bob, 0, .248 * fit, .006, .324 * fit, edge)
    }
    k.add('c', 0, .617 + bob, 0, .242, .022, .309, edge)
  }
}

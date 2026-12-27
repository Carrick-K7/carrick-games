import { type Kit, cream, ink, paper, gold, iron } from './kit.ts'
import { civic, type CivicKind, type Lot } from './city.ts'
import { isCoffee } from './designs.ts'
import { clamp } from './math.ts'

// The right end slopes down into the side aisle. Keep the entire barista
// station level, including both feet when reaching for the espresso machine.
const lobby = { left: -2.592, end: 0, front: -.987, back: -2.145 }
export const bar = { left: -2.919, end: .36, front: -1.16, back: -1.81 }
const edge = 1.032, rise = .067
export const platform = (l: Lot) => civic(l.kind) ? lobby : isCoffee(l) ? bar : undefined
export function staffFloor(deck: typeof lobby, x: number, z: number) {
  return .22 + (z < deck.front && z > deck.back && x > deck.left
    ? rise * clamp((edge - x) / (edge - deck.end)) : 0)
}

export function staffPlatform(k: Kit, { left, end, front, back }: typeof lobby, color: number) {
  const run = edge - end, length = Math.hypot(run, rise), half = .034
  const z = (front + back) / 2, depth = front - back
  k.box((left + end) / 2, .22 + rise - half, z, end - left, 2 * half, depth, color)
  // Offset by half the thickness along the normal so the top edges meet.
  k.add('b', end + run / 2 - half * rise / length, .22 + rise / 2 - half * run / length,
    z, length, 2 * half, depth, color, 0, 0, 0, -Math.atan2(rise, run))
}

export function civicInside(k: Kit, kind: CivicKind, section = false) {
  const c = { hospital: 0x258e91, fire: 0xbc4235, police: 0x36578a, school: 0x357156 }[kind]
  const wood = 0xc78a55
  // Recess the staff edge so working hands clear the raised countertop.
  k.box(-.9, .51, -.829, 3.32, .58, .338, c)
  k.box(-.9, .82, -.818, 3.4, .07, .376, cream)
  k.box(-0.9, 0.66, -0.65, 3.32, 0.035, 0.02, gold)
  const detailed = kind === 'hospital' || kind === 'school'
  staffPlatform(k, lobby, 0xbe9469)
  if (detailed) {
    k.box(-.9, .294, -.655, 3.313, .087, .035, ink)
    for (const x of [-2.42, -1.46, -.34, .62]) k.box(x, .49, -.648, .027, .305, .031, cream)
    k.box(-.9, .746, -.65, 3.31, .039, .047, paper, 3)
  }
  // Section views can remove the rear wall. Keep only freestanding pieces then.
  if (!section || !detailed) {
    if (detailed) {
      for (const x of [-2.27, .47]) k.box(x, 1.6, -2.125, .08, .77, .15, iron)
    }
    k.box(-0.9, 1.6, -2.02, 3.3, 0.95, 0.07, wood)
    k.box(-0.9, 1.6, -1.975, 3.18, 0.84, 0.03, c)
  }
  for (const s of [-1, 1]) {
    const x = s * 1.77
    // Seats use the same y=.452 support plane as the resident pose.
    const desk = .635
    k.cyl(x, .31, .78, .09, .18, iron)
    k.cyl(x, .24, .78, .37, .04, iron)
    k.add('round', x, .415, .78, .46, .074, .4, c)
    k.add('round', x, .563, .56, .46, .334, .07, c)
    k.box(x, desk, 1.35, .89, .07, .41, wood)
    for (const d of [-1, 1]) k.box(x + d * .34, .412, 1.35, .06, .388, .32, iron)
    k.box(x, desk + .049, 1.35, .28, .025, .21, paper)
    k.box(x, desk + .065, 1.34, .2, .01, .022, c)
    if (detailed) {
      k.box(x + s * .21, desk + .047, 1.361, .019, .025, .185, kind === 'school' ? gold : ink, 0, s * .14)
      k.box(x, .713, .559, .432, .036, .078, wood)
      k.box(x, desk - .087, 1.506, .655, .123, .045, c)
    }
  }
  if (kind === 'hospital') {
    reception(k, c, section)
  } else if (kind === 'fire') {
    for (const x of [2.3, 2.82, 3.34]) {
      k.box(x, 0.95, -1.78, 0.49, 1.46, 0.42, ink)
      k.box(x, 0.92, -1.55, 0.38, 0.77, 0.12, c)
      for (const y of [0.67, 1.1]) k.box(x, y, -1.48, 0.38, 0.075, 0.03, gold)
      k.ball(x, 1.48, -1.55, 0.34, 0.26, 0.32, gold)
      k.cyl(x, 1.4, -1.53, 0.41, 0.04, gold)
    }
  } else if (kind === 'school') {
    classroom(k, c, section)
  } else {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        const x = -2.14 + i * 0.49,
          y = 1.34 + j * 0.26
        k.box(x, y, -1.94, 0.44, 0.21, 0.03, cream)
        k.ball(x + 0.08, y, -1.9, 0.07, 0.07, 0.06, (i + j) % 3 ? c : gold)
      }
  }
  if (kind === 'school' || kind === 'police') {
    k.box(2.92, 0.87, -1.79, 1.43, 1.3, 0.34, wood)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 10; i++) {
        const h = 0.22 + ((i * 3 + j) % 5) * 0.026
        k.box(
          2.34 + i * 0.128,
          0.29 + j * 0.41 + h / 2,
          -1.58,
          0.113,
          h,
          0.18,
          [c, gold, cream, 0xa45342][(i + j) % 4],
        )
      }
  }
  if (kind === 'fire' || kind === 'police') {
    for (const x of [-2.2, -1.72]) {
      k.box(x, 1.03, -0.89, 0.22, 0.35, 0.16, ink)
      k.box(x, 1.1, -0.804, 0.15, 0.08, 0.02, gold)
      k.cyl(x - 0.06, 1.29, -0.89, 0.029, 0.19, iron)
    }
    if (kind === 'fire')
      for (let i = 0; i < 4; i++) {
        const x = -2.03 + i * 0.74
        k.box(x, 1.6, -1.93, 0.56, 0.61, 0.03, cream)
        for (let j = 0; j < 4; j++) k.box(x, 1.73 - j * 0.09, -1.9, 0.36 - j * 0.04, 0.03, 0.02, j ? ink : c)
      }
  }
  if (!section || detailed) {
    k.box(0.21, 0.95, -0.808, 0.08, 0.19, 0.08, iron)
    k.box(0.21, 1.16, -0.808, 0.49, 0.35, 0.06, ink)
    k.box(0.21, 1.16, -0.844, 0.43, 0.29, 0.02, 0x689bc3)
    if (detailed) {
      k.box(.21, .868, -.808, .26, .029, .17, ink)
      k.box(.21, .871, -.955, .401, .03, .086, iron)
      for (const y of [1.22, 1.128]) k.box(.175, y, -.858, .277, .039, .012, cream)
      k.box(.21, 1.16, -.777, .21, .045, .012, iron)
    }
  }
}

function classroom(k: Kit, c: number, section: boolean) {
  // The brass meridian and inclined polar axis sit over the original desk.
  k.cyl(-2.11, .883, -.844, .306, .056, ink)
  k.cyl(-2.11, .976, -.844, .063, .155, iron)
  k.add('lowring', -2.11, 1.274, -.844, .524, .524, .524, gold)
  k.rod(-2.205, 1.035, -.844, -2.015, 1.513, -.844, .025, ink)
  k.ball(-2.11, 1.274, -.844, .44, .44, .44, 0x519edf)
  k.ball(-2.182, 1.33, -.668, .213, .153, .109, 0x90ba59)
  k.ball(-2.139, 1.227, -.648, .106, .14, .061, 0xd7c478)
  k.ball(-2.002, 1.333, -.698, .134, .125, .107, 0x90ba59)
  k.ball(-2.061, 1.352, -1.02, .241, .136, .107, 0x90ba59)
  for (let i = 0; i < 3; i++) {
    const y = .89 + i * .067, a = i * .081
    k.box(-.725, y, -.816, .412, .067, .277, [c, gold, 0xb45734][i], 0, a)
    k.box(-.725, y, -.816, .381, .039, .282, cream, 0, a)
  }
  for (let i = 0; i < 4; i++) k.box(2.92, .261 + i * .41, -1.565, 1.441, .056, .206, 0x985132)
  if (section) return
  k.box(-.9, 1.138, -1.932, 3.34, .057, .158, 0x985132)
  k.box(-1.922, 1.191, -1.905, .206, .055, .081, ink)
  k.box(-1.677, 1.178, -1.905, .122, .023, .022, cream)
  // Chalk axes, rising bars and a right triangle on the class blackboard.
  k.box(-1.602, 1.337, -1.949, 1.406, .025, .022, paper)
  k.box(-2.263, 1.6, -1.949, .025, .597, .022, paper)
  for (let i = 0; i < 6; i++) {
    const h = .094 + i * .076
    k.box(-2.14 + i * .208, 1.34 + h / 2, -1.946, .113, h, .029, i % 2 ? gold : cream)
  }
  k.box(-.154, 1.34, -1.949, 1.06, .028, .024, cream)
  k.box(-.668, 1.603, -1.949, .028, .537, .024, cream)
  k.rod(-.668, 1.868, -1.947, .374, 1.34, -1.947, .031, gold, 0, 'b')
  k.box(-.543, 1.412, -1.944, .024, .14, .021, paper)
  k.box(-.605, 1.472, -1.944, .131, .024, .021, paper)
}

function reception(k: Kit, c: number, section: boolean) {
  // A pump dispenser beside the stacked document trays.
  k.add('round', -2.23, 1.006, -.88, .177, .303, .17, paper)
  k.box(-2.23, 1.014, -.794, .135, .097, .015, c)
  k.cyl(-2.23, 1.181, -.88, .065, .068, iron)
  k.box(-2.19, 1.221, -.88, .139, .028, .042, c)
  for (const y of [.873, .977]) {
    k.box(-1.293, y, -.818, .514, .039, .355, ink)
    k.box(-1.293, y + .041, -.812, .442, .05, .324, paper)
  }
  for (const s of [-1, 1]) k.box(-1.293 + s * .24, .951, -.818, .032, .186, .341, iron)

  // Keep every rail inside the bed recess, including the front corners.
  k.box(2.96, .472, -.89, .63, .296, 1.56, iron)
  k.add('round', 2.96, .68, -.89, .85, .18, 1.78, paper)
  k.add('round', 2.96, .81, -1.49, .62, .15, .38, cream)
  k.box(2.96, .79, -.52, .86, .08, .97, c)
  k.add('round', 2.96, .837, -.94, .855, .049, .158, 0x9fded4)
  k.add('round', 2.96, .742, -1.788, .861, .567, .084, c)
  for (const s of [-1, 1]) {
    const x = 2.96 + s * .391
    k.box(x, .92, -.936, .053, .062, 1.057, cream)
    for (const z of [-1.411, -.461]) {
      k.box(x, .751, z, .043, .339, .047, iron)
      k.add('c', 2.96 + s * .256, .304, z, .167, .075, .167, ink, 0, 0, 0, Math.PI / 2)
    }
  }
  if (section) return
  k.box(-.9, 1.6, -1.94, .54, .16, .03, paper)
  k.box(-.9, 1.6, -1.94, .16, .54, .03, paper)
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) k.box(-.9 + side * .974, 1.732 - i * .129, -1.951, .848 - .141 * i, .036, .036, cream)
  k.box(2.962, 1.542, -2.085, .126, .21, .212, iron)
  k.box(2.962, 1.542, -1.944, .848, .56, .103, paper)
  k.box(2.919, 1.542, -1.888, .671, .472, .026, ink)
  const trace = [0, 0, .032, -.048, .158, -.084, 0, 0, 0]
  for (let i = 0; i < trace.length - 1; i++) {
    const x = 2.627 + i * .074
    k.rod(x, 1.527 + trace[i], -1.87, x + .074, 1.527 + trace[i + 1], -1.87, .019, 0x69f4bf, 3, 'b')
  }
  for (const y of [1.651, 1.586, 1.521]) k.box(3.317, y, -1.896, .055, .033, .034, c)
}

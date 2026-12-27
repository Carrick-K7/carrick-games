import { built, type Lot } from './city.ts'
import { lotAngle } from './curves.ts'
import { type Kit, cream, gold, ink, iron, land, paper } from './kit.ts'
import { cos, pi, sin, TAU } from './math.ts'

const dialY = 4.6
// Keep only the two hands in the motion pass. Use city minutes so that
// pausing, changing speed and restoring a save all match the HUD.
export function schoolClock(k: Kit, l: Lot, minutes: number) {
  if (l.kind !== 'school' || !built(l)) return
  k.at(l.x, 0, l.z, lotAngle(l))
  const h = TAU * minutes / 720,
    m = TAU * minutes / 60
  k.add('b', sin(h) * .155, dialY + cos(h) * .155, 2.994, .072, .31, .024, ink, 0, 0, 0, -h)
  k.add('b', sin(m) * .226, dialY + cos(m) * .226, 3.017, .047, .452, .02, ink, 0, 0, 0, -m)
  k.at()
}

// Rotate the extruded profile onto the ridge to close the two open gables.
const gable = land([[-2.9, 0], [0, .815], [2.9, 0]])
function schoolTower(k: Kit, color: number, wall: number) {
  k.add(gable, 0, 4.535, -.6, 1, 7.79, 1, wall, 0, -pi / 2, -pi / 2)
  k.box(0, 5.486, -.6, 8.29, .125, .225, 0x913e30)
  k.add('disc', 0, dialY, 2.83, 1.42, .14, 1.42, ink, 0, 0, pi / 2)
  k.add('disc', 0, dialY, 2.912, 1.33, .041, 1.33, gold, 0, 0, pi / 2)
  k.add('disc', 0, dialY, 2.94, 1.22, .052, 1.22, paper, 15, 0, pi / 2)
  for (const s of [-1, 1]) {
    k.add('b', 0, 4.99, -.6 + s * 1.55, 8.25, .18, 3.29, color, 0, 0, s * .25)
    k.box(0, 4.57, -.6 + s * 3.12, 8.26, .15, .135, 0x913e30)
    k.add('b', s * .38, 3.28, 2.87, .72, .52, .14, color, 0, 0, 0, s * .22)
  }
  k.near = true
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12, major = i % 3 === 0
    k.add('b', sin(a) * .524, dialY + cos(a) * .524, 2.974, major ? .051 : .031,
      major ? .123 : .072, .018, ink, 0, 0, 0, -a)
  }
  k.add('c', 0, dialY, 3, .133, .08, .133, gold, 0, 0, pi / 2)
  for (const s of [-1, 1]) {
    // Gilt edges of the open book and a terracotta cap on the clock tower.
    k.add('b', s * .354, 3.314, 2.943, .622, .429, .042, gold, 0, 0, 0, s * .22)
    for (const y of [3.27, 3.39])
      k.add('b', s * .356, y, 2.965, .438, .031, .017, color, 0, 0, 0, s * .22)
    k.box(s * 1.053, 4.156, 2.823, .092, 2.94, .078, 0xd99a62)
    for (let i = -7; i <= 7; i++)
      k.add('b', i * .566, 5.084, -.6 + s * 1.576, .04, .045, 3.28, 0xc97045, 0, 0, s * .25)
  }
  k.box(0, 5.677, 2.303, 2.446, .083, 1.108, 0xe89b56)
}

function hospitalRoof(k: Kit, color: number) {
  k.box(0, 4.17, 2.85, 1.74, .54, .15, paper, 16)
  k.box(0, 4.17, 2.86, .54, 1.74, .15, paper, 16)
  k.box(0, 4.68, -.9, 3.48, .07, 3.48, paper)
  k.box(0, 4.74, -.9, 3, .1, .89, color)
  k.box(0, 4.75, -.9, .89, .1, 3, color)
  for (const s of [-1, 1]) {
    const x = s * 2.75
    k.box(x, 4.896, -.99, 1.25, .49, 2.48, 0xb6c8c7)
    k.box(x, 5.165, -.99, 1.31, .074, 2.556, paper)
  }
  k.near = true
  for (const s of [-1, 1]) {
    const x = s * 2.75
    for (const z of [-1.59, -.39]) {
      k.cyl(x, 5.22, z, .98, .058, iron)
      k.cyl(x, 5.248, z, .85, .038, ink)
      for (let i = 0; i < 4; i++) k.box(x, 5.275, z, .88, .022, .032, iron, 0, i * pi / 4)
      k.cyl(x, 5.291, z, .215, .05, paper)
    }
    for (let i = 0; i < 3; i++) k.box(x, 4.79 + i * .113, .251, 1.016, .058, .031, iron)
    k.box(s * 1.038, 4.157, 2.823, .056, 2.947, .078, 0x92e1c6)
  }
}

export function civicFront(k: Kit, school: boolean, color: number, wall: number) {
  const near = k.near
  if (school) schoolTower(k, color, wall)
  else hospitalRoof(k, color)
  // Suspend the canopy from the tower, leaving the full door clear.
  const trim = school ? 0x945737 : iron
  k.box(0, 2.274, 3.455, 2.18, .038, .112, school ? gold : paper, 16)
  k.box(0, 2.392, 3.812, 2.709, .08, .034, school ? gold : color)
  for (const s of [-1, 1]) {
    k.rod(s * 1.032, 2.976, 2.831, s * 1.032, 2.485, 3.628, .041, trim, 0, 'b')
    k.box(s * .887, 1.449, 2.83, .118, .414, .04, trim)
    k.box(s * .887, 1.449, 2.855, .076, .311, .035, school ? gold : paper, 16)
    const x = 2.52 * s
    for (const y of [1.35, 3.35]) {
      for (const edge of [-1, 1]) k.box(x + edge * 1.01, y, 2.373, .079, 1.13, .107, cream)
      k.box(x, y + .302, 2.377, 2.083, .058, .076, cream)
      k.box(x, y + .608, 2.421, 2.27, .096, .316, trim)
      if (!school) {
        for (const h of [.482, .624])
          k.add('b', x, y + h, 2.626, 2.278, .058, .21, paper, 0, 0, .21)
        for (const edge of [-1, 1]) k.box(x + edge * 1.031, y + .526, 2.566, .05, .246, .193, iron)
      }
      for (const z of [-2.5, -.65, 1.2]) {
        k.box(s * 3.952, y, z, .064, 1.129, .062, cream)
        k.box(s * 3.968, y + .6, z, .207, .082, 1.554, trim)
      }
    }
  }
  k.near = near
}

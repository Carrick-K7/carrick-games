import { instruments, mirror, vents } from './cockpit.ts'
import type { Coupe } from './coupe.ts'
import { BufferGeometry, Float32BufferAttribute, TorusGeometry } from 'three'
import { custom, type Kit } from './kit.ts'
import { cos, pi, sin, TAU } from './math.ts'
import { tyre } from './runningGear.ts'

// Horizontal sections from sill to beltline. A narrower last section rolls
// the shoulders over to the bonnet; the glass tapers in both axes.
function shell(rows: number[][]) {
  const p: number[] = [], tri: number[] = []
  const count = 20
  rows.forEach(([y, back, nose, half, r], row) => {
    for (let j = 0; j < count; j++) {
      const corner = Math.floor(j / 5)
      const theta = (corner + (j % 5) / 4) * pi / 2
      p.push((corner === 0 || corner === 3 ? nose - r : back + r) + r * cos(theta), y,
        (corner < 2 ? half - r : r - half) + r * sin(theta))
      const i = row * count + j, next = row * count + (j + 1) % count
      if (row) tri.push(i - count, i, next - count, next - count, i, next)
    }
  })
  for (const row of [0, rows.length - 1]) {
    const centre = p.length / 3
    const [y, back, nose] = rows[row]
    p.push((nose + back) / 2, y, 0)
    for (let j = 0; j < count; j++) {
      const i = row * count + j, next = row * count + (j + 1) % count
      if (row) tri.push(centre, next, i)
      else tri.push(centre, i, next)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3))
  geometry.setIndex(tri)
  geometry.computeVertexNormals()
  return custom(geometry)
}
const panels = shell([
  [.142, -.806, .804, .389, .103],
  [.17, -.825, .823, .403, .117],
  [.277, -.83, .83, .429, .124],
  [.343, -.82, .822, .435, .133],
  [.371, -.809, .778, .423, .13],
  [.4, -.77, .588, .39, .119],
  [.408, -.663, .435, .354, .104],
])
const glass = shell([
  [.392, -.635, .436, .367, .117],
  [.431, -.589, .388, .363, .107],
  [.574, -.372, .207, .333, .09],
  [.61, -.337, .161, .319, .088],
])
const arch = custom(new TorusGeometry(.174, .013, 6, 22, pi))

// The odometer is unsigned. Integrate the direction of each new leg so
// stopping after reversing does not flip the spokes back to forward travel.
const spins = new WeakMap<object, { distance: number; angle: number }>()
function roll(car: { distance?: number; speed: number }) {
  const distance = car.distance ?? 0
  let wheel = spins.get(car)
  if (!wheel) {
    wheel = { distance, angle: 0 }
    spins.set(car, wheel)
  } else if (wheel.distance !== distance) {
    wheel.angle = (wheel.angle - (distance - wheel.distance) * Math.sign(car.speed) / .169) % TAU
    wheel.distance = distance
  }
  return wheel.angle
}

export function coupeArt(
  k: Kit,
  car: {
    x: number
    y: number
    z: number
    a: number
    slope: number
    steer: number
    speed: number
    distance?: number
    color: number
    braking: boolean
  },
  near: boolean,
) {
  const paint = car.color,
    dark = 0x172839,
    pearl = 0xfff4d9,
    steel = 0xc4dbdf
  const red = car.braking ? 0xff552e : 0xe42343,
    glow = car.braking ? 10 : 9
  const shape = near ? 'round' : 'b', rotation = near ? roll(car) : 0
  k.at(car.x, car.y, car.z, car.a).grade(car.slope)
  k.add(shape, 0, 0.146, 0, 1.63, 0.09, 0.79, dark)
  if (near) {
    k.add(panels, 0, 0, 0, 1, 1, 1, paint)
    k.add(glass, 0, 0, 0, 1, 1, 1, 0x294961)
    k.add('round', -.088, .612, 0, .547, .04, .664, pearl)
    k.add('round', -.09, .633, 0, .346, .008, .49, dark)
    for (let i = -1; i <= 1; i++)
      k.box(.832, .224 + i * .023, 0, .012, .008, .481, steel)
    k.box(.811, .356, 0, .018, .009, .058, pearl)
  } else {
    k.add(shape, 0, .271, 0, 1.66, .23, .843, paint)
    k.add(shape, -.087, .49, 0, .74, .208, .706, 0x25455b)
    k.add(shape, .274, .485, 0, .34, .079, .706, 0x42718a, 0, 0, 0, -.67)
    k.add(shape, -.45, .498, 0, .375, .081, .709, 0x34586e, 0, 0, 0, .55)
    k.add(shape, -.087, .609, 0, .575, .055, .724, pearl)
  }
  k.add(shape, -0.809, 0.342, 0, 0.052, 0.098, 0.747, dark)
  k.box(-0.837, 0.354, 0, 0.009, 0.019, 0.689, red, glow)
  k.add(shape, -0.755, 0.44, 0, 0.105, 0.026, 0.795, paint)
  k.box(0.823, 0.22, 0, 0.028, 0.068, 0.525, dark)
  for (const side of [-1, 1]) {
    k.box(0.816, 0.324, side * 0.273, 0.04, 0.045, 0.169, 0xfff7d1, 9)
    k.box(-0.836, 0.334, side * 0.295, 0.014, 0.053, 0.096, red, glow)
    for (const x of [-0.531, 0.531]) {
      const a = x > 0 ? car.steer : 0
      const wheel = (offset: number, d: number, width: number, color: number, kind = 'c') =>
        k.add(
          kind,
          x + side * Math.sin(a) * offset,
          0.169,
          side * (0.386 + Math.cos(a) * offset),
          d,
          width,
          d,
          color,
          0,
          a,
          Math.PI / 2,
        )
      wheel(0, 0.338, 0.128, 0x14212d, near ? tyre : 'c')
      if (near) {
        wheel(0, .205, .129, dark)
        wheel(0.064, 0.231, 0.012, steel)
        wheel(0.072, 0.187, 0.01, dark)
        k.add(arch, x, .171, side * .429, 1, 1, 1, dark)
        for (let i = 0; i < 3; i++)
          k.add('b', x + side * sin(a) * .079, .169, side * (.386 + cos(a) * .079),
            .019, .183, .011, steel, 0, a, 0, rotation + i * pi / 3)
        wheel(.086, .058, .01, paint)
      }
    }
    if (!near) continue
    const z = side * .357
    k.rod(.35, .397, side * .338, .113, .606, side * .313, .029, pearl, 0, 'b')
    k.rod(-.548, .402, side * .341, -.297, .601, side * .317, .043, paint, 0, 'b')
    k.rod(-.183, .407, side * .366, -.183, .598, side * .33, .028, dark, 0, 'b')
    k.rod(-.516, .414, side * .361, .339, .414, side * .361, .012, steel, 0, 'b')
    k.rod(-.756, .376, side * .237, -.75, .446, side * .237, .034, dark, 0, 'b')
    k.add('round', .817, .322, side * .273, .075, .027, .193, dark, 0, 0, 0, pi / 2)
    k.box(.837, .314, side * .273, .006, .013, .166, dark)
    k.box(.833, .324, side * .354, .011, .031, .018, 0xffa453, 9)
    k.box(-0.158, 0.356, side * 0.43, 0.096, 0.016, 0.011, steel)
    k.box(0, 0.152, side * 0.404, 0.694, 0.038, 0.042, dark)
    k.rod(0.23, 0.414, z, 0.25, 0.46, side * 0.448, 0.026, dark)
    k.ball(0.253, 0.461, side * 0.449, 0.119, 0.06, 0.073, paint)
    k.box(-0.832, 0.193, side * 0.271, 0.023, 0.021, 0.107, red, 9)
  }
  if (!near) return
  k.box(-0.832, 0.24, 0, 0.015, 0.078, 0.197, dark)
  k.box(-0.842, 0.24, 0, 0.008, 0.057, 0.172, pearl)
  k.box(-0.844, 0.354, 0, 0.012, 0.04, 0.041, steel)
  k.box(-0.584, 0.435, 0, 0.015, 0.019, 0.282, red, glow)
  for (let i = -2; i <= 2; i++) k.box(-0.782, 0.134, i * 0.094, 0.099, 0.067, 0.017, dark)
}

// Anchor the instruments to the driver's eye so they follow the road grade.
export function cockpitArt(k: Kit, c: Coupe) {
  const trim = 0x344d60, leather = 0x142433
  k.at(
    c.x + .16 * Math.cos(c.a),
    c.y + .74 + .16 * Math.sin(c.slope),
    c.z - .16 * Math.sin(c.a),
    c.a,
  ).grade(c.slope)
  k.add('round', .54, -.302, 0, .31, .052, .78, c.color)
  k.add('round', .37, -.273, 0, .24, .132, .91, leather)
  k.add('round', .418, -.218, 0, .151, .039, .878, trim)
  k.box(.28, -.213, 0, .058, .021, .87, trim)
  k.box(.25, -.205, 0, .004, .005, .86, c.color)
  for (const side of [-1, 1]) {
    k.rod(.472, -.233, side * .404, .238, .169, side * .344, .032, trim)
    k.rod(.45, -.274, side * .245, .65, -.274, side * .28, .009, 0xc4dbdf)
    k.rod(.346, -.194, side * .12, .346, -.194, side * .366, .006, c.color)
    mirror(k, side, .44, side * .396, c.color)
    vents(k, side * .175)
  }
  instruments(k, c.color, c.speed * 3.6, c.steer, c.gas, c.braking, !!c.assist, true)
}

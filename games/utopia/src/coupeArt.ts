import type { Coupe } from './coupe.ts'
import type { Kit } from './kit.ts'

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
  const shape = near ? 'round' : 'b'
  k.at(car.x, car.y, car.z, car.a).grade(car.slope)
  k.add(shape, 0, 0.146, 0, 1.63, 0.09, 0.79, dark)
  k.add(shape, 0, 0.265, 0, 1.66, 0.192, 0.81, paint)
  k.add(shape, -0.03, 0.365, 0, 1.57, 0.077, 0.87, paint, 0, 0, 0, -0.037)
  k.add(shape, -0.087, 0.49, 0, 0.74, 0.208, 0.706, 0x25455b)
  k.add(shape, 0.274, 0.485, 0, 0.34, 0.079, 0.706, 0x42718a, 0, 0, 0, -0.67)
  k.add(shape, -0.45, 0.498, 0, 0.375, 0.081, 0.709, 0x34586e, 0, 0, 0, 0.55)
  k.add(shape, -0.087, 0.609, 0, 0.575, 0.055, 0.724, pearl)
  k.add(shape, -0.809, 0.342, 0, 0.052, 0.098, 0.747, dark)
  k.box(-0.837, 0.354, 0, 0.009, 0.019, 0.689, red, glow)
  k.add(shape, -0.755, 0.44, 0, 0.105, 0.026, 0.795, paint)
  k.box(0.823, 0.22, 0, 0.028, 0.068, 0.525, dark)
  for (const side of [-1, 1]) {
    k.box(0.816, 0.324, side * 0.273, 0.04, 0.045, 0.169, 0xfff7d1, 9)
    k.box(-0.836, 0.334, side * 0.295, 0.014, 0.053, 0.096, red, glow)
    for (const x of [-0.531, 0.531]) {
      const a = x > 0 ? car.steer : 0
      const wheel = (offset: number, d: number, width: number, color: number) =>
        k.add(
          'c',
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
      wheel(0, 0.338, 0.128, 0x14212d)
      if (near) {
        wheel(0.064, 0.231, 0.012, steel)
        wheel(0.072, 0.187, 0.01, dark)
        wheel(0.079, 0.116, 0.009, steel)
        wheel(0.085, 0.054, 0.008, paint)
      }
    }
    if (!near) continue
    const z = side * 0.357
    k.add('b', 0.289, 0.493, z, 0.031, 0.317, 0.026, pearl, 0, 0, 0, 0.899)
    k.add('b', -0.465, 0.51, z, 0.058, 0.324, 0.032, paint, 0, 0, 0, -1.02)
    k.box(-0.183, 0.5, z, 0.033, 0.193, 0.018, dark)
    k.box(-0.158, 0.356, side * 0.435, 0.096, 0.016, 0.011, steel)
    k.box(0, 0.152, side * 0.404, 0.694, 0.038, 0.042, dark)
    k.rod(0.23, 0.414, z, 0.25, 0.46, side * 0.448, 0.026, dark)
    k.ball(0.253, 0.461, side * 0.449, 0.119, 0.06, 0.073, paint)
    k.box(-0.832, 0.193, side * 0.271, 0.023, 0.021, 0.107, red, 9)
  }
  if (!near) return
  k.box(-0.832, 0.24, 0, 0.015, 0.078, 0.197, dark)
  k.box(-0.842, 0.24, 0, 0.008, 0.057, 0.172, pearl)
  k.box(-0.844, 0.354, 0, 0.012, 0.04, 0.041, steel)
  k.box(-0.616, 0.447, 0, 0.015, 0.019, 0.282, red, glow)
  for (let i = -2; i <= 2; i++) k.box(-0.782, 0.134, i * 0.094, 0.099, 0.067, 0.017, dark)
}

// Anchor the instruments to the driver's eye so they follow the road grade.
export function cockpitArt(k: Kit, c: Coupe) {
  const trim = 0x344d60,
    leather = 0x142433,
    chrome = 0xc4dbdf,
    mint = 0x71f9d9
  k.at(
    c.x + 0.16 * Math.cos(c.a),
    c.y + 0.74 + 0.16 * Math.sin(c.slope),
    c.z - 0.16 * Math.sin(c.a),
    c.a,
  ).grade(c.slope)
  k.add('round', 0.54, -0.302, 0, 0.31, 0.052, 0.78, c.color)
  k.add('round', 0.332, -0.259, 0, 0.192, 0.12, 0.91, leather)
  k.box(0.26, -0.19, 0, 0.034, 0.022, 0.87, trim)
  k.box(0.241, -0.181, 0, 0.004, 0.004, 0.86, c.color)
  for (const side of [-1, 1]) {
    k.rod(0.42, -0.202, side * 0.39, 0.21, 0.14, side * 0.34, 0.032, trim)
    k.rod(0.45, -0.274, side * 0.245, 0.65, -0.274, side * 0.28, 0.009, chrome)
    const z = side * 0.047
    for (const [x, diameter, color] of [
      [0.335, 0.093, chrome],
      [0.329, 0.086, leather],
    ]) {
      k.add('disc', x, -0.161, z, diameter, 0.009, diameter, color, 0, 0, 0, Math.PI / 2)
    }
    const value = side < 0 ? Math.abs(c.speed) / 15 : 0.1 + Math.abs(c.gas) * 0.68
    for (let i = 0; i <= 10; i++) {
      const a = (i - 5) * 0.42
      k.ball(
        0.323,
        -0.161 + 0.035 * Math.cos(a),
        z + 0.035 * Math.sin(a),
        0.003,
        0.005,
        0.005,
        i > 8 ? 0xff7545 : mint,
        9,
      )
    }
    const angle = (value - 0.5) * 4.2
    k.rod(
      0.32,
      -0.161,
      z,
      0.32,
      -0.161 + 0.031 * Math.cos(angle),
      z + 0.031 * Math.sin(angle),
      0.004,
      0xffad50,
      9,
    )
  }
  k.box(0.319, -0.19, 0, 0.006, 0.007, 0.018, c.braking ? 0xff4935 : mint, 9)
  const turn = -c.steer * 2.5
  for (let i = 0; i < 32; i++) {
    const a = turn + ((i - 0.5) * Math.PI) / 16
    const b = a + Math.PI / 16
    k.rod(
      0.245,
      -0.164 + 0.09 * Math.cos(a),
      0.09 * Math.sin(a),
      0.245,
      -0.164 + 0.09 * Math.cos(b),
      0.09 * Math.sin(b),
      0.019,
      i ? leather : c.color,
    )
  }
  for (const a of [turn - 1.7, turn + 1.7, turn + Math.PI]) {
    k.rod(0.245, -0.164, 0, 0.245, -0.164 + 0.09 * Math.cos(a), 0.09 * Math.sin(a), 0.017, chrome)
  }
  k.ball(0.239, -0.164, 0, 0.042, 0.065, 0.079, trim)
  k.ball(0.217, -0.164, 0, 0.005, 0.019, 0.019, c.color)
}

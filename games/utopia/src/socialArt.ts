import type { Kit } from './kit.ts'
import type { Person } from './simulation.ts'

// Called once per arm, in the figure's local (+X forward) frame.
export function hobbyHands(
  k: Kit,
  p: Person,
  s: number,
  bob: number,
  t: number,
  cloth: number,
  skin: number,
  near: boolean,
) {
  const name = p.action
  const music = name === '草坪吉他演奏',
    photo = name === '街区摄影' || name === '观鸟笔记',
    sketch = name === '公园速写' || name === '围坐读书',
    exercise = name === '户外舒展'
  if (!music && !photo && !sketch && !exercise) return false
  const u = t + p.id,
    ink = 0x253942,
    paper = 0xfff0c8
  let x = 0.22,
    y = 0.51,
    z = s * 0.129,
    ex = 0.076,
    ey = 0.493,
    ez = 0.199 * s
  if (music) {
    // A scalloped sound box, fretboard, strings and six tuning pegs.
    const neck = (z: number) => 0.453 + (0.055 - z) * 0.255
    if (s < 0) {
      k.ball(0.205, 0.425 + bob, 0.168, 0.148, 0.314, 0.31, 0x994e2c)
      k.ball(0.206, 0.453 + bob, -0.006, 0.145, 0.235, 0.213, 0xa9572d)
      k.ball(0.243, 0.425 + bob, 0.168, 0.086, 0.292, 0.288, 0xf0b568)
      k.ball(0.243, 0.453 + bob, -0.006, 0.086, 0.221, 0.203, 0xf0b568)
      k.ball(0.282, 0.451 + bob, 0.052, 0.013, 0.079, 0.079, ink)
      k.rod(0.218, neck(0.01) + bob, 0.01, 0.218, neck(-0.39) + bob, -0.39, 0.062, 0x763c24)
      k.rod(0.249, neck(0.01) + bob, 0.01, 0.249, neck(-0.38) + bob, -0.38, 0.035, ink)
      k.box(0.219, neck(-0.41) + bob, -0.41, 0.059, 0.077, 0.105, 0x753921)
      if (near) {
        k.box(0.282, neck(0.189) + bob, 0.189, 0.014, 0.105, 0.019, 0x7d422e)
        for (let i = -1; i <= 1; i++) {
          k.rod(
            0.29,
            neck(0.184) + i * 0.009 + bob,
            0.184,
            0.267,
            neck(-0.37) + i * 0.009 + bob,
            -0.37,
            0.003,
            paper,
          )
          for (const dz of [-1, 1])
            k.ball(0.22, neck(-0.41) + 0.05 * dz + bob, -0.41 + 0.032 * i, 0.015, 0.029, 0.015, paper)
        }
        for (let i = 0; i < 7; i++)
          k.box(0.264, neck(-0.074 - i * 0.042) + bob, -0.074 - i * 0.042, 0.006, 0.036, 0.006, 0xdbd3bc)
      }
    }
    x = s > 0 ? 0.3 : 0.25
    z = s > 0 ? 0.08 : -0.245 + 0.032 * Math.sin(1.6 * u)
    y = neck(z) + (s > 0 ? 0.044 * Math.sin(12 * u) : 0.004)
    ex = 0.137
    ey = s > 0 ? 0.522 : 0.48
    ez = 0.25 * s
  } else if (photo) {
    const h = 0.69 + 0.071 * Math.sin(0.89 * u)
    ex = 0.146
    ey = 0.535
    ez = 0.183 * s
    x = 0.265
    y = h
    z = 0.114 * s
    if (s < 0) {
      k.add('round', 0.272, h + bob, 0, 0.102, 0.131, 0.238, ink)
      k.box(0.276, h + 0.043 + bob, 0, 0.101, 0.036, 0.237, 0xbdcccb)
      k.box(0.262, h + 0.07 + bob, -0.021, 0.084, 0.04, 0.059, ink)
      k.rod(0.322, h - 0.008 + bob, 0, 0.407, h - 0.008 + bob, 0, 0.106, 0x172431)
      k.rod(0.408, h - 0.008 + bob, 0, 0.417, h - 0.008 + bob, 0, 0.082, 0x3f798e)
      if (near) k.ball(0.419, h + 0.012 + bob, 0.016, 0.007, 0.016, 0.024, 0xc6f7ff)
    }
  } else if (sketch) {
    const writing = name === '公园速写'
    if (s < 0) {
      for (const i of [-1, 1]) {
        k.add('round', 0.244, 0.524 + bob, i * 0.074, 0.172, 0.028, 0.15, 0x316759, 0, 0, i * 0.19, 0.72)
        k.add('b', 0.23, 0.545 + bob, i * 0.073, 0.146, 0.022, 0.133, paper, 0, 0, i * 0.19, 0.72)
        if (near)
          for (let j = 0; j < 3; j++)
            k.add(
              'b',
              0.211 + 0.023 * j,
              0.544 + bob + 0.02 * j,
              i * 0.073,
              0.005,
              0.007,
              0.095,
              0x9c9883,
              0,
              0,
              i * 0.19,
              0.72,
            )
      }
    }
    x = 0.202
    y = 0.502
    z = 0.144 * s
    if (writing && s > 0) {
      x = 0.217 + 0.017 * Math.sin(6 * u)
      y = 0.58
      z = 0.051 + 0.027 * Math.sin(3.3 * u)
      k.rod(x + 0.017, y - 0.029 + bob, z - 0.01, x - 0.059, y + 0.063 + bob, z + 0.06, 0.012, 0xdb6731)
    }
  } else {
    const a = 0.45 + 1.12 * Math.sin(1.9 * u)
    x = 0.033
    ex = 0.029
    y = 0.602 + 0.398 * Math.sin(a)
    ey = 0.602 + 0.195 * Math.sin(a)
    z = s * (0.157 + 0.398 * Math.cos(a))
    ez = s * (0.157 + 0.195 * Math.cos(a))
  }
  k.ball(0, 0.595 + bob, 0.151 * s, 0.119, 0.133, 0.115, cloth)
  k.rod(0, 0.6 + bob, 0.15 * s, ex, ey + bob, ez, 0.105, cloth)
  k.ball(ex, ey + bob, ez, 0.105, 0.108, 0.109, cloth)
  k.rod(ex, ey + bob, ez, x, y + bob, z, 0.09, cloth)
  k.ball(x, y + bob, z, 0.094, 0.095, 0.094, skin, 12)
  return true
}

import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { type Kit, cream, custom, gold, ink, paper } from './kit.ts'
import type { Person } from './simulation.ts'
import type { homeSeat, unit } from './units.ts'

const padded = custom(new RoundedBoxGeometry(1, 1, 1, 2, 0.19))
const oak = 0xc78954, walnut = 0x784333, milk = 0xffefd6, sea = 0x448b8b, rust = 0xc05136
type Home = ReturnType<typeof unit>

// Three prints in the same frame profile. The centre is a portrait of the
// people who actually live here. Side prints borrow motifs from their hobbies.
function pictures(k: Kit, u: Home, family: Person[], c: number) {
  const s = u.mirror, x = u.x + s * (u.w / 2 - 0.132)
  for (let j = -1; j <= 1; j++) {
    const z = u.front - 2.48 + j * 0.422, y = j ? 1.324 : 1.366
    const width = j ? 0.338 : 0.421, height = j ? 0.421 : 0.505
    k.box(x, y, z, 0.052, height, width, walnut)
    k.box(x - s * 0.029, y, z, 0.009, height - 0.032, width - 0.032, cream)
    k.box(x - s * 0.035, y, z, 0.005, height - 0.082, width - 0.082, j ? 0xf5c997 : 0x94c6c2)
    const px = x - s * 0.04
    const hobby = family[j < 0 ? 0 : family.length - 1]?.hobby
    if (!j && family.length) {
      const count = Math.min(4, family.length)
      const pitch = Math.min(0.122, 0.326 / count)
      for (let i = 0; i < count; i++) {
        const p = family[i], h = y + (p.age < 12 ? -0.051 : 0.026)
        const center = z + (i - (count - 1) / 2) * pitch
        k.ball(px, h - 0.091, center, 0.007, 0.116, pitch * 0.98, [c, rust, sea, gold][i])
        k.ball(px - s * 0.003, h, center, 0.008, 0.096, pitch * 0.83, 0xf6c795)
        k.ball(px - s * 0.006, h + 0.033, center, 0.008, 0.051, pitch * 0.86, ink)
      }
    } else if (hobby === '弹吉他' || hobby === '听爵士乐') {
      k.ball(px, y - 0.062, z, 0.008, 0.134, 0.145, rust)
      k.ball(px, y + 0.005, z, 0.008, 0.096, 0.116, rust)
      k.box(px - s * 0.003, y + 0.083, z, 0.007, 0.123, 0.027, walnut)
      k.ball(px - s * 0.006, y - 0.036, z, 0.006, 0.048, 0.048, ink)
    } else if (hobby === '摄影') {
      k.box(px, y + 0.071, z, 0.006, 0.039, 0.076, ink)
      k.box(px, y, z, 0.007, 0.124, 0.205, sea)
      for (const [i, d] of [0.11, 0.082, 0.042].entries())
        k.ball(px - s * (0.005 + i * 0.003), y, z, 0.005, d, d, [cream, ink, sea][i])
    } else if (hobby === '读小说' || hobby === '画画') {
      for (let i = -1; i <= 1; i++) {
        const offset = y + i * 0.068
        k.box(px, offset, z, 0.007, 0.059, 0.191 - i * 0.018, [rust, sea, ink][i + 1])
        k.box(px - s * 0.004, offset, z - 0.042, 0.006, 0.031, 0.034, cream)
      }
    } else {
      k.ball(px, y + 0.071, z - 0.048, 0.007, 0.086, 0.086, rust)
      for (let i = 0; i < 3; i++)
        k.box(px, y - 0.121 + i * 0.031, z, 0.004, 0.032, 0.232, [ink, sea, 0x88bcb6][i])
      if (hobby === '观鸟')
        for (const a of [-1, 1])
          k.add('b', px, y + 0.022, z + 0.039 + a * 0.031, 0.006, 0.016, 0.075, ink, 0, 0, -a * 0.53)
    }
  }
}

function sofa(k: Kit, u: Home, c: number, kids: boolean) {
  const s = u.mirror, x = u.x + s * (u.w / 2 - 0.429), z = u.front - 2.48
  for (const a of [-1, 1]) {
    for (const side of [-1, 1]) {
      const foot = x + side * 0.196
      k.rod(foot + side * 0.024, 0.236, z + a * 0.678, foot, 0.353, z + a * 0.657, 0.053, walnut)
    }
    k.add(padded, x, 0.489, z + a * 0.722, 0.558, 0.227, 0.062, c)
    k.add(padded, x, 0.603, z + a * 0.722, 0.572, 0.041, 0.068, oak)
  }
  k.add('round', x, 0.351, z, 0.567, 0.056, 1.491, walnut)
  k.add(padded, x, 0.416, z, 0.579, 0.084, 1.437, c)
  k.add(padded, x + s * 0.267, 0.654, z, 0.111, 0.596, 1.475, c)
  // Match the three reserved seat centres and the 0.555 contact plane.
  for (let j = -1; j <= 1; j++) {
    const at = z + j * 0.448, bx = x + s * 0.159
    k.add(padded, x - s * 0.061, 0.505, at, 0.477, 0.1, 0.442, 0xe7bf91)
    k.add('round', x - s * 0.061, 0.506, at, 0.482, 0.011, 0.445, milk)
    k.add(padded, bx, 0.706, at, 0.112, 0.302, 0.436, j ? c : kids ? 0xf0aa50 : milk, 0, 0, 0, -s * 0.11)
    for (const a of [-1, 1])
      k.ball(bx - s * 0.056, 0.737, at + 0.098 * a, 0.024, 0.033, 0.033, j ? milk : c)
    for (let i = -3; i <= 3; i++)
      k.box(x - s * 0.299, 0.529, at + i * 0.044, 0.009, 0.006, 0.02, 0xa96438)
  }
}

function tea(k: Kit, x: number, z: number, c: number, juice: boolean) {
  k.cyl(x, 0.69, z, 0.132, 0.014, cream)
  k.cyl(x, 0.736, z, 0.091, 0.08, c)
  k.cyl(x, 0.777, z, 0.072, 0.004, juice ? gold : walnut)
  k.add('ring', x + 0.047, 0.739, z, 0.062, 0.057, 0.447, c)
}

function dining(k: Kit, u: Home, stool: ReturnType<typeof homeSeat>, family: Person[], c: number, kids: boolean) {
  const x = u.x + u.mirror * (u.w / 2 - 0.54), z = u.front - 0.5
  for (const a of [-1, 1]) for (const b of [-1, 1])
    k.rod(stool.x + a * 0.149, 0.236, stool.z + b * 0.14, stool.x + a * 0.123, 0.399,
      stool.z + b * 0.115, 0.043, walnut)
  k.add('round', stool.x, 0.391, stool.z, 0.383, 0.041, 0.365, oak)
  k.add(padded, stool.x, 0.445, stool.z, 0.394, 0.07, 0.379, c)
  k.add('round', stool.x, 0.446, stool.z, 0.395, 0.009, 0.38, milk)

  // No apron or flared foot in the space swept by the diner's knees.
  k.cyl(x, 0.411, z, 0.077, 0.353, walnut)
  k.add('disc', x, 0.599, z, 0.63, 0.033, 0.63, walnut)
  k.add('disc', x, 0.623, z, 0.668, 0.016, 0.668, 0xf2c78b)
  k.add('disc', x, 0.654, z, 0.676, 0.047, 0.676, oak, [53, 0.28])
  if (!family.length) return
  // Keep the nearest sector free for a moving hand, book or child's toy.
  k.add('round', x, 0.68, z + 0.065, 0.536, 0.005, 0.27, 0xf4dfbd)
  for (const a of [-1, 1]) k.box(x + a * 0.234, 0.683, z + 0.065, 0.012, 0.002, 0.255, c)
  const meal = family.some(p => p.visit?.l === p.home && p.visit?.phase === '在家用餐')
  const plate = x - 0.056
  k.add('disc', plate, 0.691, z + 0.054, 0.268, 0.017, 0.268, paper)
  k.add('disc', plate, 0.702, z + 0.054, 0.244, 0.007, 0.244, c)
  k.add('disc', plate, 0.706, z + 0.054, 0.223, 0.006, 0.223, cream)
  if (meal) {
    k.ball(plate, 0.718, z + 0.079, 0.144, 0.026, 0.117, paper)
    k.ball(plate, 0.737, z + 0.079, 0.073, 0.036, 0.073, gold)
    for (let i = -1; i <= 1; i++)
      k.ball(plate + i * 0.054, 0.73, z + 0.001, 0.054, 0.046, 0.055, i ? rust : 0x7caa46)
    for (const a of [-1, 1]) k.box(x + 0.102 + a * 0.012, 0.692, z + 0.064, 0.011, 0.017, 0.219, walnut)
  } else {
    for (let i = 0; i < Math.min(3, family.length + 1); i++) {
      const fx = plate + Math.sin(2.094 * i) * 0.064, fz = z + 0.054 + Math.cos(2.094 * i) * 0.064
      k.ball(fx, 0.753, fz, 0.106, 0.094, 0.103, i ? 0xe5a542 : rust)
      k.add('soft', fx + 0.018, 0.8, fz, 0.048, 0.018, 0.032, 0x5e874c, 0, 0, 0, 0.49)
    }
  }
  tea(k, x + 0.19, z + 0.096, kids ? rust : sea, kids)
}

export function lounge(k: Kit, u: Home, stool: ReturnType<typeof homeSeat>, family: Person[], c: number, wall: boolean) {
  if (u.row) {
    k.add('round', u.entry, 0.243, u.front - 0.501, 0.738, 0.019, 0.472, sea)
    for (const a of [-1, 1])
      k.box(u.entry + a * 0.295, 0.254, u.front - 0.501, 0.033, 0.005, 0.413, cream)
  }
  const width = Math.min(1.6, u.w * 0.53)
  k.add('round', u.x, 0.244, u.front - 2.565, width, 0.018, 1.44, c)
  k.add('round', u.x, 0.254, u.front - 2.565, width - 0.108, 0.012, 1.32, 0xefdbb7)
  for (let i = -2; i <= 2; i++) {
    const x = u.x + i * width * 0.142
    k.add('b', x, 0.261, u.front - 2.565, 0.114, 0.004, 0.114, i % 2 ? c : rust, 0, Math.PI / 4)
    for (const a of [-1, 1])
      k.box(x, 0.262, u.front - 2.565 + a * 0.543, width * 0.073, 0.005, 0.055, c)
  }
  const kids = family.some(p => p.age < 18)
  sofa(k, u, c, kids)
  if (wall) pictures(k, u, family, c)
  dining(k, u, stool, family, c, kids)
}

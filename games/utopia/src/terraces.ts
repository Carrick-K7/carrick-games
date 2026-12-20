import { themes } from './quarters.ts'
import { valleyName, inValley } from './valley.ts'
import { labels, sign, type Kit, cream, paper, iron, ink, gold } from './kit.ts'
import type { Lot } from './city.ts'
import { design } from './designs.ts'
import { pick } from './math.ts'
import { tree } from './botany.ts'

// Linked homes share a party wall but have separate steps, doors and parapets.
export function terraces(k: Kit, l: Lot, r: () => number) {
  const theme = inValley(l) && l.id % 4 ? themes[valleyName(l)] : undefined
  const style = design(l),
    tile = theme?.roof ?? [0x506371, 0x3d7673, 0xb65536, 0x565e71][style]
  const wall = theme?.wall ?? [0xf3e2c6, 0xe1efde, 0xedc99e, 0xf8eadb][style]
  const n = style === 2 || style === 0 ? 3 : 2,
    w = 7.66 / n
  const storeys = l.h > 5.6 ? 3 : 2
  const flat = style === 3 || style === 1
  const h = l.h - (flat ? 0.34 : 1.12)
  k.box(0, 0.08, 0, 8.58, 0.18, 8.58, 0x9cb96c, 8)
  k.box(0, 0.19, 3.99, 8.55, 0.078, 0.59, 0xd6d1bf)
  for (let j = 0; j < n; j++) {
    const x = (j - (n - 1) / 2) * w,
      z = -0.58 + ((j + l.id) % 2) * 0.35,
      front = z + 2.7
    const f = pick([wall, wall, 0xf6e4ca, 0xe7b095, 0xe0d5c4], r)
    const door = theme?.accent ?? pick([0x316774, 0x8c4228, 0x33594c, 0xb66c33], r)
    k.box(x, h / 2 + 0.1, z, w - 0.025, h - 0.17, 5.4, f, [2, n === 2 ? 3 : 2, storeys, l.seed + j * 13])
    if (flat) {
      k.box(x, h + 0.015, z, w, 0.16, 5.56, ink)
      k.box(x, h + 0.16, z, w, 0.24, 5.52, cream)
      k.box(x, h + 0.29, z, w - 0.23, 0.05, 5.21, tile)
      k.box(x - 0.41, h + 0.36, z - 0.63, 1.14, 0.16, 0.86, iron)
    } else {
      for (const s of [-1, 1]) {
        const rise = 1.058,
          run = w * 0.49
        k.add(
          'b',
          x + s * run * 0.5,
          h + 0.53,
          z,
          Math.hypot(rise, run) + 0.077,
          0.119,
          5.78,
          tile,
          0,
          0,
          0,
          -s * Math.atan2(rise, run),
        )
      }
      k.box(x, h + 0.14, z - 1.43, 0.38, 1.52, 0.58, cream)
      k.box(x, h + 0.91, z - 1.43, 0.49, 0.12, 0.66, tile)
      const rows = 8
      for (let i = 0; i < rows; i++)
        k.box(x, h + 0.062 + i * 0.126, front - 0.059, w * (1 - (i + 0.42) / rows), 0.132, 0.168, f)
    }
    const entry = x - w * 0.22 * (j % 2 ? -1 : 1)
    k.box(entry, 0.206, 3.08, 0.98, 0.089, 1.89, 0xeaebd9)
    k.box(entry, 0.282, front + 0.25, 1.27, 0.157, 0.65, 0xd6c7b6)
    k.box(entry, 0.92, front + 0.032, 0.748, 1.34, 0.135, door)
    k.box(entry, 1.35, front + 0.113, 0.426, 0.31, 0.029, gold, 3)
    k.box(entry, 1.69, front + 0.285, 1.29, 0.106, 0.75, tile)
    k.box(x + w * 0.23 * (j % 2 ? -1 : 1), 0.45, 3.58, w * 0.48, 0.56, 0.51, 0x507a48, 4)
    if (style !== 0) {
      k.box(x, h / storeys + 0.02, front + 0.19, w - 0.28, 0.106, 0.62, cream)
      k.box(x, h / storeys + 0.41, front + 0.47, w - 0.28, 0.071, 0.068, ink)
      for (let a = 0; a < 5; a++)
        k.box(x + ((a - 2) * (w - 0.36)) / 4, h / storeys + 0.22, front + 0.47, 0.042, 0.35, 0.047, ink)
    }
    k.near = true
    sign(k, entry, 1.35, front + 0.136, 0.642, 0.274, ink, labels.indexOf(String.fromCharCode(65 + j)))
    k.box(entry + 0.31, 0.82, front + 0.14, 0.065, 0.153, 0.047, cream)
    k.box(x + w * 0.275 * (j % 2 ? -1 : 1), 0.76, front + 0.042, 0.47, 0.33, 0.15, iron)
    k.box(x + w * 0.275 * (j % 2 ? -1 : 1), 0.84, front + 0.13, 0.33, 0.041, 0.024, paper)
    k.box(x + w * 0.275 * (j % 2 ? -1 : 1), 1.48, front + 0.08, 0.17, 0.29, 0.182, gold, 9)
    k.near = false
  }
  for (const s of [-1, 1]) {
    k.box(4.08 * s, 0.39, 0.04, 0.26, 0.43, 7.9, 0x577f46, 4)
    k.box(4.08 * s, 0.55, 3.9, 0.27, 0.79, 0.28, cream)
  }
  // On a two-unit terrace, keep the trunk off the right-hand doorstep.
  if (r() > 0.35) tree(k, n === 2 ? 3.66 : 3.17, n === 2 ? 3.12 : 2.89, 2.33, r, 0.2, style === 1)
  k.box(0, 0.414, -4.07, 8.3, 0.54, 0.24, 0x759652, 4)
}

// A recessed upper floor, timber pergola, planted boundary and a shallow pool.
export function courtyard(k: Kit, l: Lot, r: () => number) {
  const wood = pick([0xaa6440, 0xbf7b4c, 0x785747], r)
  const stone = inValley(l) ? themes[valleyName(l)].wall : pick([0xf2e4cc, 0xf4f2e9, 0xb9cbbe], r)
  for (const s of [-1, 1]) {
    k.box(-0.34, 1.31, -0.68 + s * 2.626, 6.53, 2.2, 0.058, stone, [2, 4, 1, l.seed])
    k.box(-0.34 + s * 3.236, 1.31, -0.68, 0.058, 2.2, 5.31, stone, [2, 4, 1, l.seed])
  }
  for (const s of [-1, 1]) {
    k.box(-0.34, 2.41, -0.62 + s * 2.69, 6.92, 0.21, 0.31, cream)
    k.box(-0.34 + s * 3.28, 2.41, -0.62, 0.36, 0.21, 5.66, cream)
  }
  const dx = l.seed % 2 === 0 ? 0.59 : -1.07
  k.box(dx, 3.55, -1.14, 4.71, 2.11, 4.29, stone, [2, 3, 1, l.seed + 83])
  k.box(dx, 4.71, -1.04, 5.09, 0.21, 4.84, cream)
  k.box(dx, 4.84, -1.04, 4.82, 0.086, 4.52, 0x626b6c)
  k.box(dx + 0.96, 5.1, -2.28, 0.86, 0.58, 0.77, cream)
  k.box(dx + 0.96, 5.4, -2.28, 0.93, 0.092, 0.84, iron)
  k.box(0.82, 1.26, 2.03, 3.65, 2.01, 0.14, 0x475a58, [1, 4, 1, l.seed])
  k.box(-1.64, 1.15, 2.03, 1.05, 1.96, 0.19, wood)
  k.box(-1.66, 1.4, 2.14, 0.16, 1.06, 0.032, 0xffcc87, 3)
  k.box(-1.67, 2.21, 2.32, 1.68, 0.13, 1.01, wood)
  for (let i = 0; i < 5; i++) k.box(-1.67, 0.24, 2.31 + i * 0.408, 1.24, 0.106, 0.32, 0xeae0d2)
  k.box(1.35, 0.24, 3.05, 3.74, 0.16, 1.75, cream)
  k.box(1.35, 0.33, 3.05, 3.43, 0.066, 1.53, 0x4daeb4)
  k.box(1.35, 0.368, 2.56, 3.26, 0.015, 0.038, 0x91d2e4)
  k.box(dx, 2.92, 2.13, 4.69, 0.074, 0.09, iron)
  for (let j = 0; j <= 5; j++) k.box(dx - 2.3 + j * 0.92, 2.71, 2.13, 0.05, 0.43, 0.052, iron)
  k.box(dx - 2, 3.57, 1.23, 0.47, 2.05, 0.43, wood)
  k.near = true
  for (let i = 0; i < 8; i++) k.box(dx - 2.14 + i * 0.57, 4.59, 1.61, 0.119, 0.12, 1.05, wood)
  for (let i = 0; i < 5; i++) k.box(-2.4 - i * 0.22, 1.3, 2.03, 0.094, 2.09, 0.164, wood)
  k.box(-2.43, 1.33, 2.22, 0.174, 0.38, 0.14, gold, 9)
  k.near = false
  tree(k, -3.14, 2.79, 2.84, r, 0.17, l.seed % 4 === 0)
  tree(k, 3.79, -1.8, 2.11, r, 0.16)
}
export function fence(k: Kit) {
  for (const s of [-1, 1]) {
    k.box(4 * s, 0.49, -0.15, 0.28, 0.64, 7.64, 0x608349, 4)
    for (const z of [-3.61, 3.68]) k.box(s * 4, 0.53, z, 0.27, 0.85, 0.31, 0xe6d6b8)
  }
  k.box(0, 0.49, -3.96, 8.18, 0.58, 0.22, 0x759456, 4)
}

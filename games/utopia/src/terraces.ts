import { plunge } from './courtyard.ts'
import { balcony, balustrade } from './balcony.ts'
import { poolFront, rowFront } from './houseFront.ts'
import { poolEaves, rowEaves } from './eaves.ts'
import { themes } from './quarters.ts'
import { valleyName, inValley } from './valley.ts'
import { type Kit, cream, iron, ink } from './kit.ts'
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
    k.box(x, h / 2 + 0.1, z, w - 0.025, h - 0.17, 5.4, f, [54, n === 2 ? 3 : 2, storeys, l.seed + j * 13])
    if (flat) {
      k.box(x, h + 0.015, z, w, 0.16, 5.56, ink)
      k.box(x, h + 0.16, z, w, 0.24, 5.52, cream)
      k.box(x, h + 0.29, z, w - 0.23, 0.05, 5.21, tile, [95,1])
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
    rowFront(k, l, j, x, w, front, h, storeys, door, tile)
    rowEaves(k, x, w, z, h, flat, tile)
    const hedge = x + w * 0.23 * (j % 2 ? -1 : 1)
    k.box(hedge, style ? 0.45 : 0.332, 3.58, w * 0.48, style ? 0.56 : 0.324, 0.51, 0x507a48, 4)
    const deck = balcony(l, j)
    if (deck) balustrade(k, deck, door)
  }
  for (const s of [-1, 1]) {
    k.box(4.08 * s, 0.39, 0.04, 0.26, 0.43, 7.9, 0x577f46, 4)
    k.box(4.08 * s, 0.55, 3.9, 0.27, 0.79, 0.28, cream)
  }
  // Keep the crown clear of the projecting right-hand balcony.
  const outer = n === 2 || l.id % 2 === 1
  if (r() > 0.35) tree(k, outer ? 3.8 : 3.17, outer ? 3.12 : 2.89, 2.33, r, 0.2, style === 1, undefined, true)
  k.box(0, 0.414, -4.07, 8.3, 0.54, 0.24, 0x759652, 4)
}

// A recessed upper floor, timber pergola, planted boundary and a shallow pool.
export function courtyard(k: Kit, l: Lot, r: () => number) {
  const wood = pick([0xaa6440, 0xbf7b4c, 0x785747], r)
  const stone = inValley(l) ? themes[valleyName(l)].wall : pick([0xf2e4cc, 0xf4f2e9, 0xb9cbbe], r)
  for (const s of [-1, 1]) {
    k.box(-0.34, 1.31, -0.68 + s * 2.626, 6.53, 2.2, 0.058, stone, [s === 1 ? 54 : 2, 4, 1, l.seed])
    k.box(-0.34 + s * 3.236, 1.31, -0.68, 0.058, 2.2, 5.31, stone, [2, 4, 1, l.seed])
  }
  for (const s of [-1, 1]) {
    k.box(-0.34, 2.41, -0.62 + s * 2.69, 6.92, 0.21, 0.31, cream)
    k.box(-0.34 + s * 3.28, 2.41, -0.62, 0.36, 0.21, 5.66, cream)
  }
  const dx = l.seed % 2 === 0 ? 0.59 : -1.07
  k.box(dx, 3.55, -1.14, 4.71, 2.11, 4.29, stone, [2, 3, 1, l.seed + 83])
  k.box(dx, 4.71, -1.04, 5.09, 0.21, 4.84, cream)
  k.box(dx, 4.84, -1.04, 4.82, 0.086, 4.52, 0x626b6c, [95,1])
  k.box(dx + 0.96, 5.1, -2.28, 0.86, 0.58, 0.77, cream)
  k.box(dx + 0.96, 5.4, -2.28, 0.93, 0.092, 0.84, iron, [95,1])
  k.box(0.82, 1.26, 2.03, 3.65, 2.01, 0.14, 0x475a58, [1, 4, 1, l.seed])
  poolFront(k, dx, wood)
  poolEaves(k, l)
  for (let i = 0; i < 5; i++) k.add('round',-1.67, 0.24, 2.31 + i * 0.408, 1.24, 0.106, 0.32, 0xeae0d2,[95,0])
  plunge(k,l)
  const deck = balcony(l)
  if (deck) balustrade(k, deck, wood)
  if (deck && dx < 0) {
    // A short return carries the pergola post back to the side wall.
    k.box((deck.left - 3.596) / 2, 2.5375, 1.265, deck.left + 3.596, 0.045, 0.52, cream)
  }
  k.box(dx - 2, 3.57, 1.23, 0.47, 2.05, 0.43, wood)
  k.near = true
  k.box(dx-.145,4.491,1.323,4.215,.092,.137,wood)
  for (let i = 0; i < 8; i++) {
    const u=dx-2.14+i*.57
    k.box(u,4.59,1.61,.119,.12,1.05,wood)
    k.box(u,4.586,2.095,.129,.131,.036,ink,[92,4])
    k.add('pole',u,4.589,2.137,.03,.01,.03,cream,[92,4],0,Math.PI/2)
  }
  for (let i = 0; i < 5; i++) k.box(-2.4 - i * 0.22, 1.3, 2.03, 0.094, 2.09, 0.164, wood)
  k.near = false
  tree(k, -3.14, 2.79, 2.84, r, 0.17, l.seed % 4 === 0)
  tree(k, 3.79, -1.8, 2.11, r, 0.16)
}
export function fence(k: Kit) {
  for (const s of [-1, 1]) {
    k.box(4 * s, 0.49, -0.15, 0.28, 0.64, 7.64, 0x608349, 4)
    for (const z of [-3.61, 3.68]) {
      k.box(s * 4, 0.53, z, 0.27, 0.85, 0.31, 0xe6d6b8)
      const near=k.near
      k.near=true
      k.add('round',s*4,.932,z,.299,.052,.345,ink,[92,4])
      k.add('round',s*4,.981,z,.328,.054,.368,cream,[95,0])
      k.near=near
    }
  }
  k.box(0, 0.49, -3.96, 8.18, 0.58, 0.22, 0x759456, 4)
}

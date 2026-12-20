import type { Lot } from './city.ts'
import { design } from './designs.ts'
import { rand } from './math.ts'
export const dwelling = (l: Lot) => l.kind === 'villa' || l.kind === 'flats'
export const unitCount = (l: Lot) => (l.kind === 'flats' ? [3, 2, 3, 2][design(l)] : 1)
export function unit(l: Lot, index = 0) {
  const row = l.kind === 'flats',
    pool = !row && l.seed % 5 < 2
  const count = unitCount(l),
    j = index % count
  const r = rand(l.seed)
  r()
  r()
  r()
  const w = row ? 7.66 / count : pool ? 6.53 : 6.23 + r() * 0.79
  const d = 5.43 + r() * 0.82
  const front = row ? 2.12 + ((j + l.id) % 2) * 0.35 : pool ? 1.975 : d * 0.5 - 0.45
  const x = row ? (j - (count - 1) / 2) * w : pool ? -0.34 : 0
  const mirror = row && j % 2 === 1 ? -1 : 1
  const entry = x + (row ? -mirror * w * 0.22 : pool ? -1.3 : 0)
  const depth = row ? 5.4 : pool ? 5.31 : d
  return { x, j, front, w, entry, mirror, depth, row, pool }
}
export const unitName = (l: Lot, index: number) =>
  l.kind === 'flats' ? ' · ' + String.fromCharCode(65 + (index % unitCount(l))) + ' 户' : ''
export const entrance = (l: Lot, index = 0) =>
  dwelling(l)
    ? { x: unit(l, index).entry, z: unit(l, index).front }
    : { x: 0, z: l.kind === 'library' ? 5.8 : 2.18 }
// Houses use separate exterior shells and furnished rooms. Transfer between the
// two sides of the closed door, leaving room for shoes and a backpack.
export function doorstep(l: Lot, index: number) {
  const e = entrance(l, index)
  return { x: e.x, z: e.z + (dwelling(l) ? 0.52 : 0.18) }
}
export function homeSeat(l: Lot, i: number, seat = 0) {
  const u = unit(l, i),
    s = u.mirror
  if (seat > 0)
    return {
      x: u.x + s * (u.w * 0.5 - 0.43),
      z: u.front - 2.48 + [0, 0, 0.448, -0.448][seat],
      a: s === 1 ? Math.PI : 0,
    }
  return { x: u.x + s * (u.w * 0.5 - 0.48), z: u.front - 1.14, a: -Math.PI / 2 }
}

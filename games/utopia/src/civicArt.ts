import { civicBed } from './civicBeds.ts'
import { masonry } from './brick.ts'
import { publicEntrance } from './civicEntrance.ts'
import { elevation as e } from './facadeSurface.ts'
import { civicFront } from './civicDetails.ts'
import { civicInside } from './civicInside.ts'
import type { Lot } from './city.ts'
import { type Kit, paper, cream, ink, glass, iron } from './kit.ts'

export function civicBuilding(k: Kit, l: Lot, kind: 'hospital' | 'fire' | 'police' | 'school') {
  const color = { hospital: 0x099777, fire: 0xc33e30, police: 0x235288, school: 0xad5534 }[kind]
  const wall = { hospital: paper, fire: 0xe78c60, police: 0xb6cad4, school: 0xd37a53 }[kind]
  const finish = (w: number, h: number, d: number) => kind === 'school' ? masonry(w, h, d) : 0
  const h = l.h - 1.5, detailed = kind === 'hospital' || kind === 'school'
  k.box(0, 0.08, 0, 8.58, 0.18, 8.58, 0xbec3ba,e.stone(8.58,.18,8.58))
  // The lower floor is a real lobby with an open portal to the street.
  k.box(0, (h + 2.38) / 2, -0.6, 7.8, h - 2.38, 5.8, wall, finish(7.8, h - 2.38, 5.8))
  k.box(0, 0.2, 0, 7.8, 0.04, 4.36, 0xddd7c6)
  k.box(0, 1.22, -2.86, 7.8, 2.44, 1.36, cream)
  k.box(0, 2.36, 0, 7.8, 0.09, 4.5, cream)
  for (const s of [-1, 1]) {
    k.box(3.84 * s, 1.22, 0, 0.12, 2.44, 4.43, wall, finish(.12, 2.44, 4.43))
    k.box(2.31 * s, 1.22, 2.24, 3.18, 2.44, 0.13, wall, finish(3.18, 2.44, .13))
    if (kind === 'school') {
      k.box(2.47 * s, 2.39, 2.332, 2.96, .126, .124, cream, e.stone(2.96, .126, .124))
      k.box(3.92 * s, 2.39, -.6, .12, .126, 5.89, cream, e.stone(.12, .126, 5.89))
    }
    k.box(s * 0.88, 1.15, 2.51, 0.24, 2.3, 0.62, color)
    k.box(s * 0.735, 1.15, 2.52, 0.05, 2.3, 0.64, iron)
  }
  const near = k.near
  k.near = true
  civicInside(k, kind)
  k.near = near
  k.box(0, h, -0.6, 8.14, 0.24, 6.14, color)
  k.box(0, h + 0.13, -0.6, 7.75, 0.08, 5.75, iron)
  for (const s of [-1, 1]) {
    const x = s * 2.52
    for (const y of [1.35, 3.35]) {
      for (const z of [-2.5, -0.65, 1.2]) {
        k.box(s * 3.91, y, z, 0.06, 1.12, 1.39, glass, [e.flat, 1, 1, l.seed + z + y + s])
        k.box(s * 3.94, y - 0.6, z, 0.15, 0.1, 1.56, cream)
      }
      k.box(x, y, 2.32, 2.04, 1.14, 0.08, glass, [e.flat, 2, 1, l.seed + x + y])
      k.box(x, y, 2.39, 0.08, 1.14, 0.08, cream)
      k.box(x, y - 0.61, 2.38, 2.25, 0.13, 0.27, color)
      k.box(x, y, -3.52, 2.04, 1.14, 0.08, glass, [e.flat, 2, 1, l.seed + x + y])
    }
    if (kind === 'fire') {
      k.box(x, 1.38, 2.45, 2.45, 2.46, 0.15, ink,e.dark)
      for (let i = 0; i < 9; i++) k.box(x, 0.36 + i * 0.245, 2.56, 2.2, 0.22, 0.08, i === 5 ? glass : paper,[39,2])
      k.box(x, 2.72, 2.48, 2.55, 0.18, 0.28, color)
      k.cyl(x, 2.831, 2.525, .25, .071, ink,e.steel)
    } else {
      civicBed(k, kind, x)
    }
  }
  k.box(0, 4.02, 2.28, 2.36, 3.36, 1.02, kind === 'school' ? cream : color)
  k.box(0, 5.82, 2.28, 2.58, 0.24, 1.27, kind === 'school' ? color : paper)
  k.box(0, 2.19, 2.52, 1.84, 0.33, 0.62, color)
  k.box(0, 2.39, 3.17, 2.7, 0.2, 1.29, kind === 'school' ? color : cream)
  publicEntrance(k,kind,color)
  if (detailed) {
    civicFront(k, kind === 'school', color, wall)
  } else if (kind === 'fire') {
    k.add('c', 0, 4.19, 2.87, 1.53, 0.18, 1.53, cream, 0, 0, Math.PI / 2)
  }
}

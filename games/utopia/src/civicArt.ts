import { civicInside } from './civicInside.ts'
import type { Lot } from './city.ts'
import { type Kit, paper, cream, ink, glass, gold, iron } from './kit.ts'

export function civicBuilding(k: Kit, l: Lot, kind: 'hospital' | 'fire' | 'police' | 'school') {
  const color = { hospital: 0x099777, fire: 0xc33e30, police: 0x235288, school: 0xad5534 }[kind]
  const wall = { hospital: paper, fire: 0xe78c60, police: 0xb6cad4, school: 0xf2c780 }[kind]
  const h = l.h - 1.5
  k.box(0, 0.08, 0, 8.58, 0.18, 8.58, 0xbec3ba)
  // The lower floor is a real lobby with an open portal to the street.
  k.box(0, (h + 2.38) / 2, -0.6, 7.8, h - 2.38, 5.8, wall)
  k.box(0, 0.2, 0, 7.8, 0.04, 4.36, 0xddd7c6)
  k.box(0, 1.22, -2.86, 7.8, 2.44, 1.36, cream)
  k.box(0, 2.36, 0, 7.8, 0.09, 4.5, cream)
  for (const s of [-1, 1]) {
    k.box(3.84 * s, 1.22, 0, 0.12, 2.44, 4.43, wall)
    k.box(2.31 * s, 1.22, 2.24, 3.18, 2.44, 0.13, wall)
    k.box(s * 0.88, 1.15, 2.51, 0.24, 2.3, 0.62, color)
    k.box(s * 0.735, 1.15, 2.52, 0.05, 2.3, 0.64, iron)
  }
  k.near = true
  civicInside(k, kind)
  k.near = false
  k.box(0, h, -0.6, 8.14, 0.24, 6.14, color)
  k.box(0, h + 0.13, -0.6, 7.75, 0.08, 5.75, iron)
  for (const s of [-1, 1]) {
    const x = s * 2.52
    for (const y of [1.35, 3.35]) {
      for (const z of [-2.5, -0.65, 1.2]) {
        k.box(s * 3.91, y, z, 0.06, 1.12, 1.39, glass)
        k.box(s * 3.94, y - 0.6, z, 0.15, 0.1, 1.56, cream)
      }
      k.box(x, y, 2.32, 2.04, 1.14, 0.08, glass)
      k.box(x, y, 2.39, 0.08, 1.14, 0.08, cream)
      k.box(x, y - 0.61, 2.38, 2.25, 0.13, 0.27, color)
      k.box(x, y, -3.52, 2.04, 1.14, 0.08, glass)
    }
    if (kind === 'fire') {
      k.box(x, 1.38, 2.45, 2.45, 2.46, 0.15, ink)
      for (let i = 0; i < 9; i++) k.box(x, 0.36 + i * 0.245, 2.56, 2.2, 0.22, 0.08, i === 5 ? glass : paper)
      k.box(x, 2.72, 2.48, 2.55, 0.18, 0.28, color)
      k.ball(x, 2.91, 2.5, 0.25, 0.28, 0.25, gold)
    } else {
      k.box(x, 0.37, 3.12, 1.97, 0.42, 0.56, cream)
      k.add('round', x, 0.69, 3.12, 1.85, 0.4, 0.52, 0x66985c)
    }
    if (kind === 'school') {
      k.add('b', 0, 4.99, -0.6 + s * 1.55, 8.25, 0.18, 3.29, color, 0, 0, s * 0.25)
    }
  }
  k.box(0, 4.02, 2.28, 2.36, 3.36, 1.02, kind === 'school' ? cream : color)
  k.box(0, 5.82, 2.28, 2.58, 0.24, 1.27, kind === 'school' ? color : paper)
  k.box(0, 2.19, 2.52, 1.84, 0.33, 0.62, color)
  k.box(0, 2.39, 3.17, 2.7, 0.2, 1.29, kind === 'school' ? color : cream)
  if (kind === 'hospital') {
    k.box(0, 4.17, 2.85, 1.74, 0.54, 0.15, paper)
    k.box(0, 4.17, 2.86, 0.54, 1.74, 0.15, paper)
    k.box(0, 4.74, -0.9, 3, 0.1, 0.89, color)
    k.box(0, 4.75, -0.9, 0.89, 0.1, 3, color)
  } else if (kind === 'school') {
    k.add('c', 0, 4.6, 2.83, 1.42, 0.14, 1.42, ink, 0, 0, Math.PI / 2)
    k.add('c', 0, 4.6, 2.92, 1.23, 0.07, 1.23, paper, 0, 0, Math.PI / 2)
    k.rod(0, 4.6, 3, -0.32, 4.79, 3, 0.08, ink)
    k.rod(0, 4.6, 3, 0.23, 5.01, 3, 0.07, ink)
    for (const s of [-1, 1]) k.add('b', s * 0.38, 3.28, 2.87, 0.72, 0.52, 0.14, color, 0, 0, 0, s * 0.22)
  } else if (kind === 'police') {
    k.add('b', 0, 4.07, 2.84, 1.1, 1.1, 0.11, gold, 0, 0, 0, Math.PI / 4)
    k.box(0, 4.39, 2.86, 1.56, 0.76, 0.12, gold)
    k.ball(0, 4.23, 2.95, 0.77, 0.77, 0.14, color)
    k.box(0, 4.24, 3.04, 0.48, 0.13, 0.05, paper)
  } else {
    k.add('c', 0, 4.19, 2.87, 1.53, 0.18, 1.53, cream, 0, 0, Math.PI / 2)
    for (const s of [-1, 1]) k.rod(-s * 0.46, 3.73, 3, s * 0.46, 4.65, 3, 0.14, color)
  }
}

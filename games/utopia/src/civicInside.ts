import { type Kit, cream, ink, paper, gold, iron } from './kit.ts'
import type { CivicKind } from './city.ts'

export function civicInside(k: Kit, kind: CivicKind, section = false) {
  const c = { hospital: 0x258e91, fire: 0xbc4235, police: 0x36578a, school: 0x357156 }[kind]
  const wood = 0xc78a55
  k.box(-0.9, 0.51, -0.88, 3.32, 0.58, 0.44, c)
  k.box(-0.9, 0.82, -0.88, 3.4, 0.07, 0.5, cream)
  k.box(-0.9, 0.66, -0.65, 3.32, 0.035, 0.02, gold)
  k.box(-0.9, 1.6, -2.02, 3.3, 0.95, 0.07, wood)
  k.box(-0.9, 1.6, -1.975, 3.18, 0.84, 0.03, c)
  for (const s of [-1, 1]) {
    const x = s * 1.77
    k.cyl(x, 0.39, 0.78, 0.09, 0.34, iron)
    k.cyl(x, 0.24, 0.78, 0.37, 0.04, iron)
    k.add('round', x, 0.56, 0.78, 0.46, 0.1, 0.4, c)
    k.add('round', x, 0.76, 0.59, 0.46, 0.41, 0.07, c)
    k.box(x, 0.74, 1.35, 0.89, 0.07, 0.41, wood)
    for (const d of [-1, 1]) k.box(x + d * 0.34, 0.46, 1.35, 0.06, 0.5, 0.32, iron)
    k.box(x, 0.79, 1.35, 0.28, 0.025, 0.21, paper)
    k.box(x, 0.805, 1.34, 0.2, 0.01, 0.022, c)
  }
  if (kind === 'hospital') {
    k.box(-0.9, 1.6, -1.94, 0.54, 0.16, 0.03, paper)
    k.box(-0.9, 1.6, -1.94, 0.16, 0.54, 0.03, paper)
    k.box(2.96, 0.42, -0.89, 0.63, 0.4, 1.56, iron)
    k.add('round', 2.96, 0.68, -0.89, 0.85, 0.18, 1.78, paper)
    k.add('round', 2.96, 0.81, -1.49, 0.62, 0.15, 0.38, cream)
    k.box(2.96, 0.79, -0.52, 0.86, 0.08, 0.97, c)
  } else if (kind === 'fire') {
    for (const x of [2.3, 2.82, 3.34]) {
      k.box(x, 0.95, -1.78, 0.49, 1.46, 0.42, ink)
      k.box(x, 0.92, -1.55, 0.38, 0.77, 0.12, c)
      for (const y of [0.67, 1.1]) k.box(x, y, -1.48, 0.38, 0.075, 0.03, gold)
      k.ball(x, 1.48, -1.55, 0.34, 0.26, 0.32, gold)
      k.cyl(x, 1.4, -1.53, 0.41, 0.04, gold)
    }
  } else if (kind === 'school') {
    k.cyl(-2.11, 1, -0.88, 0.06, 0.3, iron)
    k.ball(-2.11, 1.27, -0.88, 0.44, 0.44, 0.44, 0x519edf)
    k.ball(-2.16, 1.31, -0.71, 0.21, 0.18, 0.11, 0x90ba59)
    for (let i = 0; i < 6; i++) k.box(-2.14 + i * 0.24, 1.6, -1.93, 0.12, 0.09 + i * 0.08, 0.03, cream)
  } else {
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        const x = -2.14 + i * 0.49,
          y = 1.34 + j * 0.26
        k.box(x, y, -1.94, 0.44, 0.21, 0.03, cream)
        k.ball(x + 0.08, y, -1.9, 0.07, 0.07, 0.06, (i + j) % 3 ? c : gold)
      }
  }
  if (kind === 'school' || kind === 'police') {
    k.box(2.92, 0.87, -1.79, 1.43, 1.3, 0.34, wood)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 10; i++) {
        const h = 0.22 + ((i * 3 + j) % 5) * 0.026
        k.box(
          2.34 + i * 0.128,
          0.29 + j * 0.41 + h / 2,
          -1.58,
          0.113,
          h,
          0.18,
          [c, gold, cream, 0xa45342][(i + j) % 4],
        )
      }
  }
  if (kind === 'fire' || kind === 'police') {
    for (const x of [-2.2, -1.72]) {
      k.box(x, 1.03, -0.89, 0.22, 0.35, 0.16, ink)
      k.box(x, 1.1, -0.804, 0.15, 0.08, 0.02, gold)
      k.cyl(x - 0.06, 1.29, -0.89, 0.029, 0.19, iron)
    }
    if (kind === 'fire')
      for (let i = 0; i < 4; i++) {
        const x = -2.03 + i * 0.74
        k.box(x, 1.6, -1.93, 0.56, 0.61, 0.03, cream)
        for (let j = 0; j < 4; j++) k.box(x, 1.73 - j * 0.09, -1.9, 0.36 - j * 0.04, 0.03, 0.02, j ? ink : c)
      }
  }
  if (!section) {
    k.box(0.21, 0.95, -0.88, 0.08, 0.19, 0.08, iron)
    k.box(0.21, 1.16, -0.88, 0.49, 0.35, 0.06, ink)
    k.box(0.21, 1.16, -0.916, 0.43, 0.29, 0.02, 0x689bc3)
  }
}

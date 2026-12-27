import type { Kit } from './kit.ts'
import type { Visit } from './venues.ts'
import { sin } from './math.ts'

// Game dimensions are half scale. Keep the same inherited variation between
// residents, and evaluate growth from the current age even if the id is reused.
export const stature = (age: number) =>
  age < 6 ? 0.39 + 0.042 * age : age < 12 ? 0.64 + 0.027 * (age - 6) : age < 18 ? 0.81 + 0.031 * (age - 12) : 1
export const headRatio = (age: number) => age < 6 ? 1.26 : age < 12 ? 1.14 : age < 18 ? 1.055 : 1
export const upperFloor = 1.836
export const asleep = (v?: Visit) => v?.phase === '就寝休息' && v.still
export function cushionTop(v: Visit) {
  return v.l.kind === 'villa' || v.l.kind === 'flats' ? (v.seat === 0 ? 0.48 : 0.555)
    : v.l.kind === 'clinic' ? 0.48 : 0.452
}
export function childRoutine(age: number, minute: number, family: boolean) {
  if (minute < 360 || minute >= (age < 6 ? 1200 : age < 12 ? 1260 : 1320)) return '就寝休息'
  if (age < 6 && minute >= 750 && minute < 853) return '就寝休息'
  if (age < 6) {
    if (family && minute > 1030) return '听家人讲故事'
    if (age < 2) return '抱着布偶'
    return Math.floor(minute / 92) % 2 ? '翻看绘本' : '拼搭积木'
  }
  if (minute < 480) return '整理书包'
  if (minute < 1020) return age < 12 ? '在家阅读' : '预习功课'
  if (minute < 1150) return age < 12 ? '写作业' : '复习功课'
  return age < 12 && family ? '和家人读绘本' : age < 12 ? '翻看绘本' : '在家阅读'
}

const ivory = 0xfff0cb, amber = 0xffc853, blue = 0x367196, coral = 0xe35f46
// Props use the articulated figure's local frame (+X forward).
export function schoolBag(k: Kit, school: boolean, near: boolean, accent: number, y: number, padded = 'round') {
  const body = near ? padded : 'round'
  const color = school ? blue : 0x394664
  k.add(body, -0.168, 0.518 + y, 0, 0.169, 0.325, 0.297, color)
  k.add(body, -0.245, 0.483 + y, 0, 0.069, 0.166, 0.264, school ? amber : accent)
  if (!near) return
  for (const s of [-1, 1]) {
    k.rod(-.155, y + .634, s * .089, 0, y + .711, s * .107, .034, color, 0, 'pole')
    k.rod(0, y + .711, s * .107, .093, y + .633, s * .107, .034, color, 0, 'pole')
    k.rod(.093, y + .633, s * .107, .057, y + .49, s * .138, .035, color, 0, 'pole')
    k.add(padded, -.279, .484 + y, s * .071, .012, .091, .029, ivory, 3)
  }
  k.add(padded, -.251, y + .599, 0, .016, .04, .129, ivory)
  k.add(padded, -.26, y + .599, .014, .003, .007, .057, color)
  k.add(padded, -.17, .681 + y, 0, .045, .058, .111, color)
  k.add(padded, -.282, y + .536, 0, .009, .009, .114, color)
  k.add(padded, -.289, y + .519, -.036, .009, .038, .017, ivory)
  k.cyl(-0.167, 0.469 + y, 0.163, 0.067, 0.161, 0x61b5ad)
  k.cyl(-0.167, 0.558 + y, 0.163, 0.051, 0.021, ivory)
}
export function homeToy(k: Kit, age: number, phase: string, t: number, y: number) {
  const x = 0.205
  if (age < 2 || phase === '抱着布偶' || phase === '听家人讲故事') {
    // A soft bear fits between the hands, clear of the resident's face.
    k.ball(x, y + 0.474, 0, 0.153, 0.165, 0.172, 0xbb7841)
    k.ball(x, y + 0.603, 0, 0.16, 0.156, 0.189, 0xe4a158)
    k.ball(0.277, y + 0.579, 0, 0.067, 0.061, 0.093, ivory)
    k.ball(0.311, y + 0.593, 0, 0.021, 0.019, 0.027, 0x482c28)
    for (const s of [-1, 1]) {
      k.ball(x, y + 0.662, s * 0.081, 0.05, 0.069, 0.064, 0xbb7841)
      k.ball(0.277, y + 0.615, s * 0.039, 0.016, 0.017, 0.016, 0x47292a)
      k.ball(0.25, y + 0.428, s * 0.077, 0.089, 0.097, 0.075, 0xe4a158)
    }
  } else if (phase === '拼搭积木') {
    k.box(x, y + 0.472, -0.054, 0.113, 0.106, 0.109, blue)
    k.box(x, y + 0.472, 0.055, 0.111, 0.106, 0.109, amber)
    k.box(x, y + 0.581 + 0.016 * (1 + sin(t * 2)), 0, 0.115, 0.112, 0.117, coral, 0, 0.12 * sin(t))
  } else {
    for (const s of [-1, 1]) {
      k.add('b', x, y + 0.489, 0.091 * s, 0.195, 0.024, 0.193, age < 12 ? coral : blue, 0, 0.24 * s, 0.13)
      k.add('b', x, y + 0.504, 0.088 * s, 0.179, 0.017, 0.165, ivory, 0, 0.24 * s, 0.13)
      if (age < 6) k.ball(x, y + 0.528, 0.092 * s, 0.085, 0.012, 0.088, s < 0 ? amber : blue)
      else
        for (let i = 0; i < 3; i++) k.box(x + i * 0.034, y + 0.524, s * 0.094, 0.009, 0.007, 0.098, blue)
    }
  }
}

import { clamp, cos, sin, mod, pi } from './math.ts'
import type { Person } from './simulation.ts'
export const homesteads = Array.from({ length: 8 }, (_, i) => ({
  x: -334 + (i % 4) * 16,
  s: i < 4 ? 1 : -1,
  roof: [0xc5643e, 0x477987, 0xbc4c32, 0x627882, 0x676380, 0xbb563c, 0x9a4e39, 0x3b807d][i],
  seed: ['小麦', '番茄', '油菜', '卷心菜'][i % 4],
}))
export function islandRoutine(p: Person, minute: number, t: number, dt: number, weather: number) {
  const i = p.farm!,
    plot = homesteads[i]
  const hr = minute - i * 3
  const home = hr < 356 || hr >= 1110 || weather === 3
  const lunch = hr >= 719 && hr < 803
  const field = !home && !lunch
  const turn = mod(t + i * 13, 42),
    row = turn < 21 ? turn : 42 - turn
  const work = field && row > 14
  const z = (home ? 12.7 : lunch ? 16.2 : 21.5 + Math.min(14, row) * 0.77) * plot.s
  const x = plot.x
  const dz = dt ? z - p.z : 0
  if (dt === 0) {
    p.x = x
    p.z = z
  }
  p.x = x
  const step = clamp(dz, -0.97 * dt, 0.97 * dt)
  p.z += step
  p.y = 0.07
  p.speed = dt ? Math.abs(step) / dt : 0
  if (p.speed > 0.05) p.a = (-Math.sign(step) * pi) / 2
  else if (work) p.a = turn < 21 ? 0 : pi
  p.walk += Math.abs(step) * 4.4
  p.action = home
    ? Math.abs(dz) > 0.2
      ? '回家'
      : '在家休息'
    : lunch
      ? '午间小憩'
      : Math.abs(dz) > 1.6
        ? '走向田间'
        : work
          ? '松土除草'
          : '巡视作物'
  p.hidden = home && Math.abs(dz) <= 0.2
  p.at = p.hidden ? p.home : field && Math.abs(p.z) >= 20.8 ? p.work : undefined
  p.goal = field ? p.work : p.home
  p.dest = field ? plot.seed + '田' : '禾风岛 · ' + (i + 1) + ' 号农舍'
}
// The angle of the blade follows the same clock as the villagers.
export function hoe(t: number, id: number) {
  const a = 0.6 + 0.29 * sin(t * 4.3 + id)
  return { x: 0.18 + 0.6 * sin(a), y: 0.55 - 0.6 * cos(a) }
}
export const cropPhase = (t: number, i: number) => mod(t / 192 + i * 0.29, 1)

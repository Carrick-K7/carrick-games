import { nodes, rail } from './map.ts'
import { offset } from './curves.ts'
import { mod, smooth } from './math.ts'
import type { Train } from './simulation.ts'

// Chainage runs from north to south. Sweep the rails around the western edge
// of the harbour, keeping the shipping channel and the airport loop clear.
export const railY = 11.4
// Keep the original station centre and the approaches tangent to the
// 24-unit platforms, with two units of straight track beyond either end.
const egretZ = -156, egretX = 60 - 39.4 * smooth((egretZ + 265) / 161)
const entry = egretZ - 14, exit = egretZ + 14
export const lineX = (z: number) =>
  z < entry
    ? 60 + (egretX - 60) * smooth((z + 265) / (entry + 265))
    : egretX + (20.6 - egretX) * smooth((z - exit) / (-104 - exit))
export const stops = [
  { name: '白石溪站', z: -514, area: '白石溪', gates: [125, 126] },
  { name: '晴川里站', z: -421, area: '晴川里', gates: [104, 105] },
  { name: '北湾河口站', z: -324, area: '风铃海岸', gates: [85, 86] },
  { name: '鹭洲站', z: egretZ, area: '鹭洲新城', gates: [50, 51] },
  { name: '中环站', z: -16, area: '晴屿中环', gates: [20] },
].map((st, i) => ({ ...st, x: lineX(st.z), index: i }))
export const departureGates = stops
  .slice(0, 3)
  .flatMap((s) => s.gates.map((id) => ({ id, station: s.index })))
export function entrance(station: number, id: number) {
  const n = nodes[id],
    s = stops[station],
    side = n.center.x < s.x ? 1 : -1
  return offset(n.center, n.yaw, (n.fillet ? 6.8 : 4.38) * side, -4.29)
}
const laneX = (z: number, dir: number) =>
  lineX(z) + dir * 1.52 * smooth((Math.min(z + 514, -16 - z) - 12) / 30)
export function northPoint(z: number, dir = 1) {
  const dx = laneX(z + 0.01, dir) - laneX(z - 0.01, dir)
  return { x: laneX(z, dir), z, a: Math.atan2(-dir * 0.02, dir * dx) }
}
export const trainPoint = (tr: Train, along = 0) =>
  tr.north ? northPoint(tr.d + along * tr.north, tr.north) : rail(tr.d + along)
export const railFleet = 4,
  layover = 4
const legs = [0, 1, 2, 3, 4, 3, 2, 1].map((from, i, all) => {
  const to = all[(i + 1) % all.length],
    span = stops[to].z - stops[from].z
  return { from, to, span, duration: Math.abs(span) / 13 + 3.1 }
})
export const cycle = legs.reduce((a, b) => a + b.duration + layover, 0)
// Equal headways, symmetric braking and a level crossover before each terminus.
export function runNorth(t: Train, seconds: number) {
  let phase = mod(seconds + ((t.id - 3) * cycle) / railFleet, cycle)
  for (const leg of legs) {
    const { from, to, span, duration } = leg
    if (phase >= layover + duration) {
      phase -= layover + duration
      continue
    }
    t.north = Math.sign(span)
    t.hold = Math.max(0, layover - phase)
    t.station = t.hold > 0 ? from : to
    t.dest = stops[t.station].name
    const ramp = 3.1,
      u = Math.max(0, phase - layover),
      v = Math.min(u, duration - u, ramp)
    t.speed = (13 * v) / ramp
    const d =
      u < ramp
        ? (u * u) / (2 * ramp)
        : u > duration - ramp
          ? duration - ramp - (duration - u) ** 2 / (2 * ramp)
          : u - ramp / 2
    t.d = stops[from].z + t.north * 13 * d
    Object.assign(t, trainPoint(t))
    t.y = railY
    t.action = t.hold ? '到站停靠' : duration - u < 3 ? '正在进站' : t.north > 0 ? '开往中环' : '开往白石溪'
    return
  }
}

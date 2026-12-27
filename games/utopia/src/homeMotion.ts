import { upperFloor } from './childhood.ts'
import { clamp, cos, lerp, pi, sin, smooth } from './math.ts'
import type { unit } from './units.ts'
import type { Visit } from './venues.ts'

// 0 = socks, 2 = both shoes. Reverse the order on returning home.
export const changeSeconds = 1.25
export function shoesOn(v: Visit) {
  if (v.phase === '进门换鞋') return 2 * (1 - clamp(v.time / changeSeconds))
  if (v.phase !== '准备出门') return 0
  // Step into the shoes on the last two strides. A new pause here would
  // change departure times, traffic at crossings and delivery schedules.
  if (v.alreadyDressed || !v.path.length) return 2
  if (v.path.length > 2) return 0
  const [a, b] = v.path
  const remaining = Math.hypot(v.x - a[0], v.z - a[1]) + (b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0)
  return 2 * clamp(1 - remaining / 0.68)
}

// One continuous run, with two landings and eleven wooden treads.
export const stair = { x: 0.399, start: 1.201, depth: 0.168, end: 12, landing: 3.60 }
export const stairBack = (tread: number) => stair.start + tread * stair.depth
export function stairY(tread: number) {
  if (tread < 1) return lerp(0.235, 0.3315, tread)
  if (tread > 11) return lerp(1.9015, 0.235 + upperFloor, tread - 11)
  return 0.3315 + (tread - 1) * 0.157
}

export type HomeMotion = {
  time: number
  bend: number
  turn: number
  lie: number
  shared?: boolean
  brace?: number
  stair?: number
  tread?: number
}

// The optional fourth coordinate of a residential waypoint marks a flight.
// Keep the floor until reaching its landing, even when the trip is interrupted.
export function stairsUp(u: ReturnType<typeof unit>, standX: number) {
  const x = u.x - u.mirror * (u.w / 2 - stair.x)
  return [
    [u.x, u.front - stair.start],
    [x, u.front - stair.start, pi / 2],
    [x, u.front - stairBack(stair.end), pi / 2, 1],
    [x, u.front - stair.landing],
    [standX, u.front - stair.landing],
  ]
}

export function toAisle(v: Visit, u: ReturnType<typeof unit>) {
  const x = u.x - u.mirror * (u.w / 2 - stair.x)
  const foot = u.front - stair.start
  if (!v.floor && !v.motion?.stair) return [[u.x, v.z]]
  const top = u.front - stair.landing
  const landing = v.floor ? [[v.x, top], [x, top], [x, u.front - stairBack(stair.end), -pi / 2]] : []
  return [...landing, [x, foot, -pi / 2, -1], [u.x, foot]]
}

export const walkingSpeed = (point: number[]) => point[3] ? 0.63 : 0.97
export function steerHome(v: Visit, angle: number, dt: number) {
  const change = angle - v.a
  const delta = Math.atan2(sin(change), cos(change))
  v.a += clamp(delta, -dt * 5.8, dt * 5.8)
  return Math.abs(delta) <= dt * 5.8 + 1e-7
}

export function walkHome(v: Visit, point: number[], distance: number, heading: number, dt: number) {
  const direction = point[3]
  if (direction) {
    const flight = (point[1] - v.z) / stair.depth
    const tread = clamp(direction === 1 ? stair.end + flight : flight, 0, stair.end)
    v.a = point[2]
    v.floor = direction === 1 && distance === 0 ? 1 : 0
    v.motion = distance === 0 ? undefined : { stair: direction, tread, bend: 0, turn: 0, time: 0, lie: 0 }
    return true
  }
  let angle = heading
  if (point.length > 2) {
    if (v.furniture && v.seat === 0) {
      const side = Math.sign(v.furniture.x - point[0])
      angle = point[2] - side * pi / 2 * (2 * smooth((0.27 - distance / 0.97) / 0.84) - 1)
    } else {
      const turn = point[2] - heading
      angle += Math.atan2(sin(turn), cos(turn)) * smooth(1 - distance / 0.37)
    }
  }
  return steerHome(v, angle, dt) || point.length === 2
}

// The cover is drawn up only once the sleeper is flat. Keep the total
// time unchanged so departures and reservations retain their timing.
export const lieDown = 1.72, sleepDuration = 2.10
export function poseDuration(v: Visit) {
  return v.phase === '就寝休息' ? sleepDuration : v.seat === 0 ? 1.92 : 1.2
}

// The armature uses the same progress as the root and camera. Remain facing
// the aisle when getting up, so the first step away requires no snap turn.
export function homePose(v: Visit, time: number, rising: boolean, dt: number, shared = false) {
  const target = v.furniture!
  if (time >= poseDuration(v)) {
    v.x = target.x
    v.z = target.z
    v.a = target.a
    v.motion = undefined
    return
  }
  const bed = v.phase === '就寝休息'
  const side = Math.sign(target.x - target.standX)
  const bend = bed ? smooth((time - 0.3) / 0.75) : smooth((time - 0.44) / 0.76)
  const lie = bed ? smooth((time - 0.91) / (lieDown - 0.91)) : 0
  const turn = v.seat === 0 ? smooth((time - 1.14) / 0.78) : 0
  let brace = 0
  if (v.seat === 0) {
    // Take the stool from the side. Once the hips are supported, swivel
    // the feet into the space under the table, clear of the centre post.
    const facing = (rising ? 1 : 2 * smooth((time + 0.27) / 0.84) - 1) - turn
    const forward = target.z - target.standZ
    // Shorter legs hang closer to the stool, so take a wider arc around its corner.
    const clearance = forward > 0.12 ? 0.064 * sin(pi * turn) : 0
    const radius = lerp(0.59, 0.369, smooth(time / 0.63)) - 0.25 * bend + clearance
    v.x = target.x - side * radius * cos(turn * pi / 2)
    v.z = target.standZ + sin(turn * pi / 2) * (lerp(radius - clearance, forward, turn) + clearance)
    steerHome(v, target.a - side * pi / 2 * facing, dt)
  } else if (bed) {
    // For the wall-side pillow, cross at the foot of the bed before
    // reclining. Keep the aisle sleeper over their own half as they turn.
    if (v.slot % 2 === 0) {
      const step = smooth(time / 0.55)
      v.x = lerp(target.standX + side * 0.145 * step, target.x, smooth((time - 0.55) / 1.08))
      v.z = lerp(target.standZ + 0.24 * step, target.z, smooth((time - 0.855) / (lieDown - 0.855)))
      if (shared) brace = smooth((time - 0.62) / 0.25) * (1 - smooth((time - 1.4) / 0.23))
    } else {
      v.x = lerp(target.standX, target.x, smooth((time - 0.64) / 1.08))
      v.z = target.z
    }
    v.a = target.a
  } else {
    const approach = smooth(time / 0.55)
    v.x = lerp(target.standX, target.x, 0.42 * approach + 0.58 * bend)
    v.z = target.z
    v.a = target.a
  }
  v.motion = { bend, turn, lie, time, shared, brace }
}

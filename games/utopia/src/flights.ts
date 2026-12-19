import { airportShift, runways } from './places.ts'
import { pi, cos, sin, smooth, lerp, mod } from './math.ts'

export const gates = [-76, -52, -28, -4, 20, 44]
export const scheduled = [2, 4]
export const cycle = 200
export type Flight = {
  id: number
  phase: number
  x: number
  z: number
  y: number
  yaw: number
  pitch: number
  roll: number
  gear: number
  action: string
  city: string
  runway: number
  visible: boolean
}
// Each pair has one takeoff and one landing strip. The dispatch slot is
// reused for an incoming service only after both flights clear the horizon.
export function flightAt(t: number, id: number): Flight {
  const phase = mod(t + 59 + (id * cycle) / 2, cycle)
  const runway = 2 * id + Number(phase >= 97),
    strip = runways[runway]
  const gate = gates[scheduled[id]]
  let x = 223,
    z = gate,
    y = 0.126,
    yaw = pi,
    pitch = 0,
    roll = 0,
    gear = 1,
    action = '廊桥停靠'
  const part = (start: number, duration: number) => (phase - start) / duration
  function runwayTurn(north: boolean, u: number) {
    const s = u * (12 * pi + strip - 274),
      base = north ? -79 : 67,
      dir = north ? -1 : 1
    let X: number, Z: number, A: number
    if (s <= 6 * pi) {
      const a = s / 12
      X = 262 - 12 * cos(a)
      Z = 12 * sin(a)
      A = a - pi / 2
    } else if (s <= 6 * pi + strip - 274) {
      X = 262 + s - 6 * pi
      Z = 12
      A = 0
    } else {
      const a = (s - 6 * pi - strip + 274) / 12
      X = strip - 12 + 12 * sin(a)
      Z = 12 * cos(a)
      A = a
    }
    x = north ? 250 + strip - X : X
    z = base + dir * Z
    yaw = north ? A + pi : A
  }
  if (phase < 12 || phase >= 187) {
    // Parked with nose toward the concourse.
  } else if (phase < 20) {
    const u = part(12, 8)
    x = 223 + 19 * u * u * (1.68 - 0.68 * u)
    action = '推出机位'
  } else if (phase < 24) {
    const a = (pi / 2) * (2 * part(20, 4) - part(20, 4) ** 2)
    x = 242 + 8 * sin(a)
    z = gate - 8 + 8 * cos(a)
    yaw = pi + a
    action = '推出转向'
  } else if (phase < 35) {
    const u = part(24, 11)
    x = 250
    z = lerp(gate - 8, 67, u * u * (3 - u * 2) + 0.78 * u * u * (u - 1))
    yaw = -pi / 2
    action = '滑向跑道'
  } else if (phase < 52) {
    const u = part(35, 17)
    runwayTurn(false, u + u * u * (1 - u) * 0.78)
    action = '进入跑道'
  } else if (phase < 64) {
    const u = part(52, 12)
    x = strip
    z = 67 - 12 * u - 120 * u * u
    yaw = pi / 2
    const lift = Math.max(0, -z - 43)
    pitch = 0.263 * smooth((-z - 28) / 29)
    y += 0.086 * lift + 0.0035 * lift ** 2
    action = lift > 0 ? '抬轮离地' : '起飞滑跑'
  } else if (phase < 70) {
    const u = part(64, 6)
    x = strip
    z = -65 - 132 * u
    yaw = pi / 2
    y += 3.586 + 35.414 * u
    pitch = 0.263
    gear = 1 - smooth((u - 0.12) * 2.4)
    action = '爬升'
  } else if (phase < 97) {
    const u = part(70, 27)
    x = strip + 57 * u * u
    z = -197 - 594 * u
    y += 39 + 94 * u - 36 * u * u
    yaw = pi / 2 - Math.atan2(114 * u, 594)
    roll = 0.114 * sin(u * pi)
    pitch = 0.263 * (1 - u)
    action = '飞往外埠'
    gear = 0
  } else if (phase < 125) {
    const u = 1 - part(97, 28)
    x = strip
    z = 236 + 579 * u
    y += 27.9 + 87 * u
    yaw = pi / 2
    gear = smooth(1 - u * 5)
    pitch = -0.079 * smooth(u * 7)
    action = '外埠来航'
  } else if (phase < 134) {
    const u = part(125, 9)
    x = strip
    z = 236 - 186 * u
    yaw = pi / 2
    y += 27.9 * (1 - u) * (1 - 0.64 * smooth((u - 0.86) / 0.19))
    pitch = 0.02 + 0.098 * smooth((u - 0.78) / 0.22)
    action = u < 0.82 ? '进近' : '拉平接地'
  } else if (phase < 144) {
    const u = part(134, 10)
    x = strip
    z = 50 - 129 * u * (1.6 - 0.6 * u)
    yaw = pi / 2
    pitch = 0.118 * (1 - smooth(u / 0.177))
    action = '着陆减速'
  } else if (phase < 161) {
    runwayTurn(true, part(144, 17))
    action = '脱离跑道'
  } else if (phase < 174) {
    x = 250
    z = lerp(-79, gate - 10, part(161, 13))
    yaw = -pi / 2
    action = '滑向机坪'
  } else if (phase < 179) {
    const a = (pi / 2) * part(174, 5)
    x = 240 + 10 * cos(a)
    z = gate - 10 + 10 * sin(a)
    yaw = -pi / 2 - a
    action = '转入机位'
  } else {
    const u = part(179, 8)
    x = 223 + 17 * (1 - u) ** 1.55
    action = '靠近廊桥'
  }
  y += 1.24 * sin(pitch) // rotate about the main gear rather than below the pavement
  return {
    id,
    phase,
    x: x + airportShift,
    z,
    y,
    yaw,
    pitch,
    roll,
    gear,
    action,
    runway,
    visible: Math.abs(z) < 665,
    city: ['岚川', '白鹭港'][id],
  }
}
// The observation camera alternates between arrival, departure and gate scenes.
// Interpolate the framing during transfers instead of snapping to another plane.
export function watch(t: number) {
  const a = flightAt(t, 0),
    b = flightAt(t, 1)
  const dep = a.phase < 100 ? a : b,
    arr = dep === a ? b : a,
    p = dep.phase
  function pose(f: Flight, side: number) {
    const airborne = smooth((f.y - 0.3) / 22)
    return {
      x: f.x,
      z: f.z,
      y: f.y + 1.48,
      d: side === 0 ? 34 : 40 + 13 * airborne,
      pitch: side === 0 ? 0.377 : 0.244 + 0.061 * sin(t * 0.135),
      yaw: side === 0 ? 0.949 : 1.347 + 0.347 * sin(t * 0.15),
    }
  }
  const frames: [number, number, Flight, Flight, number, number][] = [
    [23, 29, dep, arr, 0, 1],
    [41, 46, arr, dep, 1, 1],
    [67, 72, dep, arr, 1, 0],
  ]
  for (const [begin, end, one, two, u, v] of frames) {
    if (p >= end) continue
    const left = pose(one, u),
      right = pose(two, v),
      mix = smooth((p - begin) / (end - begin))
    for (const key of ['x', 'y', 'z', 'pitch', 'yaw', 'd'] as const)
      left[key] = lerp(left[key], right[key], mix)
    if (mix > 0) left.d += sin(mix * pi) * 58
    return left
  }
  return pose(arr, 0)
}

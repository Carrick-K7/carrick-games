import { clamp, cos, sin, pi, TAU, mod, dist, type Point } from './math.ts'
import { gondola, trailAt, trailLength, ferry } from './places.ts'
export const arena = { x: 115, z: 102, halfX: 14, halfZ: 9.5 }
export const carousel = { x: 79, z: 103 }
const stars = [
  [-8, 3],
  [-2, -5],
  [8, 4],
  [11, -6],
  [-4, 6],
  [-10, -4],
  [5, -2],
  [1, 7],
]
export function pony(t: number, i: number) {
  const a = t * 0.47 + (i * TAU) / 10
  return {
    x: carousel.x + cos(a) * 5.7,
    z: carousel.z - sin(a) * 5.7,
    a: a + pi / 2,
    y: 1.69 + 0.26 * sin(2.7 * t + pi * i),
  }
}
import { Breakers, spots, type Experience } from './leisure.ts'
export type Activity = Experience | 'robot' | 'climb' | 'lift' | 'ferry' | 'horses' | 'bumper'
function vehicle(x: number, z: number, c: number) {
  return { x: x + arena.x, z: z + arena.z, vx: 0, vz: 0, a: pi / 2, paint: c }
}
export class Rides {
  breakers = new Breakers()
  robot = 0
  mode: Activity | '' = ''
  distance = 0
  climbDirection = 0
  cabin = 0
  auto = false
  elapsed = 0
  score = 0
  target: Point | null = null
  cars = [
    vehicle(-10, 6, 0xe83c34),
    vehicle(-7, -4, 0x1c99b5),
    vehicle(9, 5, 0xffba2c),
    vehicle(4, -6, 0x9358ce),
  ]
  get star() {
    const [x, z] = stars[this.score % stars.length]
    return { x: x + arena.x, z: z + arena.z }
  }
  enter(mode: Activity, t: number) {
    this.mode = mode
    this.breakers.reset(mode, t)
    this.target = null
    this.auto = false
    if (mode === 'climb') {
      this.distance = 0
      this.climbDirection = 0
    }
    if (mode === 'lift') {
      this.cabin = 0
      for (let i = 0; i < 8; i++) {
        const c = gondola(t, i)
        if (c.side < 0 && c.u <= 0.25) this.cabin = i
      }
    }
    if (mode === 'bumper') {
      this.elapsed = 0
      this.score = 0
      this.cars = [
        vehicle(-10, 6, 0xe83c34),
        vehicle(-7, -4, 0x1c99b5),
        vehicle(9, 5, 0xffba2c),
        vehicle(4, -6, 0x9358ce),
      ]
    }
  }
  get hike() {
    const u = this.distance / trailLength
    const p = trailAt(u),
      q = trailAt(u + 0.008),
      r = trailAt(u - 0.008)
    return {
      ...p,
      a: u >= 1 ? -0.526 : Math.atan2(r.z - q.z, q.x - r.x) + (this.climbDirection < 0 ? pi : 0),
    }
  }
  title(t: number) {
    if (this.mode in spots) return this.breakers.title(this.mode as Experience, t)
    if (this.mode === 'climb')
      return this.distance >= trailLength
        ? '栖霞山顶 · 已登顶，按 S 下山'
        : '栖霞山 · ' + Math.floor((this.distance / trailLength) * 100) + '%　W 前进 / S 后退 · Shift 加速'
    if (this.mode === 'lift')
      return '栖霞索道 · ' + (gondola(t, this.cabin).side < 0 ? '上山' : '下山') + ' · 右键环顾'
    if (this.mode === 'horses') return '海风木马 · 右键环顾'
    if (this.mode === 'ferry') return '禾风渡轮 · 开往' + (ferry(t).out ? '禾风岛' : '城西码头')
    if (this.score === stars.length) return '星星收齐啦！用时 ' + this.elapsed.toFixed(1) + ' 秒'
    return '红车 · WASD 或点击场地　★ ' + this.score + ' / ' + stars.length
  }
  control(dt: number, keys: Set<string>) {
    if (this.mode === 'climb') {
      const direction =
        Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'))
      if (direction) this.auto = false
      const delta =
        (this.auto ? 1 : direction) * dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5.6 : 2.12)
      const next = clamp(this.distance + delta, 0, trailLength)
      this.climbDirection = Math.sign(next - this.distance)
      this.distance = next
      if (next === trailLength) this.auto = false
    }
    if (this.mode !== 'bumper' || this.score === stars.length) return
    // Substeps keep the restitution impulse stable on slower GPUs.
    while (dt > 0.00001) {
      const step = Math.min(1 / 90, dt)
      this.integrate(step, keys)
      dt -= step
      if (this.score === stars.length) break
    }
  }
  integrate(dt: number, keys: Set<string>) {
    this.elapsed += dt
    const t = this.elapsed
    for (const [i, c] of this.cars.entries()) {
      let x = 0,
        z = 0
      if (i === 0) {
        x =
          Number(keys.has('KeyD') || keys.has('ArrowRight')) -
          Number(keys.has('KeyA') || keys.has('ArrowLeft'))
        z =
          Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'))
        if (x || z) this.target = null
        if (this.target) {
          x = this.target.x - c.x
          z = this.target.z - c.z
          if (Math.hypot(x, z) < 0.78) this.target = null
        }
      } else {
        x = arena.x + 11 * cos(t * (0.38 + i * 0.078) + i * 1.9) - c.x
        z = arena.z + 7 * sin(t * (0.65 + i * 0.09) + i * 3.4) - c.z
      }
      const d = Math.hypot(x, z),
        speed = i ? 5.9 : 10.5,
        drag = i ? 1.47 : 2.94
      const gain = 1 - Math.exp(-dt * drag)
      c.vx += ((x / Math.max(1, d)) * speed - c.vx) * gain
      c.vz += ((z / Math.max(1, d)) * speed - c.vz) * gain
      c.x += c.vx * dt
      c.z += c.vz * dt
      if (Math.hypot(c.vx, c.vz) > 0.33)
        c.a += clamp(mod(Math.atan2(-c.vz, c.vx) - c.a + pi, TAU) - pi, -dt * 8, dt * 8)
    }
    for (const [i, a] of this.cars.entries())
      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j],
          d = dist(a, b)
        if (d >= 2.42) continue
        const x = d ? (b.x - a.x) / d : 1,
          z = d ? (b.z - a.z) / d : 0
        const off = (2.42 - d) / 2
        a.x -= x * off
        a.z -= z * off
        b.x += x * off
        b.z += z * off
        const force = Math.max(0, ((a.vx - b.vx) * x + (a.vz - b.vz) * z) * 0.94)
        a.vx -= x * force
        a.vz -= z * force
        b.vx += x * force
        b.vz += z * force
      }
    for (const c of this.cars) {
      for (const [axis, v, limit] of [
        ['x', 'vx', arena.halfX],
        ['z', 'vz', arena.halfZ],
      ] as const) {
        const offset = c[axis] - arena[axis],
          s = Math.sign(offset)
        if (Math.abs(offset) <= limit - 1.23) continue
        c[axis] = arena[axis] + s * (limit - 1.23)
        c[v] = -s * Math.abs(c[v]) * 0.85
      }
    }
    if (dist(this.cars[0], this.star) < 1.77) {
      this.score++
      this.target = null
    }
  }
  idle(t: number) {
    if (this.mode === 'bumper') return
    this.cars.forEach((c, i) => {
      const a = t * 0.31 + (i * pi) / 2
      c.x = arena.x + 10 * cos(a)
      c.z = arena.z - 5.94 * sin(a)
      c.a = Math.atan2(5.94 * cos(a), -10 * sin(a))
    })
  }
}

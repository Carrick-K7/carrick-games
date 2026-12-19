import { sin, cos, pi, clamp, dist, lerp, mod } from './math.ts'
import { speciesAt, waterPlayer, reefLife } from './oceanArt.ts'
import { parkSeat } from './parkArt.ts'
import { PlaneGeometry } from 'three'
import { custom, type Kit } from './kit.ts'
import type { Activity } from './rides.ts'
export const spots = {
  coaster: ['追浪飞车', 190, 120, 41, 24],
  wheel: ['海湾之眼', 98, 157, 20, 15],
  ship: ['远航海盗船', 151, 168, 18, 13],
  swing: ['云端飞椅', 197, 175, 14, 14],
  dive: ['珊瑚礁浮潜', 89, 206, 24, 11],
  surf: ['白浪冲浪', 149, 206, 22, 11],
  ski: ['摩托艇环赛', 218, 203, 17, 9],
} as const
export type Experience = keyof typeof spots
export const marine = (key: string) => key === 'dive' || key === 'surf' || key === 'ski'
export function hit(x: number, z: number): Activity | undefined {
  for (const key of Object.keys(spots) as Experience[]) {
    const [, u, v, w, h] = spots[key]
    if (Math.abs(u - x) < w && Math.abs(v - z) < h) return key
  }
  if (z > 224 && z < 277 && x > 57 && x < 280) return x < 130 ? 'dive' : x < 201 ? 'surf' : 'ski'
}
const buoys = [
  [241, 222],
  [268, 231],
  [261, 253],
  [244, 265],
  [229, 247],
  [214, 259],
  [210, 236],
  [225, 225],
].map(([x, z]) => ({ x, z }))
const targets = ['小丑鱼', '蓝倒吊', '黄高鳍刺尾鱼', '绿海龟', '斑点鹰鳐']
const delta = (a: number, b: number) => mod(a - b + pi, pi * 2) - pi
const sea = -0.87
const crest = custom(new PlaneGeometry(1, 1, 160, 46).rotateX(-pi / 2))
export class Breakers {
  x = 0
  z = 0
  a = 0
  speed = 0
  tilt = 0
  score = 0
  guided = true
  time = 0
  combo = 0
  best = 0
  balance = 0
  hold = new Set<string>()
  reset(kind: string, t: number) {
    this.hold.clear()
    this.score = this.time = this.combo = this.best = this.speed = this.tilt = this.balance = 0
    this.guided = true
    this.x = kind === 'ski' ? 225 : kind === 'surf' ? 163 : 77
    this.z = kind === 'ski' ? 225 : kind === 'surf' ? 249 : 233
    const p = kind === 'ski' ? buoys[0] : speciesAt(0, t)
    this.a = kind === 'surf' ? 0 : Math.atan2(this.z - p.z, p.x - this.x)
  }
  get crest() {
    return 247 + 5.7 * sin(this.time * 0.68) + 2.7 * sin(this.time * 1.35)
  }
  get star() {
    return buoys[this.score % buoys.length]
  }

  control(mode: Experience, dt: number, keys: Set<string>, t: number) {
    if (!marine(mode) || dt <= 0) return
    const down = (k: string, c: string) =>
      Number(keys.has('Key' + k) || keys.has('Arrow' + c) || this.hold.has(k))
    const u = down('W', 'Up') - down('S', 'Down'),
      d = down('A', 'Left') - down('D', 'Right')
    const dive = mode === 'dive',
      surf = mode === 'surf'
    if (this.score === (dive ? 5 : 8) && !surf) return
    this.time += dt
    if (surf) {
      // Weave back and forth across a moving break. Bank A/D and paddle to keep the combo.
      const goal = clamp((this.crest - this.z) * 0.35, -1, 1)
      if (d || u) this.guided = false
      const steer = this.guided ? goal : -d
      this.tilt = lerp(this.tilt, steer, 1 - Math.exp(-dt * 5))
      this.speed = lerp(this.speed, 6.2 + u * 3.6, 1 - Math.exp(-dt * 2.6))
      this.balance += (this.speed * dt) / 22
      this.z = clamp(this.z + this.tilt * dt * 9.4, 231, 265)
      this.x = 164 + 22 * sin(this.balance)
      this.a = Math.atan2(-this.tilt * 9.4, this.speed * cos(this.balance))
      if (Math.abs(this.z - this.crest) < 3.1) {
        this.combo += dt
        this.score += dt * this.speed * (this.guided ? 0.37 : 1)
        this.best = Math.max(this.best, this.combo)
      } else this.combo = 0
      return
    }
    const g = dive ? speciesAt(this.score, t) : this.star
    if (d || u) this.guided = false
    const target = Math.atan2(this.z - g.z, g.x - this.x)
    const steer = this.guided ? clamp(delta(target, this.a) * 2, -1, 1) : d
    this.a += dt * steer * (dive ? 1.85 : 2.4)
    this.tilt = lerp(this.tilt, steer, 1 - Math.exp(-dt * 6))
    const throttle = this.guided
      ? clamp(1 - Math.abs(delta(target, this.a)) * 0.76, 0.15, 0.73)
      : u === 0
        ? dive
          ? 0
          : 0.27
        : u
    this.speed = lerp(this.speed, throttle * (dive ? 4.35 : 15), 1 - Math.exp(-dt * (dive ? 5 : 2)))
    this.x = clamp(this.x + this.speed * dt * cos(this.a), dive ? 66 : 203, dive ? 125 : 278)
    this.z = clamp(this.z - this.speed * dt * sin(this.a), dive ? 228 : 221, dive ? 266 : 272)
    if (dist(this, g) < (dive ? 3.6 : 3.87)) {
      this.score++
      if (this.score === (dive ? 5 : 8)) this.speed = 0
    }
  }
  title(kind: Experience, t: number) {
    const bearing = (g: { x: number; z: number }) => {
      const b = delta(Math.atan2(this.z - g.z, g.x - this.x), this.a)
      return Math.abs(b) < 0.21 ? '↑' : Math.abs(b) > 2.15 ? '↩' : b > 0 ? '←' : '→'
    }
    const guide = this.guided ? '领航中' : '手动'
    if (kind === 'dive')
      return this.score === 5
        ? '珊瑚礁图鉴 · 五种海洋生物已记录'
        : guide +
            ' · 浮潜 ' +
            this.score +
            '/5　' +
            targets[this.score] +
            bearing(speciesAt(this.score, t)) +
            ' ' +
            Math.round(dist(this, speciesAt(this.score, t)) * 2) +
            ' m · WASD 靠近'
    if (kind === 'ski')
      return this.score === 8
        ? '环赛完成 · ' + this.time.toFixed(1) + ' 秒'
        : guide +
            ' · 浮标 ' +
            this.score +
            '/8 ' +
            bearing(this.star) +
            '　' +
            this.time.toFixed(1) +
            ' 秒 · WASD 操艇'
    if (kind === 'surf')
      return (
        guide +
        ' · ' +
        (Math.abs(this.crest - this.z) < 3.1
          ? '乘浪 ' + this.combo.toFixed(1) + ' s'
          : this.crest > this.z
            ? 'D 靠右'
            : 'A 靠左') +
        ' · ' +
        Math.floor(this.score) +
        ' 分　A / D 压板'
      )
    return spots[kind][0] + ' · 拖动环顾，滚轮调整距离'
  }
  camera(mode: Experience, t: number) {
    if (mode === 'dive')
      return {
        x: this.x + cos(this.a) * 1.8,
        z: this.z - sin(this.a) * 1.8,
        y: -3.57,
        d: 3.4,
        pitch: 0.39,
        yaw: this.a - pi * 0.5,
      }
    if (mode === 'surf') return { x: this.x, z: this.z, y: 0.18, d: 9.2, pitch: 0.44, yaw: 0 }
    if (mode === 'ski')
      return {
        x: this.x + cos(this.a),
        z: this.z - sin(this.a),
        y: 0.18,
        d: 9.6,
        pitch: 0.33,
        yaw: this.a - pi * 0.5,
      }
    const p = parkSeat(mode as 'coaster' | 'wheel' | 'ship' | 'swing', t)
    const yaw =
      mode === 'coaster' ? p.a - pi * 0.5 : mode === 'ship' ? 0.56 : mode === 'wheel' ? 0.73 : p.a - 0.75
    return {
      x: p.x,
      z: p.z,
      y: p.y + 0.21,
      d: mode === 'ship' ? 25 : mode === 'wheel' ? 12 : mode === 'swing' ? 10 : 5.7,
      pitch: mode === 'coaster' ? 0.24 : 0.29,
      yaw,
    }
  }
  draw(k: Kit, mode: string, t: number) {
    if (mode === 'dive') {
      reefLife(k, t)
      return
    }
    if (mode === 'ski') {
      for (const [j, g] of buoys.entries()) {
        k.at(g.x, sea, g.z)
        const active = j === this.score,
          c = active ? 0xffbc42 : j < this.score ? 0x63e5c3 : 0xf66c48
        k.add('disc', 0, 0.12, 0, 1.36, 0.41, 1.36, c)
        k.cyl(0, 0.74, 0, 0.095, 1.42, 0xf5f5e5)
        k.box(0.36, 1.4, 0, 0.72, 0.43, 0.044, c, active ? 10 : 0)
        if (active) {
          k.add('ring', 0, 0.21, 0, 7.74, 7.74, 7.74, c, 10, 0, pi * 0.5)
          for (let i = 0; i < 3; i++)
            k.add('cone', 0, 2.5 + i * 0.35 + 0.18 * sin(t * 3), 0, 0.82, 0.39, 0.82, c, 10, 0, pi)
        }
      }
    }
    if (mode === 'surf') {
      k.at().add(crest, 164, sea - 0.14, this.crest, 69, 1.04, 10, 0x34afb3, 27)
    }
    if (mode === 'ski' || mode === 'surf')
      waterPlayer(
        k,
        mode,
        this.x,
        sea +
          0.08 +
          0.04 * sin(t * 3) +
          (mode === 'surf' ? 0.91 * Math.exp(-0.31 * (this.crest - this.z) ** 2) : 0),
        this.z,
        this.a,
        t,
        this.speed,
        this.tilt,
      )
    k.at()
  }
}

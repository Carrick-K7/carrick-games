import type { Lot } from './city.ts'
import type { Person, Simulation } from './simulation.ts'
import type { PetAction } from './companion.ts'
import { dwelling, unitCount } from './units.ts'
import { clamp, pi, TAU } from './math.ts'

// Metres right of the centre line and back from the front window. Mirroring
// and rotation are applied once by the renderer in either indoor view.
export const bed = { x: -0.27, back: 2.76 }
export const bowl = { x: -0.35, back: 1.69 }
export const play = { x: 0.16, back: 1.42 }
export const fetch = { x: 0.16, back: 3.19 }
export const barkDuration = 0.56
const names = [
  '可乐',
  '小满',
  '饼干',
  '芝麻',
  '核桃',
  '卷卷',
  '豆包',
  '奶茶',
  '椰子',
  '年糕',
  '小麦',
  '团子',
  '果冻',
  '麻薯',
  '毛豆',
  '布丁',
  '花卷',
  '柚子',
  '焦糖',
  '松露',
  '栗子',
  '南瓜',
  '桃酥',
  '麦芽',
]
const phases = [
  'rest',
  'wander',
  'stroll',
  'bed',
  'sleep',
  'come',
  'bark',
  'pat',
  'pet',
  'jump',
  'ball',
  'pickup',
  'carry',
  'food',
  'eat',
] as const
type Phase = (typeof phases)[number]
export type Command = 'come' | 'pat' | 'ball' | 'food'
const activities: Record<Phase, string> = {
  rest: '坐着看家',
  wander: '在客厅散步',
  stroll: '在地毯上散步',
  bed: '回窝',
  sleep: '窝里熟睡',
  come: '跑来打招呼',
  bark: '汪汪！',
  pat: '靠近你',
  pet: '享受抚摸',
  jump: '开心跳跃',
  ball: '追球',
  pickup: '叼球',
  carry: '把球送回来',
  food: '去吃饭',
  eat: '吃得正香',
}
const number = (v: unknown, min: number, max: number, otherwise = 0) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : otherwise
const sleeping = (minute: number) => minute >= 1340 || minute < 365

export class Dog {
  phase: Phase = 'rest'
  age = 0
  gait = 0
  x = play.x
  back = play.back
  a = -pi / 2
  games = 0
  meals = 0
  name: string
  constructor(public owner: Person) {
    this.name = names[Math.floor(owner.id / 13) % names.length]
    this.age = (owner.id * 17) % 12
  }
  get label() {
    return activities[this.phase]
  }
  get busy() {
    return !['rest', 'bed', 'sleep', 'wander', 'stroll'].includes(this.phase)
  }
  get action(): PetAction {
    switch (this.phase) {
      case 'rest':
        return this.age > 1 ? 'sit' : 'idle'
      case 'wander':
      case 'stroll':
      case 'bed':
      case 'pat':
      case 'food':
        return 'walk'
      case 'come':
      case 'ball':
        return 'run'
      case 'pickup':
        return 'eat'
      default:
        return this.phase
    }
  }
  get animation() {
    if (this.phase === 'bark') return clamp(this.age / barkDuration)
    if (this.phase === 'jump') return clamp(this.age / 0.76)
    return this.gait
  }
  change(phase: Phase) {
    this.phase = phase
    this.age = 0
  }
  start(w: Simulation, cmd: Command) {
    if (!w.speed) return '继续模拟后再和' + this.name + '玩吧'
    if (this.busy) return this.name + '正在' + this.label
    if (cmd === 'food' && !w.supply.snack()) return '鲜食不足，请稍后再试'
    this.change(cmd)
    return ''
  }
  seek(minute: number) {
    if (this.busy) return
    if (sleeping(minute)) {
      Object.assign(this, bed, { a: -pi / 2 })
      this.change('sleep')
    } else if (this.phase === 'sleep' || this.phase === 'bed') this.change('wander')
  }
  private move(x: number, back: number, dt: number, speed = 0.56) {
    const dx = x - this.x,
      dz = back - this.back,
      d = Math.hypot(dx, dz)
    if (d < 0.00001) return true
    const step = Math.min(d, speed * dt)
    this.a = Math.atan2(dz, dx)
    this.x += (dx * step) / d
    this.back += (dz * step) / d
    this.gait = (this.gait + (TAU * step) / (speed > 0.8 ? 0.43 : 0.28)) % TAU
    return step === d
  }
  tick(dt: number, minute: number) {
    this.age += dt
    if (!this.busy && sleeping(minute) && this.phase !== 'bed' && this.phase !== 'sleep') this.change('bed')
    switch (this.phase) {
      case 'bed':
        if (this.move(bed.x, bed.back, dt)) {
          this.a = -pi / 2
          this.change('sleep')
        }
        break
      case 'sleep':
        if (!sleeping(minute)) this.change('wander')
        break
      case 'rest':
        if (this.age > 17 + (this.owner.id % 13)) this.change('wander')
        break
      case 'wander':
        if (this.move(0.12, 2.31, dt)) this.change('stroll')
        break
      case 'stroll':
        if (this.move(play.x, play.back, dt)) {
          this.a = -pi / 2
          this.change('rest')
        }
        break
      case 'come':
      case 'pat':
        if (this.move(play.x, play.back, dt, this.phase === 'come' ? 1.3 : 0.49)) {
          this.a = -pi / 2
          this.change(this.phase === 'come' ? 'bark' : 'pet')
        }
        break
      case 'bark':
        if (this.age >= barkDuration) this.change('jump')
        break
      case 'pet':
        if (this.age >= 2.15) this.change('rest')
        break
      case 'jump':
        if (this.age >= 0.76) this.change('rest')
        break
      case 'ball':
        if (this.age > 0.24 && this.move(fetch.x, fetch.back - 0.22, dt, 1.39) && this.age >= 1.02) {
          this.a = pi / 2
          this.change('pickup')
        }
        break
      case 'pickup':
        if (this.age > 0.29) this.change('carry')
        break
      case 'carry':
        if (this.move(play.x, play.back, dt, 1.18)) {
          this.games++
          this.change('rest')
        }
        break
      case 'food':
        if (this.move(bowl.x + 0.225, bowl.back, dt)) {
          this.a = pi
          this.change('eat')
        }
        break
      case 'eat':
        if (this.age > 3.8) {
          this.meals++
          this.change('rest')
        }
    }
  }
  snapshot() {
    const { phase, age, gait, x, back, a, games, meals } = this
    return { id: this.owner.id, phase, age, gait, x, back, a, games, meals }
  }
  restore(s: ReturnType<Dog['snapshot']>) {
    if (!phases.includes(s.phase)) return
    this.phase = s.phase
    this.age = number(s.age, 0, 1e7)
    this.gait = number(s.gait, 0, TAU)
    this.x = number(s.x, -0.35, 0.22, play.x)
    this.back = number(s.back, 1.3, 3.21, play.back)
    this.a = number(s.a, -pi, pi, -pi / 2)
    this.games = Math.floor(number(s.games, 0, 1e7))
    this.meals = Math.floor(number(s.meals, 0, 1e7))
  }
}

export class Pets {
  dogs = new Map<number, Dog>()
  private homes = new Map<number, Dog>()
  at(l: Lot, j: number) {
    return dwelling(l) ? this.homes.get(l.id * 4 + (j % unitCount(l))) : undefined
  }
  link(w: Simulation) {
    const prior = this.dogs
    this.dogs = new Map()
    this.homes.clear()
    for (const p of w.people) {
      if (p.farm !== undefined || !p.home || !dwelling(p.home) || p.id % 13 !== 9 || this.at(p.home, p.id))
        continue
      const dog = prior.get(p.id) ?? new Dog(p)
      if (!prior.has(p.id)) dog.seek(w.minutes)
      this.dogs.set(p.id, dog)
      this.homes.set(p.home.id * 4 + (p.id % unitCount(p.home)), dog)
    }
  }
  snapshot() {
    return [...this.dogs.values()].map((p) => p.snapshot())
  }
  restore(raw: unknown) {
    if (!Array.isArray(raw)) return
    for (const row of raw.slice(0, this.dogs.size))
      if (Number.isSafeInteger(row?.id)) this.dogs.get(row.id)?.restore(row)
  }
}

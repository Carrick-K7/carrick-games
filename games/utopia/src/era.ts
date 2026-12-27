import { Industries } from './industries.ts'
import type { Simulation } from './simulation.ts'

export const charters = [
  { name: '东岬港', cost: 180000, x: 566, z: -484, area: 14400 },
  { name: '星湾里', cost: 320000, x: 490, z: -613, area: 16800 },
]
export type Census = {
  quarter: number
  people: number
  born: number
  movedIn: number
  movedOut: number
  passed: number
  jobs: number
  levels: number[]
}
export type EraState = {
  stage: number
  start: number
  focus: number
  levels: number[]
  history: Census[]
}
const valid = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max
const levels = (v: number[]) => Array.isArray(v) && v.length === 3 && v.every((n) => valid(n, 60, 140))
export function parseEra(raw: unknown, quarter: number): EraState | undefined {
  if (raw === undefined) return
  const d = raw as EraState
  if (
    !d ||
    !valid(d.stage, 0, 2) ||
    !valid(d.start, 0, quarter) ||
    !valid(d.focus, -1, 2) ||
    !levels(d.levels) ||
    !Array.isArray(d.history) ||
    d.history.length !== Math.min(80, quarter - d.start + 1)
  )
    throw Error('城市发展记录无效')
  let previous = quarter - d.history.length
  for (const r of d.history) {
    if (
      !r ||
      r.quarter !== previous + 1 ||
      !levels(r.levels) ||
      ![r.people, r.born, r.movedIn, r.movedOut, r.passed, r.jobs].every((n) => valid(n, 0, 10000))
    )
      throw Error('人口普查记录无效')
    previous = r.quarter
  }
  if (d.levels.some((level, i) => level !== d.history.at(-1)!.levels[i])) throw Error('产业景气记录无效')
  return d
}

export class Era {
  start = -1
  stage = 0
  industries = new Industries()
  history: Census[] = []
  get active() {
    return this.start >= 0
  }
  restore(data?: EraState) {
    if (!data) return
    this.start = data.start
    this.stage = data.stage
    this.industries.focus = data.focus
    this.industries.levels = data.levels.slice()
    this.history = structuredClone(data.history)
  }
  snapshot(): EraState | undefined {
    if (!this.active) return
    const { focus, levels } = this.industries
    return {
      start: this.start,
      stage: this.stage,
      focus,
      levels: levels.slice(),
      history: structuredClone(this.history),
    }
  }
  begin(w: Simulation) {
    if (this.active || w.stable) return
    this.start = w.life.quarter
    this.census(w)
  }
  census(w: Simulation, born = 0, movedIn = 0, movedOut = 0, passed = 0) {
    this.history.push({
      quarter: w.life.quarter,
      people: w.people.length,
      born,
      movedIn,
      movedOut,
      passed,
      jobs: w.people.filter((p) => p.work && p.work !== p.home && p.age >= 18 && p.job !== '大学生').length,
      levels: this.industries.levels.slice(),
    })
    if (this.history.length > 80) this.history.shift()
  }
}

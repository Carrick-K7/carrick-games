import type { Kind, Lot } from './city.ts'
import type { Person, Simulation } from './simulation.ts'

const industries: Record<Kind, string> = {
  spire: '商务服务',
  twin: '商务服务',
  tower: '商务服务',
  flats: '住宅服务',
  villa: '住宅服务',
  lake: '住宅服务',
  shop: '商贸零售',
  mall: '商贸零售',
  market: '商贸零售',
  park: '园林绿化',
  garden: '园林绿化',
  wheel: '休闲旅游',
  hotel: '休闲旅游',
  marina: '休闲旅游',
  needle: '文化传媒',
  shell: '文化传媒',
  campus: '教育科研',
  library: '教育科研',
  lab: '教育科研',
  clinic: '医疗健康',
  hospital: '医疗健康',
  police: '治安服务',
  fire: '消防救援',
  school: '教育科研',
  bikes: '交通物流',
  depot: '交通物流',
}

export function sector(l: Lot): string {
  return industries[l.kind]
}

function basePay(job: string) {
  if (/医生|工程师|建筑师|程序员/.test(job)) return 6500
  if (/教师|教授|设计师|研究员/.test(job)) return 6000
  if (/插画师|摄影师|编辑|管理员/.test(job)) return 5500
  if (/店员|前台/.test(job)) return 4500
  return 5000
}

export function wage(w: Simulation, p: Person): number {
  if (p.age < 18 || p.job === '大学生') return 0
  const farm = p.farm !== undefined
  const work = p.work
  if (!farm && (!p.home || !work || p.home === work)) return 0
  const rank = w.life.get(p.id).rank
  // Match the career progression check. Farmers work on their own plots.
  const attended = farm || (work && (p.at === work || p.log.some((e) => e[1] === work.id && e[2] === 1)))
  const base = basePay(p.job) + (rank - 1) * 600 + (attended ? 600 : 0)
  if (!w.era?.active || farm || !work) return base
  return Math.round(base * (1 + (w.era.industries.multiplier(work) - 1) * 0.25))
}

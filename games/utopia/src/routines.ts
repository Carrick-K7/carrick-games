import { stops } from './northLine.ts'
import { type Lot, district } from './city.ts'
import { type Person } from './simulation.ts'
import { hours } from './venues.ts'
import { numberOf, titleOf, isCoffee } from './designs.ts'
import { clock } from './math.ts'

export type Stage = 'home' | 'shift' | 'break' | 'evening' | 'late'
export type Entry = [number, number, number] // clock, place number, event
export type Profile = { home: number; job: number; log: Entry[]; loan?: boolean; bought?: string }
export const address = (l: Lot) => district(l) + ' · ' + titleOf(l) + ' ' + numberOf(l)
export function record(p: Person, minute: number, place: number, event: number) {
  const previous = p.log.at(-1)
  if (previous && previous[1] === place && previous[2] === event) return
  p.log.push([Math.floor(minute), place, event])
  if (p.log.length > 6) p.log.shift()
}
export function diary(p: Person, lots: Lot[]) {
  return p.log
    .slice(-4)
    .reverse()
    .map(([m, id, code]) => {
      const l = lots.find((o) => o.id === id)
      const dest = l
        ? titleOf(l) + numberOf(l)
        : id <= -20 && stops[-id - 20]
          ? stops[-id - 20].name
          : id === -1
            ? '农舍'
            : id === -2
              ? '自家田地'
              : ([
                  '东麓停车场',
                  '珊瑚湾停车场',
                  '珊瑚湾站',
                  '湾区空港站',
                  '空港航站楼',
                  'A3 登机口',
                  '舟岚市',
                ][-id - 3] ?? '原址 #' + id)
      return clock(m) + '　' + ['前往', '抵达', '入住'][code] + dest
    })
}
export const remoteWork = (p: Person) =>
  p.work === p.home ||
  (p.id % 4 === 0 && ['程序员', '建筑师', '摄影师', '编辑', '插画师', '音乐人'].includes(p.job))
export function routine(p: Person, m: number, rain: boolean) {
  const id = p.id
  const cafe = p.work && isCoffee(p.work)
  // Budget for the two levels at each end, plus one missed northbound connection.
  const start = p.gate
      ? 321 + ((id * 71) % 100) - (p.gate.station === 0 ? 13 : 0)
      : p.work?.kind === 'market'
        ? 318 + ((id * 7) % 44)
        : cafe
          ? 308
          : 361 + ((id * 71) % 198),
    finish = p.gate ? 975 + ((id * 37) % 109) : cafe ? 1225 : p.breakShop ? 1105 : 901 + ((id * 43) % 216)
  const lunch = p.breakAt ?? 665 + ((id * 17) % 73)
  // Staggered shifts, local lunch breaks and optional stops on the way home.
  const evening = finish + 93 + ((id * 19) % 58)
  const remote = remoteWork(p)
  const work = remote ? p.home : (p.work ?? p.home)
  const outing = rain ? p.shelter : p.outing
  const out =
    p.gate || cafe || (outing && (m >= hours(outing)[1] || m < hours(outing)[0])) ? undefined : outing
  const schedule: [number, Stage, Lot | undefined, string, string][] = [
    [0, 'home', p.home, '回家', '在家休息'],
    [start, 'shift', work, '上班', remote ? '居家办公' : '工作中'],
    [
      lunch,
      'break',
      cafe ? work : (p.breakShop ?? (id % 3 === 1 ? work : (p.meal ?? work))),
      '去吃午饭',
      '午间休息',
    ],
    [
      lunch + (p.breakShop ? 141 : 76 + ((id * 11) % 50)),
      'shift',
      work,
      '返回工作地',
      remote ? '居家办公' : '工作中',
    ],
    [finish, 'evening', id % 3 !== 1 || !out ? p.home : out, '下班后外出', '休闲'],
    [evening, 'late', p.home, '回家', '在家休息'],
  ]
  if (remote && id % 3 === 0) schedule[3] = [lunch + 84, 'shift', out ?? p.home, '外出采风', '自由活动']
  let idx = 0
  while (idx + 1 < schedule.length && m >= schedule[idx + 1][0]) idx++
  const [time, stage, target, trip, activity] = schedule[idx]
  const place = p.skip && target === p.skip ? p.home : target
  const next = schedule.slice(idx + 1).find((s) => s[2] !== place) ?? schedule.find((s) => s[2] !== place)
  const previous = schedule[idx - 1]?.[2] ?? p.home
  const purpose =
    place === p.home
      ? '回家'
      : place === p.work && stage === 'shift'
        ? trip
        : place?.kind === 'park' || place?.kind === 'garden'
          ? p.id % 2
            ? '去公园散步'
            : '去公园看景'
          : place?.kind === 'library'
            ? '去借书'
            : stage === 'evening'
              ? '去逛街'
              : trip
  const at =
    place === p.home && stage === 'shift'
      ? '居家办公'
      : place === p.home && stage !== 'shift'
        ? '在家休息'
        : place === p.work && stage === 'shift'
          ? p.job === '大学生'
            ? '上课中'
            : p.work?.kind === 'market'
              ? '经营摊位'
              : p.work?.kind === 'lab'
                ? '项目研发'
                : p.work?.kind === 'depot'
                  ? '调度货运'
                  : p.work?.kind === 'marina'
                    ? '帆船教学'
                    : '工作中'
          : place?.kind === 'park' || place?.kind === 'garden'
            ? p.id % 2
              ? '在公园休憩'
              : '在公园赏景'
            : place?.kind === 'library'
              ? '阅读中'
              : stage === 'evening'
                ? place?.kind === 'lake'
                  ? '湖畔散步'
                  : place?.kind === 'marina'
                    ? '看帆船'
                    : place?.kind === 'campus'
                      ? '操场慢跑'
                      : '逛街购物'
                : activity
  return {
    time,
    stage,
    place,
    previous,
    purpose,
    at,
    next: next ? clock(next[0]) + ' · ' + titleOf(next[2]!) + numberOf(next[2]!) : '在家休息',
  }
}

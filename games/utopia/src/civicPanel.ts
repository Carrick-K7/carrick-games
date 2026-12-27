import { available, check, civicKinds, makeLot, type Lot, plans } from './city.ts'
import {
  services,
  department,
  reports,
  rescueKinds,
  responsePhases,
  serviceCoverage,
  vehicleName,
} from './civic.ts'
import { address } from './routines.ts'
import type { Simulation } from './simulation.ts'

export function planServices(w: Simulation) {
  const lots = w.lots.slice()
  let id = Math.max(0, ...lots.map((l) => l.id))
  for (const kind of civicKinds) {
    if (id >= 1e7 || lots.length >= 1800 || lots.some((l) => l.kind === kind)) continue
    const pads = available(kind, lots, 0, w.roads, w.mobility.raised)
    const distance = (p: { x: number; z: number }) => Math.hypot(p.x, p.z + 64)
    pads.sort((a, b) => distance(a) - distance(b))
    for (const { x, z } of pads) {
      const l = makeLot(kind, x, z, id + 1)
      if (!check(l, lots, w.roads, false, w.mobility.raised)) {
        lots.push(l)
        id++
        break
      }
    }
  }
  return lots
}
const link = (key: string, text: string, cls = '') =>
  '<button type="button" class="' +
  cls +
  '" data-nav="' +
  key +
  '">' +
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') +
  '</button>'
export function civicPanel(w: Simulation, readOnly: boolean, message: string) {
  const state = w.services.state
  const schools = w.people.filter((p) => p.age >= 6 && p.age < 18 && p.home)
  const station = (l: Lot) => link('b' + l.id, address(l) + ' ›')
  const byId = (id: number) => w.lots.find((l) => l.id === id)
  const calls = state.calls
    .map((c) => {
      const lot = byId(c.lot),
        base = byId(c.station),
        person = w.profiles[c.resident]
      return (
        '<article><h3>' +
        (c.exercise ? '演练 · ' : '') +
        reports[c.kind] +
        ' #' +
        c.no +
        '<span class="bBadge">' +
        responsePhases[c.stage] +
        ' · ' +
        Math.floor(c.age) +
        ' 秒</span></h3><div class="bPills">' +
        (lot ? station(lot) : '') +
        (base ? station(base) : '等待可用的' + department[c.kind] + '站点与车辆') +
        (person?.home ? link('p' + person.id, person.name) : '') +
        '</div>' +
        (c.car >= 0 ? link('c' + c.car, '跟随' + w.cars[c.car].name + ' →', 'bGo') : '') +
        '</article>'
      )
    })
    .join('')
  const devices = services
    .map((kind, i) => {
      const { stations, covered, population, ratio, gap } = serviceCoverage(w, kind)
      const first = stations.find((l) => l.kind === civicKinds[i]) ?? stations[0]
      return (
        '<article><h3>' +
        department[kind] +
        ' · ' +
        stations.length +
        ' 处<span class="bBadge">覆盖 ' +
        ratio +
        '%</span></h3><p>' +
        covered +
        ' / ' +
        population +
        ' 位本岛居民可达' +
        (kind === 'school'
          ? ' · ' +
            schools.filter((p) => p.school && stations.includes(p.school)).length +
            ' / ' +
            schools.length +
            ' 名学龄儿童分配至校园'
          : ' · ' + w.cars.filter((c) => c.response === kind).length + ' 辆' + vehicleName[kind]) +
        '</p><div class="bPills">' +
        (first ? station(first) : '按 B 建造' + plans[civicKinds[i]][0]) +
        (gap ? link('b' + gap.id, '定位待覆盖住宅 ›') : '') +
        '</div></article>'
      )
    })
    .join('')
  const history = state.history
    .slice(0, 8)
    .map(
      (c) =>
        '<p>#' +
        c.no +
        '　' +
        (c.exercise ? '演练 · ' : '') +
        reports[c.kind] +
        '　' +
        (c.ok ? '已办结' : '未完成') +
        ' · ' +
        c.elapsed +
        ' 秒' +
        (c.expense ? ' · 损失 ¥' + c.expense : '') +
        '</p>',
    )
    .join('')
  return (
    '<article><h3>公共服务中心' +
    link('tab12', '服务经费 ' + w.money.funded('services') + '% ›') +
    '</h3><p>按 B 自选地址或自动补建医院、消防站、警局与学校。覆盖按道路距离计算，经费影响服务范围、出勤名额和响应时长。</p>' +
    (readOnly
      ? '<p>进入城市后可调度</p>'
      : '<div class="bPills">' +
        link('sos-build', '补齐公共设施') +
        link('sos-auto', state.automatic ? '突发事件 · 开' : '突发事件 · 关', state.automatic ? 'on' : '') +
        rescueKinds.map((k) => link('sos-' + k, department[k] + '演练')).join('') +
        '</div>') +
    '<p>' +
    (message ||
      (!w.speed
        ? '城市已暂停，恢复时间后继续出勤。'
        : w.stable
          ? '稳定生活中，照常出勤，超时不扣款。'
          : '演练不产生损失。实际事件超时可能造成经济损失。')) +
    '</p></article>' +
    '<div class="bGrid bDual">' +
    calls +
    devices +
    '</div><article><h3>处置记录<span class="bBadge">实警办结 ' +
    state.total +
    ' · 未完成 ' +
    state.lost +
    ' · 损失 ¥' +
    state.costs +
    '</span></h3>' +
    (history || '<p>发起演练后可跟车观察出勤、处置和返程。</p>') +
    '</article>'
  )
}

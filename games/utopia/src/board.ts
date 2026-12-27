import { EraPanel } from './eraPanel.ts'
import type { Simulation } from './simulation.ts'
import { civicPanel, planServices } from './civicPanel.ts'
import { rescueKinds, vehicleName, type Rescue } from './civic.ts'
import { EconomyPanel } from './economyPanel.ts'
import { socialPage } from './social.ts'
import { LifePanel, schoolName, student } from './lifePanel.ts'
import { breakfastBoard, previewDeparture } from './breakfastBoard.ts'
import { balance, balanceAction } from './balance.ts'
import { inventory, miniMap } from './catalog.ts'
import { garages, spaces } from './parking.ts'
import { operator, vehicleTask } from './distribution.ts'
import { batteryMax, commodities, duty, units, limits } from './supply.ts'
import { robotName } from './works.ts'
import { icon, logo } from './icons.ts'
import { clock } from './math.ts'
import { built, district } from './city.ts'
import { address } from './routines.ts'
import { weatherNames } from './save.ts'
import { fleet } from './fleet.ts'
import { facilities } from './landmarks.ts'
import { spots } from './leisure.ts'
const fmt = (n: number) => Math.round(n).toLocaleString('zh-CN')
const percent = (n: number) => Math.round(n * 100) + '%'
const chips = (s: string) => '<span class="bBadge">' + s + '</span>'
const btn = (cmd: string, label: string, cls = '') =>
  '<button type="button" class="' + cls + '" data-nav="' + cmd + '">' + label + '</button>'
const tabs = [
  '全城总览',
  '人员',
  '建筑',
  '车辆',
  '交通',
  '机器人',
  '能源与物资',
  '目的地',
  '早餐配送',
  '循环供给',
  '生活手记',
  '家庭人生',
  '城市经济',
  '公共服务',
  '城市演化',
]
const symbols = ['chart', 'people', 'build', 'car', 'train', 'layers', 'sun', 'pin', 'time', 'grow', 'heart', 'family', 'chart', 'heart', 'grow']
const header = [
  '',
  '姓名|身份|住所|当前活动|目的地',
  '建筑|片区|类别|状态|住户',
  '车号|车型|驾驶者|当前活动|目的地',
  '线路 / 场站|类型|位置 / 方向|运行状态|载客 / 已停',
  '机器人|工位|任务|所在区域|电量',
]
const metric = (cmd: string, name: string, n: number | string, info: string, i: string) =>
  btn(
    cmd,
    '<span>' + icon(i, 17) + name + '</span><strong>' + n + '</strong><small>' + info + '</small>',
    'bMetric',
  )
type Row = { key: string; fields: string[]; group: string; extra?: string }
const safe = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const pagesize = 32
function table(w: Simulation, tab: number): Row[] {
  if (tab === 1)
    return w.people.map((p) => ({
      key: 'p' + p.id,
      fields: [
        p.name,
        student(p) ? p.job + ' · ' + schoolName(p) : p.job,
        p.farm !== undefined ? '禾风岛 · 农舍 ' + (p.farm + 1) : p.home ? address(p.home) : '—',
        p.action,
        p.dest,
      ],
      group: student(p) ? (p.age < 6 ? '学龄前' : '学生') : p.cab
        ? '打车'
        : w.fleet.eligible(w, p)
          ? '可叫车'
          : p.ride
            ? '轻轨'
            : p.farm !== undefined
              ? '岛民'
              : p.at === p.home
                ? '居家'
                : p.at === p.work
                  ? '在岗'
                  : '外出',
      extra: p.hobby + ' ' + (p.work && p.age >= 18 ? address(p.work) : '') + ' ' + p.id,
    }))
  if (tab === 2)
    return inventory(w.lots).map((i) => ({
      key: i.key,
      fields: [i.title + ' ' + i.label, i.area, i.group, i.stage, String(i.count)],
      group: i.group,
      extra: i.keywords,
    }))
  if (tab === 3)
    return w.cars.map((c) => ({
      key: 'c' + c.id,
      fields: [
        c.name,
        c.response ? vehicleName[c.response] : fleet[c.kind][0],
        operator(w, c),
        vehicleTask(c) + (c.ev ? ' ' + fmt(c.ev.soc) + '%' : ''),
        c.dest,
      ],
      group: c.response ? '公共服务' : c.ev
        ? '无人驾驶'
        : c.parking
          ? '有人车 · 停放'
          : c.kind === 1
            ? '巡游出租'
            : c.kind === 2 || c.kind === 11 || c.kind === 13
              ? '公交'
              : c.kind === 3 || c.kind === 10
                ? '货运'
                : '私家车',
      extra: [
        c.action,
        c.ev?.order?.p.name,
        w.drivers.book[c.id].order?.p.name,
        w.drivers.book[c.id].owner?.name,
        w.drivers.role(c),
        c.id,
      ].join(' '),
    }))
  if (tab === 4)
    return [
      ...w.trains.map((t) => ({
        key: 't' + t.id,
        fields: [
          t.name,
          t.north ? '北河线' : '环线',
          t.dest,
          t.action,
          String(w.people.filter((p) => p.ride?.train === t).length) + ' 人',
        ],
        group: '轻轨',
      })),
      ...garages.map((g, i) => ({
        key: 'g' + i,
        fields: [
          g.name + '停车场',
          '充电场站',
          district(g.p),
          w.cars.filter(
            (c) => c.parking?.space.garage === g && c.ev && c.parking?.phase === 'park' && c.ev.soc < 98,
          ).length + ' 辆充电',
          w.cars.filter((c) => c.parking?.space.garage === g && c.parking.phase === 'park').length +
            ' / ' +
            g.count +
            ' 位',
        ],
        group: '停车场',
      })),
    ]
  return Array.from({ length: 24 }, (_, i) => {
    const m = duty(i, w.supply.state.time)
    const area = m.pose === 'work' ? '自动化工厂' : m.pose === 'rest' ? '云端休息室' : '交接步道'
    return {
      key: 'r' + i,
      fields: [
        robotName(i),
        'ABC'[Math.floor(i / 8)] + ' 线 · ' + ((i % 8) + 1) + ' 号',
        m.pose === 'work' && !w.supply.rate ? '产线待机' : m.task,
        area,
        fmt(m.battery) + '%',
      ],
      group: area,
    }
  })
}
function plot(w: Simulation) {
  const h = [...w.supply.history.slice(0, -1), [w.minutes, w.supply.kw, w.supply.load]],
    peak = Math.max(3600, ...h.map((q) => Math.max(q[1], q[2]))) * 1.07
  const line = (j: number, c: string) =>
    '<polyline points="' +
    (h.length < 2 ? [...h, ...h] : h)
      .map(
        (q, i) =>
          ((i * 540) / Math.max(1, h.length - 1)).toFixed(2) + ',' + (99 - (q[j] / peak) * 92).toFixed(2),
      )
      .join(' ') +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'
  return (
    '<div class="bKey"><span>发电 ' +
    fmt(w.supply.kw) +
    ' kW</span><span>需求 ' +
    fmt(w.supply.load) +
    ' kW</span></div><svg viewBox="0 0 540 106" preserveAspectRatio="none" class="bPlot" aria-label="发电和用电需求历史曲线"><path d="M0 17H540M0 58H540M0 99H540" stroke="#d3e3df" stroke-dasharray="4 3" fill="none"/>' +
    line(1, '#189586') +
    line(2, '#ec8a4a') +
    '</svg><div class="bBetween"><small>' +
    clock(h[0]?.[0] ?? w.minutes) +
    '</small><small>' +
    (h.length < 2 ? '正在采样' : '每 5 秒采样 · ' + h.length + ' 个采样点') +
    '</small><small>' +
    clock(w.minutes) +
    '</small></div>'
  )
}
function stock(w: Simulation, full = false) {
  const m = w.supply,
    s = m.state
  return commodities
    .map((name, i) => {
      const v = s.store[i] / limits[i],
        flow = m.make[i] - m.need[i]
      return (
        '<div class="bStock"><div class="bBetween"><b>' +
        name +
        '</b><span>' +
        fmt(s.store[i]) +
        ' / ' +
        fmt(limits[i]) +
        ' ' +
        units[i] +
        '</span></div><div class="bBar"><i style="width:' +
        percent(v) +
        ';background:' +
        ['#62b380', '#5c9ac6', '#edac5d', '#9c87bd'][i] +
        '"></i></div>' +
        (full
          ? '<svg class="bTrend" viewBox="0 0 100 20"><polyline fill="none" stroke="#208d7c" stroke-width="1.7" points="' +
            m.history
              .map(
                (q, j) =>
                  (j * 100) / Math.max(1, m.history.length - 1) + ',' + (19 - (q[4 + i] / limits[i]) * 18),
              )
              .join(' ') +
            '"/></svg><small>每小时产出 ' +
            m.make[i].toFixed(1) +
            '　消耗 ' +
            m.need[i].toFixed(1) +
            '　净增 ' +
            (flow > 0 ? '+' : '') +
            flow.toFixed(1) +
            '　累计生产 ' +
            fmt(s.output[i]) +
            '</small>'
          : '') +
        '</div>'
      )
    })
    .join('')
}
function overview(w: Simulation) {
  const m = w.supply,
    s = m.state,
    l = w.lots.filter(built),
    cars = w.cars.filter((c) => c.speed > 0.15).length
  const live = w.people.filter((p) => !p.at).length
  const inv = inventory(w.lots)
  const map = miniMap(inv, inv, w.roads, w.mobility, w.era?.stage ?? 0)
    .replace('data-cycle', 'data-plot="cycle0"')
    .replaceAll('swell', 'bSwell')
    .replace('id="atlasLocator"', 'style="display:none"')
  return (
    '<div class="bRoutes">' +
    [14, 11, 12, 13, 8, 9, 10, 7].map((i) => btn('tab' + i, icon(symbols[i], 16) + tabs[i])).join('') +
    '</div>' +
    '<div class="bStats">' +
    metric('tab1', '常住居民', fmt(w.people.length), live + ' 人在途', 'people') +
    metric(
      'tab2',
      '建筑与设施',
      fmt(inv.length),
      l.length + ' 块已建成 · ' + facilities.length + ' 处固定设施',
      'build',
    ) +
    metric(
      'tab3',
      '道路车辆',
      w.cars.length,
      cars + ' 辆行驶 · ' + w.fleet.cabs.length + ' 辆无人车',
      'car',
    ) +
    metric('tab5', '澄光机器人', 24, m.workerCount + ' 台在岗 · ' + m.resting + ' 台休息', 'layers') +
    metric('tab6', '城市储能', percent(s.energy / batteryMax), m.secure ? '供给充足' : '调配中', 'sun') +
    '</div>' +
    '<div class="bGrid"><article class="bMap"><h3>全城分布 ' +
    chips('点选建筑定位') +
    '</h3>' +
    map +
    '</article>' +
    '<article><h3>能源走势 ' +
    btn('tab6', '调度 ›') +
    '</h3>' +
    plot(w) +
    btn('tab9', '循环供给 · ' + s.cargo.length + ' 批在途  →', 'bGo') +
    '</article>' +
    '<article><h3>物资库存 ' +
    btn('tab6', '查看收支 ›') +
    '</h3>' +
    stock(w) +
    btn('tab8', '早餐配送 · 冷藏 ' + w.breakfast.cold + ' 份  →', 'bGo') +
    '</article>' +
    '<article><h3>出行服务 ' +
    btn('tab4', '交通清单 ›') +
    '</h3><div class="bNums">' +
    [
      ['轻轨在线', w.trains.length + ' 列'],
      ['已停车位', w.cars.filter((c) => c.parking?.phase === 'park').length + ' / ' + spaces.length],
      ['无人车接送', w.fleet.cabs.filter((c) => c.ev?.order).length + ' 辆'],
      ['已送达', s.rides + ' 人次'],
      ['家庭车、公交及出租', w.drivers.trips + ' 人次'],
      ['驾驶员交班', w.drivers.changes + ' 次'],
      ['正在充电', m.charging + ' 辆'],
      ['港区配送', w.deliveries + ' 趟'],
    ]
      .map(([n, v]) => '<div><small>' + n + '</small><b>' + v + '</b></div>')
      .join('') +
    '</div>' +
    btn('hail', '跟看一次无人车接送  →', 'bGo') +
    '</article>' +
    '<article><h3>今日天色 ' +
    chips(s.random ? '随机变化' : '手动锁定') +
    '</h3><div class="bPills">' +
    ['自动', ...weatherNames]
      .map((n, i) => btn('sky' + i, n, (i === 0 ? s.random : !s.random && w.weather === i - 1) ? 'on' : ''))
      .join('') +
    '</div><div class="bBetween bBottom"><b>' +
    weatherNames[w.weather] +
    '　' +
    clock(w.minutes) +
    '</b>' +
    btn('tab7', '去逛逛 ›') +
    '</div>' +
    btn('tab10', '生活手记 · ' + w.social.events.filter((e) => e.b && e.met).length + ' 组相聚  →', 'bGo') +
    '</article></div>'
  )
}
function resources(w: Simulation) {
  const m = w.supply,
    s = m.state
  const status =
    m.service < 1
      ? '储能不足 · 基础负荷受限'
      : m.rate < s.capacity
        ? '优先保障生活用电'
        : m.secure
          ? '电力与库存充足'
          : '补充库存中'
  return (
    '<div class="bStats">' +
    metric('wind', '风电', fmt(m.wind) + ' kW', s.wind ? '已并网' : '已断开', 'tour') +
    metric('sun', '光伏', fmt(m.pv) + ' kW', s.sun ? '已并网' : '已断开', 'sun') +
    metric('tab6', '全城需求', fmt(m.load) + ' kW', '生产负荷 ' + fmt(s.capacity * 962) + ' kW', 'chart') +
    metric('tab6', '储能', percent(s.energy / batteryMax), fmt(s.energy) + ' / 24,000 kWh', 'layers') +
    metric('tab5', '产线功率', percent(m.rate), m.workerCount + ' 台协作中', 'gear') +
    '</div><div class="bGrid bDual"><article><h3>电力平衡 ' +
    chips(status) +
    '</h3>' +
    plot(w) +
    '<p>储能站' +
    (m.input < -0.1
      ? '放电 ' + fmt(-m.input) + ' kW'
      : m.input > 0.1
        ? '充电 ' + fmt(m.input) + ' kW'
        : '待机') +
    '。电力优先供应住宅、交通和补能站，余量供给生产线。</p></article>' +
    '<article class="bStockList"><h3>物资平衡 ' +
    chips('按城市小时') +
    '</h3>' +
    stock(w, true) +
    '<p>温室消耗净水，产线消耗备件。满仓后按消耗补货，居民、城市车辆和机器人持续消耗库存。</p><h4>本地供给连续保障 ' +
    s.selfHours.toFixed(1) +
    ' 城市小时</h4><small>从有记录时起累计，电力不足或任一库存耗尽时重新计时。</small></article>' +
    '<article><h3>能源调度' +
    btn('tab9', '物资调度与 30 日推演 ›') +
    '</h3><div class="bPills">' +
    btn('wind', s.wind ? '风电已并网' : '接入风电', s.wind ? 'on' : '') +
    btn('sun', s.sun ? '光伏已并网' : '接入光伏', s.sun ? 'on' : '') +
    '</div><h4>生产负荷</h4><div class="bPills">' +
    [0, 0.5, 0.75, 1]
      .map((p, i) => btn('load' + i, p ? percent(p) : '停线', s.capacity === p ? 'on' : ''))
      .join('') +
    '</div><p>关闭电源后，储能会自动接管。重新并网即可恢复供电。</p>' +
    btn('site0', '前往自动化工厂  →', 'bGo') +
    '</article></div>'
  )
}
export class Board {
  live = false
  open = false
  tab = 0
  resident?: number
  private era = new EraPanel()
  expandCity?: (build: boolean) => string
  visitDistrict?: (stage: number) => void
  commitCivic?: (lots: Simulation['lots']) => void
  private life = new LifePanel()
  private econ = new EconomyPanel()
  private panelMarkup = ''
  page = 0
  group = ''
  term = ''
  last = -1
  message = ''
  constructor(
    public el: HTMLElement,
    public getWorld: () => Simulation,
    public visit: (key: string) => void,
    public standby = false,
    private saveChanges?: () => boolean,
  ) {
    el.className = 'cuBoard'
    el.hidden = true
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', '城市看板')
    el.setAttribute('aria-modal', 'true')
    el.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-nav],[data-plot],[data-social]')
      if (b?.dataset.social !== undefined) {
        this.resident = Number(b.dataset.social)
        this.draw()
        this.el.querySelector('.bScroll')!.scrollTop = 0
        return
      }
      const v = b?.dataset.nav ?? b?.dataset.plot
      if (v) this.action(v)
      if (e.target === el) this.close()
    }
  }
  action(cmd: string) {
    const w = this.getWorld(),
      s = w.supply.state
    if (cmd === 'preview') {
      this.live = !this.live
      this.el.querySelector('[data-nav="preview"]')!.textContent = this.live ? '暂停模拟' : '运行模拟'
      this.draw()
      return
    }
    if (cmd === 'close') {
      this.close()
      return
    }
    if (cmd.startsWith('tab')) {
      this.show(+cmd.slice(3))
      return
    }
    if (cmd === 'life-open' || cmd === 'life-journal') {
      this.show(cmd === 'life-open' ? 11 : 10)
      return
    }
    if (cmd.startsWith('era-')) {
      if (this.tab !== 14) return
      if (/^era-person-\d+$/.test(cmd)) {
        this.resident = +cmd.slice(11)
        this.show(11)
        return
      }
      if (this.standby || !this.saveChanges) return
      if (/^era-visit-[12]$/.test(cmd)) {
        this.close()
        this.visitDistrict?.(+cmd.slice(10))
        return
      }
      this.era.action(w,cmd,this.saveChanges,this.expandCity)
      this.draw()
      return
    }
    if (cmd.startsWith('sos-')) {
      if (this.tab !== 13 || this.standby || !this.saveChanges) return
      const kind = cmd.slice(4) as Rescue
      const state = w.services.state
      if (cmd === 'sos-build' && this.commitCivic) {
        const lots = planServices(w)
        const n = lots.length - w.lots.length
        if (n) this.commitCivic(lots)
        this.message = n ? '已建成 ' + n + ' 处设施，可撤销。' : '设施已齐或缺少可用空地。'
      } else if (cmd === 'sos-auto') {
        state.automatic = !state.automatic
        this.message = state.automatic ? '建有公共设施后自动接警。' : '已关闭新警情，现有任务继续。'
      } else if (rescueKinds.includes(kind)) {
        const call = w.services.open(w, kind)
        this.message = call ? '演练 #' + call.no + (w.speed ? ' 已登记，点击跟车观察。' : ' 已登记，恢复时间后继续。') : '任务已满或没有可演练的建筑。'
      } else return
      if (!this.saveChanges()) this.message += ' 本次未保存。'
      this.draw()
      this.el.querySelector('.bScroll')!.scrollTop = 0
      return
    }
    if (cmd.startsWith('eco-')) {
      if (this.tab !== 12) return
      const target = this.econ.action(w, cmd, this.standby ? undefined : this.saveChanges)
      this.draw()
      if (target === 'top') this.el.querySelector('.bScroll')!.scrollTop = 0
      return
    }
    if (cmd.startsWith('life-')) {
      if (this.tab !== 11) return
      const target = this.life.action(w, cmd, this.standby ? undefined : this.saveChanges)
      this.draw()
      if (target === 'top') this.el.querySelector('.bScroll')!.scrollTop = 0
      else if (target) this.el.querySelector(target)?.scrollIntoView?.({ block: 'nearest' })
      return
    }
    if (cmd.startsWith('sky')) w.supply.setWeather(w, +cmd.slice(3) - 1)
    else if (/^shift[012]$/.test(cmd)) w.breakfast.mode = Number(cmd.slice(5))
    else if (cmd.startsWith('grid-')) balanceAction(w, cmd)
    else if (cmd === 'wind' || cmd === 'sun') s[cmd] = !s[cmd]
    else if (cmd.startsWith('load')) s.capacity = [0, 0.5, 0.75, 1][+cmd.slice(4)]
    else if (cmd.startsWith('group')) {
      this.group = cmd.slice(5)
      this.page = 0
    } else if (cmd === 'next') this.page++
    else if (cmd === 'prev') this.page--
    else {
      if (cmd === 'morning') {
        const start = previewDeparture(w)
        if (start === undefined) return this.draw()
        w.setTime(start)
        cmd = 'c' + w.breakfast.truck.id
      }
      if (cmd === 'hail') {
        const c =
          w.fleet.cabs.find((c) => c.ev?.order?.aboard) ?? w.fleet.cabs.find((c) => c.ev?.order) ?? w.hail()
        if (!c) {
          this.message = '暂时无人等车，稍后再来看。正在显示星环车队。'
          this.show(3)
          this.group = '无人驾驶'
          this.draw()
          return
        }
        cmd = 'c' + c.id
      }
      this.close()
      this.visit(cmd)
      return
    }
    w.supply.step(w, 0)
    this.draw()
    if (cmd === 'prev' || cmd === 'next') this.el.querySelector('.bScroll')!.scrollTop = 0
  }
  close() {
    this.live = false
    this.open = false
    this.el.hidden = true
    this.el.innerHTML = ''
    this.message = ''
  }
  show(tab = 0) {
    this.open = true
    this.el.hidden = false
    this.group = this.term = ''
    if (tab === 14) this.era = new EraPanel()
    if (tab === 13) this.message = ''
    this.tab = tab
    this.panelMarkup = ''
    if (tab === 11) this.life.show(this.getWorld(), this.resident)
    if (tab === 12) this.econ.show(this.getWorld(), this.resident)
    this.page = 0
    const list = tab > 0 && tab < 6
    this.el.innerHTML =
      '<section class="bPanel"><div class="bHead"><div>' +
      logo +
      '<b>城市看板</b><span>晴屿湾</span></div><div><small id="bTime"></small>' +
      (this.standby ? btn('preview', this.live ? '暂停模拟' : '运行模拟', 'bSim') : '') +
      btn('close', icon('close'), 'bClose') +
      '</div></div><nav>' +
      tabs.map((v, i) => btn('tab' + i, icon(symbols[i], 17) + v, i === tab ? 'on' : '')).join('') +
      '</nav>' +
      (list
        ? '<div class="bSearch"><label>' +
          icon('search', 17) +
          '<input id="bFind" type="search" placeholder="搜索' +
          tabs[tab] +
          '、地点或状态" aria-label="搜索清单"></label><span id="bCount"></span></div>'
        : '') +
      '<div class="bScroll"></div></section>'
    const q = this.el.querySelector<HTMLInputElement>('#bFind')
    if (q)
      q.oninput = () => {
        this.term = q.value.trim().toLowerCase()
        this.page = 0
        this.draw()
      }
    this.draw()
    this.el.querySelector<HTMLButtonElement>('.bClose')?.setAttribute('aria-label', '关闭看板')
    const strip = this.el.querySelector('nav')!
    const active = strip.querySelector<HTMLElement>('.on')
    if (active && strip.scrollWidth > strip.clientWidth) {
      const { left, width } = active.getBoundingClientRect()
      strip.scrollLeft += left - strip.getBoundingClientRect().left - (strip.clientWidth - width) / 2
    }
  }
  tick(now: number) {
    if (this.open && now - this.last > 1250 && !this.el.querySelector('button:active')) {
      if (this.tab === 12 && this.el.querySelector('input:focus,textarea:focus,select:focus,[contenteditable]:focus')) return
      this.draw()
      this.last = now
    }
  }
  draw() {
    const w = this.getWorld(),
      tab = this.tab,
      body = this.el.querySelector<HTMLElement>('.bScroll')!
    this.el.querySelector('#bTime')!.textContent =
      (this.standby ? (this.live ? '模拟运行中' : '存档预览') : w.speed ? '实时更新' : '已暂停') +
      '　' +
      weatherNames[w.weather] +
      '　' +
      clock(w.minutes)
    let html = ''
    if (tab === 0) html = overview(w)
    else if (tab === 11 || tab === 12) {
      if (tab === 12) {
        html = this.econ.render(w, this.standby || !this.saveChanges)
        this.resident = this.econ.id
      }
      else {
        html = this.life.render(w, this.standby || !this.saveChanges)
        this.resident = this.life.id
      }
      // Keep keyboard focus and the housing list intact while the board clock ticks.
      if (this.panelMarkup === html) return
      this.panelMarkup = html
    }
    else if (tab === 14) {
      html = this.era.render(w,this.standby || !this.saveChanges)
      if(this.panelMarkup===html)return
      this.panelMarkup=html
    }
    else if (tab === 13) html = civicPanel(w, this.standby || !this.saveChanges, this.message)
    else if (tab === 10) html = socialPage(w, this.resident)
    else if (tab === 9) html = balance(w)
    else if (tab === 8) html = breakfastBoard(w)
    else if (tab === 6) html = resources(w)
    else if (tab === 7)
      html =
        '<div class="bDest">' +
        [
          ['澄光智造岛', '工厂 · 三条生产线', 'site0', 'industry'],
          ['云端休息室', '泳池 · 充电躺椅', 'site1', 'lounge'],
          ['南湾乐园', '海滨栈道 · 游乐项目', 'park', 'park'],
          ['珊瑚礁', '浮潜 · 寻找五种海洋生物', 'play-dive', 'coral'],
        ]
          .map(([n, d, id, img]) =>
            btn(id, '<i class="' + img + '"></i><b>' + n + '</b><small>' + d + '</small>'),
          )
          .join('') +
        '</div><article><h3>海湾游乐指南</h3><div class="bPills">' +
        Object.entries(spots)
          .map(([key, [n]]) => btn('play-' + key, n))
          .join('') +
        btn('play-bumper', '碰碰车') +
        btn('play-horses', '旋转木马') +
        '</div><h3>从清晨到夜晚</h3><div class="bPills">' +
        btn('site2', '海风能源站') +
        btn('site3', '生态温室') +
        btn('cycle0', '海上循环站') +
        btn('cycle-walk', '沿海上连桥散步') +
        btn('view-5', '湾区空港') +
        btn('view-16', '禾风岛') +
        btn('play-lift', '栖霞索道') +
        btn('view-9', '中环天际线') +
        '</div></article>'
    else {
      const driverList = tab === 1 && this.group === '驾驶员'
      const all: Row[] = driverList
          ? w.cars
              .filter((c) => !c.ev)
              .map((c) => ({
                key: 'c' + c.id,
                fields: [operator(w, c), w.drivers.role(c), c.name, c.action, c.dest],
                group: '驾驶员',
              }))
          : table(w, tab),
        groups = [...new Set(all.map((r) => r.group))]
      if (this.group && !groups.includes(this.group)) groups.push(this.group)
      const rows = all.filter(
        (r) =>
          (!this.group || r.group === this.group) &&
          (!this.term || [r.key, r.group, ...r.fields, r.extra].join(' ').toLowerCase().includes(this.term)),
      )
      const pages = Math.max(1, Math.ceil(rows.length / pagesize))
      this.page = Math.max(0, Math.min(this.page, pages - 1))
      this.el.querySelector('#bCount')!.textContent = rows.length + ' / ' + all.length + ' 条'
      const page = rows.slice(this.page * pagesize, (this.page + 1) * pagesize)
      const pager =
        '<div class="bPager">' +
        btn('prev', '上一页') +
        '<span>' +
        (this.page + 1) +
        ' / ' +
        pages +
        '</span>' +
        btn('next', '下一页') +
        '</div>'
      html =
        (this.message ? '<p>' + this.message + '</p>' : '') +
        '<div class="bPills">' +
        (driverList
          ? btn('group', '返回居民清单') + btn('group驾驶员', '驾驶员 ' + all.length, 'on')
          : ['', ...groups]
              .map((g) =>
                btn(
                  'group' + g,
                  (g || '全部') + ' ' + (g ? all.filter((r) => r.group === g).length : all.length),
                  this.group === g ? 'on' : '',
                ),
              )
              .join('') + (tab === 1 ? btn('group驾驶员', '驾驶员名录 ›') : '')) +
        '</div><div class="bBetween"><small>点击一行可定位或跟随</small>' +
        pager +
        '</div><div class="bTable"><div class="bRow bColumns">' +
        (driverList ? '驾驶者|身份|关联车辆|当前活动|目的地' : header[tab])
          .split('|')
          .map((k) => '<span>' + k + '</span>')
          .join('') +
        '</div>' +
        page
          .map((r) =>
            btn(r.key, r.fields.map((v) => '<span>' + safe(v) + '</span>').join('') + '<em>›</em>', 'bRow'),
          )
          .join('') +
        (page.length ? '' : '<p>没有匹配的记录</p>') +
        '</div>' +
        pager
    }
    const y = body.scrollTop,
      x = body.scrollLeft
    const scrollable = '.bManifest,.bProjection,.bTable,.bPills'
    const offsets = Array.from(body.querySelectorAll(scrollable), (e) => e.scrollLeft)
    const focus = document.activeElement
    const key = focus && body.contains(focus) ? focus.getAttribute('data-nav') : null
    body.innerHTML = html
    if (tab === 10) {
      const id = body.querySelector<HTMLElement>('.scJournal')?.dataset.resident
      this.resident = id === undefined ? undefined : Number(id)
      body.querySelector('.scPortrait')?.insertAdjacentHTML('beforeend', btn('life-open', icon('family', 16) + '家庭人生'))
    }
    body.querySelectorAll(scrollable).forEach((e, i) => {
      if (offsets[i]) e.scrollLeft = offsets[i]
    })
    if (key)
      Array.from(body.querySelectorAll<HTMLButtonElement>('[data-nav]'))
        .find((e) => e.dataset.nav === key)
        ?.focus({ preventScroll: true })
    body.scrollTop = y
    body.scrollLeft = x
  }
}

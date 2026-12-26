import { eastWall, northWall } from './planning.ts'
import { stops, lineX } from './northLine.ts'
import { built, capacity, district, plans, population, size, type Lot } from './city.ts'
import { status } from './growth.ts'
import { shops } from './shops.ts'
import { design, category, titleOf, numberOf } from './designs.ts'
import { facilities, type Facility } from './landmarks.ts'
import { banks } from './valley.ts'
import { worksOutline, beachOutline, farmOutline, mountainFoot } from './places.ts'
import { cycleOutline } from './cycleArt.ts'
import { zoneYaw } from './curves.ts'
import { airIsland, east, west, nodes, edges, rail, length, tideBridge } from './map.ts'
import type { RoadLink } from './planning.ts'
import type { Mobility } from './mobility.ts'
import { icon } from './icons.ts'
import { imageOf, tile } from './thumbs.ts'

export type RecordItem = {
  key: string
  title: string
  label: string
  area: string
  group: string
  stage: string
  keywords: string
  image: string
  x: number
  z: number
  metres: number
  count: number
  lot?: Lot
  facility?: Facility
}
const groups = ['全部', '地标', '办公', '住宅', '商业', '公园', '公共', '交通']
const stages = ['全部状态', '已建成', '建设中', '固定设施']
const orders = ['高度优先', '按编号', '人口优先', '按街区']
const locationOptions = (items: RecordItem[]) => ['全部街区', ...new Set(items.map((i) => i.area))]
export function inventory(lots: Lot[]): RecordItem[] {
  const list: RecordItem[] = lots.map((l) => ({
    key: 'b' + l.id,
    label: numberOf(l),
    title: titleOf(l),
    area: district(l),
    group: category[l.kind],
    stage: built(l) ? stages[1] : stages[2],
    image: imageOf(l),
    x: l.x,
    z: l.z,
    lot: l,
    metres: Math.round(l.h * 2),
    count: population([l]),
    keywords:
      plans[l.kind][0] +
      (l.kind === 'shop' ? ' 商铺 ' + shops[design(l)].tags : '') +
      (l.kind === 'tower' ? ' 高楼 写字楼' : '') +
      (l.kind === 'hotel' ? ' 酒店' : ''),
  }))
  return [
    ...list,
    ...facilities.map((f, i) => ({
      key: 'f' + i,
      label: 'T' + String(i + 1).padStart(2, '0'),
      title: f.name,
      area: f.area,
      group: f.group ?? '交通',
      stage: stages[3],
      keywords:
        f.image === 'airport'
          ? '机场 航站楼 飞机 起降 跑道 接驳 机坪'
          : f.image === 'station'
            ? '轻轨 车站 铁路 ' + (stops.some((s) => s.name === f.name) ? '北河线' : '空港环线')
            : f.image === 'cargo'
              ? '港口'
              : f.image === 'lift'
                ? '缆车 爬山 登山'
                : f.image === 'cottage'
                  ? '农田 农舍 种植'
                  : f.area === '南湾乐园'
                    ? '沙滩 游乐园'
                    : '',
      x: f.x,
      z: f.z,
      facility: f,
      image: f.image,
      metres: 0,
      count: f.image === 'cottage' ? 1 : 0,
    })),
  ]
}
export class Query {
  text = ''
  area = ''
  group = 0
  stage = 0
  order = 0
  apply(items: RecordItem[]) {
    const terms = this.text.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const found = items.filter(
      (i) =>
        (!this.group || i.group === groups[this.group]) &&
        (!this.area || i.area === this.area) &&
        (!this.stage || i.stage === stages[this.stage]) &&
        terms.every((word) =>
          (i.title + ' ' + i.keywords + ' ' + i.label + ' ' + i.area + ' ' + i.group)
            .toLowerCase()
            .includes(word),
        ),
    )
    return found.sort((a, b) => {
      const delta =
        this.order === 0
          ? b.metres - a.metres
          : this.order === 2
            ? b.count - a.count
            : this.order === 3
              ? a.area.localeCompare(b.area, 'zh-CN')
              : 0
      return delta || (a.lot?.id ?? Infinity) - (b.lot?.id ?? Infinity) || a.key.localeCompare(b.key)
    })
  }
}
function select(key: string, choices: string[], pos: number, label: string) {
  return (
    '<label class="pick"><select aria-label="' +
    label +
    '" data-filter="' +
    key +
    '">' +
    choices
      .map((v, i) => '<option value="' + i + '"' + (i === pos ? ' selected' : '') + '>' + v + '</option>')
      .join('') +
    '</select>' +
    icon('down', 14) +
    '</label>'
  )
}
const patches = [
  west,
  east,
  airIsland,
  beachOutline,
  farmOutline,
  mountainFoot,
  worksOutline,
  cycleOutline,
  ...banks,
]
  .map((poly) => '<polygon points="' + poly.map((q) => q.join(',')).join(' ') + '"/>')
  .join('')
const streetMap = (walking: boolean) =>
  edges
    .filter((e) => e.walkOnly === walking)
    .map(
      (e) =>
        'M' +
        e.line
          .filter((_, i) => i % 6 === 0 || i === e.line.length - 1)
          .map((p) => p.x.toFixed(1) + ' ' + p.z.toFixed(1))
          .join('L'),
    )
    .join('')
const road = streetMap(false),
  walks = streetMap(true)
const circles = nodes
  .filter((n) => n.rotary)
  .map(
    (n) =>
      '<circle cx="' +
      n.center.x +
      '" cy="' +
      n.center.z +
      '" r="5.5" stroke="white" stroke-width="5" fill="#83ae83"/>',
  )
  .join('')
const riverPath = Array.from({ length: 101 }, (_, j) => {
  const z = -514 + 4.98 * j
  return lineX(z).toFixed(1) + ',' + z.toFixed(1)
}).join(' ')
const train = Array.from({ length: 160 }, (_, j) => {
  const p = rail((j * length) / 160)
  return p.x.toFixed(1) + ',' + p.z.toFixed(1)
}).join(' ')
const approach = tideBridge.line.map((p) => p.x.toFixed(1) + ',' + p.z.toFixed(1)).join('L')
const routePath = ({ a, b }: RoadLink) => 'M' + a.x + ' ' + a.z + 'L' + b.x + ' ' + b.z
function trafficMap(m?: Mobility) {
  if (!m) return ''
  const bridges = new Set([...m.bridges, ...m.rapid.flatMap((e) => [e.a, e.b])].map((p) => p.x + ' ' + p.z))
  const flyovers = m.raised.map(routePath).join('')
  return [
    m.rapid.length ? `<path data-rapid stroke="#0b8982" stroke-width="5" fill="none" d="${m.rapid.map(routePath).join('')}"><title>快速路</title></path>` : '',
    flyovers ? `<g data-raised fill="none"><title>高架</title><path stroke="white" stroke-width="8" d="${flyovers}"/><path stroke="#755cad" stroke-width="5" d="${flyovers}"/></g>` : '',
    ...[...bridges].map((p) => `<circle transform="translate(${p})" r="6" fill="#fff" stroke="#10756e" stroke-width="2.8"><title>天桥</title></circle>`),
    ...m.signals.map((s) => `<circle cx="${s.x}" cy="${s.z}" r="3.5" stroke="#86572e" fill="#ffb452"><title>自定配时</title></circle>`),
  ].join('')
}
export function miniMap(items: RecordItem[], visible: RecordItem[], links: readonly RoadLink[] = [], mobility?: Mobility, stage = 0) {
  const east = eastWall(stage), north = northWall(stage), width = east + 388
  const keys = new Set(visible.map((b) => b.key))
  const streets = links.map(routePath).join('')
  return `<svg viewBox="-384 -660 ${width} 920" class="harbor-map" role="group" aria-label="晴屿湾建筑分布图，点击彩色标记选中对应建筑">
 <defs><pattern id="swell" width="24" height="20" patternUnits="userSpaceOnUse"><path d="M0 11 q6 -3 12 0t12 0" fill="none" stroke="#fff" stroke-opacity=".32"/></pattern></defs>
 <rect x="-384" y="-660" width="${width}" height="920" fill="#b9e0e3"/><rect x="-384" y="-660" width="${width}" height="920" fill="url(#swell)"/>
 <g fill="#f2eddb" stroke="#fffbee" stroke-width="2.4">${patches}<rect x="-163" y="-53" width="23" height="50"/>
 <rect x="340" y="${north}" width="${east - 340}" height="${-404 - north}" rx="5" fill="#deebcd"/></g>
 ${streets ? '<path data-streets d="M' + approach + streets + '" stroke="#fff" stroke-width="6" fill="none"/>' : ''}
 ${stage >= 1 ? '<text x="580" y="-593" font-size="15" text-anchor="middle" fill="#26535f" pointer-events="none">东岬港</text>' : ''}
 ${stage >= 2 ? '<text x="440" y="-631" font-size="15" text-anchor="middle" fill="#26535f" pointer-events="none">星湾里</text>' : ''}
 <text x="440" y="-593" pointer-events="none" font-size="15" text-anchor="middle" fill="#26535f" font-weight="600">潮汐新城</text>
 <path d="M277 -318L342 -328H511 M350 -262V-382H511V-262Z M373 -120V108M411 -120V108M457 -120V108M495 -120V108M342 -91V79M294 -68V36" fill="none" stroke="#ced9d9" stroke-width="7"/>
 <path d="${walks}" stroke="#a1c49b" stroke-width="4" stroke-dasharray="3 1" fill="none"/>
 <path d="M396 -262V-231M349 -231H446" fill="none" stroke="#ced9d9" stroke-width="7"/>
 <path d="M468 -247Q472 -218 456 -211" stroke="#258897" fill="none" stroke-width="2.5" stroke-dasharray="4 2"/>
 <g data-cycle fill="#157971"><rect x="347" y="-226" width="100" height="33" rx="5"/><text x="397" y="-205" fill="white" font-size="13" text-anchor="middle">海上循环站</text></g>
 <path d="${road}" fill="none" stroke="#fff" stroke-width="6"/>${circles}
 <path d="M-60 -165V-106M-90 -136H-25 M-60 -164Q-59 -136 -29 -136Q-60 -136 -60 -108Q-60 -136 -91 -136Q-60 -136 -60 -164" stroke-width="3" stroke="#adbdc3" fill="none"/>
 <polygon points="${train}" fill="none" stroke="#fff" stroke-width="4"/><polygon points="${train}" fill="none" stroke="#738b94" stroke-width="2" stroke-dasharray="4 3"/>
 <polyline points="${riverPath}" fill="none" stroke="#fff" stroke-width="6"/><polyline points="${riverPath}" fill="none" stroke="#007969" stroke-width="3"/>
 ${trafficMap(mobility)}
 <g>${items
   .map((i) => {
     const sz = i.lot ? size(i.lot) - 1 : 10
     const marker = keys.has(i.key) ? ' data-plot="' + i.key + '"' : ''
     return (
       '<rect' +
       marker +
       (i.lot && zoneYaw(i.lot)
         ? ' transform="rotate(' + (-zoneYaw(i.lot) * 180) / Math.PI + ' ' + i.x + ' ' + i.z + ')"'
         : '') +
       ' x="' +
       (i.x - sz / 2) +
       '" y="' +
       (i.z - sz / 2) +
       '" rx="1.8" width="' +
       sz +
       '" height="' +
       sz +
       '" fill="' +
       (keys.has(i.key) ? (i.group === '公园' ? '#65aa6a' : i.facility ? '#cc8751' : '#388987') : '#d9dace') +
       '"><title>' +
       i.title +
       ' ' +
       i.label +
       '</title></rect>'
     )
   })
   .join('')}</g>
 <g pointer-events="none" fill="#26535f" font-size="14" font-weight="600" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="middle">
 <text x="430" y="-327">澄光智造岛</text><text x="160" y="150">南湾乐园</text><text x="-260" y="-371">杉谷西麓</text><text x="-84" y="-302">晴川里</text><text x="188" y="-485">白石溪</text><text x="-79" y="-148">北湾</text><text x="97" y="-102">鹭洲</text><text x="-49" y="-11">中环</text><text x="102" y="20">珊瑚湾</text></g>
 <g id="atlasLocator" pointer-events="none"><circle r="17" fill="#fa7141" opacity=".21"/><circle r="8" stroke="white" stroke-width="3" fill="#ed632e"/></g>
 <path fill="#37646b" d="M181 -198l7 20-7-5-7 5z"/><text x="181" y="-202" font-size="14" fill="#37646b" text-anchor="middle">北</text>
 </svg>`
}
function card(i: RecordItem) {
  const tag = i.lot ? (!built(i.lot) ? status(i.lot) : i.metres + ' 米') : i.group
  return `<button class="property" data-key="${i.key}" aria-label="前往${i.title} ${i.label} ${i.area}">
   <span class="model-tray group${groups.indexOf(i.group)}"><small>${i.label}</small>${tile(i.image)}</span>
   <b>${i.title}</b><span class="card-meta">${i.area}<em id="tag${i.key}">${tag}</em></span></button>`
}
export class Catalog {
  query = new Query()
  active = ''
  records: RecordItem[] = []
  roads: readonly RoadLink[] = []
  mobility?: Mobility
  landStage = 0
  shown: RecordItem[] = []
  scrollTop = 0
  revision = -1
  returnFocus: HTMLElement | null = null
  constructor(
    public root: HTMLDialogElement,
    private visit: (item: RecordItem) => void,
  ) {
    root.addEventListener('cancel', (e) => {
      e.preventDefault()
      this.close()
    })
    root.onclick = (e) => {
      const elem = e.target as HTMLElement
      if (elem === root || elem.closest('[data-leave]')) {
        this.close()
        return
      }
      const plot = elem.closest('[data-plot]')?.getAttribute('data-plot')
      if (plot) {
        this.select(plot)
        const active = this.root.querySelector<HTMLElement>('.property.current')
        active?.focus?.({ preventScroll: true })
        active?.scrollIntoView?.({ block: 'nearest' })
        return
      }
      const tab = elem.closest<HTMLElement>('[data-group]')
      if (tab) {
        this.query.group = Number(tab.dataset.group)
        this.renderList()
        return
      }
      if (elem.closest('[data-clear]')) {
        this.query = new Query()
        this.scrollTop = 0
        this.layout()
        return
      }
      const key = elem.closest<HTMLElement>('[data-key]')?.dataset.key
      if (key) {
        const record = this.shown.find((i) => i.key === key)
        if (record) {
          this.active = key
          this.close()
          this.visit(record)
        }
      }
    }
    const highlight = (e: Event) => {
      const key = (e.target as HTMLElement).closest<HTMLElement>('.property')?.dataset.key
      if (key && key !== this.active) this.select(key)
    }
    root.addEventListener('pointerover', highlight)
    root.addEventListener('focusin', highlight)
  }
  get open() {
    return this.root.hasAttribute('open')
  }
  show(lots: Lot[], revision: number, from?: Lot, roads: readonly RoadLink[] = [], mobility?: Mobility, stage = 0) {
    this.roads = roads
    this.landStage = stage
    this.mobility = mobility
    this.returnFocus = document.activeElement as HTMLElement | null
    this.records = inventory(lots)
    if (!this.records.some((item) => item.area === this.query.area)) this.query.area = ''
    if (from) {
      this.active = 'b' + from.id
      if (!this.query.apply(this.records).some((b) => b.key === this.active)) this.query = new Query()
    }
    this.revision = revision
    if (!this.open) {
      if (this.root.showModal) this.root.showModal()
      else this.root.setAttribute('open', '')
    }
    this.layout()
    if (from)
      this.root.querySelector<HTMLElement>('.property.current')?.scrollIntoView?.({ block: 'nearest' })
  }
  close() {
    if (!this.open) return
    this.scrollTop = this.element('lotGrid').scrollTop || 0
    if (this.root.close) this.root.close()
    else this.root.removeAttribute('open')
    this.root.innerHTML = ''
    this.returnFocus?.focus?.({ preventScroll: true })
  }
  element(id: string) {
    return this.root.querySelector<HTMLElement>('#' + id)!
  }
  layout() {
    const q = this.query,
      areas = locationOptions(this.records)
    this.root.innerHTML = `<section class="atlas-content">
    <header class="atlas-head"><span class="atlas-icon">${icon('catalog', 23)}</span><h2 id="atlasTitle">建筑总览</h2><span id="atlasTotal"></span><span id="smallCount" aria-live="polite"></span>
    <button data-leave aria-label="关闭建筑总览" title="关闭 · Esc">${icon('close')}</button></header>
    <div class="atlas-tools"><label class="atlas-search">${icon('search', 18)}<input type="search" autocomplete="off" id="lotSearch" aria-label="搜索名称、街区或编号" placeholder="搜索名称、街区或编号"></label>
     ${select('area', areas, Math.max(0, areas.indexOf(q.area)), '街区')}${select('stage', stages, q.stage, '状态')}${select('order', orders, q.order, '排序')}
     <button data-clear class="clear-list">重置</button>
    </div>
    <div class="atlas-lower"><div class="atlas-left">
    <div class="atlas-groups">${groups.map((g, i) => '<button data-group="' + i + '">' + g + '</button>').join('')}</div>
    <div id="lotGrid"></div></div>
    <aside class="atlas-map"><div class="map-title">${icon('pin', 17)}晴屿湾<span id="atlasCount" aria-live="polite"></span></div>
    <div id="atlasMap"></div><section id="featured"></section></aside></div>
   </section>`
    const input = this.element('lotSearch') as HTMLInputElement
    input.value = q.text
    input.oninput = () => {
      q.text = input.value
      this.renderList()
    }
    this.root.querySelectorAll('select').forEach((el) => {
      el.onchange = () => {
        const field = el.dataset.filter as 'area' | 'stage' | 'order'
        if (field === 'area') q.area = Number(el.value) ? areas[Number(el.value)] : ''
        else q[field] = Number(el.value)
        this.renderList()
      }
    })
    this.renderList(true)
  }
  select(key: string) {
    this.root.querySelector('.property.current')?.classList.remove('current')
    this.active = key
    const i = this.shown.find((b) => b.key === key)
    const marker = this.element('atlasLocator')
    marker.setAttribute('visibility', i ? 'visible' : 'hidden')
    const view = this.element('featured')
    if (!i) {
      view.innerHTML = ''
      return
    }
    this.root.querySelector('.property[data-key="' + key + '"]')?.classList.add('current')
    marker.setAttribute('transform', 'translate(' + i.x + ' ' + i.z + ')')
    const l = i.lot
    view.innerHTML = `<div class="focus-name"><b>${i.title}</b><span>${i.label}</span></div>
    <div class="focus-address">${i.area} · ${i.group}</div>
    <dl><div><dt>状态</dt><dd id="focusStatus">${l ? status(l) : i.stage}</dd></div>
    ${l ? '<div><dt>' + (built(l) ? '高度' : '规划高度') + '</dt><dd>' + i.metres + ' 米</dd></div>' : ''}
    ${l && capacity(l) ? '<div><dt>入住 / 容量</dt><dd id="focusPopulation">' + population([l]) + ' / ' + capacity(l) + '</dd></div>' : ''}</dl>
    <button class="cta" data-key="${i.key}">${icon('follow', 18)}前往查看</button>`
  }
  renderList(keep = false) {
    const grid = this.element('lotGrid'),
      pos = keep ? this.scrollTop : 0
    const n = this.records.filter((i) => i.lot && built(i.lot)).length,
      planned = this.records.length - facilities.length - n
    this.element('atlasTotal').textContent =
      '已建 ' + n + '　建设中 ' + planned + '　固定设施 ' + facilities.length
    this.shown = this.query.apply(this.records)
    const matches = this.shown.length + ' / ' + this.records.length + ' 处'
    this.element('atlasCount').textContent = matches
    this.element('smallCount').textContent = matches
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-group]')) {
      const j = Number(b.dataset.group)
      b.setAttribute('aria-pressed', String(j === this.query.group))
    }
    this.element('atlasMap').innerHTML = miniMap(this.records, this.shown, this.roads, this.mobility, this.landStage)
    grid.innerHTML = this.shown.length
      ? this.shown.map(card).join('')
      : '<section class="no-results">' +
        icon('search', 27) +
        '<strong>没有匹配的建筑</strong><button data-clear>清除筛选</button></section>'
    if (keep && this.shown.some((b) => b.key === this.active)) this.select(this.active)
    else this.select(this.shown[0]?.key || '')
    grid.scrollTop = pos
  }
  tick(lots: Lot[], revision: number) {
    if (!this.open) return
    if (this.revision !== revision) {
      this.revision = revision
      this.records = inventory(lots)
      this.scrollTop = this.element('lotGrid').scrollTop
      this.renderList(true)
    }
    for (const item of this.shown) {
      const l = item.lot
      if (!l?.growth) continue
      const text = status(l)
      if (!built(l)) this.element('tag' + item.key).textContent = text
      if (item.key === this.active) {
        this.element('focusStatus').textContent = text
        const count = this.root.querySelector('#focusPopulation')
        if (count) count.textContent = population([l]) + ' / ' + capacity(l)
      }
    }
  }
}

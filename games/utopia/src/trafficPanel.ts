import type { Game } from './game.ts'
import type { Timing } from './mobility.ts'
import type { TrafficTool } from './trafficEditor.ts'
import { bridgesFor } from './bridges.ts'
import { inDistrict } from './planning.ts'
import { editActions } from './planningPanel.ts'
import { dist } from './math.ts'
import { icon } from './icons.ts'

const options: Record<TrafficTool, [string, string, string]> = {
  heat: ['路况', 'heat', '查看车速、排队和拥堵分布'],
  bridge: ['天桥', 'bridge', '点击新区路口或街道上的点建拆天桥，间距至少 20 米'],
  rapid: ['快速路', 'rapid', '点击新区街段切换快速路，两端增设天桥，沿线禁止横穿'],
  raised: ['高架', 'raised', '两端接入街道，直线跨越地面路，至少 80 米'],
  signal: ['信号灯', 'traffic', '选择配时后点击路口，旧城也能调整'],
}
const timings: Record<Timing | 'auto', string> = {
  auto: '自动',
  balanced: '均衡',
  east: '东西优先',
  north: '南北优先',
}
export const trafficTools = Object.keys(options) as TrafficTool[]
const modes = Object.keys(timings) as (keyof typeof timings)[]
const by = (id: string) => document.getElementById(id)!
const button = (cmd: string) => document.querySelector<HTMLButtonElement>(`#trafficEditor [data-do="${cmd}"]`)!
const bridges = (g: Game) => bridgesFor(g.world.network).filter((b) => inDistrict(b.n.center))

export function walkNewBridge(g: Game) {
  const w = g.world
  const target = g.camera.goal
  const bridge = bridges(g).sort((a, b) => dist(target, a.n.center) - dist(target, b.n.center))[0]
  if (!bridge) return g.notify('请先在潮汐新城建造天桥')
  const rapid = w.network.edges.find((e) => e.rapid && (e.a === bridge.n || e.b === bridge.n))
  g.mode('browse')
  if (!w.speed) w.speed = 1
  // Start at the south-east lift and cross the expressway if one runs through this node.
  g.camera.explore(w).crossRoad(bridge, bridge.lifts[3], rapid && rapid.a.z === rapid.b.z ? 0 : Math.PI / 2)
}

function editor() {
  const tools = trafficTools.map((tool, i) => {
    const [label, glyph, help] = options[tool]
    return `<button type="button" data-do="trafficTool-${tool}" title="${help} · ${i + 1}" aria-keyshortcuts="${i + 1}">${icon(glyph, 22)}${label}</button>`
  })
  const timing = modes.map((mode) =>
    `<button type="button" data-do="trafficTiming-${mode}">${timings[mode]}</button>`,
  )
  return `<div class="planHint">
    <b id="trafficStep"></b>
    <span id="trafficTip" role="status"></span>
    <button type="button" data-do="trafficExample" title="试用天桥、快速路、高架和信号灯，可撤销">${icon('layers', 17)}示例路网</button>
    <button type="button" data-do="trafficWalk" title="步行体验离镜头最近的新区天桥">${icon('walk', 17)}走上天桥</button>
    <button type="button" class="cancelStart" data-do="trafficCancel" title="取消高架起点 · Esc">${icon('close', 16)}取消起点</button>
  </div>
  <header>
    <button type="button" class="editTab" data-do="trafficPlan" title="切回筑路 · L">${icon('plan', 17)}筑路</button>
    <div class="trafficFocus" role="group" aria-label="定位">
      <button type="button" data-do="trafficFocus-city" title="全城路况">全城</button>
      <button type="button" data-do="trafficFocus-busy" title="定位当前最拥堵的路段">${icon('follow', 16)}最堵</button>
      <button type="button" data-do="trafficFocus-district" title="定位潮汐新城">新区</button>
    </div>
    ${editActions('trafficDone')}
  </header>
  <div class="trafficReadout">
    <span id="trafficSummary"></span>
    <div id="trafficLegend" aria-label="拥堵指数" title="综合车速下降与排队密度，指数越高越拥堵">
      <span>无车</span><span>畅通</span><span>缓行 ≥35</span><span>拥堵 ≥65</span>
    </div>
    <div id="trafficTiming" role="group" aria-label="选择路口信号配时">${timing.join('')}</div>
  </div>
  <div class="planTools" role="group" aria-label="交通管理">${tools.join('')}</div>`
}

export function refreshTraffic(g: Game) {
  const panel = by('trafficEditor')
  panel.hidden = g.tool !== 'traffic'
  if (panel.hidden) {
    if (panel.firstChild) panel.replaceChildren()
    return
  }
  if (!panel.firstChild) panel.innerHTML = editor()
  const { tool, start, timing } = g.traffic
  const { rapid, raised } = g.world.mobility
  const count = bridges(g).length
  for (const t of trafficTools) button('trafficTool-' + t).setAttribute('aria-pressed', String(tool === t))
  for (const mode of modes) button('trafficTiming-' + mode).setAttribute('aria-pressed', String(timing === mode))
  by('trafficStep').textContent = start ? '终点' : options[tool][0]
  by('trafficLegend').hidden = tool !== 'heat'
  by('trafficTiming').hidden = tool !== 'signal'
  by('trafficSummary').hidden = tool === 'signal'
  if (tool !== 'heat')
    by('trafficSummary').textContent = `新区 · ${count} 座天桥 · ${rapid.length} 段快速路 · ${raised.length} 条高架`
  button('trafficCancel').hidden = !start
  button('trafficExample').hidden = !!start || !g.traffic.canExample(g)
  button('trafficWalk').hidden = !count || !!start || tool === 'signal'
}

export function tickTraffic(g: Game) {
  const { tool, summary, hint } = g.traffic
  const tip = by('trafficTip')
  const text = g.reason || hint || options[tool][2]
  if (tip.textContent !== text) tip.textContent = text
  tip.parentElement!.classList.toggle('invalid', !!g.reason)
  if (tool === 'heat') {
    const stats = by('trafficSummary')
    if (stats.textContent !== summary) stats.textContent = summary
  }
}

export function trafficAction(g: Game, action: string, arg: string) {
  if (g.tool !== 'traffic') return
  if (action === 'trafficFocus' && (arg === 'city' || arg === 'district' || arg === 'busy')) {
    g.traffic.focus(g, arg)
  } else if (action === 'trafficTiming') {
    const mode = modes.find((m) => m === arg)
    if (mode) {
      g.traffic.timing = mode
      g.setTrafficTool('signal')
    }
  } else if (action === 'trafficTool') {
    const tool = trafficTools.find((t) => t === arg)
    if (tool) g.setTrafficTool(tool)
  } else if (action === 'trafficExample') g.trafficExample()
}

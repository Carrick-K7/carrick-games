import type { Game } from './game.ts'
import { icon } from './icons.ts'
import { gate, reclaimed, type PlanTool, type RoadLink } from './planning.ts'

const options: Record<PlanTool, [string, string, string]> = {
  road: ['道路', 'plan', '从桥头或现有道路起笔，交叉处自动连接'],
  home: ['住宅', 'home', '沿街规划住宅'],
  business: ['商业', 'shop', '沿街规划商铺'],
  office: ['办公', 'office', '沿街规划写字楼'],
  park: ['公园', 'park', '沿街建造公园'],
  erase: ['拆除', 'erase', '拆除地块或路段，改道时先铺通新路'],
}
export const planTools = Object.keys(options) as PlanTool[]
const by = (id: string) => document.getElementById(id)!

export function editActions(done: string) {
  return `<button type="button" data-do="undo" title="撤销 · Ctrl+Z" aria-label="撤销">${icon('undo')}</button>
    <button type="button" data-do="redo" title="重做 · Ctrl+Y" aria-label="重做">${icon('redo')}</button>
    <button type="button" class="editDone" data-do="${done}" title="完成编辑，返回浏览">${icon('check', 17)}完成</button>`
}

function editor() {
  const tools = planTools.map((tool, i) => {
    const [label, glyph, help] = options[tool]
    return `<button type="button" data-do="planTool-${tool}" title="${help} · ${i + 1}" aria-keyshortcuts="${i + 1}">${icon(glyph, 22)}${label}</button>`
  })
  return `<div class="planHint">
    <b id="planStep"></b>
    <span id="planTip" role="status"></span>
    <button type="button" data-do="planExample" title="建成十字街、住宅和商铺，可撤销">${icon('layers', 17)}示例街区</button>
    <button type="button" class="cancelStart" data-do="planCancel" title="取消起点 · Esc">${icon('close', 16)}取消起点</button>
  </div>
  <header>
    <button type="button" data-do="planFocus" title="定位潮汐新城 · Home">${icon('follow', 17)}<span>潮汐新城</span></button>
    <button type="button" class="editTab" data-do="planTraffic" title="切换到交通 · J">${icon('traffic', 17)}交通</button>
    <div id="planStats"></div>
    ${editActions('planDone')}
  </header>
  <div class="planTools" role="group" aria-label="筑路与用地">${tools.join('')}</div>`
}

// Count branches, including the existing approach to the west bridgehead.
function roadStats(links: readonly RoadLink[]) {
  const branches = new Map([[gate.x + ',' + gate.z, 1]])
  let length = 0
  for (const { a, b } of links) {
    length += Math.hypot(b.x - a.x, b.z - a.z)
    for (const p of [a, b]) {
      const key = p.x + ',' + p.z
      branches.set(key, (branches.get(key) ?? 0) + 1)
    }
  }
  return { length, junctions: [...branches.values()].filter((n) => n >= 3).length }
}

export function refreshPlanning(g: Game) {
  const panel = by('planEditor')
  const open = g.tool === 'plan'
  panel.hidden = !open
  if (!open) {
    if (panel.firstChild) panel.replaceChildren()
    return
  }
  if (!panel.firstChild) panel.innerHTML = editor()
  const { length, junctions } = roadStats(g.world.roads)
  const stage = g.world.era.stage
  const lots = g.world.lots.filter((p) => reclaimed(p, stage)).length
  const focus = panel.querySelector<HTMLButtonElement>('[data-do="planFocus"]')!
  focus.title = '定位潮汐新城 · Home · ' + ['首次扩建向东增加 80 米', '再次扩建向北增加 60 米', '东岸、北岸均已开放'][stage]
  by('planStats').innerHTML =
    `<span><b>${length}</b> 米</span><span><b>${junctions}</b> 路口</span><span><b>${lots}</b> 地块</span>`
  for (const tool of planTools) {
    const button = panel.querySelector<HTMLButtonElement>(`[data-do="planTool-${tool}"]`)!
    button.setAttribute('aria-pressed', String(tool === g.plan.tool))
    button.disabled = tool !== 'road' && !length
  }
  panel.querySelector<HTMLButtonElement>('[data-do="planExample"]')!.hidden = !!length || !!g.plan.start
  panel.querySelector<HTMLButtonElement>('[data-do="planCancel"]')!.hidden = !g.plan.start
  by('planStep').textContent =
    g.plan.tool === 'road' ? (g.plan.start ? '终点' : '起点') : options[g.plan.tool][0]
}

export function tickPlanning(g: Game) {
  const tip = by('planTip')
  const hint = g.reason || g.plan.hint || options[g.plan.tool][2]
  if (tip.textContent !== hint) tip.textContent = hint
  tip.parentElement!.classList.toggle('invalid', !!g.reason)
}

import { blocksBridge, check, district } from './city.ts'
import { nearest, sampleAt, near } from './curves.ts'
import type { Game } from './game.ts'
import type { Kit } from './kit.ts'
import { greenEnd, signalized, type Node, type Edge } from './map.ts'
import { dist, type Point } from './math.ts'
import {
  hasDeck,
  isRapid,
  mobilityReason,
  samePoint,
  sortedLink,
  streetSections,
  toggleRapid,
  trafficSample,
  type Mobility,
  type Timing,
} from './mobility.ts'
import { eastWall, northWall, permitted, reclaimed, inDistrict, nearestRoad, snapPoint, sampleStreets, type RoadLink } from './planning.ts'
import { fixedLights, TrafficFlow, trafficColor, trafficDescription, type Flow } from './trafficFlow.ts'

export type TrafficTool = 'heat' | 'bridge' | 'rapid' | 'raised' | 'signal'
const mint = 0x0ee8c9,
  coral = 0xff604c,
  gold = 0xffcb4b,
  purple = 0x9d82ff
const names = { balanced: '均衡', east: '东西优先', north: '南北优先', auto: '自动' }
const baseHints = {
  heat: '点道路查看速度和排队 · 点「最堵」定位瓶颈',
  rapid: '点一段街道切换快速路 · 两端自动建桥',
  bridge: '点路口或沿街圆点增拆天桥 · 间隔 20 米',
  raised: '从已有街道起笔，跨过另一条路 · 点桥中部拆除',
  signal: '先选配时，再点路口 · 选自动可恢复默认',
}
const starter = JSON.stringify(sampleStreets())
function sameAddress(p: Point) {
  return (q: Point) => samePoint(p, q)
}
function marker(k: Kit, p: Point, color: number, d: number, height = 0.5) {
  k.at(p.x, height, p.z)
  k.cyl(0, 0, 0, d, 0.08, color, 30)
  k.cyl(0, 0.1, 0, d * 0.69, 0.08, 0x183d49, 30)
  k.cyl(0, 0.21, 0, d * 0.37, 0.08, color, 30)
}

// Each strip follows the actual grade, so the layer above a crossing stays distinct.
function stripe(k: Kit, e: Edge, color: number, width: number, y = 0.41) {
  const count = Math.max(1, Math.ceil(e.span / (e.bridge || e.raised ? 4 : 10)))
  let a = sampleAt(e, 0)
  k.at()
  for (let j = 1; j <= count; j++) {
    const b = sampleAt(e, (e.span * j) / count)
    const dx = b.x - a.x,
      dz = b.z - a.z
    k.at((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 + y, (a.z + b.z) * 0.5, Math.atan2(-dz, dx))
    k.grade(Math.atan2(b.y - a.y, Math.hypot(dx, dz)))
    k.box(0, 0, 0, Math.hypot(dx, dz, b.y - a.y) + 0.3, 0.16, width, color, 30)
    a = b
  }
}
function editLine(k: Kit, e: RoadLink, c: number) {
  const length = dist(e.a, e.b)
  k.at((e.a.x + e.b.x) / 2, 0, (e.a.z + e.b.z) / 2, e.a.x === e.b.x ? Math.PI / 2 : 0)
  for (const s of [-1, 1]) k.box(0, 0.91, 2.8 * s, length, 0.16, 0.77, c, 30)
  for (let x = 4; x < length; x += 6) k.box(x - length / 2, 0.92, 0, 3, 0.15, 0.86, c, 30)
}
export class TrafficEditor {
  tool: TrafficTool = 'heat'
  timing: Timing | 'auto' = 'balanced'
  start: Point | null = null
  flow = new TrafficFlow()
  get summary() {
    return this.flow.summary
  }
  hint = ''
  private candidate?: Mobility
  private cursor?: Point
  private link?: RoadLink
  private remove = false
  private hover?: Flow
  private focusEdge?: Edge
  private stage = -1
  private network?: object
  private sections: RoadLink[] = []
  private anchors: Point[] = []
  private lights: Node[] = []
  private refresh(g: Game) {
    const w = g.world
    this.flow.measure(w)
    if (this.network === w.network && this.stage === w.era.stage) return
    this.stage = w.era.stage
    this.network = w.network
    this.sections = streetSections(w.roads, w.mobility)
    this.anchors = []
    this.lights = w.network.nodes.filter((n) => (n.custom ? n.drives.length >= 3 : signalized(n, w.network)))
    for (let x = 360; x <= eastWall(this.stage) - 20; x += 10)
      for (let z = northWall(this.stage) + 20; z <= -424; z += 10)
        if (nearestRoad({ x, z }, this.sections, 0.01)) this.anchors.push({ x, z })
    this.focusEdge = undefined
  }
  reset(g: Game, tool: TrafficTool) {
    this.tool = tool
    this.focusEdge = undefined
    this.start = null
    g.reason = ''
    g.lastX = -1
    g.ghost = null
    if (['bridge', 'rapid', 'raised'].includes(tool) && !reclaimed(g.camera.goal, g.world.era.stage)) g.focusDistrict()
    this.inspect(g, null)
  }
  focus(g: Game, target: 'city' | 'district' | 'busy') {
    const c = g.camera
    this.refresh(g)
    this.start = null
    this.focusEdge = undefined
    g.lastX = -1
    c.keys.clear()
    if (target === 'district') g.focusDistrict()
    else if (target === 'city') {
      if (this.tool !== 'signal') this.tool = 'heat'
      Object.assign(c.goal, { x: 67, y: 0, z: -88, pitch: 1.5, yaw: 0, d: 1420 })
    } else {
      const busy = this.flow.busy
      if (!busy) return g.notify('暂时没有行驶中的车辆')
      this.tool = 'heat'
      this.locate(g, busy.edge)
    }
    g.updateGhost()
    g.change()
  }
  private locate(g: Game, e: Edge) {
    this.focusEdge = e
    const p = sampleAt(e, e.span / 2)
    const d = Math.max(100, Math.min(348, (e.span * 2.6) / Math.min(1, innerWidth / innerHeight)))
    Object.assign(g.camera.goal, { x: p.x, y: p.y, z: p.z + d * 0.091, pitch: 1.12, yaw: 0.12, d })
  }
  canExample(g: Game) {
    const { roads, mobility: m, lots } = g.world
    return (
      !lots.some(blocksBridge) &&
      (!roads.length || JSON.stringify(roads) === starter) &&
      !m.raised.length &&
      !m.rapid.length &&
      !m.bridges.length &&
      !m.signals.some(inDistrict)
    )
  }
  example(g: Game) {
    if (!this.canExample(g)) return g.notify('请在空路网或原始示例十字街上试用')
    const { roads, mobility } = trafficSample()
    mobility.signals.push(...g.world.mobility.signals)
    const lots = g.world.lots
    const reason = mobilityReason(roads, mobility, lots, fixedLights)
    if (reason) return g.notify(reason)
    for (const l of lots.filter(inDistrict)) {
      const error = check(l, lots, roads, false, mobility.raised)
      if (error) return g.notify(error)
    }
    g.commit(lots, true, roads, mobility)
    g.world.drivers.tourInterchange(g.world)
    g.save()
    g.focusDistrict()
    g.setTrafficTool('raised')
    g.notify('已接通 120 米高架 · 下方快速路与地面街道独立通行')
  }
  inspect(g: Game, p: Point | null) {
    this.refresh(g)
    const w = g.world,
      m = w.mobility
    this.candidate = this.hover = this.cursor = this.link = undefined
    this.remove = false
    this.hint = baseHints[this.tool]
    if (this.tool === 'heat') {
      let gap = Math.max(5.5, Math.min(13, g.camera.now.d * 0.012))
      if (p)
        for (const f of this.flow.readings) {
          if (!near(p, f.edge, gap)) continue
          const d = nearest(p, f.edge).gap
          if (d < gap) {
            gap = d
            this.hover = f
          }
        }
      const f = this.hover ?? (this.focusEdge ? this.flow.byEdge.get(this.focusEdge) : undefined)
      if (f) {
        const e = f.edge
        this.hint =
          (e.raised ? '潮汐高架' : e.rapid || district(sampleAt(e, e.span / 2))) +
          ' · ' +
          trafficDescription(f) +
          (f.count
            ? ' ' + Math.round(f.score) + ' · ' + Math.round(f.speed * 7.2) + ' km/h · 排队 ' + f.queue + ' 辆'
            : '')
      }
      return
    }
    if (this.tool !== 'signal' && !w.roads.length) {
      this.hint = '请先筑路，或点「示例路网」直接体验'
      return
    }
    if (this.tool === 'raised' && this.start) this.hint = '选对面街道为终点 · 跨度至少 80 米'
    if (!p) return
    if (inDistrict(p) && !reclaimed(p, this.stage)) {
      g.reason = '请先完成该区域的扩建'
      return
    }
    if (this.tool === 'signal') {
      let nearNode: Node | undefined
      let radius = Math.max(7, Math.min(15, g.camera.now.d * 0.014))
      for (const n of this.lights) {
        const d = dist(n.center, p)
        if (d < radius) {
          radius = d
          nearNode = n
        }
      }
      if (!nearNode) return
      this.cursor = nearNode.center
      const match = sameAddress(this.cursor)
      const old = m.signals.find(match)
      const plan = m.signals.filter((s) => !match(s))
      if (this.timing !== 'auto') plan.push({ ...this.cursor, mode: this.timing })
      const ew = greenEnd(nearNode, true, w.network)
      const ns = greenEnd(nearNode, false, w.network) - ew - 1
      const now = signalized(nearNode, w.network) ? '东西 ' + ew + ' 秒 · 南北 ' + ns + ' 秒' : '让行路口'
      this.hint = now + ' → ' + names[this.timing]
      if ((old?.mode ?? 'auto') !== this.timing) this.candidate = { ...m, signals: plan }
      return
    }
    if (!inDistrict(p)) return
    if (this.tool === 'bridge') {
      const q = snapPoint(p)
      if (!this.anchors.some(sameAddress(q))) return
      this.cursor = q
      if (m.rapid.some((e) => samePoint(q, e.a) || samePoint(q, e.b))) {
        g.reason = '快速路两端需要天桥，请先恢复普通街道'
        return
      }
      this.remove = hasDeck(m, q)
      const bridges = this.remove ? m.bridges.filter((b) => !samePoint(b, q)) : [...m.bridges, q]
      this.candidate = { ...m, bridges }
      this.hint = this.remove ? '拆除人行天桥，恢复平面过街' : '建造四角直梯天桥，行人从桥上过街'
    } else if (this.tool === 'rapid') {
      const e = nearestRoad(p, this.sections)
      if (!e) return
      this.link = e
      this.remove = isRapid(m, e)
      this.candidate = toggleRapid(m, w.roads, e)
      this.hint = dist(e.a, e.b) + ' 米 · ' + (this.remove ? '恢复普通街道' : '升级快速路 · 两端配置天桥')
    } else {
      const existing = nearestRoad(p, m.raised, 4.8)
      if (existing && !this.start && Math.min(dist(p, existing.a), dist(p, existing.b)) > 8) {
        this.link = existing
        this.remove = true
        this.candidate = { ...m, raised: m.raised.filter((e) => e !== existing) }
        this.hint = '点击拆除高架，保留下方街道'
      } else {
        const q = snapPoint(p)
        if (!permitted(q, this.stage)) {
          g.reason = '请在已开放的道路网格内建造高架'
          return
        }
        if (!this.start) {
          if (!this.anchors.some(sameAddress(q))) return
          this.cursor = q
          this.hint = '点此设为高架起点'
          return
        }
        this.cursor = q
        if (samePoint(q, this.start)) {
          this.hint = '再点起点取消'
          return
        }
        if (this.start.x !== q.x && this.start.z !== q.z) {
          g.reason = '请选择正对的街道网格点'
          return
        }
        this.link = sortedLink(this.start, q)
        this.candidate = { ...m, raised: [...m.raised, this.link] }
        this.hint = '建造 ' + dist(q, this.start) + ' 米双向高架'
      }
    }
    if (this.candidate) g.reason = mobilityReason(w.roads, this.candidate, w.lots, fixedLights)
  }
  click(g: Game) {
    if (g.reason) return g.notify(g.reason)
    if (this.tool === 'heat' && this.hover) {
      this.locate(g, this.hover.edge)
      g.lastX = -1
    } else if (this.candidate) {
      const message = this.hint
      this.start = null
      g.commit(g.world.lots, true, g.world.roads, this.candidate)
      g.notify(message)
      g.lastX = -1
    } else if (this.tool === 'raised' && this.cursor) {
      this.start = this.start ? null : this.cursor
      g.lastX = -1
    } else return g.notify(this.tool === 'signal' && this.cursor ? '该路口已采用此配时' : this.hint)
    g.updateGhost()
    g.change()
  }
  draw(k: Kit, g: Game) {
    const w = g.world
    const emphasis = g.reason || this.remove ? coral : gold
    if (this.tool === 'heat') {
      const w0 = Math.max(1.3, Math.min(4.6, g.camera.now.d * 0.006))
      for (const f of this.flow.readings) {
        const focused = f === this.hover || (!this.hover && f.edge === this.focusEdge)
        stripe(k, f.edge, trafficColor(f), focused ? w0 * 1.6 : w0)
        if (focused)
          marker(k, sampleAt(f.edge, f.edge.span / 2), gold, w0 * 2.4, sampleAt(f.edge, f.edge.span / 2).y + 1)
      }
      return
    }
    if (this.tool === 'signal') {
      const d = Math.min(14, Math.max(5, g.camera.now.d * 0.014))
      for (const n of this.lights) {
        const active = this.cursor && samePoint(this.cursor, n.center)
        const mode = w.mobility.signals.find(sameAddress(n.center))?.mode
        marker(
          k,
          n.center,
          active ? gold : mode ? mint : signalized(n, w.network) ? 0xfff8de : 0x7d99b4,
          d * (active ? 1.22 : 1),
          n.footbridge ? 4.5 : 0.5,
        )
        if (mode === 'east' || mode === 'north') {
          k.box(0, 0.38, 0, mode === 'east' ? d * 1.5 : 1.8, 0.1, mode === 'north' ? d * 1.5 : 1.8, mint, 30)
        }
      }
      return
    }
    for (const e of w.network.edges) {
      if (!e.custom) continue
      if (e.raised) stripe(k, e, purple, 1.5)
      else if (e.rapid) stripe(k, e, mint, 1.6)
      else if (this.tool === 'rapid' && !e.bridge) stripe(k, e, 0xbee8ff, 1.05)
    }
    if (this.tool === 'bridge' || this.tool === 'raised') {
      for (const p of this.anchors) {
        const active = this.cursor && samePoint(this.cursor, p),
          deck = hasDeck(w.mobility, p)
        const chosen = active || (this.start && samePoint(this.start, p))
        const aligned = this.start && (this.start.x === p.x || this.start.z === p.z)
        marker(
          k,
          p,
          chosen ? emphasis : deck ? gold : aligned ? mint : 0xc9fff2,
          chosen ? 6.6 : deck || aligned ? 4.5 : 2.75,
          deck ? 4.4 : 0.5,
        )
      }
    }
    if (this.link) editLine(k, this.link, emphasis)
  }
}

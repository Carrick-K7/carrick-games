import { blocksBridge, check, makeLot, size, type Lot } from './city.ts'
import { zoneLot } from './growth.ts'
import type { Game } from './game.ts'
import type { Kit } from './kit.ts'
import { dist, type Point } from './math.ts'
import { mobilityReason, type Mobility } from './mobility.ts'
import { fixedLights } from './trafficFlow.ts'
import {
  eastWall,
  northWall,
  permitted,
  reclaimed,
  canStart,
  closestPad,
  endPoint,
  eraseStreet,
  frontages,
  gate,
  inDistrict,
  layStreet,
  nearestRoad,
  onGrid,
  sampleStreets,
  snapPoint,
  type Frontage,
  type PlanTool,
  type RoadLink,
} from './planning.ts'

const aqua = 0x16f0dc,
  sand = 0xffd356,
  danger = 0xff6551
const zoneColor = { home: 0x4de59b, business: 0x48cfff, office: 0xffbf44, park: 0xc9ef5a }
const nextId = (lots: Lot[]) => Math.max(0, ...lots.map((l) => l.id)) + 1
const blocked = '白石溪桥头有旧建筑，请先移开再通车'

function line(k: Kit, { a, b }: RoadLink, c: number) {
  k.at((a.x + b.x) / 2, 0, (a.z + b.z) / 2, a.x === b.x ? Math.PI / 2 : 0)
  const width = dist(a, b)
  for (const side of [-1, 1]) k.box(0, 0.29, 4.7 * side, width, 0.1, 0.65, c, 10)
  for (let x = 2; x < width; x += 5) k.box(x - width / 2, 0.31, 0, 3, 0.1, 0.68, c, 10)
}

function mark(k: Kit, p: Point, c: number, r: number) {
  k.at(p.x, 0, p.z)
  k.cyl(0, 0.34, 0, r, 0.2, c, 10)
  k.cyl(0, 0.46, 0, r * 0.65, 0.1, 0x14464a, 10)
  k.cyl(0, 0.54, 0, r * 0.34, 0.1, c, 10)
}

export class Blueprint {
  tool: PlanTool = 'road'
  start: Point | null = null
  hint = ''
  private cursor: Point | null = null
  private erase: Lot | null = null
  private segment?: RoadLink
  private candidate?: readonly RoadLink[]
  private pads: Frontage[] = []
  private cachedLots?: Lot[]
  private cachedRoads?: readonly RoadLink[]
  private cachedMobility?: Mobility
  private points: Point[] = []
  private stage = -1
  private blocked = false
  reset(g: Game, tool: PlanTool = 'road') {
    this.tool = tool
    this.start = null
    g.lastX = -1
    g.reason = ''
    g.ghost = null
    this.inspect(g, null)
  }
  private refresh(g: Game) {
    const { lots, roads } = g.world
    if (this.stage === g.world.era.stage && this.cachedLots === lots && this.cachedRoads === roads && this.cachedMobility === g.world.mobility) return
    this.stage = g.world.era.stage
    this.cachedLots = lots
    this.cachedRoads = roads
    this.cachedMobility = g.world.mobility
    this.pads = frontages(roads, lots, g.world.mobility.raised).filter((p) => reclaimed(p, this.stage))
    this.blocked = lots.some(blocksBridge)
    this.points = []
    for (let x = 360; x <= eastWall(this.stage) - 20; x += 10)
      for (let z = northWall(this.stage) + 20; z <= -424; z += 10) if (canStart({ x, z }, roads)) this.points.push({ x, z })
  }
  inspect(g: Game, p: Point | null) {
    const { lots, roads } = g.world
    this.refresh(g)
    this.cursor = this.erase = null
    this.segment = this.candidate = undefined
    this.hint = ''
    if (p && inDistrict(p) && !reclaimed(p, this.stage)) {
      g.reason = p.z < northWall(this.stage) ? '完成第二次扩建后开放北岸' : '完成首次扩建后开放东岸'
      return
    }
    if (this.blocked) {
      g.reason = blocked
      return
    }
    if (this.tool === 'road') {
      this.hint = this.start
        ? '沿横向或纵向点终点 · 每格 10 米，至少两格'
        : roads.length
          ? '点道路上的青色圆点起笔 · 交叉自动连通'
          : '先点西侧金色桥头，再向东铺设第一条街'
      if (!p || !inDistrict(p)) return
      const cursor = this.start ? endPoint(this.start, p) : snapPoint(p)
      if (!onGrid(cursor) || !permitted(cursor, this.stage)) {
        g.reason = '请在网格内修路，岸边保留步道'
        return
      }
      this.cursor = cursor
      if (!this.start) {
        if (!canStart(cursor, roads))
          g.reason = roads.length ? '请从已有街道上的圆点出发' : '请先点西侧金色桥头'
        return
      }
      const length = dist(this.start, cursor)
      if (length === 0) {
        this.hint = '点下一处延伸道路 · 再点起点取消'
        return
      }
      this.segment = { a: this.start, b: cursor }
      const result = layStreet(roads, lots, this.start, cursor, this.stage)
      g.reason = result.reason || mobilityReason(result.roads, g.world.mobility, lots, fixedLights)
      this.candidate = result.roads
      this.hint = length + ' 米 · 点击铺设并继续延伸'
      return
    }
    if (this.tool === 'erase') {
      this.hint = '点地块或街段拆除 · 改道时先接通新路'
      if (!p || !inDistrict(p)) return
      this.erase =
        lots.find((l) => Math.max(Math.abs(l.x - p.x), Math.abs(l.z - p.z)) <= size(l) / 2 + 1) ?? null
      if (this.erase) {
        this.hint = '拆除地块 · 可撤销'
        return
      }
      this.segment = nearestRoad(p, roads)
      if (!this.segment) return
      const result = eraseStreet(roads, lots, this.segment)
      g.reason = result.reason || mobilityReason(result.roads, g.world.mobility, lots, fixedLights)
      this.candidate = result.roads
      this.hint = '拆除 ' + dist(this.segment.a, this.segment.b) + ' 米街段 · 可撤销'
      return
    }
    this.hint = this.pads.length
      ? this.tool === 'park'
        ? '点临街空地建设公园'
        : g.world.stable
          ? '可划分用地，稳定生活期间暂停施工'
          : g.world.growth
            ? '点临街空地划分用地 · 开工后可查看进度'
            : '自动发展已暂停，开启后地块开始施工'
      : '请先延伸道路，增加沿街地块'
    if (!p || !inDistrict(p)) return
    const pad = closestPad(p, this.pads)
    if (!pad) return
    const { x, z, turn } = pad,
      id = nextId(lots)
    g.ghost = this.tool === 'park' ? makeLot('park', x, z, id, turn) : zoneLot(this.tool, x, z, id, turn)
    g.reason = check(g.ghost, lots, roads, false, g.world.mobility.raised)
  }
  click(g: Game) {
    if (g.reason) return g.notify(g.reason)
    const { lots } = g.world
    if (this.tool === 'road') {
      const point = this.cursor
      if (!point) return g.notify(this.hint)
      if (this.start && this.candidate) {
        const length = dist(this.start, point)
        this.start = point
        g.commit(lots, true, this.candidate)
        g.notify('铺设 ' + length + ' 米 · 可继续延伸或选择沿街用地')
      } else {
        this.start = this.start ? null : point
      }
    } else if (this.tool === 'erase') {
      if (this.erase) g.commit(lots.filter((l) => l !== this.erase))
      else if (this.candidate) g.commit(lots, true, this.candidate)
      else return g.notify(this.hint)
      g.notify('已拆除 · 可撤销')
    } else if (g.ghost) {
      g.commit([...lots, g.ghost])
      g.notify(this.tool === 'park' ? '口袋公园已开放' : '已划定地块 · 可在浏览模式查看进度')
    } else return g.notify(this.hint)
    g.lastX = -1
    g.updateGhost()
    g.change()
  }
  example(g: Game) {
    if (g.world.roads.length) return g.notify('空路网才能创建示例街区')
    if (g.world.lots.some(blocksBridge)) return g.notify(blocked)
    const roads = sampleStreets(),
      lots = [...g.world.lots]
    const pads = frontages(roads, lots)
    const items = [
      ['home', 385, -494.5],
      ['home', 395, -494.5],
      ['business', 385, -473.5],
      ['park', 395, -473.5],
      ['office', 445, -494.5],
    ] as const
    for (const [zone, x, z] of items) {
      const id = nextId(lots),
        turn = closestPad({ x, z }, pads)!.turn
      const l = zone === 'park' ? makeLot(zone, x, z, id, turn) : zoneLot(zone, x, z, id, turn)
      const error = check(l, lots, roads)
      if (error) return g.notify(error)
      lots.push(l)
    }
    this.start = null
    g.commit(lots, true, roads)
    g.setPlanTool('home')
    g.notify(
      g.world.stable
        ? '十字街已通车 · 稳定生活期间暂停施工'
        : g.world.growth
          ? '十字街已通车 · 住宅、商铺与办公楼将陆续建成'
          : '十字街已通车 · 开启自动发展后将开工',
    )
  }
  draw(k: Kit, time: number, reason: string) {
    if (this.tool === 'road') {
      k.at()
      for (let x = 360; x <= eastWall(this.stage) - 20; x += 10)
        for (let z = northWall(this.stage) + 20; z <= -424; z += 10) {
          const hot = this.start && (x === this.start.x || z === this.start.z)
          const w = hot ? 1.52 : 0.74
          k.box(x, 0.25, z, w, 0.1, w, hot ? sand : 0xdffff5, 10)
        }
      for (const p of this.points)
        if (dist(p, this.start ?? gate) && (!this.cursor || dist(p, this.cursor))) mark(k, p, aqua, 3.35)
      const pulse = Math.cos(time * 4)
      if (this.start) mark(k, this.start, sand, 6.7 + pulse)
      else {
        mark(k, gate, sand, 8.8 + pulse)
        if (this.points.length === 1) {
          k.at(gate.x, 0, gate.z)
          for (const s of [-1, 1]) k.box(9 + pulse, 0.38, s * 1.4, 5, 0.08, 1.3, sand, 10, (s * Math.PI) / 4)
        }
      }
      if (this.cursor && dist(this.cursor, this.start ?? gate))
        mark(k, this.cursor, reason ? danger : sand, 5.5)
    } else if (this.tool !== 'erase') {
      for (const p of this.pads) {
        k.at(p.x, 0, p.z, (p.turn * Math.PI) / 2)
        const color = zoneColor[this.tool]
        for (const s of [-1, 1]) {
          k.box(s * 4, 0.22, 0, 0.45, 0.1, 8.4, color, 10)
          k.box(0, 0.22, s * 4, 8.4, 0.1, 0.45, color, 10)
        }
        k.box(0, 0.25, 3.68, 2.7, 0.16, 1.1, 0xfff8e8, 10)
      }
    } else if (this.erase) {
      const l = this.erase,
        height = l.growth && l.growth.progress < 1 ? 0.6 : l.h + 1
      k.at(l.x, height, l.z)
      for (const s of [-1, 1]) k.box(0, 0, 0, size(l) * 1.4, 0.2, 1.06, danger, 10, (s * Math.PI) / 4)
    }
    if (this.segment) line(k, this.segment, this.tool === 'erase' || reason ? danger : aqua)
  }
}

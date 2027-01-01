import { linkZ } from './places.ts'
import { machine } from './works.ts'
import { hit } from './leisure.ts'
import { reefArt } from './oceanArt.ts'
import { Section } from './sectionView.ts'
import { hasSection } from './sectionRooms.ts'
import { isSite } from './quarters.ts'
import { blocksBridge, landmark } from './city.ts'
import { Blueprint } from './blueprint.ts'
import { TrafficEditor, type TrafficTool } from './trafficEditor.ts'
import { normalizeRapid, type Mobility } from './mobility.ts'
import { inDistrict, type RoadLink, type PlanTool } from './planning.ts'
import { annex } from './annex.ts'
import { charters } from './era.ts'
import { districtStreets, districtTerrain } from './districtArt.ts'
import { arena, carousel } from './rides.ts'
import { toGrid, project, zoneYaw, lotAngle } from './curves.ts'
import { isCoffee, titleOf, design } from './designs.ts'
import { type Zone } from './city.ts'
import { zoneLot } from './growth.ts'
import { BlockGrid } from './street.ts'
import { Footpaths } from './footpaths.ts'
import { Display } from './renderer.ts'
import { CameraRig, isLot, type Target } from './camera.ts'
import { Soundscape } from './audio.ts'
import { landscape } from './landscape.ts'
import { building } from './architecture.ts'
import type { Simulation, Person, Car } from './simulation.ts'
import { carLength } from './fleet.ts'
import { CourierGround } from './courierGround.ts'
import { move } from './motion.ts'
import { WindowLights } from './windowLights.ts'
import { setRoomLights, petPatch } from './roomLight.ts'
import { atmosphere } from './atmosphere.ts'
import { Kit } from './kit.ts'
import { available, check, makeLot, size, plans, type Lot, type Kind } from './city.ts'
import { snapshot, read, write, fresh, restoreCity, type State } from './save.ts'
export type Tool = 'browse' | 'build' | 'move' | 'remove' | 'plan' | 'traffic'
type Edit = { lots: Lot[]; roads: readonly RoadLink[]; mobility: Mobility }
import { softwarePresenter } from './presentation.ts'
const qa = new URLSearchParams(location.search).has('qa')
function localStorageSafe(report: string) {
  try {
    localStorage.setItem('carrick.tiny.perf', report)
  } catch {}
}
export class Game {
  reef?: Kit
  section?: Section
  openSection(lot: Lot, j = 0, floor = 0) {
    if (!hasSection(lot)) return
    this.closeSection()
    const c = this.camera
    if (c.street || c.tour || c.following || c.seat || c.airwatch || c.activity || this.selected !== lot) {
      c.focus(lot)
      c.frameLot(lot, this.world.lots)
      c.update(0, this.world, true)
    }
    c.keys.clear()
    this.selected = lot
    this.section = new Section(lot, j, floor)
    this.change()
  }
  closeSection() {
    if (!this.section) return
    this.section.dispose()
    if (this.canvas?.style) this.canvas.style.cursor = ''
    this.section = undefined
    this.camera.keys.clear()
    this.display.dirty = true
  }
  display: Display
  camera: CameraRig
  sound = new Soundscape()
  world: Simulation
  private buildings = new BlockGrid()
  private windows!: WindowLights
  private growthWindows!: WindowLights
  zone: Zone | null = null
  private streetscape: Kit
  private deliveryFloor?: CourierGround
  evolving: Kit
  growthRevision = 0
  scene: Kit
  streets: Kit
  plan = new Blueprint()
  traffic = new TrafficEditor()
  private quayStage = -1
  private lastStreets?: readonly RoadLink[]
  private lastMobility?: Mobility
  private bridgeOpen = false
  dynamic: Kit
  preview: Kit
  light: ReturnType<typeof atmosphere>
  tool: Tool = 'browse'
  selected: Target | null = null
  kind: Kind | null = null
  moving: Lot | null = null
  turn = 0
  pads: { x: number; z: number }[] = []
  padId = 0
  ghost: Lot | null = null
  reason = ''
  stars = new Set<number>()
  prev: Edit[] = []
  next: Edit[] = []
  lastX = -1
  lastY = 0
  stamp = 0
  needsSave = false
  autoOk = true
  // A fixed-size local sample, measured from browser frame presentation timestamps.
  bench: number[] = []
  timing = false
  benchmarkElapsed = 0
  report = ''
  tourBench?: { step: number; quality: number; speed: number; wait: number; results: string[]; dof: number }
  startTourBench() {
    if (this.tourBench) return
    this.mode('browse')
    const d = this.display
    this.timing = false
    this.tourBench = {
      step: 0,
      quality: d.level,
      speed: this.world.speed,
      wait: 1,
      results: [],
      dof: d.fx.dof.value,
    }
    d.testing1080 = true
    this.canvas.style.objectFit = 'contain'
    d.fx.dof.value = 1
    d.resize(2)
    this.world.speed = 1
    this.benchView()
  }
  benchView() {
    const test = this.tourBench!,
      n = test.step
    this.bench = []
    test.wait = 1
    this.benchmarkElapsed = 0
    const cafe = this.world.lots.find(isCoffee)
    if (n === 0) this.camera.reset()
    if (n === 1) this.camera.fly(22)
    if (n === 2) {
      if (cafe) this.camera.explore(this.world).arrive(cafe)
      else this.camera.explore(this.world).terminal()
    }
    if (n === 3) this.camera.fly(5)
    this.camera.update(0, this.world, true)
    this.change()
    this.notify(
      '1080p 高画质 · ' +
        (n + 1) +
        '/4 · ' +
        ['海湾', '鸟瞰', cafe ? '咖啡馆' : '航站楼', '空港'][n] +
        ' · Esc 停止',
      5600,
    )
  }
  endTourBench(complete = false) {
    const test = this.tourBench
    if (!test) return
    this.tourBench = undefined
    this.world.speed = test.speed
    this.display.testing1080 = false
    this.canvas.style.objectFit = ''
    this.display.fx.dof.value = test.dof
    this.display.resize(test.quality)
    this.camera.reset()
    this.bench = []
    this.benchmarkElapsed = 0
    this.change()
    if (complete) {
      this.report = '1920×1080 高画质 · 平均 FPS / 1% 低帧 / P95 帧耗时　' + test.results.join('　')
      localStorageSafe(this.report)
      this.notify('巡测完成 · 在设置的性能栏查看四个机位的结果', 5200)
    } else this.notify('巡测已停止')
  }
  startBench() {
    this.bench = []
    this.timing = true
    this.benchmarkElapsed = 0
    this.report = ''
  }
  record(dt: number) {
    const test = this.tourBench
    if ((!this.timing && !test) || dt <= 0) return
    if (test && (test.wait -= dt) > 0) return
    this.benchmarkElapsed += dt
    this.bench.push(dt)
    if (this.benchmarkElapsed >= (test ? 5 : 15)) {
      const sorted = this.bench.slice().sort((a, b) => a - b)
      const low = sorted.slice(-Math.ceil(0.01 * sorted.length))
      const mean = sorted.length / this.benchmarkElapsed,
        bottom = low.length / low.reduce((s, d) => s + d, 0)
      const pct = (q: number) => (1000 * sorted[Math.ceil(q * sorted.length) - 1]).toFixed(2)
      if (test) {
        const name = ['海湾', '鸟瞰', this.world.lots.some(isCoffee) ? '咖啡馆' : '航站楼', '空港'][test.step]
        test.results.push(
          name + ' ' + mean.toFixed(1) + ' / ' + bottom.toFixed(1) + ' / ' + pct(0.95) + ' ms',
        )
        if (++test.step === 4) this.endTourBench(true)
        else this.benchView()
        return
      }
      const size = this.canvas.width + '×' + this.canvas.height
      this.report =
        size +
        ' · ' +
        ['流畅', '均衡', '高画质'][this.display.level] +
        ' · 平均 ' +
        mean.toFixed(1) +
        ' FPS · 1% 低帧 ' +
        bottom.toFixed(1) +
        ' FPS · P95 ' +
        pct(0.95) +
        ' ms · P99 ' +
        pct(0.99) +
        ' ms'
      localStorageSafe(this.report)
      this.notify(this.report, 8500)
      this.timing = false
    }
  }
  fps = 0
  frames = 0
  elapsed = 0
  first = 0
  qualityHint = false
  gpuName = ''
  change = () => {}
  tick = () => {}
  showStation: (i: number) => void = () => {}
  notify: (s: string, ms?: number) => void = () => {}
  escape = () => {}
  constructor(
    public canvas: HTMLCanvasElement,
    initial?: State,
    preview?: Simulation,
  ) {
    const d = (this.display = new Display(canvas))
    this.camera = new CameraRig(d.cam)
    const s = initial || read() || fresh()
    const gl = d.r.getContext(),
      ext = gl.getExtension('WEBGL_debug_renderer_info')
    try {
      this.report = localStorage.getItem('carrick.tiny.perf') || ''
    } catch {}
    this.gpuName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'WebGL 2'
    this.qualityHint = !!(
      ext && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    )
    if (this.qualityHint && !qa && !s.stamp) s.quality = 0
    if (qa) s.quality = new URLSearchParams(location.search).get('quality') === '2' ? 2 : 1
    d.resize(s.quality)
    d.fx.dof.value = Number(s.dof)
    this.world = preview ?? restoreCity(s)
    this.stars = new Set(s.favorites)
    const map = this.streetscape = d.kit(false, true)
    landscape(map, true)
    this.camera.blocks = new BlockGrid(map)
    this.evolving = d.kit(false, true)
    this.light = atmosphere(d, map)
    this.scene = d.kit(false, true)
    this.streets = d.kit(false, true)
    this.dynamic = d.kit(true)
    this.preview = d.kit(true)
    this.rebuild()
    this.camera.update(0, this.world, true)
  }
  state() {
    return snapshot(
      this.world,
      this.stars,
      this.tourBench?.quality ?? this.display.level,
      !!(this.tourBench?.dof ?? this.display.fx.dof.value),
    )
  }
  save(slot = 'auto') {
    const ok = write(this.state(), slot)
    if (slot === 'auto') {
      this.autoOk = ok
      this.needsSave = false
    }
    return ok
  }
  load(s: State) {
    this.closeSection()
    this.zone = null
    this.growthRevision = 0
    this.ghost = null
    this.tool = 'browse'
    this.selected = this.kind = this.moving = null
    this.prev = []
    this.next = []
    this.stars = new Set(s.favorites)
    this.world = restoreCity(s)
    this.plan.reset(this)
    if (s.quality !== this.display.level) this.display.resize(s.quality)
    this.display.fx.dof.value = Number(s.dof)
    this.camera.reset()
    this.rebuild()
    this.save()
    this.change()
  }
  rebuild() {
    this.rebuildStreets()
    const k = this.scene
    k.reset()
    this.windows = new WindowLights()
    for (const lot of this.world.lots) if (!lot.growth && lot.id !== this.moving?.id) this.windows.draw(k, lot, building)
    this.buildings = new BlockGrid(k)
    k.flush()
    this.windows.bind(k)
    this.rebuildGrowth()
  }
  rebuildStreets() {
    const { roads, lots } = this.world
    const open = !lots.some(blocksBridge)
    if (this.quayStage === this.world.era.stage && this.lastStreets === roads && this.bridgeOpen === open && this.lastMobility === this.world.mobility) return
    this.quayStage = this.world.era.stage
    this.display.setShore(this.quayStage)
    this.lastStreets = roads
    this.lastMobility = this.world.mobility
    this.bridgeOpen = open
    const k = this.streets
    k.reset()
    districtTerrain(k, this.quayStage)
    districtStreets(k, this.world, open)
    this.light.streets(k,this.world.network)
    this.camera.blocks.overlay = new BlockGrid(k)
    k.flush()
  }
  rebuildGrowth() {
    this.growthRevision = this.world.revision
    const k = this.evolving
    k.reset()
    this.growthWindows = new WindowLights()
    for (const lot of this.world.lots) if (lot.growth && lot.id !== this.moving?.id) this.growthWindows.draw(k, lot, building)
    this.world.footpaths = new Footpaths([this.camera.blocks, this.buildings, new BlockGrid(k)])
    k.flush()
    this.growthWindows.bind(k)
    this.deliveryFloor = new CourierGround([this.streetscape,this.streets,this.scene,k])
    this.display.dirty = true
    this.needsSave = true
  }
  commit(lots: Lot[], record = true, roads = this.world.roads, mobility = this.world.mobility) {
    this.closeSection()
    const old = this.world
    if (record) {
      this.prev.push({ lots: old.lots, roads: old.roads, mobility: old.mobility })
      if (this.prev.length > 80) this.prev.shift()
      this.next = []
    }
    const sameBuildings = !this.moving && lots === old.lots
    this.selected = this.moving = null
    if (sameBuildings && roads === old.roads && mobility !== old.mobility &&
        mobility.rapid === old.mobility.rapid && mobility.bridges === old.mobility.bridges &&
        mobility.raised === old.mobility.raised) {
      old.retime(mobility)
    } else if (roads !== old.roads || mobility !== old.mobility) {
      if (this.camera.following || this.camera.street || this.camera.activity || this.camera.seat) this.camera.stop()
      const w = restoreCity({ ...this.state(), buildings: lots, roads, mobility: normalizeRapid(roads, mobility) }, old)
      w.speed = old.speed
      w.t = old.t
      this.world = w
    } else old.connect(lots)
    if (sameBuildings) {
      this.rebuildStreets()
      this.rebuildGrowth()
    } else this.rebuild()
    if (this.tool === 'plan' && !roads.length) this.plan.reset(this)
    this.save()
    this.change()
  }
  undo(redo = false) {
    const before = redo ? this.next : this.prev,
      after = redo ? this.prev : this.next
    if (!before.length) return
    after.push({ lots: this.world.lots, roads: this.world.roads, mobility: this.world.mobility })
    const edit = before.pop()!
    this.commit(edit.lots, false, edit.roads, edit.mobility)
    if (this.tool === 'plan') this.setPlanTool(this.plan.tool)
    if (this.tool === 'traffic') this.setTrafficTool(this.traffic.tool)
    if (this.kind) this.hints()
    this.notify(redo ? '已重做' : '已撤销')
  }
  expandCity(build: boolean) {
    const w = this.world
    if (w.stable) return '请在偏好设置切回持续演进后再扩建'
    const project = charters[w.era.stage]
    if (!project) return '所有城区均已开放'
    if (w.money.balance < project.cost) return '市政结余不足，请先积累税收'
    const plan = build ? annex(w, w.era.stage + 1) : null
    if (plan && !plan.count) return '没有可用通道。可先扩建空地，再自行铺路'
    this.mode('browse')
    w.era.begin(w)
    w.money.invest(project.cost)
    w.era.stage++
    // The shoreline is permanent. Undo applies only to the optional block,
    // just as when placing a district by hand.
    if (plan) this.commit(plan.lots, true, plan.roads)
    else {
      this.rebuildStreets()
      this.rebuildGrowth()
      this.save()
      this.change()
    }
    this.visitDistrict(w.era.stage)
    return project.name + '已开放 · ' + (plan ? '新增 ' + plan.count + ' 个地块' : '按 L 自行铺路')
  }
  visitDistrict(stage: number) {
    const project = charters[stage - 1]
    if (!project || stage > this.world.era.stage) return
    const {x,z} = project
    Object.assign(this.camera.goal, { x, z, y: 3, pitch: 0.73, yaw: stage === 1 ? -1.1 : 0.24, d: 134 })
    this.camera.keys.clear()
  }
  focusDistrict() {
    const ratio = innerWidth / innerHeight
    const stage = this.world.era.stage
    const d = Math.max(338, (stage ? 390 : 284) / ratio, (stage === 2 ? 278 : 216) / Math.max(0.38, 1 - 283 / innerHeight))
    Object.assign(this.camera.goal, { x: stage ? 480 : 440, z: (stage === 2 ? -524 : -494) + d * 0.097, y: 0, pitch: 1.31, yaw: 0, d })
    this.camera.keys.clear()
  }
  beginTraffic() {
    const here = this.tool === 'plan' || !!this.world.roads.length
    this.traffic.reset(this, 'heat')
    this.mode('traffic')
    this.traffic.focus(this, here ? 'district' : 'city')
    this.change()
  }
  setTrafficTool(tool: TrafficTool) {
    if (this.tool !== 'traffic') return
    this.traffic.reset(this, tool)
    this.change()
  }
  trafficExample() {
    if (this.tool === 'traffic') this.traffic.example(this)
  }
  beginPlan() {
    this.plan.reset(this)
    this.mode('plan')
    this.focusDistrict()
    this.change()
  }
  setPlanTool(tool: PlanTool) {
    if (this.tool !== 'plan') return
    this.plan.reset(this, this.world.roads.length ? tool : 'road')
    this.change()
  }
  planExample() {
    if (this.tool === 'plan') this.plan.example(this)
  }
  mode(tool: Tool, keep?: Lot) {
    this.closeSection()
    if (this.camera.street || this.camera.activity) this.camera.stop()
    if (this.camera.seat) this.camera.reset()
    else if (this.camera.tour || this.camera.airwatch || this.camera.following) this.camera.stop()
    const rebuild = this.moving || keep
    this.selected = null
    this.kind = null
    this.zone = null
    this.moving = keep || null
    this.ghost = null
    this.reason = ''
    this.turn = keep?.turn || 0
    this.tool = tool
    if (rebuild) this.rebuild()
    if (tool !== 'browse') {
      this.camera.goal.y = 1
      this.camera.goal.pitch = Math.max(0.85, this.camera.goal.pitch)
    }
    this.change()
  }
  follow(item: Target) {
    this.mode('browse')
    this.selected = item
    this.camera.focus(item)
    if (isLot(item)) this.camera.frameLot(item, this.world.lots)
    this.change()
  }
  rotate() {
    const target =
      this.moving?.kind || this.kind || (this.selected && isLot(this.selected) ? this.selected.kind : '')
    if (target && isSite(target)) {
      this.notify('片区沿专属地块和出入口布置')
      return
    }
    if (this.moving || this.kind) {
      this.turn = (this.turn + 1) % 4
      this.updateGhost()
      this.change()
    } else if (this.selected && isLot(this.selected)) {
      const lot = this.selected,
        updated = { ...lot, turn: (lot.turn + 1) % 4 }
      this.commit(this.world.lots.map((l) => (l === lot ? updated : l)))
      this.selected = updated
      this.change()
    }
  }
  hints() {
    const kind = this.moving?.kind || this.kind
    this.pads = kind ? available(kind, this.world.lots, this.moving?.id, this.world.roads, this.world.mobility.raised) : []
    this.padId = 0
  }
  findPad() {
    if (!this.pads.length) {
      this.notify('暂无合适空地，可移动或拆除现有建筑')
      return
    }
    const p = this.pads[this.padId++ % this.pads.length]
    Object.assign(this.camera.goal, { x: p.x, y: 0, z: p.z + 2, pitch: 1.04, d: 56, yaw: 0.24 })
  }
  updateGhost() {
    const l = this.moving,
      kind = l?.kind || this.kind
    this.ghost = null
    this.reason = ''
    if (this.tool === 'traffic') {
      this.traffic.inspect(this, this.lastX < 0 ? null : this.camera.ground(this.lastX, this.lastY))
      return
    }
    if (this.tool === 'plan') {
      this.plan.inspect(this, this.lastX < 0 ? null : this.camera.ground(this.lastX, this.lastY))
      return
    }
    if (!kind || this.lastX < 0) return
    const p = this.camera.ground(this.lastX, this.lastY)
    if (!p) return
    const lots = this.world.lots
    if (isSite(kind)) {
      const site = landmark(kind)
      if (Math.hypot(site.x - p.x, site.z - p.z) > size(site) * 0.85) return
      this.ghost = { ...site, id: Math.max(0, ...lots.map((l) => l.id)) + 1 }
      this.reason = check(this.ghost, lots)
      return
    }
    const g = toGrid(p)
    let x = Math.round(g.x * 2) * 0.5,
      z = Math.round(g.z * 2) * 0.5
    const grid = (t: number, start: number) => {
      const data = [15]
      if (plans[kind][1] < 10) data.unshift(10.25, 19.75)
      const s = start + Math.floor((t - start) / 30) * 30
      for (let a of data)
        if (Math.abs(s + a - t) < (a === 15 && plans[kind][1] >= 10 ? 5 : 1.85)) return s + a
      return t
    }
    if (z > -224 && (x < 1 || x > 38)) {
      x = grid(x, x < 1 ? -120 : 69)
      z = grid(z, -76)
    }
    if (zoneYaw(p) && z >= -90) return
    ;({ x, z } = project({ x, z }))
    for (let pad of this.pads)
      if (Math.abs(p.x - pad.x) < plans[kind][1] * 0.55 && Math.abs(p.z - pad.z) < plans[kind][1] * 0.55) {
        x = pad.x
        z = pad.z
        break
      }
    this.ghost = l
      ? { ...l, axis: undefined, x, z, turn: this.turn }
      : makeLot(kind, x, z, Math.max(0, ...lots.map((l) => l.id)) + 1, this.turn)
    this.reason = check(this.ghost, lots, this.world.roads, false, this.world.mobility.raised)
    if (x > 275 && Math.abs(z - linkZ(x)) < 5 + size(this.ghost) * 0.65)
      this.reason = '请避开澄光大桥和人行道'
    if (this.zone && !l) this.ghost = zoneLot(this.zone, x, z, this.ghost.id, this.turn)
    if (!l && !this.turn && inDistrict(this.ghost)) {
      const pad = this.pads.find((q) => q.x === x && q.z === z)
      if (pad && 'turn' in pad && typeof pad.turn === 'number') this.ghost.turn = pad.turn
    }
    if (!l && this.ghost.kind === 'shop') {
      const occupied = lots.some((b) => b.kind === 'shop' && design(b) === 0)
      this.ghost.design = occupied ? design(this.ghost) || 1 : 0
    }
    if (
      !this.reason &&
      z > -224 &&
      ((x > 5 && x < 12) || x < -124 || (x > 133 && !zoneYaw(this.ghost)) || (z < -80 && z > -90) || z > 49)
    )
      this.reason = '此处为滨水或铁路绿化带'
  }
  click(x: number, y: number) {
    if (this.section) return
    if (this.camera.activity) {
      const a = this.camera.activity,
        p = this.camera.ground(x, y)
      if (a.mode === 'bumper' && p)
        a.target = { x: Math.max(102.3, Math.min(127.7, p.x)), z: Math.max(93.8, Math.min(110.2, p.z)) }
      return
    }
    this.lastX = x
    this.lastY = y
    this.updateGhost()
    if (this.tool === 'plan') return this.plan.click(this)
    if (this.tool === 'traffic') return this.traffic.click(this)
    if (this.camera.seat) {
      this.camera.reset()
      this.change()
      return
    }
    if (this.camera.tour || this.camera.airwatch) this.camera.stop()
    if (this.ghost) {
      if (this.reason) {
        this.notify(this.reason)
        return
      }
      const l = this.ghost
      if (this.moving) {
        this.commit(this.world.lots.map((a) => (a.id === l.id ? l : a)))
        this.notify('已移至新址')
      } else {
        this.commit([...this.world.lots, l])
        this.hints()
        this.notify(l.growth ? '已划定地块，点击查看开发进度' : '已建成' + titleOf(l))
      }
      return
    }
    const obj = this.camera.pick(x, y, this.world, this.tool !== 'browse')
    if (this.tool === 'browse') {
      if (this.camera.following) this.camera.stop()
      if (!obj && this.camera.stationHit >= 0) {
        this.showStation(this.camera.stationHit)
        return
      }
      if (!obj) {
        const p = this.camera.ground(x, y)
        if (p && Math.abs(p.x - arena.x) < arena.halfX + 0.6 && Math.abs(p.z - arena.z) < arena.halfZ + 0.7)
          this.camera.startActivity('bumper', this.world)
        else if (p && Math.hypot(p.x - carousel.x, p.z - carousel.z) < 8.3)
          this.camera.startActivity('horses', this.world)
        else if (p) {
          const ride = hit(p.x, p.z)
          if (ride) this.camera.startActivity(ride, this.world)
          else if (p.x > 341 && p.z < -254 && p.z > -392 && p.x < 521) {
            const bot = this.world.supply.state.time
            let best = 2.35,
              robot = -1
            for (let i = 0; i < 24; i++) {
              const m = machine(i, bot),
                pos = this.camera.screen(m.x, m.y + 0.7, m.z)
              const d = Math.min(
                Math.hypot(m.x - p.x, m.z - p.z),
                pos.show ? Math.hypot(pos.x - x, pos.y - y) * 0.16 : 100,
              )
              if (d < best) {
                best = d
                robot = i
              }
            }
            if (robot >= 0) {
              this.world.rides.robot = robot
              this.camera.startActivity('robot', this.world)
            }
          }
        }
      }
      this.selected = obj
      this.change()
      return
    }
    if (this.tool === 'build') {
      this.notify('先从下方选择一种建筑')
      return
    }
    if (!obj || !isLot(obj)) {
      this.notify('请点击一栋建筑或公园')
      return
    }
    if (this.tool === 'remove') {
      this.commit(this.world.lots.filter((l) => l !== obj))
      this.notify('已拆除，可按 Ctrl + Z 撤销')
    }
    if (this.tool === 'move') isSite(obj.kind) ? this.notify('该片区已绑定专属用地') : this.mode('move', obj)
  }
  drawPreview() {
    this.updateGhost()
    const k = this.preview
    k.reset()
    if (this.tool === 'plan') this.plan.draw(k, this.world.t, this.reason)
    if (this.tool === 'traffic') this.traffic.draw(k, this)
    const kind = this.moving?.kind || this.kind
    if (kind)
      for (const pad of this.pads) {
        k.at(pad.x, 0, pad.z, zoneYaw(pad))
        const w = plans[kind][1]
        for (const s of [-1, 1]) {
          k.box(w * 0.5 * s, 0.13, 0, 0.143, 0.19, w, 0x52debc, 10)
          k.box(0, 0.13, w * 0.5 * s, w, 0.19, 0.143, 0x52debc, 10)
          k.box(0, 0.17, 0, w * 0.29, 0.13, 0.55, 0xedffef, 10, s < 0 ? -Math.PI / 2 : 0)
        }
      }
    const l = this.ghost || (this.selected && isLot(this.selected) ? this.selected : null)
    if (l) {
      const a = size(l),
        c = this.reason ? 0xe94b31 : 0x19bba1
      if (this.ghost && !this.reason) building(k, l)
      k.at(l.x, 0, l.z, zoneYaw(l))
      for (const s of [-1, 1]) {
        k.box(a * 0.5 * s, 0.39, 0, 0.21, 0.18, a + 0.18, c, 10)
        k.box(0, 0.39, a * 0.5 * s, a, 0.18, 0.21, c, 10)
        if (this.ghost && this.reason) k.box(0, 0.42, 0, a * 1.36, 0.17, 0.22, c, 10, (s * Math.PI) / 4)
      }
    }
    k.flush()
  }
  frame(dt: number) {
    const d = this.display,
      w = this.world
    this.record(dt)
    this.elapsed += dt
    this.frames++
    if (this.elapsed >= 0.72) {
      this.fps = Math.round((this.frames / this.elapsed) * 10) / 10
      this.frames = this.elapsed = 0
    }
    dt = Math.min(0.16, dt)
    this.camera.street?.before(this.camera.keys)
    w.step(dt)
    // A season can finish at midnight or while the city board is open.
    const target = this.camera.following
    if (target?.type === 'person' && w.life.exits.has(target.id)) {
      this.camera.stop()
      this.notify(target.name + '的记录已收入家庭人生')
    }
    const selected = this.selected
    if (selected && !isLot(selected) && selected.type === 'person' && w.life.exits.has(selected.id)) {
      this.selected = null
      this.change()
    }
    this.traffic?.flow.measure(w)
    if (this.growthRevision !== w.revision) this.rebuildGrowth()
    if (this.section) {
      const v = this.section
      v.prepare(w, dt, d.canvas?.width || innerWidth, d.canvas?.height || innerHeight)
      if (d.r) {
        d.waterline?.reset()
        v.draw(d)
      }
      this.sound.update(w, d.cam.position, v.lot, v.floor ? undefined : w.pets.at(v.lot, v.unit))
      this.tick()
      return
    }
    this.camera.update(dt, w)
    const submerged = d.cam.position.y < -1 && w.rides.mode === 'dive'
    if (submerged && !this.reef) {
      this.reef = d.kit(false, true)
      reefArt(this.reef)
      this.reef.flush()
      d.reef = this.reef
    }
    if (this.reef) this.reef.root.visible = submerged
    const street = this.camera.street
    move(this.dynamic, w, d.cam, street, this.moving, this.deliveryFloor)
    const f = this.camera.following
    const person = f?.type === 'person' ? (f as Person) : null
    if (f && !person?.hidden)
      d.u.subject.value.set(
        f.x + (person?.ox ?? 0),
        f.y + (f.type === 'train' ? 1.15 : 0.66),
        f.z + (person?.oz ?? 0),
        // The occluder mask must stop outside the rear doors of long vehicles.
        f.type === 'train'
          ? 1.4
          : f.type === 'car'
            ? Math.max(0.93, (carLength((f as Car).kind) / 2 + 0.44) / 1.65)
            : 0.65,
      )
    else d.u.subject.value.w = 0
    const indoor = street?.building || w.rooms.watching?.visit?.l
    d.fx.street.value = street || indoor ? 1 : 0
    this.light(w)
    this.windows.update(w)
    this.growthWindows.update(w)
    if (d.u.roomFrame) {
      const j=street?.unit ?? w.rooms.watching?.visit?.unit ?? 0
      setRoomLights(d.u,indoor,j)
      if (d.u.petPatch) petPatch(d.u.petPatch.value, indoor && !street?.upstairs &&
        !w.rooms.watching?.visit?.floor ? w.pets.at(indoor,j) : undefined)
    }
    d.u.terrace.value = indoor
      ? w.rooms.light(indoor, street?.unit ?? w.rooms.watching?.visit?.unit ?? 0, w.minutes)
        ? 2
        : 3
      : this.camera.seat
        ? 1
        : 0
    if (indoor)
      d.u.roomCut?.value.set(indoor.x, indoor.z, lotAngle(indoor), indoor.kind === 'library' ? 6.85 : 4.22)
    if (street?.hall || (w.trip.owner === this.camera.following && w.trip.indoor)) {
      d.u.roomCut?.value.set(287, -16, 0, 20)
      d.u.terrace.value = 2
    }
    d.weather.visible = true
    const editing = this.tool === 'plan' || this.tool === 'traffic' || this.kind || this.moving || this.selected
    if (editing || this.ghost || this.preview.root.visible) {
      this.preview.root.visible = !!editing
      this.drawPreview()
    }
    const pet =
      indoor && !street?.upstairs
        ? w.pets.at(indoor, street?.unit ?? w.rooms.watching?.visit?.unit ?? 0)
        : undefined
    this.sound.update(w, d.cam.position, indoor, pet)
    const rain = [0, 0.36, 0.67, 1, 0.18][w.weather],
      wet = [0, 0, 0.63, 1, 0.89][w.weather]
    d.draw(w.t, w.minutes, rain, wet, this.camera.now.d, dt)
    this.tick()
  }
  run() {
    const loop = (ms: number) => {
      if (!document.hidden) {
        const dt = this.stamp ? (ms - this.stamp) / 1000 : 0
        this.frame(dt)
        this.stamp = ms
        if (!this.first) {
          this.first = performance.now()
          document.getElementById('loading')?.remove()
        }
      }
      if (!qa) {
        if (present && !document.hidden) present(ms)
        else requestAnimationFrame(loop)
      }
    }
    const present = this.qualityHint ? softwarePresenter(loop) : undefined
    window.addEventListener('resize', () => this.display.resize())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.save()
        this.camera.keys.clear()
      }
      this.stamp = 0
    })
    addEventListener('pagehide', () => this.save())
    if (!qa) setInterval(() => this.save(), 15000)
    if (qa) {
      Object.assign(window, {
        game: this,
        render: (
          x: number,
          y: number,
          z: number,
          X: number,
          Y: number,
          Z: number,
          m: number,
          q = 1,
          r = 0,
        ) => {
          const v = this.camera.now,
            d = Math.hypot(x - X, y - Y, z - Z)
          Object.assign(v, {
            x: X,
            y: Y,
            z: Z,
            d,
            yaw: Math.atan2(x - X, z - Z),
            pitch: Math.asin((y - Y) / d),
          })
          this.camera.stop()
          this.world.minutes = m
          this.world.weather = r
          if (this.display.level !== q) this.display.resize(q)
          this.frame(0)
          return [this.display.calls, this.display.triangles, this.first]
        },
      })
      loop(performance.now())
    } else requestAnimationFrame(loop)
  }
}

import { civic, type Lot } from './city.ts'
import { platform, staffFloor } from './civicInside.ts'
import { childRoutine, upperFloor } from './childhood.ts'
import { type HomeMotion, changeSeconds, homePose, poseDuration, stairsUp, stairY, steerHome, toAisle, walkHome, walkingSpeed } from './homeMotion.ts'
import { design, isCoffee } from './designs.ts'
import { clock, pi, clamp, dist } from './math.ts'
import type { Person, Simulation } from './simulation.ts'
import { room, street, local, depth, tables } from './interiors.ts'
import { lotAngle } from './curves.ts'
import { unit, unitCount, homeSeat, dwelling, entrance, doorstep } from './units.ts'

export type Visit = {
  l: Lot
  seat: number
  slot: number
  time: number
  phase: string
  duration: number
  employee: boolean
  waiting: boolean
  leaving: boolean
  seated: boolean
  path: number[][]
  still: boolean
  x: number
  z: number
  a: number
  unit: number
  lamp: boolean
  ordered?: boolean
  floor?: number
  motion?: HomeMotion
  rise?: number
  delay?: number
  alreadyDressed?: boolean
  furniture?: { x: number; z: number; a: number; standX: number; standZ: number; floor?: number }
}
export type Pocket = { loan: boolean; purchases: number; last: string }
export const counterService = { hospital: '急诊登记', school: '旁听公开课', police: '失物招领', fire: '消防演练' }
const shifts = { hospital: '接诊分流', school: '课堂教学', police: '接待报案', fire: '检查救援装备' }
const service = ['现磨咖啡', '可颂', '郁金香', '诗集', '蜜橘', '汤面', '茉莉茶', '爵士唱片', '冰淇淋']
export function hours(l: Lot) {
  if (l.kind === 'school') return [450, 1020]
  if (l.kind === 'library') return [480, 1200]
  if (l.kind === 'clinic') return [480, 1080]
  if (l.kind === 'shop')
    return [
      [420, 1215],
      [360, 1110],
      [510, 1170],
      [540, 1260],
      [390, 1170],
      [390, 1260],
      [570, 1250],
      [630, 1290],
      [590, 1230],
    ][design(l)]
  return [0, 1440]
}
export const opened = (l: Lot, m: number) => {
  const [a, b] = hours(l)
  return m >= a && m < b
}
export function sales(l: Lot, loan: boolean) {
  if (civic(l.kind)) return counterService[l.kind]
  if (dwelling(l)) return '开关灯'
  if (l.kind === 'library') return loan ? '归还图书' : '借阅图书'
  if (l.kind === 'clinic') return '挂号问诊'
  return (design(l) === 0 ? '点一杯' : '购买') + service[design(l)]
}
export const seats = (l: Lot) => (l.kind === 'library' || dwelling(l) ? 4 : 2)
const countStaff = (l: Lot) => (l.kind === 'library' ? 2 : 1)
export const hoursText = (l: Lot) => hours(l).map(clock).join(' – ')
type Way = number[]
function set(v: Visit, phase: string, duration: number, ...path: Way[]) {
  if (v.furniture && v.still) {
    v.x = v.furniture.standX
    v.z = v.furniture.standZ
  }
  v.furniture = undefined
  v.floor ??= 0
  if (!v.motion?.stair) v.motion = undefined
  v.phase = phase
  v.time = 0
  v.duration = duration
  v.path = path
  v.still = false
  v.seated = false
}
// Keep the walking path on the floor. Enter and leave each pose on the aisle
// side, crossing the bedroom divider only at the centre of its opening.
function homeRest(v: Visit, phase: string, age: number) {
  const u = unit(v.l, v.unit),
    s = u.mirror,
    edge = u.x + (s * u.w) / 2,
    bed = phase === '就寝休息',
    upper = bed && v.slot >= 2,
    dining = !bed && v.seat === 0
  const seat = homeSeat(v.l, v.unit, v.seat)
  // Assign one pillow per sleeper and route loft residents around the bed.
  const pillow = upper ? (v.slot === 2 ? 0.435 : 0.919) : v.slot ? 0.84 : 0.396
  const x = bed ? edge - s * pillow : dining ? seat.x : seat.x - s * (age < 12 ? 0.229 : 0.174)
  const z = bed ? u.front - (upper ? 2.74 : 4.47) : dining ? seat.z + (age < 12 ? 0.144 : 0.085) : seat.z
  const standX = edge - s * (upper ? 1.56 : bed ? 1.425 : 1.07)
  // The inner sleeper gets onto the bed near its foot, away from the
  // outer sleeper's pillow and the shared side of the mattress.
  const standZ = bed && v.slot % 2 === 0 ? z + 0.39 : dining ? seat.z : z
  const a = bed ? (s === 1 ? pi : 0) : seat.a
  const path = toAisle(v, u)
  if (upper) path.push(...stairsUp(u, standX))
  else path.push([u.x, standZ])
  path.push([standX, standZ, a])
  // Infants are settled directly in a supported position.
  set(v, phase, phase === '在家用餐' ? 20 - 1.92 : 20, ...(age < 2 ? [] : path))
  v.furniture = { x, z, a, standX, standZ, floor: upper ? 1 : 0 }
}
function kiosk(l: Lot) {
  return l.kind === 'library' ? [0, -0.76, pi / 2] : [-0.08, -0.29, pi / 2]
}
function chair(l: Lot, i: number) {
  if (l.kind === 'clinic') {
    const x = i ? 1.87 : -1.87
    return { x, z: 0.77, a: pi / 2, standX: x, standZ: 0.31 }
  }
  const x = tables(l.kind === 'library')[i],
    z = depth(l) - 1.4
  return { x, z, a: -pi / 2, standX: x - Math.sign(x) * 0.57, standZ: z - 0.09 }
}
export class Rooms {
  onService?: (l: Lot, item: string) => string
  checkout?: (p: Person, l: Lot) => number
  watching?: Person
  visitors = new Set<Person>()
  blocks = new Map<number, Set<Person>>()
  player: { l: Lot; seat: number; unit: number } | null = null
  orders = new Map<number, number>()
  lamps = new Map<string, boolean>()
  lightRevision = 0
  pocket: Pocket = { loan: false, purchases: 0, last: '' }
  purchase?: { l: Lot; remain: number; item: string; batch?: number }
  message = ''
  light(l: Lot, j: number, m: number) {
    const manual = this.lamps.get(l.id + '-' + j)
    if (manual !== undefined) return manual
    if (!dwelling(l))
      return (
        opened(l, m) || [...(this.blocks.get(l.id) ?? [])].some((p) => p.visit?.employee && !p.visit.leaving)
      )
    for (const p of this.blocks.get(l.id) ?? []) if (p.visit?.unit === j && p.visit.lamp) return true
    return false
  }
  switch(l: Lot, j: number, m: number) {
    const next = !this.light(l, j, m)
    this.lamps.set(l.id + '-' + j, next)
    this.lightRevision++
    return next ? '已开灯' : '已关灯'
  }
  order(l: Lot, m: number) {
    if (!opened(l, m)) return '休息中 · ' + hoursText(l)
    if (this.purchase) return '正在准备，请稍候'
    const item =
      civic(l.kind) ? counterService[l.kind] :
      l.kind === 'library'
        ? this.pocket.loan
          ? '归还图书'
          : '借阅图书'
        : l.kind === 'clinic'
          ? '健康咨询'
          : service[design(l)]
    this.purchase = { l, remain: l.kind === 'library' ? 1.8 : 4, item }
    this.orders.set(l.id, 5)
    return (this.message = '已受理 · ' + item)
  }
  shopTick(dt: number) {
    for (const [id, left] of this.orders)
      if (left <= dt) this.orders.delete(id)
      else this.orders.set(id, left - dt)
    const p = this.purchase
    if (!p) return
    p.remain -= dt
    if (p.remain <= 0) {
      if (p.l.kind === 'library') this.pocket.loan = !this.pocket.loan
      else if (p.l.kind === 'shop') this.pocket.purchases++
      this.pocket.last = p.item
      this.message =
        civic(p.l.kind) ? this.onService?.(p.l, p.item) ?? p.item + '已完成' :
        p.l.kind === 'library'
          ? this.pocket.loan
            ? '已借阅《潮汐图志》'
            : '图书已归还'
          : p.l.kind === 'clinic'
            ? '健康咨询完成'
            : '已取到' + p.item + (p.batch ? ' · 批次 #' + p.batch : '')
      this.purchase = undefined
    }
  }
  free(l: Lot, j = 0, start = 0) {
    for (let i = start; i < seats(l); i++) {
      if (this.player?.l === l && this.player.seat === i && this.player.unit === j) continue
      let taken = false
      for (const p of this.blocks.get(l.id) ?? []) if (p.visit?.seat === i && p.visit.unit === j) taken = true
      if (!taken) return i
    }
    return -1
  }
  private waitForSeat(v: Visit, restoring = false) {
    // Reserve destinations while people walk. Keep the centre aisle free for orders.
    const taken: Way[] = []
    for (const other of this.blocks.get(v.l.id) ?? []) {
      const r = other.visit
      if (!r || r === v || r.phase !== '等候空座') continue
      const target = r.path.at(-1)
      taken.push(target ?? [r.x, r.z])
    }
    const rows = [1.32, 0.68, 1.93, 0.06]
    // Retain a valid place on retries and when loading a recent save.
    const [px, pz] = v.path.at(-1) ?? [v.x, v.z]
    if (
      v.phase === '等候空座' &&
      Math.abs(Math.abs(px) - 0.72) < 0.001 &&
      rows.some((z) => Math.abs(z - pz) < 0.001) &&
      !taken.some(([tx, tz]) => Math.hypot(tx - px, tz - pz) < 0.5)
    ) {
      if (!restoring) v.time = 0
      return
    }
    for (const z of rows) {
      for (const x of [0.72, -0.72]) {
        if (taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 0.5)) continue
        if (restoring) {
          if (v.path.length) v.path[v.path.length - 1] = [x, z, pi / 2]
          else Object.assign(v, { x, z, a: pi / 2 })
        } else set(v, '等候空座', 3, [x, z, pi / 2])
        return
      }
    }
    // Overflow stays clear of the entrance queue without ordering twice.
    set(v, '等候空座', 3, [-0.72 - v.slot * 0.55, entrance(v.l, v.unit).z + 0.56, pi / 2])
  }
  // Keep the pickup queue, food and occupied seats together across a save.
  // Only interior coordinates and known cafe phases may be restored.
  saveCounter(l: Lot) {
    return [...(this.blocks.get(l.id) ?? [])].flatMap((p) => {
      const v = p.visit
      if (!v || p.age < 18 || v.employee || v.waiting || v.leaving) return []
      const { seat, slot, time, phase, duration, seated, still, x, z, a, ordered } = v
      return [
        {
          id: p.id,
          seat,
          slot,
          time,
          phase,
          duration,
          seated,
          still,
          x,
          z,
          a,
          ordered: !!ordered,
          path: v.path.map((q) => [...q]),
        },
      ]
    })
  }
  restoreCounter(w: Simulation, l: Lot, rows: unknown) {
    if (!Array.isArray(rows)) return
    const phases = ['排队等候', '点单', '等待取餐', '等候空座', '坐下喝咖啡']
    const seen = new Set<number>(),
      occupied = new Set<number>()
    const local = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 4
    for (const row of rows.slice(0, 4) as ReturnType<Rooms['saveCounter']>) {
      if (
        !row ||
        !Number.isInteger(row.id) ||
        seen.has(row.id) ||
        !phases.includes(row.phase) ||
        ![-1, 0, 1].includes(row.seat) ||
        (row.seat >= 0 &&
          (occupied.has(row.seat) || (this.player?.l === l && this.player.seat === row.seat))) ||
        ![0, 1, 2, 3].includes(row.slot) ||
        ![row.time, row.duration].every((v) => Number.isFinite(v) && v >= 0 && v <= 30) ||
        ![row.x, row.z, row.a].every(local) ||
        !Array.isArray(row.path) ||
        row.path.length > 3 ||
        !row.path.every((pt) => Array.isArray(pt) && (pt.length === 2 || pt.length === 3) && pt.every(local))
      )
        continue
      const p = w.profiles[row.id]
      if (
        !p?.home ||
        p.age < 18 ||
        p.farm !== undefined ||
        p.cab ||
        p.ride ||
        p === w.trip.owner ||
        p.work === l ||
        (p.at !== l && p.goal !== l)
      )
        continue
      seen.add(p.id)
      if (row.seat >= 0) {
        occupied.add(row.seat)
        for (const other of this.blocks.get(l.id) ?? []) {
          const v = other.visit
          if (other !== p && v?.seat === row.seat) {
            v.seat = -1
            this.waitForSeat(v)
          }
        }
      }
      if (p.visit?.l !== l) {
        this.drop(p)
        p.route = []
        p.at = p.goal = l
        this.enter(p, w.minutes)
      }
      const v = p.visit!
      const { seat, slot, time, phase, duration, x, z, a } = row
      Object.assign(v, {
        seat,
        slot,
        time,
        phase,
        duration,
        x,
        z,
        a,
        waiting: false,
        leaving: false,
        path: row.path.map((pt) => [...pt]),
        seated: !!row.seated,
        still: !!row.still,
        ordered: !!row.ordered,
        furniture: seat >= 0 ? chair(l, seat) : undefined,
      })
      if (phase === '等候空座' && seat < 0) this.waitForSeat(v, true)
      Object.assign(p, street(l, v.x, v.z), {
        a: lotAngle(l) + v.a,
        y: 0.224,
        ox: 0,
        oz: 0,
        hidden: true,
        speed: 0,
        action: phase,
      })
      if (phase === '点单' || phase === '等待取餐') this.orders.set(l.id, Math.max(0.01, duration - time))
    }
  }
  drop(p: Person) {
    if (!p.visit) return
    if (p.visit.lamp || p.visit.employee) this.lightRevision++
    this.blocks.get(p.visit.l.id)?.delete(p)
    this.visitors.delete(p)
    p.visit = undefined
    p.speed = 0
  }
  reset() {
    for (const p of this.visitors) this.drop(p)
    this.blocks.clear()
  }
  enter(p: Person, m: number) {
    const l = p.at
    if (!l || !room(l) || p.farm !== undefined) return
    this.drop(p)
    let group = this.blocks.get(l.id)
    if (!group) {
      group = new Set()
      this.blocks.set(l.id, group)
    }
    const employee = p.age >= 18 && p.work === l && !dwelling(l)
    const j = l.kind === 'flats' ? p.id % unitCount(l) : 0
    const used = new Set<number>()
    for (const r of group)
      if (r.visit && r.visit.employee === employee && r.visit.unit === j) used.add(r.visit.slot)
    let slot = 0
    while (used.has(slot)) slot++
    if (!employee && l.kind === 'school' && (slot >= seats(l) || this.free(l)<0)) {
      p.action = '楼上上课'
      return
    }
    // Extra employees in larger buildings work upstairs, away from the public floor.
    if (employee && slot >= countStaff(l)) {
      p.action = '楼上办公'
      return
    }
    const e = entrance(l, j)
    const v: Visit = {
      l,
      seat: -1,
      slot,
      time: 0,
      phase: '',
      duration: 0,
      employee,
      waiting: false,
      leaving: false,
      seated: false,
      path: [],
      still: false,
      x: e.x,
      z: dwelling(l) ? e.z - 0.49 : e.z + 0.18,
      a: pi / 2,
      unit: j,
      lamp: false,
    }
    p.visit = v
    this.visitors.add(p)
    group.add(p)
    if (employee) this.lightRevision++
    if (dwelling(l)) {
      const u = unit(l, j)
      if (slot >= 4) {
        // Legacy buildings can contain more residents than this furnished
        // unit can display. Admit them as real places become vacant.
        v.waiting = true
        set(v, '在家休息', 4)
      } else if (p.age < 2) {
        this.next(p, v, m)
      } else {
        for (const other of group) {
          const a = other.visit
          if (other !== p && a?.unit === j && a.phase === '进门换鞋')
            v.delay = Math.max(v.delay ?? 0, (a.delay ?? 0) + 3.15)
        }
        if (v.delay) {
          v.waiting = true
          p.action = '等家人进门'
        }
        set(v, '进门换鞋', changeSeconds, [u.x, e.z - 0.68, pi / 2])
      }
    } else if (employee) {
      if (l.kind === 'library')
        set(v, '整理书架', 7, [0, 2], [slot ? 1.82 : -1.82, 1], [slot ? 1.82 : -1.82, -1.6, slot ? pi : 0])
      else
        set(
          v,
          civic(l.kind) ? '准备值班' : isCoffee(l) ? '开门亮灯' : '准备营业',
          2.2,
          [0, 0.14],
          [l.kind === 'clinic' ? 2.15 : 1.41, -0.15],
          [l.kind === 'clinic' ? 2.15 : 1.43, l.kind === 'clinic' ? -1.31 : isCoffee(l) ? -1.39 : -1.37],
          [-0.74, isCoffee(l) ? -1.535 : -1.38, -pi / 2],
        )
    } else if (!opened(l, m) || slot >= seats(l) + 2) {
      v.waiting = true
      set(v, opened(l, m) ? '满座等候' : '等候开门', 5, [0.63 + slot * 0.32, e.z + 0.56, pi / 2])
    } else this.queue(p, v)
    this.advance(p, 0.001, m)
  }
  queue(p: Person, v: Visit) {
    const l = v.l
    v.waiting = false
    if (l.kind === 'school') {
      // Reserve a desk before walking down the aisle.
      const i = this.free(l)
      if (i<0) { this.waitForSeat(v); return }
      const seat = chair(l,i)
      v.seat=i
      set(v,'上课中',30,[0,.08],[seat.standX,.08],[seat.standX,seat.standZ,seat.a])
      v.furniture=seat
      return
    }
    if (civic(l.kind)) {
      set(v,counterService[l.kind],3,[0,1.21],[-.6+.52*v.slot,-.18,pi/2])
      return
    }
    if (l.kind === 'library') {
      set(v, p.loan ? '归还图书' : '办理借阅', 3, [0, 1.7], kiosk(l))
      return
    }
    set(v, '排队等候', 0.8 + v.slot * 1.3, [0, 1.21], [0.05, 0.23 + v.slot * 0.42, pi / 2])
  }
  private sharingBed(v: Visit) {
    if (v.phase !== '就寝休息' || v.slot % 2) return false
    // Keep the trajectory selected at the first frame, even if the
    // neighbour gets up or the movement is reversed halfway through.
    if (v.motion?.shared !== undefined) return v.motion.shared
    for (const other of this.blocks.get(v.l.id) ?? []) {
      const r = other.visit
      if (r?.unit === v.unit && r.slot === v.slot + 1 && r.phase === v.phase && r.still) return true
    }
    return false
  }
  private standUp(v: Visit, age: number) {
    if (age < 2 || !v.furniture || !v.still) return false
    if (v.rise !== undefined) return true
    // Give the first sleeper time to clear the shared bedside and staircase.
    // They keep their place until standing, even if the school bell rings.
    if (v.phase === '就寝休息' && !v.motion) {
      for (const other of this.blocks.get(v.l.id) ?? []) {
        const r = other.visit
        if (r?.unit === v.unit && r.floor === v.floor && r.phase === v.phase && r.rise !== undefined)
          v.delay = r.rise + 0.7
      }
    }
    // A departure can also interrupt the motion of sitting down.
    v.rise = v.motion?.time ?? poseDuration(v)
    return true
  }
  leave(p: Person) {
    const v = p.visit!
    if (v.leaving) return
    v.leaving = true
    if (v.employee) this.lightRevision++
    if (v.phase === '进门换鞋' && v.still) {
      p.action = '准备出门'
      return
    }
    if (dwelling(v.l) && this.standUp(v, p.age)) return
    this.exit(v)
  }
  private exit(v: Visit) {
    v.seat = -1
    const l = v.l,
      e = entrance(l, v.unit)
    const x = v.still && v.furniture ? v.furniture.standX : v.x
    let path: Way[] = []
    if (dwelling(l)) {
      const u = unit(l, v.unit)
      path = [
        ...toAisle(v, u),
        [u.x, e.z - 0.68],
        [e.x, e.z - 0.49, -pi / 2],
      ]
    } else if (v.employee && l.kind !== 'library') {
      path = [
        [l.kind === 'clinic' ? 2.15 : 1.42, isCoffee(l) ? -1.39 : -1.36],
        [l.kind === 'clinic' ? 2.15 : 1.44, -0.12],
        [0, 0.14],
      ]
      // Called away on entry. Retrace only the corners already reached,
      // otherwise the diagonal back to the first waypoint cuts the counter.
      if (v.path.length > 1) path.splice(0, v.path.length - 1)
      else if (isCoffee(l) && v.x < .22 && v.z > -1.48)
        path.unshift([.22, -1.48]) // Step back from the portafilters after breakfast service.
    } else if (l.kind === 'library')
      path = [
        [x, 2.4],
        [0, 2.65],
      ]
    else if (!v.waiting)
      path = [
        [x, 0.03],
        [0, 0.19],
      ]
    if (!dwelling(l)) path.push([e.x, e.z + 0.18, -pi / 2])
    if (v.phase === '进门换鞋') v.alreadyDressed = true
    set(v, v.employee ? civic(l.kind) ? '下班离岗' : '打烊离店' : '准备出门', 0, ...path)
  }
  next(p: Person, v: Visit, m: number, preview = false) {
    const { l, phase } = v
    if (v.leaving) {
      if (dwelling(l)) {
        const out = doorstep(l, v.unit)
        Object.assign(p, street(l, out.x, out.z), { y: 0.24 })
      }
      p.hidden = false
      this.drop(p)
      p.nextCheck = 0
      return
    }
    if (dwelling(l)) {
      const u = unit(l, v.unit)
      if (v.slot >= 4) {
        const occupied = new Set<number>()
        for (const other of this.blocks.get(l.id) ?? [])
          if (other.visit?.unit === v.unit) occupied.add(other.visit.slot)
        const slot = [0, 1, 2, 3].find((i) => !occupied.has(i))
        if (slot === undefined) {
          v.time = 0
          return
        }
        v.slot = slot
      }
      v.waiting = false
      if (p.age < 18) {
        const family = [...(this.blocks.get(l.id) ?? [])].some((r) =>
          r.age >= 18 && r.home === l && r.visit?.unit === v.unit && !r.visit.waiting && !r.visit.leaving)
        this.settle(p, v, childRoutine(p.age, m, family), m)
        return
      }
      const evening = m > 974 && m < 1320,
        breakfast = m > 332 && m < 479
      if (phase === '进门换鞋' && (evening || m < 410 || m > 1320)) {
        if (!v.lamp) this.lightRevision++
        v.lamp = true
        set(v, '打开门厅灯', 1.7, [u.x, u.front - 1.12, pi / 2])
        return
      }
      if (
        (evening || breakfast) &&
        phase !== '在家用餐' &&
        phase !== '沙发小憩' &&
        phase !== '听音乐' &&
        phase !== '在家阅读'
      ) {
        if (this.free(l, v.unit) === 0 && v.slot === 0) {
          if (this.standUp(v, p.age)) return
          v.seat = 0
          homeRest(v, '在家用餐', p.age)
          return
        }
      }
      const rest = m >= 1330 || m < 330
      const act = rest
        ? '就寝休息'
        : m > 505 && m < 968
          ? '居家办公'
          : p.hobby === '音乐' || p.id % 4 === 1
            ? '听音乐'
            : p.id % 3
              ? '沙发小憩'
              : '在家阅读'
      this.settle(p, v, act, m)
      return
    }
    if (v.employee) {
      if (l.kind === 'library') {
        const s = v.slot ? 1 : -1
        set(v, phase === '整理书架' ? '接待读者' : '整理书架', 16, [
          s * 1.82,
          phase === '整理书架' ? -0.47 : -2.94,
          s > 0 ? pi : 0,
        ])
      } else {
        const order = this.orders.has(l.id)
        const stage =
          civic(l.kind) ? shifts[l.kind] :
          m > hours(l)[1] - 15
            ? '收拾柜台'
            : l.kind === 'clinic'
              ? '接诊咨询'
              : order
                ? isCoffee(l)
                  ? '制作咖啡'
                  : '打包商品'
                : phase === '招呼来客'
                  ? '整理柜台'
                  : '招呼来客'
        set(v, stage, order ? 2 : 5, [order ? -1.74 : stage === '招呼来客' ? 0.24 : -0.77, isCoffee(l) ? -1.515 : order ? -1.34 : -1.36, -pi / 2])
      }
      return
    }
    if (v.waiting) {
      if (opened(l, m) && this.free(l) >= 0) {
        this.queue(p, v)
        return
      }
      if (m >= hours(l)[1] || (!opened(l, m) && m < hours(l)[0] - 35)) {
        p.skip = l
        p.nextCheck = 0
      }
      v.time = 0
      return
    }
    if (phase === '排队等候') {
      const busy = [...(this.blocks.get(l.id) ?? [])].some(
        (r) =>
          r !== p &&
          r.visit &&
          !r.visit.employee &&
          ['点单', '选购商品', '问诊挂号', '等待取餐', '结账取货', '健康咨询'].includes(r.visit.phase),
      )
      if (busy) {
        v.time = 0
        return
      }
      set(v, isCoffee(l) ? '点单' : l.kind === 'clinic' ? '问诊挂号' : '选购商品', 2.4, kiosk(l))
      this.orders.set(l.id, 7)
      return
    }
    if (phase === '点单' || phase === '选购商品' || phase === '问诊挂号') {
      set(v, l.kind === 'clinic' ? '健康咨询' : isCoffee(l) ? '等待取餐' : '结账取货', 4, [
        isCoffee(l) ? -0.532 : -0.81,
        -0.26,
        pi / 2,
      ])
      return
    }
    if (phase === '办理借阅' || phase === '归还图书') p.loan = !p.loan
    if (phase === '等待取餐' || phase === '结账取货') {
      const paid = preview ? undefined : this.checkout?.(p, l)
      if (paid !== 0 || v.ordered) p.bought = service[design(l)]
    }
    if (v.seat < 0) {
      const i = this.free(l)
      if (i < 0) {
        this.waitForSeat(v)
        return
      }
      v.seat = i
      const seat = chair(l, i)
      const aisle = l.kind === 'library' ? 2.56 : 0.05
      const reading = l.kind === 'library' || (l.kind === 'shop' && design(l) === 3)
      set(
        v,
        l.kind === 'school' ? '上课中' : reading ? '靠窗阅读' : l.kind === 'clinic' ? '候诊休息' : isCoffee(l) ? '坐下喝咖啡' : '坐下休息',
        30,
        [0, aisle],
        [seat.standX, aisle],
        [seat.standX, seat.standZ, seat.a],
      )
      v.furniture = seat
    } else v.time = 0
  }
  private settle(p: Person, v: Visit, act: string, m: number) {
    const rest = act === '就寝休息'
    const lamp = !rest && (m >= 990 || m < 440)
    if (lamp !== v.lamp) this.lightRevision++
    v.lamp = lamp
    if (v.still && (v.phase === act || (!rest && v.seated && (v.seat > 0 || this.free(v.l, v.unit, 1) < 0)))) {
      v.phase = p.action = act
      v.time = 0
      v.duration = 20
      return
    }
    if (this.standUp(v, p.age)) return
    v.seat = -1
    if (!rest) {
      v.seat = this.free(v.l, v.unit, 1)
      if (v.seat < 0) v.seat = this.free(v.l, v.unit)
      if (v.seat < 0) {
        v.waiting = true
        set(v, '等待空座', 3)
        return
      }
    }
    homeRest(v, act, p.age)
    if (p.age < 2) this.advance(p, 0, m)
  }
  advance(p: Person, dt: number, m: number, preview = false) {
    const v = p.visit!
    // If called back outside mid-change, retrace the lift at the door first.
    if (v.leaving && v.phase === '进门换鞋') {
      v.time -= dt
      if (v.time > 0) return
      this.exit(v)
    }
    if (v.delay && (!v.leaving || v.rise !== undefined)) {
      const wait = Math.min(dt, v.delay)
      v.delay -= wait
      if (v.delay > 0) return
      dt -= wait
      v.waiting = false
    }
    const wasStill = v.still
    const b = v.path[0]
    const home = dwelling(v.l)
    if (v.rise !== undefined) {
      v.rise = Math.max(0, v.rise - dt)
      homePose(v, v.rise, true, dt, this.sharingBed(v))
      if (!v.rise) {
        v.motion = undefined
        v.rise = undefined
        v.still = v.seated = false
        if (v.leaving) this.exit(v)
        else this.next(p, v, m, preview)
      }
    } else if (b) {
      if (b[3] && !steerHome(v, b[2], dt)) {
        // A change of plan partway up the stairs. Turn on the current tread.
        p.speed = 0
        p.a = lotAngle(v.l) + v.a
        return
      }
      const d = Math.hypot(v.x - b[0], v.z - b[1]),
        speed = walkingSpeed(b),
        step = Math.min(d, dt * speed)
      const heading = d > 0.001 ? Math.atan2(v.z - b[1], b[0] - v.x) : v.a
      v.x += ((b[0] - v.x) * step) / (d || 1)
      v.z += ((b[1] - v.z) * step) / (d || 1)
      const aligned = !home || walkHome(v, b, d - step, heading, dt)
      if (!home) v.a = step >= d && b.length > 2 ? b[2] : heading
      if (step >= d && aligned) v.path.shift()
      p.walk += step * 6.9
      p.speed = step > 0 || !home ? speed : 0
    } else {
      p.speed = 0
      if (!v.still && v.furniture) {
        const { x, z, a, floor = 0 } = v.furniture
        if (home && p.age >= 2) v.floor = floor
        else Object.assign(v, { x, z, a, floor })
      }
      v.still = true
      v.seated =
        v.seat >= 0 ||
        v.phase === '沙发小憩' ||
        v.phase === '在家阅读' ||
        v.phase === '听音乐' ||
        v.phase === '居家办公'
      if (!v.employee && !dwelling(v.l) && !opened(v.l, m) && !v.leaving && !v.waiting) {
        p.skip = v.l
        p.nextCheck = 0
      }
      if (v.employee && this.orders.has(v.l.id) && v.phase === '招呼来客') v.time = v.duration
      v.time += dt
      if (home && p.age >= 2 && v.furniture && (!wasStill || v.motion)) homePose(v, v.time, false, dt, this.sharingBed(v))
      else if (wasStill && v.time < v.duration) return
      if (v.time >= v.duration) this.next(p, v, m, preview)
    }
    if (!p.visit) return
    const pose = street(v.l, v.x, v.z)
    p.x = pose.x
    p.z = pose.z
    p.a = lotAngle(v.l) + v.a
    p.ox = p.oz = 0
    const deck = v.employee && platform(v.l)
    p.y = home
      ? v.motion?.tread !== undefined ? stairY(v.motion.tread) : 0.235 + (v.floor ? upperFloor : 0)
      : deck ? staffFloor(deck, v.x, v.z) + .004 : .224
    p.action = v.path.length && v.seat >= 0 ? '走向座位' : v.phase
  }
  // Fast forward only the visit that is underway when loading a saved clock.
  warm(p: Person, elapsed: number, m: number) {
    let t = clamp(elapsed, 0, 46)
    while (p.visit && t > 0.001) {
      const v = p.visit
      const dt = v.delay && (!v.leaving || v.rise !== undefined) ? v.delay : v.rise ?? (v.path.length
        ? Math.max(dwelling(v.l) ? 0.04 : 0.001, dist(v, { x: v.path[0][0], z: v.path[0][1] }) / walkingSpeed(v.path[0]))
        : Math.max(0.001, v.duration - v.time))
      const step = Math.min(dt + 0.0001, t)
      this.advance(p, step, m, true)
      t -= step
    }
  }
}
// Walk around the plot perimeter when an entrance faces away from the nearest street.
export function approach(l: Lot, j: number, origin: { x: number; z: number }) {
  const e = doorstep(l, j)
  // Cross the frontage outside hedges, fences and terrace furniture first.
  // Only turn onto the garden path once aligned with this unit's own door.
  const front = l.kind === 'library' ? 6.4 : 4.53
  const q = local(l, origin),
    outer = l.kind === 'library' ? 7.16 : 4.54,
    side = q.x < 0 ? -outer : outer
  const path = []
  if (q.z < front) {
    if (Math.abs(q.x) < outer && q.z < 0) path.push(street(l, side, Math.min(q.z, -outer)))
    path.push(street(l, side, front))
  }
  path.push(street(l, e.x, front), street(l, e.x, e.z))
  return path
}

import { built, district, type Lot } from './city.ts'
import { clock, dist } from './math.ts'
import { design, titleOf, numberOf, isCoffee } from './designs.ts'
import { routine, remoteWork } from './routines.ts'
import { hours } from './venues.ts'
import { unitCount, unitName } from './units.ts'
import type { Person, Simulation } from './simulation.ts'

const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const titles = [
  '傍晚小聚',
  '草坪吉他演奏',
  '公园速写',
  '街区摄影',
  '户外舒展',
  '观鸟笔记',
  '围坐读书',
  '下午茶',
  '听黑胶唱片',
  '探店尝鲜',
  '窗边等雨停',
  '周末小聚',
  '水岸散步',
  '观赏吉他演奏',
  '周末野餐',
  '晚间茶聚',
]
const traits = ['爱热闹', '慢热', '念旧', '爱探索', '享受独处']
const nature = (p: Person) => ((p.id * 71 + 5) % 23) % traits.length
const hobby = (p: Person) =>
  [
    '弹吉他',
    '画画',
    '摄影',
    '骑行',
    '观鸟',
    '读小说',
    '听爵士乐',
    '游泳',
    '看海',
    '探店',
    '收集车票',
  ].indexOf(p.hobby)
const weekday = (d: number) => days[(d - 1) % 7]
const green = (l: Lot) => ['park', 'lake', 'garden', 'campus', 'marina', 'market'].includes(l.kind)
const available = (l: Lot) =>
  built(l) &&
  l.growth?.fill !== 0 &&
  (green(l) || l.kind === 'library' || (l.kind === 'shop' && !isCoffee(l)))
const validId = (x: unknown): x is number =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x < 100000000
const night = (p: Person) => (p.breakShop ? 1105 : 901 + ((p.id * 43) % 216))
const weekendOff = (p: Person) =>
  !!p.gate ||
  (!!p.work && (['lab', 'campus', 'spire', 'tower', 'twin'].includes(p.work.kind) || remoteWork(p)))
// day, city minute, place, companion (-1 for a solo outing), activity, outcome.
type Memory = [number, number, number, number, number, number]
type Appointment = {
  a: Person
  b?: Person
  l: Lot
  start: number
  end: number
  activity: number
  released: number
  met: boolean
  wet: boolean
  deferred: boolean
}
const actor = (e: Appointment, p: Person) => (p === e.a ? e.b : e.a)
const action = (e: Appointment, p: Person) =>
  e.activity === 1 && e.b && p.hobby !== '弹吉他' ? '观赏吉他演奏' : titles[e.activity]
const member = (e: Appointment) => (e.b ? [e.a, e.b] : [e.a])
const atTime = (w: Simulation, e: Appointment) => w.minutes >= e.start && w.minutes < e.end
const weather = (w: Simulation) => w.weather === 2 || w.weather === 3
const lotName = (l: Lot) => titleOf(l) + numberOf(l)
const indoorAct = (l: Lot, start: number) =>
  l.kind === 'library' || design(l) === 3
    ? 6
    : design(l) === 6
      ? start > 1000
        ? 15
        : 7
      : design(l) === 7
        ? 8
        : 9
const init = (w: Simulation) =>
  w.supply.service > 0.98 && w.supply.state.capacity >= 0.75 && w.supply.rate > 0.65

export class Social {
  day = 1
  buddies = new Map<number, number>()
  family = new Map<number, number[]>()
  memories = new Map<number, Memory[]>()
  calendar = new Map<number, Appointment>()
  events: Appointment[] = []
  private places: Lot[] = []
  private last = -1
  private next = 0
  private reserved = new Map<number, Appointment[]>()
  private free = true

  private out(w: Simulation, p: Person) {
    return (
      p.age < 18 ||
      p.farm !== undefined ||
      p === w.trip.owner ||
      !!p.cab ||
      !!p.ride ||
      !p.home ||
      !p.work ||
      isCoffee(p.work)
    )
  }
  // A home spans one doorway, not all residents of an entire row house.
  rebuild(w: Simulation, restoreCalendar = false) {
    const homes = new Map<number, number[]>(),
      residents = w.people
    this.family.clear()
    for (const p of residents) {
      const l = p.home!,
        u = l.id * 4 + (p.id % unitCount(l))
      if (!homes.has(u)) homes.set(u, [])
      homes.get(u)!.push(p.id)
    }
    // A child keeps both parents in the journal even after leaving home.
    // Housemates from older cities remain visible at their original door.
    for (const group of homes.values())
      for (const id of group) {
        const related = new Set([...w.life.kin(id), ...group])
        related.delete(id)
        this.family.set(id, [...related].filter((i) => !!w.profiles[i]))
      }
    for (const p of w.profiles)
      if (!p.home && w.life.protected(p.id)) this.family.set(p.id, w.life.kin(p.id))
    for (const [a, b] of this.buddies) {
      if (
        !w.profiles[a]?.home ||
        !w.profiles[b]?.home ||
        w.profiles[a].age < 18 ||
        w.profiles[b].age < 18 ||
        this.family.get(a)?.includes(b) ||
        this.buddies.get(b) !== a
      )
        this.buddies.delete(a)
    }
    // Pair nearby residents once. Later moves preserve their friendships.
    for (const a of residents) {
      if (a.age < 18 || this.buddies.has(a.id)) continue
      let best: Person | undefined,
        cost = Infinity
      const kin = this.family.get(a.id)!
      for (const b of residents) {
        if (
          a === b ||
          b.age < 18 ||
          this.buddies.has(b.id) ||
          kin.includes(b.id) ||
          (a.farm === undefined) !== (b.farm === undefined)
        )
          continue
        const d =
          dist(a.home!, b.home!) +
          (a.hobby === b.hobby ? -28 : 0) +
          (a.work === b.work ? -11 : 0) +
          Math.abs(a.age - b.age) * 0.38 +
          (!!a.gate === !!b.gate ? 0 : 27)
        if (d < cost) {
          cost = d
          best = b
        }
      }
      if (best) {
        this.buddies.set(a.id, best.id)
        this.buddies.set(best.id, a.id)
      }
    }
    this.places = w.lots.filter(available)
    this.last = w.minutes
    this.schedule(w, this.events, restoreCalendar)
  }
  private reserve(e: Appointment) {
    if (!this.reserved.has(e.l.id)) this.reserved.set(e.l.id, [])
    this.reserved.get(e.l.id)!.push(e)
  }
  private book(e: Appointment) {
    this.calendar.set(e.a.id, e)
    if (e.b) this.calendar.set(e.b.id, e)
    this.reserve(e)
    this.events.push(e)
  }
  private venue(a: Person, b: Person | undefined, start: number, end: number, indoors = false) {
    const h = hobby(a)
    let best: Lot | undefined,
      cost = Infinity
    const prev = this.memories.get(a.id)?.find((v) => v[5] === 1)?.[2]
    for (const l of this.places) {
      if (l === a.work || l === b?.work) continue
      const d = dist(l, a.home!),
        f = b ? dist(l, b.home!) : 0
      if (d > 86 || f > 86) continue
      const outside = green(l)
      if (indoors && outside) continue
      if (!outside) {
        const [open, close] = hours(l)
        if (open > start || close < end - 2) continue
      }
      const seats = this.reserved.get(l.id)
      if (seats?.some((e) => e.l === l && e.start < end && start < e.end)) continue
      const likes =
        h === 5
          ? l.kind === 'library' || (l.kind === 'shop' && design(l) === 3)
          : h === 6
            ? l.kind === 'shop' && design(l) === 7
            : h === 9
              ? !outside
              : outside
      const old = prev === l.id
      const scenery = l.kind === 'marina' || l.kind === 'lake' || l.kind === 'campus' || l.kind === 'market'
      const score =
        Math.max(d, f) +
        0.15 * (d + f) +
        (likes ? -35 : 0) +
        (scenery ? -18 : 0) +
        (old ? (nature(a) === 2 ? -24 : nature(a) === 3 ? 48 : 20) : 0) +
        (((a.id * 17 + this.day * 101) * l.seed) % 19)
      if (score < cost) {
        cost = score
        best = l
      }
    }
    return best
  }
  private add(w: Simulation, a: Person, b?: Person) {
    const pair = b ? [a, b] : [a],
      weekend = (this.day - 1) % 7 > 4,
      off = weekend && pair.every(weekendOff)
    if (pair.some((p) => this.out(w, p) || this.calendar.has(p.id) || (!off && p.gate))) return
    const seed = (a.id * 17 + this.day * 31) % 139
    const finish = Math.max(...pair.map(night))
    // Only flexible jobs whose workload can be covered get this earlier release.
    const credit =
      this.free &&
      pair.every(
        (p) =>
          !p.breakShop &&
          !!p.work &&
          ['lab', 'tower', 'twin', 'spire', 'depot', 'market'].includes(p.work.kind),
      )
    const released = credit && !off ? Math.min(60, Math.max(0, finish - 868)) : 0
    const earliest = pair.includes(w.breakfast.guest!) ? 600 : 545
    const start = off ? earliest + ((seed * 3) % 340) : finish - released + (seed % 15)
    const end = Math.min(1250, start + (off ? 255 : 143))
    const l = this.venue(a, b, start, end)
    if (!l) return
    const activity = !green(l)
      ? indoorAct(l, start)
      : a.hobby === '弹吉他' || b?.hobby === '弹吉他'
        ? 1
        : l.kind === 'lake' || l.kind === 'marina'
          ? 12
          : l.kind === 'market'
            ? 9
            : l.kind === 'campus'
              ? 4
              : weekend && b
                ? 14
                : a.hobby === '画画'
                  ? 2
                  : a.hobby === '摄影'
                    ? 3
                    : a.hobby === '观鸟'
                      ? 5
                      : b
                        ? weekend
                          ? 11
                          : 0
                        : [2, 3, 4, 5, 6][seed % 5]
    this.book({ a, b, l, start, end, released, activity, met: false, wet: false, deferred: false })
  }
  private schedule(w: Simulation, kept: Appointment[] = [], restoreCalendar = false) {
    const postponed = !kept.length ? this.events.filter((e) => e.deferred && !e.met) : []
    this.events = []
    this.calendar.clear()
    this.reserved.clear()
    for (const e of kept) {
      if (
        !this.places.includes(e.l) ||
        !e.a.home ||
        (e.b && !e.b.home) ||
        member(e).some(
          (p) =>
            p.age < 18 ||
            p.farm !== undefined ||
            !p.work ||
            isCoffee(p.work) ||
            (!e.met && w.life.protected(p.id) && dist(e.l, p.home!) > 86),
        )
      )
        continue
      this.book(e)
    }
    // Keep deliberately free evenings and all saved reservations intact on reload.
    if (restoreCalendar) return
    const d = (this.day - 1) % 7
    const link = (a: Person, id?: number) => {
      if (id === undefined || a.id >= id) return
      const b = w.profiles[id]
      if (!b || this.calendar.has(b.id)) return
      if (b.hobby === '弹吉他' || (this.day + a.id) % 2) this.add(w, b, a)
      else this.add(w, a, b)
    }
    // Both partners must be free and able to reach the same open venue.
    // Only tick() records a meeting, once both actually arrive there.
    for (const p of w.people) link(p, w.life.get(p.id).partner)
    for (const e of postponed) this.add(w, e.a, e.b)
    const locals = w.people.filter((p) => !this.out(w, p) && !this.calendar.has(p.id))
    // Monday to Friday keep all rail commutes. Saturday and Sunday introduce day trips.
    for (const p of locals) {
      if (d === 6 || d === 2) link(p, this.family.get(p.id)?.[0])
    }
    for (const p of locals) {
      const id = this.buddies.get(p.id)
      if (id === undefined) continue
      const offset = p.id % 5
      if (d === offset || d === (offset + 2) % 5 || d === 5 || (d === 6 && p.id % 3 === 0)) link(p, id)
    }
    for (const p of locals) {
      const chance = nature(p) === 4 ? 3 : 2
      if ((p.id + this.day * 3) % 7 < chance || (d >= 5 && weekendOff(p))) this.add(w, p)
    }
    this.respond(w)
  }
  private note(w: Simulation, e: Appointment, status: number) {
    for (const p of member(e)) {
      const m = this.memories.get(p.id) ?? []
      const code = e.activity === 1 && p.hobby !== '弹吉他' && e.b ? 13 : e.activity
      m.unshift([this.day, Math.floor(w.minutes), e.l.id, actor(e, p)?.id ?? -1, code, status])
      if (m.length > 8) m.length = 8
      this.memories.set(p.id, m)
    }
  }
  private respond(w: Simulation) {
    if (!init(w))
      for (const e of this.events)
        if (e.released && w.minutes >= e.start - 2 && w.minutes < e.start) {
          e.start += e.released
          e.released = 0
        }
    if (!weather(w)) return
    for (const e of this.events) {
      if (
        e.a === w.trip.owner ||
        (e.b && e.b === w.trip.owner) ||
        e.wet ||
        e.met ||
        !green(e.l) ||
        w.minutes < e.start - 45 ||
        w.minutes >= e.end - 20
      )
        continue
      const alt = this.venue(e.a, e.b, e.start, e.end, true)
      e.wet = true
      if (alt) {
        e.l = alt
        e.activity = indoorAct(alt, e.start)
        this.reserve(e)
      } else e.deferred = true
      this.note(w, e, alt ? 2 : 3)
    }
  }
  seek(w: Simulation) {
    this.last = w.minutes
    this.next = 0
    this.respond(w)
  }
  tick(w: Simulation) {
    if (this.last > w.minutes + 1200) {
      this.day++
      this.free = init(w)
      this.schedule(w)
    }
    this.last = w.minutes
    if (this.next > w.t) return
    this.next = w.t + 1.25
    this.respond(w)
    for (const e of this.events) {
      if (e.deferred || !atTime(w, e)) continue
      const a = e.a,
        b = e.b
      if (
        this.out(w, a) ||
        a.at !== e.l ||
        a.visit?.leaving ||
        a.visit?.waiting ||
        (b && (this.out(w, b) || b.at !== e.l || b.visit?.leaving || b.visit?.waiting))
      )
        continue
      if (b && !b.visit && !a.visit) {
        const x = b.x + b.ox - a.x - a.ox,
          z = b.z + b.oz - a.z - a.oz
        if (x * x + z * z > 0.01) {
          a.a = Math.atan2(-z, x)
          b.a = a.a + Math.PI
        }
      }
      if (!e.met) {
        e.met = true
        this.note(w, e, 1)
      }
    }
  }
  plan(w: Simulation, p: Person) {
    const m = w.minutes,
      base = routine(p, m, w.weather === 3, this.day)
    const e = this.calendar.get(p.id)
    if (this.out(w, p) || (e && (e.a === w.trip.owner || (e.b && e.b === w.trip.owner)))) return base
    const off = (this.day - 1) % 7 > 4 && weekendOff(p)
    const home = p.home!
    const rest = (start: number, prev: Lot) => {
      base.stage = 'late'
      base.place = home
      base.previous = prev
      base.purpose = '回家'
      base.time = start
      base.at = '在家休息'
      if (off) base.next = '周末 · 在家休息'
      return base
    }
    if (!e || e.deferred || !w.lots.includes(e.l) || p.skip === e.l) {
      return off ? rest(0, home) : base
    }
    if (m < e.start) {
      if (off) rest(0, home)
      if (off || m >= e.start - 150)
        base.next = clock(e.start) + ' · ' + titles[e.activity] + ' · ' + lotName(e.l)
      return base
    }
    if (m >= e.end) return rest(e.end, e.l)
    const mate = actor(e, p)
    const visit = action(e, p)
    base.previous = off || remoteWork(p) ? home : p.work
    base.place = e.l
    base.stage = 'evening'
    base.purpose = mate ? '赴约 · ' + mate.name : '去' + visit
    base.time = e.start
    base.at = mate && !e.met ? '等候' + mate.name : visit
    base.next = clock(e.end) + ' · 回家'
    return base
  }
  snapshot() {
    return {
      day: this.day,
      free: this.free,
      pairs: [...this.buddies].filter(([a, b]) => a < b),
      notes: [...this.memories].map(([id, rows]) => [id, rows.map((row) => [...row])]),
      events: this.events.map((e) => [
        e.a.id,
        e.b?.id ?? -1,
        e.l.id,
        e.start,
        e.end,
        e.activity,
        e.released,
        +e.met,
        +e.wet,
        +e.deferred,
      ]),
    }
  }
  restore(w: Simulation, raw: unknown) {
    if (!raw || typeof raw !== 'object') return false
    const data = raw as Partial<ReturnType<Social['snapshot']>>
    if (!validId(data.day) || data.day < 1) return false
    this.day = data.day
    this.free = data.free !== false
    this.buddies.clear()
    this.memories.clear()
    const person = (id: number) => validId(id) && !!w.profiles[id]?.home && w.profiles[id].age >= 18
    const list = (x: unknown) => (Array.isArray(x) ? x.slice(0, w.profiles.length) : [])
    for (const v of list(data.pairs)) {
      if (!Array.isArray(v)) continue
      const [a, b] = v
      if (a === b || !person(a) || !person(b) || this.buddies.has(a) || this.buddies.has(b)) continue
      this.buddies.set(a, b)
      this.buddies.set(b, a)
    }
    for (const item of list(data.notes)) {
      if (!Array.isArray(item) || !person(item[0]) || !Array.isArray(item[1])) continue
      const notes = item[1]
        .slice(0, 8)
        .filter(
          (x) =>
            Array.isArray(x) &&
            x.length === 6 &&
            x.every(Number.isSafeInteger) &&
            x[0] > 0 &&
            x[0] <= this.day &&
            x[1] >= 0 &&
            x[1] < 1440 &&
            validId(x[2]) &&
            (x[3] === -1 || (validId(x[3]) && w.profiles[x[3]]?.age >= 18)) &&
            x[4] >= 0 &&
            x[4] < titles.length &&
            x[5] >= 1 &&
            x[5] <= 3,
        )
      this.memories.set(item[0], structuredClone(notes))
    }
    this.events = []
    const used = new Set()
    for (const v of list(data.events)) {
      if (!Array.isArray(v) || v.length !== 10 || !v.every(Number.isSafeInteger)) continue
      const [a, b, l, start, end, activity, released, met, wet, deferred] = v
      const venue = w.lots.find((x) => x.id === l && available(x))
      if (
        !person(a) ||
        (b !== -1 && !person(b)) ||
        a === b ||
        used.has(a) ||
        used.has(b) ||
        !venue ||
        start < 485 ||
        end > 1250 ||
        end <= start ||
        activity < 0 ||
        activity >= titles.length ||
        released < 0 ||
        released > 60 ||
        ![met, wet, deferred].every((flag) => flag === 0 || flag === 1) ||
        (met && deferred) ||
        this.events.some((e) => e.l === venue && start < e.end && end > e.start && !e.deferred && !deferred)
      )
        continue
      used.add(a)
      if (b !== -1) used.add(b)
      this.events.push({
        a: w.profiles[a],
        b: w.profiles[b],
        l: venue,
        start,
        end,
        activity,
        released,
        met: !!met,
        wet: !!wet,
        deferred: !!deferred,
      })
    }
    this.rebuild(w, Array.isArray(data.events))
    return true
  }
}

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const personButton = (p: Person, body: string) =>
  '<button type="button" data-social="' + p.id + '">' + body + '</button>'
const go = (id: string, body: string) => '<button type="button" data-nav="' + id + '">' + body + '</button>'
const tag = (text: string) => '<span class="scTag">' + text + '</span>'
const position = (e: Appointment, w: Simulation) =>
  e.deferred
    ? '等下次放晴'
    : w.minutes < e.start
      ? e.wet
        ? '雨天改约'
        : '已约好'
      : w.minutes >= e.end
        ? e.met
          ? '已赴约'
          : '已结束'
        : e.met
          ? '进行中'
          : '赴约中'
const familyName = (p: Person) =>
  p.farm !== undefined
    ? '禾风岛 · 农舍 ' + (p.farm + 1)
    : p.home
      ? district(p.home) + ' · ' + lotName(p.home) + unitName(p.home, p.id)
      : '准备入住'
function activePlan(w: Simulation, p: Person) {
  const e = w.social.calendar.get(p.id)
  return e && !member(e).some((a) => a === w.trip.owner) ? e : undefined
}
export function socialCard(w: Simulation, p: Person) {
  const e = activePlan(w, p),
    q = e && actor(e, p)
  return (
    '<div class="scInline"><button type="button" data-do="journal-' +
    p.id +
    '"><b>生活手记</b><span>' +
    esc(
      e && !e.deferred
        ? clock(e.start) + ' · ' + (q ? '和' + q.name + ' · ' : '') + action(e, p)
        : traits[nature(p)] + ' · ' + p.hobby,
    ) +
    '</span><b>›</b></button></div>'
  )
}
export function socialPage(w: Simulation, id?: number) {
  const s = w.social,
    day = s.day,
    now = w.minutes
  const scenes = s.events
    .filter((e) => !e.deferred && !member(e).some((a) => a === w.trip.owner))
    .sort((a, b) => {
      const n = (e: Appointment) =>
        atTime(w, e) ? (e.met ? -500 : -300) : e.start > now ? e.start - now : e.start + 1440 - now
      return n(a) - n(b) + (a.b ? 0 : 34) - (b.b ? 0 : 34)
    })
  const p =
    (id !== undefined && w.profiles[id]?.home ? w.profiles[id] : undefined) ?? scenes[0]?.a ?? w.people[0]
  if (!p) return '<article>居民入住后，手记会在这里更新。</article>'
  const e = activePlan(w, p)
  const q = e && actor(e, p),
    f = w.profiles[s.buddies.get(p.id) ?? -1]
  const record = w.life.get(p.id)
  const relatives = new Set(s.family.get(p.id) ?? [])
  if (record.partner !== undefined) relatives.add(record.partner)
  const relationship = (i: number) =>
    record.partner === i ? (record.married ? '配偶' : '恋人')
    : record.parents.includes(i) ? '父母'
    : w.life.children(p.id).includes(i) ? '子女' : '同住'
  const pet = p.home && w.pets.at(p.home, p.id)
  const nearby = pet ?? w.pets.dogs.get(269) ?? w.pets.dogs.values().next().value
  const notes = (s.memories.get(p.id) ?? []).filter((n) => n[0] > day - 7)
  const related = (label: string, other: Person) => {
    const shared = notes.filter((m) => m[3] === other.id && m[5] === 1).length
    return personButton(
      other,
      '<i>' +
        label +
        '</i><b>' +
        esc(other.name) +
        '</b><span>' +
        esc(shared ? '最近一起赴约 ' + shared + ' 次' : other.hobby) +
        '</span>›',
    )
  }
  const week = days
    .map((d, i) => {
      const k = (day - 1) % 7,
        sampleDay = day - ((k - i + 7) % 7)
      const count = notes.filter((n) => n[0] === sampleDay && n[5] === 1).length
      return (
        '<span' +
        (i === k ? ' class="scToday"' : '') +
        '>' +
        d +
        '<i>' +
        (i === k ? '今天' : sampleDay < 1 ? '—' : count ? '赴约' : '·') +
        '</i></span>'
      )
    })
    .join('')
  const legend = (m: Memory) => {
    const [d, t, place, mate, activity, outcome] = m,
      other = w.profiles[mate],
      l = w.lots.find((l) => l.id === place)
    const where = l ? lotName(l) : '旧址 #' + place
    const memory =
      outcome === 3
        ? '因雨推迟' + titles[activity]
        : outcome === 2
          ? '避雨，改去' + where
          : titles[activity] + ' · ' + where
    return (
      '<div><time>' +
      weekday(d) +
      ' ' +
      clock(t) +
      '</time><b>' +
      esc(memory) +
      '</b>' +
      (other?.home ? personButton(other, esc(other.name)) : '<span>独处</span>') +
      '</div>'
    )
  }
  const pool = scenes.filter((a) => a !== e)
  const choose = [
    pool.find((t) => t.b && atTime(w, t)),
    pool.find((t) => t.activity === 1),
    pool.find((t) => t.wet),
    pool.find((t) => t.released),
    pool.find((t) => !t.b),
    ...pool,
  ]
  const picks = [...new Set(choose.filter((x): x is Appointment => !!x))].slice(0, 5)
  const schedule = e
    ? '<h3>' +
      esc(action(e, p)) +
      ' ' +
      tag(position(e, w)) +
      '</h3>' +
      '<div class="scDate">' +
      clock(e.start) +
      '<span> — </span>' +
      clock(e.end) +
      '</div>' +
      (e.deferred
        ? '<p>下雨了，把户外活动留到下次。</p>'
        : '<div class="scStop">' +
          go('b' + e.l.id, esc(district(e.l) + ' · ' + lotName(e.l)) + ' ↗') +
          '</div>') +
      '<div class="scMate">' +
      (q ? personButton(q, '与 ' + esc(q.name) + ' 一起 ›') : '自己的时间') +
      '</div>' +
      (e.released && !e.deferred ? '<p>自动化分担工作，今天可以提前 ' + e.released + ' 分钟收工。</p>' : '') +
      (e.wet && !e.deferred ? '<p>因雨调整了约定地点。</p>' : '')
    : '<h3>今日安排</h3><div class="scDate">' +
      esc(p.action) +
      '</div><p>' +
      esc(
        p.age < 6
          ? '和家人住在一起，白天在家玩耍。'
          : p.age < 18
            ? p.school ? '上学日步行去学习，周末在家休息。' : '在家学习，等待附近的图书馆或校园开放。'
          : p.farm !== undefined
          ? '农忙和休息随天气变化。'
          : p === w.trip.owner
            ? '去往远方，回城后继续见朋友。'
            : p.gate
              ? '跟随北河线通勤，周末再去赴约。'
              : '今天没有固定邀约，按自己的节奏度过。',
      ) +
      '</p>'
  return (
    '<section class="scJournal" data-resident="' +
    p.id +
    '"><div class="scMeta"><b>生活手记</b> 第 ' +
    day +
    ' 天 · ' +
    weekday(day) +
    '<span>今日共 ' +
    scenes.filter((a) => a.b).length +
    ' 组邀约　' +
    scenes.filter((a) => a.b && a.met).length +
    ' 组已相聚</span></div>' +
    '<div class="scGrid"><article class="scPortrait"><div class="scIdentity"><i>' +
    esc(p.name.slice(0, 1)) +
    '</i><div><strong>' +
    esc(p.name) +
    '</strong><small>' +
    p.age +
    ' 岁 · ' +
    esc(p.job) +
    '</small></div></div><div class="scLabels">' +
    tag(traits[nature(p)]) +
    tag(esc(p.hobby)) +
    '</div><p>' +
    esc(familyName(p)) +
    '</p>' +
    go('p' + p.id, '找到' + esc(p.name) + ' →') +
    (nearby ? go('dog' + nearby.owner.id, (pet ? '回家看看' : '拜访小狗') + nearby.name + ' →') : '') +
    '</article>' +
    '<article class="scWhen">' +
    schedule +
    '</article>' +
    '<article><h3>身边的人</h3><div class="scPeople">' +
    (f && !relatives.has(f.id) ? related('好友', f) : '') +
    [...relatives].map((i) => related(relationship(i), w.profiles[i])).join('') +
    (!f && !relatives.size ? '<p>刚刚安顿下来。</p>' : '') +
    '</div></article>' +
    '<article class="scBook"><h3>最近七天 <small>保留最近八条手记</small></h3><div class="scWeek">' +
    week +
    '</div>' +
    '<div class="scNotes">' +
    (notes.length
      ? notes.map(legend).join('')
      : '<p>赴约、改约和独自出游后，手记会记下相遇的时间和地点。</p>') +
    '</div></article>' +
    '<article><h3>今天的晴屿湾</h3><div class="scDiscover">' +
    (picks
      .map((t) =>
        personButton(
          t.a,
          '<time>' +
            clock(t.start) +
            '</time><span><b>' +
            esc(action(t, t.a)) +
            '</b><small>' +
            esc(t.a.name + (t.b ? ' · ' + t.b.name : '')) +
            '</small></span><i>' +
            position(t, w) +
            '</i>',
        ),
      )
      .join('') || '<p>今天没有其他邀约。</p>') +
    '</div></article></div></section>'
  )
}

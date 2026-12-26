import { capacity, district, type Lot } from './city.ts'
import { dist } from './math.ts'
import { entrantsFor, archiveLimit, checkRegister, type Departure } from './register.ts'
import { arrivals, emigrant } from './migration.ts'
import { citizens, islandStart } from './fleet.ts'
import { homesteads } from './islanders.ts'
import { unitCount } from './units.ts'
import type { Person, Simulation } from './simulation.ts'

export const foundingPopulation = citizens + homesteads.length
export const populationLimit = 720
export type LifeEvent = { quarter: number; ids: number[]; text: string; kind: string }
export type LifeState = { quarter: number; focus: number; rows: number[][]; events: LifeEvent[]; exits?: Departure[]; arrived?: [number,number][]; farmOwners?: number[] }
export type Member = {
  born: number
  partner?: number
  married: boolean
  since: number
  parents: number[]
  generation: number
  rank: number
  xp: number
  trained: number
  moved: number
}
const valid = (n: number, max: number, min = 0) => Number.isSafeInteger(n) && n >= min && n <= max
const fail = () => {
  throw Error('家庭档案或亲属关系无效')
}
const historyLimit = 640
const kinds = ['birth', 'school', 'career', 'date', 'wedding', 'move', 'study', 'adult', 'reunion', 'arrival', 'departure', 'succession', 'retire']
function ancestry(id: number, parents: (id: number) => number[]) {
  const family = new Set([id])
  for (const p of family) for (const parent of parents(p)) family.add(parent)
  return family
}
function related(a: number, b: number, parents: (id: number) => number[]) {
  const branch = ancestry(a, parents)
  for (const p of ancestry(b, parents)) if (branch.has(p)) return true
  return false
}

// Family links are IDs in an append-only register. Earlier IDs are stable even
// across road edits, vacant housing, a move by the whole household and reload.
export function parseLife(input: unknown): LifeState | undefined {
  if (input === undefined) return
  const data = input as LifeState
  if (
    !data ||
    !valid(data.quarter, 40000) ||
    !Array.isArray(data.rows) ||
    !valid(data.rows.length, archiveLimit, foundingPopulation) ||
    !valid(data.focus, data.rows.length - 1, -1) ||
    !Array.isArray(data.events) ||
    data.events.length > historyLimit
  )
    fail()
  const { quarter, focus, rows } = data
  const {arrived,exits} = checkRegister(data)
  if (rows.length - exits.size > populationLimit) fail()
  const parents = (id: number) => rows[id].slice(8).filter((n) => n !== -1)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (!Array.isArray(row) || row.length !== 10 || !row.every(Number.isSafeInteger)) fail()
    const [born, partner, since, married, rank, xp, trained, moved, a, b] = row
    if (
      !valid(born, quarter, -400) ||
      !valid(partner, rows.length - 1, -1) ||
      partner === i ||
      !valid(since, quarter) ||
      !valid(married, 1) ||
      !valid(rank, 5, 1) ||
      !valid(xp, 99) ||
      !valid(trained, quarter, -1) ||
      !valid(moved, quarter, -1)
    )
      fail()
    if (i < foundingPopulation) {
      if (born > -72 || a !== -1 || b !== -1) fail()
    } else if (arrived.has(i)) {
      const entry = arrived.get(i)!
      if (a !== -1 || b !== -1 || entry-born<72 || entry-born>200 || (partner>=0 && since<entry)) fail()
    } else if (
      !valid(a, i - 1) ||
      !valid(b, i - 1) ||
      a === b ||
      born < 0 ||
      born < (arrived.get(a) ?? 0) || born < (arrived.get(b) ?? 0) ||
      born > (exits.get(a)?.at ?? quarter) || born > (exits.get(b)?.at ?? quarter) ||
      born - rows[a][0] < 72 ||
      born - rows[b][0] < 72 ||
      related(a, b, parents)
    )
      fail()
    if (partner < 0 && married) fail()
    if (a >= 0 && (rows[a][1] !== b || rows[b][1] !== a || !rows[a][3] || rows[a][2] > born)) fail()
  }
  for (let i = 0; i < rows.length; i++) {
    const [born, partner, since, married] = rows[i]
    if (partner < 0) continue
    const other = rows[partner]
    if (
      since - born < 72 ||
      other[1] !== i ||
      other[2] !== since ||
      other[3] !== married ||
      related(i, partner, parents)
    )
      fail()
  }
  const events = data.events.map((e) => {
    if (
      !e ||
      !valid(e.quarter, quarter) ||
      !Array.isArray(e.ids) ||
      !valid(e.ids.length, 8, 1) ||
      !e.ids.every((id) => valid(id, rows.length - 1)) ||
      !kinds.includes(e.kind) ||
      typeof e.text !== 'string' ||
      e.text.length > 108 ||
      /[<>&"'\x00-\x1f]/.test(e.text)
    )
      fail()
    return { kind: e.kind, ids: [...e.ids], quarter: e.quarter, text: e.text }
  })
  return { quarter, focus, rows: rows.map((r) => r.slice()), events,
    ...(data.farmOwners ? {farmOwners:data.farmOwners.slice()}:{}),
    ...(arrived.size ? {arrived:[...arrived]}:{}),
    ...(exits.size ? {exits:[...exits.values()]}:{}) }
}

const birthName = (w: Simulation, parent: Person, id: number, used = new Set(w.profiles.map((p) => p.name))) => {
  const spring = [...'星小心予安闻知晓明沐初若思云景宁晴雨今语千夏乐清林月锦依']
  const coast = [...'屿禾尧新秋嘉悦桐航岚昕舟乔然辰宁竹风安阳韵湾一青语念澄帆野雅辰溪晨']
  for (let i = 0; i < spring.length * coast.length; i++) {
    const k = id * 103 + i
    const name = parent.name[0] + spring[Math.floor(k / coast.length) % spring.length] + coast[k % coast.length]
    if (!used.has(name)) return name
  }
  return parent.name[0] + '小' + id
}
const ageAt = (r: Member, quarter: number) => Math.min(100, Math.floor((quarter - r.born) / 4))
const available = (w: Simulation, p: Person) =>
  p.farm === undefined && !p.cab && !p.ride && w.trip.owner !== p && w.breakfast.guest !== p
const worker = (p: Person) =>
  p.age >= 18 && p.job !== '大学生' && p.home && p.work && p.home !== p.work && p.farm === undefined
const grade = (age: number) => (age < 3 ? -1 : age < 6 ? 0 : age < 12 ? 1 : age < 18 ? 2 : 3)
const newMember = (born: number): Member => ({
  born,
  since: 0,
  married: false,
  parents: [],
  generation: 1,
  rank: 1,
  xp: 0,
  trained: -1,
  moved: -1,
})
export class LifeBook {
  quarter = 0
  events: LifeEvent[] = []
  private farmOwners = homesteads.map((_,i)=>islandStart+i)
  exits = new Map<number, Departure>()
  arrived = new Map<number, number>()
  private focus = -1
  private totals = { wedding: 0, birth: 0, career: 0 }
  private members: Member[] = []
  private offspring = new Map<number, number[]>()
  private indexChild(id: number, parents: number[]) {
    for (const parent of parents) {
      let kids = this.offspring.get(parent)
      if (!kids) this.offspring.set(parent, (kids = []))
      kids.push(id)
    }
  }
  get(id: number): Member {
    return this.members[id] ?? newMember(0)
  }
  children(id: number): number[] {
    return this.offspring.get(id) ?? []
  }
  kin(id: number): number[] {
    const r = this.get(id)
    return [...(r.partner !== undefined && r.married ? [r.partner] : []), ...this.children(id), ...r.parents]
  }
  protected(id: number) {
    const r = this.get(id)
    return r.partner !== undefined || r.parents.length > 0 || this.offspring.has(id) || r.moved >= 0
  }
  household(w: Simulation, id: number): number[] {
    const owner = w.profiles[id]?.age < 18 ? (this.get(id).parents[0] ?? id) : id
    const r = this.get(owner)
    const adults = [owner]
    if (r.married && r.partner !== undefined && !this.exits.has(r.partner)) adults.push(r.partner)
    return [
      ...new Set([
        ...adults,
        ...adults.flatMap((i) => this.children(i).filter((c) => !this.exits.has(c) && w.profiles[c]?.age < 18)),
      ]),
    ]
  }
  restore(w: Simulation, input: unknown, _profiles?: unknown) {
    const data = parseLife(input)
    this.arrived=new Map(data?.arrived ?? [])
    this.exits=new Map((data?.exits ?? []).map(e=>[e.id,e]))
    this.members = []
    this.offspring.clear()
    this.quarter = data?.quarter ?? 0
    this.focus = data?.focus ?? -1
    this.events = data?.events ?? []
    const used = new Set(w.profiles.map(p=>p.name))
    for (let i = 0; i < (data?.rows.length ?? w.profiles.length); i++) {
      const row = data?.rows[i]
      if (!row) {
        const age = w.profiles[i].age
        const r = newMember(-age * 4)
        if (w.profiles[i].farm === undefined) {
          // Established residents arrive at different stages of their career.
          r.rank = 1 + Math.max(0, Math.min(3, Math.floor((age - 22) / 12)))
          r.xp = (age * 17 + i * 43) % 72
        }
        this.members.push(r)
        continue
      }
      const [born, partner, since, married, rank, xp, trained, moved, a, b] = row
      const parents = a >= 0 ? [a, b] : []
      const generation = parents.length ? Math.max(this.get(a).generation, this.get(b).generation) + 1 : 1
      const r = {
        born,
        partner: partner >= 0 ? partner : undefined,
        since,
        married: !!married,
        rank,
        xp,
        trained,
        moved,
        parents,
        generation,
      }
      this.members.push(r)
      const age = ageAt(r, this.exits.get(i)?.at ?? this.quarter)
      if (!w.profiles[i]) {
        const name=birthName(w, w.profiles[a<0?entrantsFor(i):a], i, used)
        w.newResident(name, age)
        used.add(name)
      }
      if(this.exits.has(i)) w.profiles[i].action = this.exits.get(i)!.away ? '已迁出' : '已离世'
      w.profiles[i].age = age
      this.indexChild(i, parents)
    }
    this.farmOwners = data?.farmOwners?.slice() ?? homesteads.map((_,i)=>islandStart+i)
    this.farmOwners.forEach((id,i)=>{
      if(id!==islandStart+i)w.passFarm(w.profiles[islandStart+i],w.profiles[id])
    })
  }
  ready(w: Simulation) {
    for (let i = this.members.length; i < w.profiles.length; i++)
      this.members.push(newMember(this.quarter - 4 * w.profiles[i].age))
  }
  snapshot(): LifeState {
    const rows = this.members.map((r) => [
      r.born,
      r.partner ?? -1,
      r.since,
      Number(r.married),
      r.rank,
      r.xp,
      r.trained,
      r.moved,
      r.parents[0] ?? -1,
      r.parents[1] ?? -1,
    ])
    return {
      quarter: this.quarter,
      focus: this.focus,
      rows,
      ...(this.farmOwners.some((id,i)=>id!==islandStart+i)?{farmOwners:this.farmOwners.slice()}:{}),
      ...(this.arrived.size ? {arrived:[...this.arrived]}:{}),
      ...(this.exits.size ? {exits:[...this.exits.values()].map(e=>({...e}))}:{}),
      events: this.events.map((e) => ({ ...e, ids: e.ids.slice() })),
    }
  }
  private note(kind: string, ids: number[], text: string) {
    if (kind === 'wedding' || kind === 'birth' || kind === 'career') this.totals[kind]++
    this.events.unshift({ quarter: this.quarter, kind, ids, text })
    if (this.events.length > historyLimit) {
      // High-volume promotion announcements should not displace family history.
      const important = new Set([this.focus, ...this.kin(this.focus)])
      let cut = this.events.length - 1
      for (; cut >= 0; cut--) {
        const e = this.events[cut]
        if ((e.kind === 'career' || e.kind === 'reunion') && !e.ids.some((id) => important.has(id))) break
      }
      if (cut >= 0) this.events.splice(cut, 1)
      else this.events.pop()
    }
  }
  private single(p?: Person) {
    return !!p && !!p.home && p.farm === undefined && p.age >= 18 && this.get(p.id).partner === undefined
  }
  suitor(w: Simulation, id: number): Person | undefined {
    const p = w.profiles[id]
    if (!this.single(p)) return
    const friend = w.social.buddies.get(id)
    let match: Person | undefined,
      score = Infinity
    for (const b of w.people) {
      if (p === b || !this.single(b) || p.home === b.home || w.social.family.get(id)?.includes(b.id)) continue
      const cost =
        dist(p.home!, b.home!) * 0.4 +
        Math.abs(p.age - b.age) * 3 -
        (b.id === friend ? 24 : 0) -
        (p.hobby === b.hobby ? 16 : 0) -
        (w.social.memories.get(id)?.some((e) => e[3] === b.id && e[5] === 1) ? 16 : 0) -
        (b.home!.kind === 'villa' ? 4 : 0)
      if (cost >= score || related(id, b.id, (i) => this.get(i).parents)) continue
      score = cost
      match = b
    }
    return match
  }
  featured(w: Simulation) {
    const pin = w.profiles[this.focus]
    if (pin?.home) return pin.id
    const eligible = (p: Person) =>
      !!p.home && p.home.kind === 'villa' && p.age >= 22 && p.age <= 33 && !!worker(p) && available(w, p)
    const schools = w.leisure.filter((l) => l.kind === 'campus' || l.kind === 'library')
    const distance = (p: Person) => (schools.length ? Math.min(...schools.map((l) => dist(l, p.home!))) : 0)
    const first = w.people
      .filter((p) => eligible(p) && this.single(p))
      .sort((a, b) => distance(a) - distance(b) || a.id - b.id)
      .find((p) => {
        const other = this.suitor(w, p.id)
        return other && other.age >= 20 && other.age <= 41 && available(w, other)
      })
    return (
      (first ?? w.people.find(eligible) ?? w.people.find((p) => p.farm === undefined) ?? w.people[0])?.id ?? -1
    )
  }
  private pair(a: Person, b: Person) {
    const x = this.get(a.id),
      y = this.get(b.id)
    x.partner = b.id
    y.partner = a.id
    x.since = y.since = this.quarter
    this.note('date', [a.id, b.id], a.name + '和' + b.name + '开始交往')
  }
  meet(w: Simulation, id: number) {
    const p = w.profiles[id]
    if (!this.single(p)) return '请选择在本城生活的单身成年人'
    const b = this.suitor(w, id)
    if (!b) return '暂无合适人选，等更多居民入住吧'
    this.focus = id
    this.pair(p, b)
    return this.events[0].text
  }
  private experience(p: Person, n: number) {
    const r = this.get(p.id)
    if (r.rank >= 5) return
    r.xp += n
    if (r.xp < 100) return
    r.rank++
    r.xp = r.rank === 5 ? 0 : r.xp - 100
    this.note('career', [p.id], p.name + '在' + p.job + '岗位晋升至 ' + r.rank + ' 级')
  }
  train(w: Simulation, id: number) {
    const p = w.profiles[id]
    if (!p || !worker(p)) return '在本城正式上岗后可进修'
    const r = this.get(id)
    if (r.rank >= 5) return '已经达到职业最高等级'
    if (r.trained === this.quarter) return '本季已进修，下季可以继续'
    r.trained = this.quarter
    this.focus = id
    const rank = r.rank
    this.note('study', [id], p.name + '参加岗位进修，经验增加 45')
    this.experience(p, 45)
    return rank !== r.rank ? this.events[0].text : '本季进修完成 · 经验 +45'
  }
  // Count both the total capacity and the beds behind one front door.
  private options(w: Simulation, ids: number[], extra = false) {
    const members = new Set(ids)
    const occupied = new Map<number, number>(),
      units = new Map<number, number>()
    for (const p of w.profiles) {
      const l = p.home
      if (!l || members.has(p.id)) continue
      const k = 4 * l.id + (p.id % unitCount(l))
      occupied.set(l.id, (occupied.get(l.id) ?? 0) + 1)
      units.set(k, (units.get(k) ?? 0) + 1)
    }
    const group = extra ? [...ids, w.profiles.length] : ids
    const p = w.profiles[ids[0]]
    const choice = w.homes.filter((l) => {
      const count = unitCount(l),
        door = group[0] % count
      return (
        group.every((id) => id % count === door) &&
        (occupied.get(l.id) ?? 0) + group.length <= Math.floor(capacity(l) * (l.growth?.fill ?? 1)) &&
        (units.get(l.id * 4 + door) ?? 0) + group.length <= 4
      )
    })
    const score = (l: Lot) =>
      (members.size > 1 && ids.some((id) => w.profiles[id].home === l) ? -50 : 0) +
      (p.work ? dist(l, p.work) : 0) +
      (occupied.get(l.id) ?? 0) * 5
    return choice
      .map((l) => ({ l, value: score(l) }))
      .sort((a, b) => a.value - b.value || a.l.id - b.l.id)
      .map((o) => o.l)
  }
  homes(w: Simulation, id: number): Lot[] {
    const p = w.profiles[id]
    if (!p?.home || p.farm !== undefined) return []
    const ids = this.household(w, id)
    return this.options(w, ids).filter((l) => l !== p.home)
  }
  private place(w: Simulation, ids: number[], l: Lot) {
    for (const id of ids) {
      const p = w.profiles[id]
      p.home = l
      this.get(id).moved = this.quarter
      p.log.push([Math.floor(w.minutes), l.id, 2])
      if (p.log.length > 6) p.log.shift()
    }
  }
  move(w: Simulation, id: number, lotId: number) {
    const ids = this.household(w, id)
    const l = this.homes(w, id).find((l) => l.id === lotId)
    if (!l) return '这里已经没有合适的空房'
    if (!ids.every((i) => available(w, w.profiles[i]))) return '等家人结束行程后再搬家'
    this.focus = id
    this.place(w, ids, l)
    this.note(
      'move',
      ids,
      w.profiles[id].name + (ids.length > 1 ? '一家' : '') + '搬到' + district(l) + ' ' + l.id + ' 号',
    )
    w.resettle(ids)
    return this.events[0].text
  }
  private family(w: Simulation, a: Person, b: Person, changed: Set<number>) {
    const x = this.get(a.id),
      y = this.get(b.id)
    if (this.quarter - x.since < 2 || !a.home || !b.home || !available(w, a) || !available(w, b)) return
    const ids = [a.id, b.id]
    if (!x.married) {
      const l = this.options(w, ids, true)[0] ?? this.options(w, ids)[0]
      if (!l) return
      this.place(w, ids, l)
      x.married = y.married = true
      x.since = y.since = this.quarter
      changed.add(a.id)
      changed.add(b.id)
      this.note('wedding', ids, a.name + '和' + b.name + '结婚，在' + district(l) + '安家')
      return
    }
    if (
      this.children(a.id).length ||
      Math.min(a.age, b.age) < 20 ||
      Math.max(a.age, b.age) > 45 ||
      w.profiles.length - this.exits.size >= populationLimit ||
      w.profiles.length >= archiveLimit ||
      a.home !== b.home ||
      !this.options(w, ids, true).includes(a.home)
    )
      return
    const child = w.newResident(birthName(w, a, w.profiles.length), 0, a.home)
    const r = newMember(this.quarter)
    r.parents = ids
    r.generation = Math.max(x.generation, y.generation) + 1
    this.members[child.id] = r
    this.indexChild(child.id, ids)
    changed.add(child.id)
    this.note('birth', [...ids, child.id], a.name + '和' + b.name + '迎来了' + child.name)
  }
  private leave(w: Simulation,p: Person,away=false) {
    const id=p.id, r=this.get(id)
    const heir=away?-1:[...this.children(id),r.partner].find((n):n is number=>
      n!==undefined && !this.exits.has(n)&&w.profiles[n].age<78)??-1
    const a=w.money.account(id)
    const estate=away?0:Math.max(0,a.cash-a.arrears)
    if(heir>=0) w.money.account(heir).cash+=estate
    a.cash=a.arrears=a.tax=a.gross=a.rent=a.aid=a.spent=0
    this.exits.set(id,{id,at:this.quarter,heir,estate,away})
    w.retireAddress(p,away)
    if(this.focus===id)this.focus=heir
    this.note(away?'departure':'succession',heir>=0?[id,heir]:[id],away?p.name+'离开海湾，前往外地生活':
      p.name+'安详离世，享年 '+p.age+' 岁'+(heir>=0?'，'+w.profiles[heir].name+'继承 '+estate+' 湾元':''))
  }
  private season(w: Simulation) {
    this.quarter++
    const before=w.profiles.length
    const changed = new Set<number>()
    for (const p of w.profiles) {
      if(this.exits.has(p.id))continue
      const r = this.get(p.id),
        age = ageAt(r, this.quarter)
      if (grade(p.age) !== grade(age)) {
        this.note(
          age < 18 ? 'school' : 'adult',
          [p.id, ...r.parents],
          p.name +
            (age === 3
              ? '进入学龄前阶段'
              : age === 6
                ? '开始小学生活'
                : age === 12
                  ? '升入中学'
                  : '成年，开始独立生活'),
        )
        changed.add(p.id)
        p.work = undefined
      }
      if (p.job === '大学生' && age > 26 && p.work?.kind === 'campus') {
        p.job = p.id % 4 === 0 ? '讲师' : '教务员'
        this.note('adult', [p.id], p.name + '毕业后留校，成为' + p.job)
      }
      p.age = age
      if (worker(p)) {
        const atWork = p.at === p.work || p.log.some((e) => e[1] === p.work!.id && e[2] === 1)
        this.experience(p, 3 + ((p.id * 37 + this.quarter * 5) % 7) + (atWork ? 5 : 0))
      }
    }
    for (const p of w.profiles) {
      const b = this.get(p.id).partner
      if (b !== undefined && b > p.id) this.family(w, p, w.profiles[b], changed)
    }
    // Match a small number of neighbours each season. Existing friendships,
    // shared interests and the distance between homes influence this choice.
    const singles = w.people.filter((p) => this.single(p) && p.age >= 20 && p.age <= 42 && available(w, p))
    if (singles.length > 1) {
      const a = singles[(this.quarter * 53) % singles.length]
      const b = this.suitor(w, a.id)
      if (b) this.pair(a, b)
    }
    let passed=0, movedOut=0, movedIn=0
    if(w.era?.active){
      for(const p of w.profiles){
        if(this.exits.has(p.id)||p.age<80+(p.id*13%17))continue
        if(p.farm!==undefined){
          const farm=p.farm,id=w.profiles.length
          if(id>=archiveLimit)continue
          const next=w.newResident(birthName(w,w.profiles[entrantsFor(id)],id),26)
          this.members.push(newMember(this.quarter-104))
          this.arrived.set(id,this.quarter)
          this.farmOwners[farm]=id
          w.passFarm(p,next)
          this.note('arrival',[id],next.name+'来到禾风岛，接手 '+(farm+1)+' 号农舍')
          movedIn++
        }
        if(this.children(p.id).some(id=>w.profiles[id].age<18))continue
        this.leave(w,p)
        passed++
      }
      const out=emigrant(w)
      if(out&&out.home&&available(w,out)&&!this.protected(out.id)){
        this.leave(w,out,true)
        movedOut++
      }
      const slots=Math.min(populationLimit+this.exits.size,archiveLimit)-w.profiles.length
      for(const home of arrivals(w,slots)){
        const id=w.profiles.length,age=21+(id*29%16)
        const p=w.newResident(birthName(w,w.profiles[entrantsFor(id)],id),age,home)
        this.members.push(newMember(this.quarter-4*age))
        this.arrived.set(id,this.quarter)
        this.note('arrival',[id],p.name+'迁入'+district(home)+' '+home.id+' 号')
        movedIn++
        changed.add(id)
      }
    }
    if(changed.size)w.resettle([...changed])
    else if(passed||movedOut)w.connect(w.lots)
    w.money.settle(w)
    if(w.era?.active)w.era.census(w,w.profiles.length-before-movedIn,movedIn,movedOut,passed)
  }
  advance(w: Simulation, seasons: number) {
    if (w.stable) return '稳定生活中，切回持续演进后可推进季节'
    if (!valid(seasons, 40, 1) || this.quarter + seasons > 40000) return '已经到达年历边界'
    this.totals = { birth: 0, wedding: 0, career: 0 }
    for (let i = 0; i < seasons; i++) this.season(w)
    const { wedding, birth, career } = this.totals
    return (
      (seasons === 4 ? '又过了一年' : seasons + ' 季过去了') +
      ' · ' +
      wedding +
      ' 对结婚 · ' +
      birth +
      ' 位新生儿 · ' +
      career +
      ' 次晋升'
    )
  }
  midnight(w: Simulation) {
    if (w.stable) return
    for (const p of w.people) {
      const partner = this.get(p.id).partner
      if (partner === undefined || p.id >= partner) continue
      const date = w.social.memories
        .get(p.id)
        ?.find((m) => m[0] === w.social.day - 1 && m[3] === partner && m[5] === 1)
      if (date)
        this.note(
          'reunion',
          [p.id, partner],
          p.name + '和' + w.profiles[partner].name + '如约相聚，留下共同的回忆',
        )
    }
    this.advance(w, 1)
  }
}

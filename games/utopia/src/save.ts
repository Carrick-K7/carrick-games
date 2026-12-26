import { parseEra, type EraState } from './era.ts'
import { parseSupply, type Reserve } from './supply.ts'
import type { Away } from './journey.ts'
import type { Pocket } from './venues.ts'
import { designCount } from './designs.ts'
import { zoning, floors } from './growth.ts'
import { parseLedger, wallet, type Ledger } from './finance.ts'
import { foundingPopulation, parseLife, type LifeState } from './households.ts'
import { project } from './curves.ts'
import { parseCivic, type CivicState } from './civic.ts'
import { plans, addSites, suburbs, sample, check, type Lot } from './city.ts'
import type { Profile, Entry } from './routines.ts'
import { Simulation } from './simulation.ts'
import { permitted, parseRoads, type RoadLink } from './planning.ts'
import { configured, parseMobility, type Mobility } from './mobility.ts'
import { fixedLights } from './trafficFlow.ts'
export const key = 'carrick.tiny.01'
export const weatherNames = ['晴朗', '多云', '小雨', '大雨', '雨后']
export type State = {
  format: 'TINY-05'
  layout: 2
  profiles?: Profile[]
  pocket?: Pocket
  away?: Away
  north: 1
  utopia?: 1
  stable?: boolean
  growth: boolean
  buildings: Lot[]
  roads?: readonly RoadLink[]
  mobility?: Mobility
  life?: LifeState
  era?: EraState
  ledger?: Ledger
  civic?: CivicState
  time: number
  weather: number
  locked: boolean
  favorites: number[]
  quality: number
  dof: boolean
  breakfast?: unknown
  pets?: unknown
  social?: unknown
  coupe?: unknown
  traffic?: unknown
  passengerTrips?: number
  handovers?: number
  supply?: Reserve
  stamp: number
}
export function fresh(): State {
  return {
    format: 'TINY-05',
    layout: 2,
    north: 1,
    utopia: 1,
    stable: false,
    growth: true,
    buildings: sample(),
    time: 952,
    weather: 0,
    locked: false,
    favorites: [],
    quality: 2,
    dof: true,
    stamp: 0,
  }
}
// Archived residents keep their names, family records and estate entries.
// Their vacant address and closed account do not need a full row on disk.
export function encode(s: State) {
  if (!s.era || !s.life?.exits?.length || !s.ledger || !s.profiles) return JSON.stringify(s)
  const profiles: (Profile|null)[] = [...s.profiles]
  const wallets: (Ledger['wallets'][number]|null)[] = [...s.ledger.wallets]
  for (const {id} of s.life.exits) {
    const row = profiles[id]
    if (row && !row.home && !row.job && !row.log.length && !row.bought && !row.loan) profiles[id] = null
    const account = wallets[id]
    if (account && Object.values(account).every(n=>n===0)) wallets[id] = null
  }
  return JSON.stringify({...s,profiles,ledger:{...s.ledger,wallets}})
}

export function parse(json: string): State {
  if (json.length > 3600000) throw Error('文件过大')
  const o = JSON.parse(json)
  if (json.length > 750000 && !o?.era) throw Error('文件过大')
  if (
    !['TINY-01', 'TINY-05'].includes(o?.format) ||
    !Array.isArray(o.buildings) ||
    o.buildings.length > 1800 ||
    !Number.isFinite(o.time) ||
    o.time < 0 ||
    o.time >= 1440
  )
    throw Error('请选择有效的 Carrick Utopia 存档')
  const lots: Lot[] = []
  const roads = parseRoads(o.roads)
  for (const item of o.buildings) {
    if (!item || typeof item !== 'object') throw Error('建筑记录无效')
    const { id, h, x, z, turn, seed } = item as Lot
    const kind = item.kind === 'metro' ? 'bikes' : (item as Lot).kind
    if (
      !Object.hasOwn(plans, kind) ||
      typeof kind !== 'string' ||
      !Number.isInteger(id) ||
      id <= 0 ||
      id > 1e7 ||
      ![0, 1, 2, 3].includes(turn) ||
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 1e6 ||
      !Number.isFinite(h) ||
      h < 2.9 ||
      h > 72 ||
      lots.some((l) => l.id === id)
    )
      throw Error('建筑记录无效')
    const l: Lot = { kind, id, h, x, z, turn, seed }
    if (kind === 'flats') l.h = Math.min(h, 6.3)
    if (item.axis !== undefined) {
      if (!Number.isFinite(item.axis) || Math.abs(item.axis) > 7 || z >= -224) throw Error('地块朝向无效')
      l.axis = item.axis
    }
    if (item.design !== undefined) {
      if (!Number.isInteger(item.design) || item.design < 0 || item.design >= designCount(kind))
        throw Error('未知的建筑样式')
      l.design = item.design
    }
    if (item.growth) {
      const { zone, level, progress, age, fill } = item.growth as NonNullable<Lot['growth']>
      if (
        typeof zone !== 'string' ||
        !Object.hasOwn(zoning, zone) ||
        zoning[zone] !== kind ||
        ![1, 2, 3].includes(level) ||
        (floors[zone][level - 1] !== h && !(zone === 'home' && [10, 15, 21][level - 1] === h)) ||
        ![age, progress, fill].every(Number.isFinite) ||
        age < 0 ||
        age > 1e10 ||
        progress < 0 ||
        progress > 1 ||
        fill < 0 ||
        fill > 1 ||
        (progress < 1 && fill > 0)
      )
        throw Error('规划记录无效')
      l.h = floors[zone][level - 1]
      l.growth = { zone, level, progress, age, fill }
    }
    if (o.layout !== 2) Object.assign(l, project(l))
    if (check(l, lots, roads, !roads.length)) throw Error('存档含有重叠的建筑或无效位置')
    lots.push(l)
  }
  // Existing saves retain every player edit. New blocks never overlap the original map.
  if (o.format === 'TINY-01' && lots.length) {
    let next = Math.max(...lots.map((l) => l.id), 1000)
    for (const l of sample().slice(74, 124)) {
      l.id = ++next
      if (!check(l, lots)) lots.push(l)
    }
  }
  if ((!o.north || o.format === 'TINY-01') && lots.length) {
    let next = Math.max(2600, ...lots.map((l) => l.id))
    for (const l of suburbs()) {
      if (lots.some((o) => o.id === l.id)) l.id = ++next
      if (!check(l, lots)) lots.push(l)
    }
  }
  const upgrade = (!o.utopia || !o.north || o.format === 'TINY-01') && lots.length > 0
  if (upgrade) addSites(lots)
  const mobility = parseMobility(o.mobility, roads, lots, fixedLights)
  const life = parseLife(o.life)
  const era = parseEra(o.era,life?.quarter ?? 0)
  if ((era && !life) || roads.some(e=>!permitted(e.a,era?.stage??0) || !permitted(e.b,era?.stage??0)))
    throw Error("街道超出当前城市边界")
  const residents = life?.rows.length ?? foundingPopulation
  const civic = parseCivic(o.civic)
  if (!era && (life?.arrived?.length || life?.exits?.length)) throw Error('缺少城市演化记录')
  if (era && life?.exits && Array.isArray(o.ledger?.wallets)) {
    for (const {id} of life.exits) if (o.ledger.wallets[id] === null) o.ledger.wallets[id] = wallet()
  }
  const ledger = parseLedger(o.ledger, life?.quarter ?? 0, residents)
  if (life && (!Array.isArray(o.profiles) || o.profiles.length !== residents))
    throw Error('家庭档案与居民名册不一致')
  return {
    format: 'TINY-05',
    layout: 2,
    north: 1,
    utopia: 1,
    ...(Array.isArray(o.profiles)
      ? {
          profiles: o.profiles.slice(0, residents).map((p: Profile) => ({
            home: Number.isInteger(p?.home) ? p.home : 0,
            loan: p?.loan === true,
            bought: typeof p?.bought === 'string' ? p.bought.slice(0, 16) : undefined,
            job: !upgrade && Number.isInteger(p?.job) ? p.job : 0,
            log: Array.isArray(p?.log)
              ? p.log
                  .slice(-6)
                  .filter(
                    (e) =>
                      Array.isArray(e) &&
                      e.length === 3 &&
                      e.every(Number.isInteger) &&
                      e[0] >= 0 &&
                      e[0] < 1440 &&
                      e[2] >= 0 &&
                      e[2] <= 2,
                  )
              : [],
          })),
        }
      : {}),
    pocket: {
      loan: o.pocket?.loan === true,
      purchases:
        Number.isSafeInteger(o.pocket?.purchases) && o.pocket.purchases >= 0 ? o.pocket.purchases : 0,
      last: typeof o.pocket?.last === 'string' ? o.pocket.last.slice(0, 20) : '',
    },
    away:
      o.away?.destination === '舟岚市' &&
      [o.away.id, o.away.vehicle, o.away.slot].every(Number.isSafeInteger) &&
      Number.isFinite(o.away.remaining) &&
      o.away.remaining > 0 &&
      o.away.remaining <= 425 &&
      Number.isFinite(o.away.returnAt) &&
      o.away.returnAt >= 0 &&
      o.away.returnAt < 1440
        ? {
            id: o.away.id,
            destination: '舟岚市',
            returnAt: o.away.returnAt,
            vehicle: o.away.vehicle,
            slot: o.away.slot,
            remaining: o.away.remaining,
          }
        : undefined,
    stable: o.stable === true,
    growth: o.growth !== false,
    buildings: lots,
    ...(roads.length ? { roads } : {}),
    ...(configured(mobility) ? { mobility } : {}),
    ...(era ? { era } : {}),
    ...(life ? { life } : {}),
    ...(ledger ? { ledger } : {}),
    ...(civic ? { civic } : {}),
    time: o.time,
    breakfast: o.breakfast,
    social: o.social,
    pets: o.pets,
    coupe: o.coupe,
    traffic: Array.isArray(o.traffic) ? o.traffic : undefined,
    passengerTrips: Number.isSafeInteger(o.passengerTrips) && o.passengerTrips > 0 ? o.passengerTrips : 0,
    handovers: Number.isSafeInteger(o.handovers) && o.handovers > 0 ? o.handovers : 0,
    supply: parseSupply(o.supply),
    locked: !!o.locked,
    weather: [0, 1, 2, 3, 4].includes(o.weather) ? o.weather : 0,
    favorites: Array.isArray(o.favorites)
      ? o.favorites.filter((n: number) => Number.isInteger(n) && n >= 0 && n < residents)
      : [],
    quality: [0, 1, 2].includes(o.quality) ? o.quality : 2,
    dof: o.dof !== false,
    stamp: +o.stamp || 0,
  }
}
export function read(slot = 'auto'): State | null {
  try {
    const s = localStorage.getItem(key + '.' + slot)
    return s ? parse(s) : null
  } catch {
    return null
  }
}
export function write(s: State, slot = 'auto') {
  try {
    // Preserve the raw V0.1 save once per slot, before writing a migrated city.
    const original = localStorage.getItem(key + '.' + slot)
    if (original && !localStorage.getItem(key + '.v09.' + slot)) {
      try {
        if (!JSON.parse(original)?.north) localStorage.setItem(key + '.v09.' + slot, original)
      } catch {}
    }
    if (original && !localStorage.getItem(key + '.v011.' + slot)) {
      try {
        if (!JSON.parse(original)?.utopia) localStorage.setItem(key + '.v011.' + slot, original)
      } catch {}
    }
    const beforeRoads = key + '.v07.' + slot
    if (original && !localStorage.getItem(beforeRoads)) {
      try {
        if (JSON.parse(original)?.layout !== 2) localStorage.setItem(beforeRoads, original)
      } catch {}
    }
    const oldKey = key + '.v01.' + slot
    if (original && !localStorage.getItem(oldKey)) {
      let legacy = false
      try {
        legacy = JSON.parse(original)?.format === 'TINY-01'
      } catch {}
      if (legacy) localStorage.setItem(oldKey, original)
    }
    localStorage.setItem(key + '.' + slot, encode(s))
    return true
  } catch {
    return false
  }
}
export function snapshot(w: Simulation, stars: Set<number>, quality: number, dof: boolean): State {
  return {
    format: 'TINY-05',
    layout: 2,
    north: 1,
    utopia: 1,
    profiles: w.profiles.map((p) => ({
      home: p.home?.id ?? 0,
      job: p.work?.id ?? 0,
      loan: !!p.loan,
      bought: p.bought,
      log: p.log.map((a) => [...a] as Entry),
    })),
    pocket: { ...w.rooms.pocket },
    away: w.trip.save(),
    stable: w.stable,
    growth: w.growth,
    buildings: w.lots,
    ...(w.roads?.length ? { roads: w.roads } : {}),
    ...(w.mobility && configured(w.mobility) ? { mobility: w.mobility } : {}),
    ...(w.era?.active ? { era: w.era.snapshot() } : {}),
    life: w.life?.snapshot(),
    ledger: w.money?.snapshot(),
    civic: w.services?.snapshot(),
    time: w.minutes,
    breakfast: w.breakfast.save(w),
    social: w.social.snapshot(),
    pets: w.pets.snapshot(),
    coupe: w.coupe?.save(),
    traffic: w.drivers.save(w),
    passengerTrips: w.drivers.trips,
    handovers: w.drivers.changes,
    supply: parseSupply(w.supply.state),
    weather: w.weather,
    locked: w.locked,
    favorites: [...stars],
    quality,
    dof,
    stamp: Date.now(),
  }
}
// Start-page preview, full entry and in-game imports must reconnect the same
// objects in the same order. The cold-chain truck owns its own bridge reservation.
export function restoreCity(s: State, previous?: Simulation) {
  const oldDay = (s.breakfast as { day?: number } | undefined)?.day
  const calendar = s.social ?? (oldDay ? { day: oldDay } : undefined)
  const w = new Simulation(s.buildings, s.time, s.weather, s.profiles, calendar, s.roads, s.mobility, s.life, s.era)
  w.money.load(w, s.ledger)
  w.locked = s.locked
  w.stable = s.stable === true
  w.growth = s.growth
  Object.assign(w.rooms.pocket, s.pocket)
  if (s.supply) {
    w.supply.state = structuredClone(s.supply)
    for (const c of w.fleet.cabs) c.ev!.soc = s.supply.cells[c.ev!.id]
    w.supply.history = []
    w.supply.sample = 0
  }
  w.drivers.trips = s.passengerTrips ?? 0
  w.drivers.changes = s.handovers ?? 0
  const traffic = w.drivers.restore(w, s.traffic, previous)
  w.coupe.restore(w,s.coupe)
  w.trip.restore(w, s.away, traffic)
  w.breakfast.restore(w, s.breakfast, previous)
  w.pets.restore(s.pets)
  w.services.load(w, s.civic)
  w.supply.reconcile(w)
  w.supply.step(w, 0)
  return w
}
export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

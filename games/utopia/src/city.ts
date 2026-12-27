import { isSite, sitePlans, sites, siteKeys, siteId, type Site } from './quarters.ts'
import { parkingReserve } from './parking.ts'
import { banks, valleyName, inValley } from './valley.ts'
import { rand, dist } from './math.ts'
import { project, sampleAt, nearest, toGrid, zoneYaw, offset, near, localPoint } from './curves.ts'
import { type Point } from './math.ts'
import { inside, east, west, edges, tideBridge } from './map.ts'
import { inDistrict, facesStreet, clearOfStreets, frontages, type RoadLink } from './planning.ts'
import { inJunction } from './express.ts'
export const plans = {
  spire: ['云帆中心', 15, 61, 0],
  twin: ['空中花园', 18, 42, 0],
  tower: ['海晶写字楼', 8.6, 34, 0],
  flats: ['联排别墅', 8.6, 5.45, 8],
  villa: ['独栋别墅', 8.4, 5.5, 4],
  shop: ['沿街商铺', 8.6, 7, 0],
  park: ['口袋公园', 8.7, 3.8, 0],
  wheel: ['海风摩天轮', 18, 19, 0],
  needle: ['星港电视塔', 13, 47, 0],
  shell: ['白帆艺术馆', 17, 11, 0],
  garden: ['镜湖公园', 18, 5, 0],
  hotel: ['湾景酒店', 8.6, 21, 0],
  bikes: ['骑行驿站', 6, 4.3, 0],
  library: ['山岚图书馆', 15, 10, 0],
  clinic: ['社区诊所', 8.6, 6, 0],
  mall: ['晴屿百货', 15, 9.6, 0],
  ...sitePlans,
  hospital: ['综合医院', 8.6, 6, 0],
  fire: ['消防救援站', 8.6, 6, 0],
  police: ['街区警局', 8.6, 6, 0],
  school: ['社区学校', 8.6, 6, 0],
} as const
export type Kind = keyof typeof plans
export const civicKinds = ['hospital', 'fire', 'police', 'school'] as const
export type CivicKind = (typeof civicKinds)[number]
export const civic = (k: string): k is CivicKind => (civicKinds as readonly string[]).includes(k)
export type Zone = 'home' | 'business' | 'office'
export type Growth = { zone: Zone; level: number; progress: number; fill: number; age: number }
export type Lot = Point & {
  axis?: number
  design?: number
  growth?: Growth
  kind: Kind
  id: number
  turn: number
  h: number
  seed: number
}
export const size = (l: Lot) => plans[l.kind][1]
export const built = (l: Lot) => !l.growth || l.growth.progress >= 1
export const capacity = (l: Lot) => Math.round((plans[l.kind][3] * l.h) / plans[l.kind][2])
export const residentsAt = new WeakMap<Lot, number>()
export const population = (lots: Lot[]) =>
  lots.reduce((s, l) => s + (residentsAt.get(l) ?? Math.floor(capacity(l) * (l.growth?.fill ?? 1))), 0)
export const district = (p: Point) =>
  inDistrict(p) ? (p.z < -584 ? '星湾里' : p.x > 540 ? '东岬港' : '潮汐新城') : p.x < -136 && p.x >= -170 && p.z > -55 && p.z < 23
    ? '西港'
    : inValley(p)
      ? valleyName(p)
      : p.x < -250
        ? '禾风岛'
        : p.x < -136 && p.z < -66
          ? '栖霞山'
          : p.x > 50 && p.x < 170 && p.z > 82
            ? '南湾乐园'
            : p.z < -270
              ? '北境雪岭'
              : p.x >= 262
                ? '空港岛'
                : p.z < -90
                  ? p.x > 35
                    ? '鹭洲新城'
                    : inJunction(p)
                      ? '青岚立交'
                      : p.z < -164
                        ? '松涛里'
                        : '北湾新区'
                  : p.x > 39
                    ? p.z < -20
                      ? '东麓新区'
                      : '珊瑚湾'
                    : p.z > 19
                      ? '海风街'
                      : p.x < -61
                        ? '青岚里'
                        : '晴屿中环'
export function makeLot(
  kind: Kind,
  x: number,
  z: number,
  id: number,
  turn = 0,
  h: number = plans[kind][2],
): Lot {
  return {
    kind,
    x,
    z,
    id,
    turn,
    h: kind === 'flats' ? Math.min(6.3, h) : h,
    seed: Math.abs(453 + id * 133 + bHash(kind)) % 32749,
  }
}
function bHash(s: string) {
  let v = 9
  for (let c of s) v = (v * 31 + c.charCodeAt(0)) % 99991
  return v
}
export function sample() {
  const lots: Lot[] = []
  const add = (kind: Kind, x: number, z: number, turn = 0, h?: number) =>
    lots.push(makeLot(kind, x, z, lots.length + 1, turn, h))
  const block = (x: number, z: number, list: string) => {
    list.split(' ').forEach((item, i) => {
      const [kind, n] = item.split('/')
      if (kind === '-') return
      const q = kind as Kind
      add(q, x + ((i % 2) - 0.5) * 9.42, z + (i < 2 ? -4.71 : 4.71), i < 2 ? 2 : 0, n ? +n : undefined)
    })
  }
  add('spire', -15, -1)
  add('twin', -45, -31, 1)
  add('wheel', -75, 29)
  add('garden', -75, -1)
  add('shell', -15, 29)
  add('needle', 84, -1)
  add('mall', -105, -31)
  block(-45, -1, 'tower/37 tower/26 hotel/16 tower/32')
  block(-15, -31, 'tower/28 tower/45 bikes tower/22')
  block(-45, 29, 'hotel/14 shop/9 shop shop/5')
  block(-105, 29, 'shop flats/12 villa shop/6')
  block(-105, -1, 'flats/12 park flats/17 shop')
  block(-75, -31, 'flats/17 hotel/18 flats/13 shop/9')
  block(-105, -61, 'villa park villa villa')
  block(-75, -61, 'flats/26 flats/16 park flats/22')
  block(-45, -61, 'tower/23 tower/33 flats/20 shop')
  block(-15, -61, 'park flats/17 tower/20 flats/15')
  block(84, -61, 'flats/17 park flats/23 flats/18')
  block(114, -61, 'flats/14 flats/22 shop park')
  block(84, -31, 'flats/15 tower/26 shop/9 bikes')
  block(114, -31, 'park villa villa villa')
  block(114, -1, 'villa - villa shop')
  block(84, 29, 'hotel/20 flats/11 park shop')
  block(114, 29, 'villa villa shop park')
  const start = lots.length
  // Lower roofs at the forest edge and a second, smaller skyline across the river.
  add('library', -105, -181)
  block(-75, -181, 'villa park shop villa')
  block(-45, -181, 'flats/13 villa clinic park')
  block(-15, -181, 'shop flats/17 park flats/11')
  block(-105, -91, 'flats/15 shop')
  block(-75, -91, 'villa -')
  block(-45, -91, 'park -')
  block(-15, -91, 'villa park')
  add('garden', 84, -151)
  block(114, -151, 'villa park - shop')
  block(84, -121, 'tower/23 flats/17 hotel/18 shop')
  block(114, -121, 'flats/15 park clinic -')
  block(84, -91, 'park shop')
  block(114, -91, '- villa')
  block(-105, -151, 'villa park shop villa')
  block(-105, -121, 'park shop flats/11 -')
  block(-15, -151, 'flats/12 - shop park')
  block(-15, -121, 'villa shop park villa')
  for (let i = start; i < lots.length; i++) lots[i].id += 500
  const develop = (
    x: number,
    z: number,
    kind: 'flats' | 'tower' | 'shop',
    progress: number,
    fill: number,
  ) => {
    const l = makeLot(kind, x, z, lots.length + 501, 0, kind === 'flats' ? 4.25 : kind === 'tower' ? 14 : 5)
    l.growth = {
      zone: kind === 'flats' ? 'home' : kind === 'shop' ? 'business' : 'office',
      level: 1,
      age: 0,
      progress,
      fill,
    }
    lots.push(l)
  }
  develop(-70.29, -95.71, 'flats', 0.28, 0)
  develop(-40.29, -95.71, 'shop', 0, 0)
  develop(109.29, -95.71, 'tower', 1, 0.33)
  const town = [...lots.map((l) => ({ ...l, ...project(l) })), ...suburbs()]
  addSites(town)
  return town
}
export function landmark(k: Site) {
  const s = sites[k]
  const l = makeLot(k, s.x, s.z, siteId(k), k === 'depot' ? 1 : 0)
  if (s.z < -224) l.axis = s.axis
  return l
}
export function addSites(town: Lot[]) {
  let top = Math.max(65000, ...town.map((t) => t.id))
  for (const k of siteKeys) {
    const l = landmark(k)
    if (town.some((x) => x.id === l.id)) l.id = ++top
    if (!check(l, town)) town.push(l)
  }
}
export function suburbs() {
  const r = rand(9126),
    lots: Lot[] = []
  for (const e of edges) {
    if (e.a.z >= -224 || e.bridge) continue
    for (const side of [-1, 1]) {
      if (r() < 0.27) continue
      const n = Math.min(5, Math.floor((e.span - 15) / 10))
      const flat = r() < 0.38
      for (let j = 0; j < n; j++) {
        const t = e.span / 2 + (j - (n - 1) * 0.5) * 10.1
        const q = sampleAt(e, t, side * (10.22 + r() * 0.68))
        const f = r()
        const kind: Kind =
          f < 0.116
            ? 'park'
            : f < 0.232
              ? 'shop'
              : f < 0.252
                ? 'clinic'
                : f < 0.27
                  ? 'bikes'
                  : flat
                    ? 'flats'
                    : 'villa'
        const l = makeLot(
          kind,
          q.x,
          q.z,
          2001 + lots.length,
          side === 1 ? 2 : 0,
          kind === 'flats' ? 4.8 + r() * 1.4 : undefined,
        )
        l.axis = q.a
        if (!check(l, lots)) lots.push(l)
      }
    }
  }
  return lots
}
export function blocksBridge(l: Lot) {
  if (inDistrict(l) || !near(l, tideBridge, size(l) * 0.72 + 5.5)) return false
  const half = size(l) / 2 + 0.05
  return tideBridge.line.some((p) => {
    const q = localPoint(p, l, zoneYaw(l))
    return Math.hypot(Math.max(0, Math.abs(q.x) - half), Math.max(0, Math.abs(q.z) - half)) < 5.3
  })
}
export function check(l: Lot, lots: Lot[], roads: readonly RoadLink[] = [], legacyBridge = false,
  raised: readonly RoadLink[] = []) {
  const half = size(l) / 2 + 0.05
  const g = toGrid(l),
    yaw = zoneYaw(l)
  const fixed = isSite(l.kind)
  if (fixed) {
    const p = landmark(l.kind as Site)
    if (l.x !== p.x || l.z !== p.z || l.axis !== p.axis || l.turn !== p.turn || l.h !== p.h)
      return '该片区有专属用地'
    if (lots.some((o) => o.id !== l.id && o.kind === l.kind)) return '已建成该片区'
    if (l.kind === 'depot' || l.kind === 'marina') {
      if (
        lots.some(
          (o) => o.id !== l.id && Math.max(Math.abs(o.x - l.x), Math.abs(o.z - l.z)) < half + size(o) * 0.71,
        )
      )
        return '这里已有建筑'
      return ''
    }
  }
  if (parkingReserve(l, half)) return '请避开停车场及出入口'
  if (inDistrict(l)) {
    if (size(l) > 8.7 || yaw) return '此处只允许沿街小地块'
    if (!facesStreet(l, roads)) return '请在已建道路两侧选择地块'
    if (!clearOfStreets(l, roads)) return '请避开道路和人行道'
    if (!clearOfStreets(l, raised)) return '请避开高架与引道'
    if (lots.some((o) => o.id !== l.id && Math.max(Math.abs(o.x - l.x), Math.abs(o.z - l.z)) < half + size(o) / 2))
      return '这里已有建筑'
    return ''
  }
  if (!legacyBridge && blocksBridge(l)) return '请避开潮汐新城的桥头'
  if (inValley(l)) {
    if (
      !Number.isFinite(l.x + l.z) ||
      !banks.some(
        (poly) =>
          inside(l, poly) &&
          [-1, 1].every((s) =>
            [-1, 1].every((t) => inside(offset(l, yaw, (half + 1.65) * s, (half + 1.65) * t), poly)),
          ),
      )
    )
      return '请避开河岸'
    const nearby = edges.filter((e) => near(l, e, 23))
    if (!fixed && !nearby.some((e) => !e.bridge && nearest(l, e).gap + half <= 19.1))
      return '请沿街建设，保留林地'
    for (const o of lots) {
      if (l.id === o.id || dist(o, l) > 1.42 * (half + size(o) / 2)) continue
      const sep = (a: Lot, b: Lot) => {
        const rel = localPoint(a, b, zoneYaw(b)),
          d = zoneYaw(a) - zoneYaw(b)
        return (
          Math.max(Math.abs(rel.x), Math.abs(rel.z)) >
          size(b) / 2 + (size(a) / 2) * (Math.abs(Math.cos(d)) + Math.abs(Math.sin(d))) + 0.05
        )
      }
      if (!sep(l, o) && !sep(o, l)) return '这里已有建筑'
    }
  } else {
    if (yaw && g.z + half > -90) return '请避开滨水绿化带'
    if (
      g.x > 38 &&
      g.x < 67 &&
      !(g.x - half >= 44.7 && Math.min(Math.abs(g.z - 29), Math.abs(g.z + 61)) + half < 9.78)
    )
      return '请避开滨水绿化带'
    if (!Number.isFinite(g.x) || !Number.isFinite(g.z)) return '坐标无效'
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        const p = offset(l, yaw, i * half, j * half)
        if (!inside(p, g.x > 30 ? east : west)) return '请放在陆地上'
      }
    if (
      g.z + half > 79 ||
      g.z - half < (g.x > 30 ? -170 : -200) ||
      (g.z - half < -82 && g.z + half > -90) ||
      (Math.abs(g.z + 136) < 34 + half && Math.abs(g.x + 60) < 34 + half) ||
      g.x - half < -127.1 ||
      g.x + half > 135.3 ||
      (g.z + half > 54.65 && g.z - half < 65.35)
    )
      return '请避开岸线和轨道'
  }
  for (const e of edges) {
    if (!near(l, e, half * 1.42 + 5.3)) continue
    for (const p of e.line) {
      const q = localPoint(p, l, yaw)
      if (Math.hypot(Math.max(0, Math.abs(q.x) - half), Math.max(0, Math.abs(q.z) - half)) < 5.19)
        return '请避开道路和人行道'
    }
  }
  if (inValley(l)) return ''
  for (const o of lots) {
    const q = localPoint(o, l, yaw)
    if (l.id !== o.id && Math.abs(q.x) < half + size(o) / 2 && Math.abs(q.z) < half + size(o) / 2)
      return '这里已有建筑'
  }
  return ''
}

export function available(kind: Kind, lots: Lot[], moving = 0, roads: readonly RoadLink[] = [],
  raised: readonly RoadLink[] = []) {
  const pads: { x: number; z: number }[] = []
  if (isSite(kind)) {
    const lot = landmark(kind)
    return !check(lot, lots) ? [lot] : []
  }
  const big = plans[kind][1] >= 10
  for (const x of [54, -15, -45, -75, -105, 84, 114])
    for (const z of [29, -61, -1, -31, -181, -151, -121, -91]) {
      if (x === 54 && z !== 29 && z !== -61) continue
      for (const [dx, dz] of big
        ? [[0, 0]]
        : [
            [-4.75, -4.75],
            [4.75, -4.75],
            [-4.75, 4.75],
            [4.75, 4.75],
          ]) {
        const l = makeLot(kind, x + dx, z + dz, moving || -1)
        Object.assign(l, project(l))
        if (!check(l, lots)) pads.push({ x: l.x, z: l.z })
      }
    }
  if (!big)
    for (const e of edges) {
      if (e.a.z >= -224 || e.bridge) continue
      for (const s of [-1, 1])
        for (let d = 11; d < e.span - 9; d += 10.2) {
          const p = sampleAt(e, d, 10.8 * s)
          const l = makeLot(kind, p.x, p.z, moving || -1)
          if (!check(l, lots)) pads.push({ x: p.x, z: p.z })
        }
    }
  if (!big) pads.push(...frontages(roads, lots.filter((l) => l.id !== moving), raised))
  return pads
}

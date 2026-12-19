// Reserved sites face existing streets. The last two are quay structures with
// landward entrances. Ordinary plots and old player saves keep their addresses.
export const sites = {
  campus: {
    x: -305.777,
    z: -544.765,
    axis: -0.30219,
    gap: 10,
    district: '杉谷西麓',
    title: '杉谷大学城',
    detail: '红砖钟楼、学院回廊和田径场。学生和教职工在清晨入校。',
  },
  market: {
    x: -58.801,
    z: -471.015,
    axis: 1.74069,
    gap: 6,
    district: '枫林台地',
    title: '枫桥老街',
    detail: '穿过灰瓦骑楼，沿石板路逛早市，傍晚来尝街边小吃。',
  },
  lab: {
    x: -73.248,
    z: -425.771,
    axis: 0.10233,
    gap: 8,
    district: '晴川里',
    title: '晴川科技园',
    detail: '两栋研发楼由空中连廊相接，附近住着工程师和产品设计师。',
  },
  lake: {
    x: 146.134,
    z: -523.724,
    axis: -0.20373,
    gap: 6,
    district: '白石溪',
    title: '白石湖畔社区',
    detail: '独栋住宅沿水面展开，木栈桥旁可以看水鸟和日落。',
  },
  marina: {
    x: 228,
    z: -242,
    axis: Math.PI,
    gap: 0,
    district: '风铃海岸',
    title: '风铃游艇码头',
    detail: '从南岸的帆船会所走向栈桥，看看停泊的游艇和帆船。',
  },
  depot: {
    x: -148,
    z: 10,
    axis: Math.PI / 2,
    gap: 0,
    district: '西港',
    title: '西港物流园',
    detail: '集装箱码头旁的仓库、装卸月台和短驳货车，为西港提供物流岗位。',
  },
}
export type Site = keyof typeof sites
export const isSite = (k: string): k is Site => Object.hasOwn(sites, k)
export const siteKeys = Object.keys(sites) as Site[]
export const siteSize = { campus: 34, market: 26, lab: 30, lake: 38, marina: 31, depot: 24 }
export const sitePlans = Object.fromEntries(
  siteKeys.map((k, i) => [k, [sites[k].title, siteSize[k], [14, 7, 15, 6, 12, 8][i], 0]]),
) as { [K in Site]: [string, number, number, 0] }
export const siteId = (k: Site) => 64001 + siteKeys.indexOf(k)
export const forestClearance = (x: number, z: number) =>
  siteKeys.some((k) => {
    const p = sites[k],
      dx = x - p.x,
      dz = z - p.z,
      c = Math.cos(p.axis),
      s = Math.sin(p.axis)
    return (
      Math.abs(dx * c - dz * s) < siteSize[k] / 2 + 2 &&
      Math.abs(dx * s + dz * c) < siteSize[k] / 2 + 2 + p.gap
    )
  })
export const themes = {
  杉谷西麓: { roof: 0x455858, wall: 0xdfc09c, accent: 0x4e8058 },
  枫林台地: { roof: 0x874833, wall: 0xffe2b2, accent: 0xc06732 },
  晴川里: { roof: 0x496674, wall: 0xe9eeea, accent: 0x598d83 },
  白石溪: { roof: 0x727b89, wall: 0xfff8e7, accent: 0x78a5aa },
  风铃海岸: { roof: 0x33838b, wall: 0xf8f0dc, accent: 0x44a797 },
}

// Public routes, in each precinct's local frame. Keep the promenade walkable,
// while the pond, piers, garages, buildings and planted courts remain solid.
export function precinctPath(k: Site, x: number, z: number) {
  const a = Math.abs(x)
  switch (k) {
    case 'campus':
      return z > -3.87 && !(a > 3 && a < 10.2 && Math.abs(z - 13.92) < 0.68)
    case 'market':
      return a < 2.04 || (Math.abs(z) > 11.3 && a > 3.6)
    case 'lab':
      return (
        (a < 2.92 || z > 5.95 || z < -12) &&
        Math.hypot(x, z - 5.52) > 2.57 &&
        !(Math.abs(a - 7.61) < 4.02 && Math.abs(z - 9.13) < 1.28)
      )
    case 'lake':
      return (
        ((z > -12.2 && Math.hypot(x / 14.9, (z + 0.92) / 10.56) > 1.01) ||
          (a < 1.14 && z > 4.2) ||
          (a < 4.09 && Math.abs(z - 4.85) < 0.93)) &&
        !(a > 3.8 && a < 8.25 && Math.abs(z - 14.57) < 0.49)
      )
    case 'marina':
      return (
        (z > 6.95 && !(a > 3.48 && a < 12.99 && z > 8.55 && z < 14.37)) ||
        (a < 0.93 && z > -14.6) ||
        (a < 13 && [4, -1.89, -7.78, -13.67].some((t) => Math.abs(z - t) < 0.42))
      )
    case 'depot':
      return z > 1.3 && a < 7.93 && !(Math.abs(a - 4.33) < 1.65 && z < 10.38)
  }
}
export function paths(k: Site, id: number, worker: boolean) {
  const side = id % 2 ? 1 : -1,
    j = ((id * 17) % 23) / 23
  const r = siteSize[k] / 2
  const route: number[][] = [[0, r - 0.53]]
  switch (k) {
    case 'campus':
      route.push(
        [0, 12.95],
        [side * (9.8 + j), 10.4],
        [side * 11.7, 4.8],
        [side * 9.19, -1.52],
        [side * (1.41 + j * 8), -3.74],
      )
      break
    case 'market':
      route.push([side * 0.53, 9.03], [side * 1.38, -10.35 + j * 18.8])
      break
    case 'marina':
      route.push([0, 5], [0, 4 - (id % 4) * 5.89], [side * (3 + j * 8), 4 - (id % 4) * 5.89])
      break
    case 'lake':
      route.push([0, 11.72], [0, 4.85], [side * (0.63 + 3 * j), 4.85])
      break
    case 'lab':
      route.push([side * 2.7, 8.18], [side * 5.77, 6.07])
      break
    case 'depot':
      route.push([0, 5.22], [j * 2 - 1, 1.43])
      break
  }
  if (!worker && k === 'campus') route.splice(3)
  return route
}

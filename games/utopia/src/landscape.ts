import { concrete, parapet, cleat } from './breakwater.ts'
import { bankRim, shoreBed } from './riparian.ts'
import { coping } from './platformEdge.ts'
import { rails, bearer } from './permanentWay.ts'
import { cherryGrate, cherryPromenade, cherryCorner } from './treeGuard.ts'
import { setback, warningPads } from './tactile.ts'
import { reliefGrid } from './landform.ts'
import { riverRail } from './riverRail.ts'
import { platformCanopy } from './platformCanopy.ts'
import { parkingLots, parkingReserve } from './parking.ts'
import { themes, forestClearance } from './quarters.ts'
import { valleyName, banks } from './valley.ts'
import { inside } from './map.ts'
import { seaside } from './park.ts'
import { village } from './village.ts'
import { highlands } from './heights.ts'
import { hills, headland } from './map.ts'
import { airport } from './airport.ts'
import { viaduct } from './viaduct.ts'
import { avenues, island, signalMast } from './avenues.ts'
import { districtTerrain, inBridgeReserve } from './districtArt.ts'
import { bearing, eastWest, project, nearest, near } from './curves.ts'
import { phase, signalized, greenEnd, yieldsToMain } from './map.ts'
import { overpasses } from './bridgeModels.ts'
import { gardenSeat, cascade } from './gardenStone.ts'
import { Kit, cream, iron, ink, paper, glass, gold, land } from './kit.ts'
import { edges, nodes, east, west, rail, between, length, stations, green, segmentDist, type RoadNetwork } from './map.ts'
import { sin, cos, rand, pick, pi } from './math.ts'
import { scatter, shelter, valleyFloor } from './litter.ts'
import { tree, shrub, palm, woodland } from './botany.ts'
export { tree, shrub } from './botany.ts'
const stone = 0xdbd7c7,
  paving = 0xe2ddcd,
  road = 0x596676,
  clay = 0xd09370,
  coral = 0xec6441
export function bench(k: Kit, x: number, z: number, a = 0) {
  gardenSeat(k,x,z,a)
}
export function park(k: Kit, x: number, z: number, s: number, r: () => number) {
  k.add('round', x, 0.082, z, s, 0.16, s, 0x9ece7d, 8)
  for (let j = 0; j < 2; j++) k.box(x, 0.17, z, s * 0.98, 0.025, 0.96, 0xf3dbb4, 0, (pi * j) / 2)
  k.add('disc', x, 0.18, z, s * 0.56, 0.06, s * 0.56, paving, [94, 0, 0, -s * .56])
  cascade(k,x,z,s)
  for (let dx of [-1, 1])
    for (let dz of [-1, 1]) {
      tree(k, x + s * 0.32 * dx, z + s * 0.33 * dz, 2.7 + r() * 1.27, r, 0.15, r() < 0.3)
      shrub(k, x + s * 0.21 * dx, z + s * 0.39 * dz, 1.4, r)
      shrub(k, x + s * 0.4 * dx, z + s * 0.18 * dz, 1.16, r)
    }
  bench(k, x - 1.8, z + s * 0.3, pi)
  bench(k, x + 1.8, z - s * 0.3)
}
function relief(k: Kit) {
  highlands(k)
  k.at()
  for (const [id, [x, z, w, , d]] of hills.entries()) {
    const height = (a: number, b: number) => headland(id, a, b)
    const hill=reliefGrid(x,z,2*w,2*d,Math.ceil(w*1.36),Math.ceil(d*1.36),
      (a,b)=>height((a-x)/w,(b-z)/d))
    k.add(hill.id, x, 0, z, 1, 1, 1, 0x89a057, hill.rock)
    woodland(k, x, z, w, d, height, hill.ground)
  }
}
const clearOfStreet = (x: number, z: number, d: number) =>
  !edges.some((e) => near({ x, z }, e, d) && nearest({ x, z }, e).gap < d)
function roads(k: Kit, r: () => number) {
  avenues(k, r)
  overpasses(k)
  for (const n of nodes) {
    k.at(n.center.x, 0, n.center.z, n.yaw)
    if (n.rotary) island(k, n, r)
    else if (!n.fillet) k.add('round', 0, 0.026, 0, 6.21, 0.105, 6.21, road, 7)
    for (const id of n.next) {
      const b = nodes[id]
      k.at(n.center.x, 0, n.center.z, bearing(n, b))
      const approach = between(n,b)
      if (approach.walkOnly) continue
      const pad = setback(n,approach)
      if (pad!==undefined) warningPads(k,pad)
      if (n.rotary)
        for (let j = -2; j <= 2; j++) k.box(7.82, 0.117, -1.43 + j * 0.49, 0.135, 0.02, 0.296, cream, 44)
      if (!n.footbridge)
        for (let j = -4; j <= 4; j++)
          k.box(n.rotary || n.fillet ? 6.83 : 3.89, 0.113, j * 0.574, 1.08, 0.025, 0.31, 0xfaf4dc, 44)
      if (yieldsToMain(n, b)) {
        for (let j = -2; j <= 2; j++) k.box(4.92, 0.117, -1.43 + j * 0.49, 0.135, 0.02, 0.296, cream, 44)
      }
      if (signalized(n)) signalMast(k)
    }
  }
  k.at()
}
export function signals(
  k: Kit,
  t: number,
  visible: (n: (typeof nodes)[number]) => boolean = () => true,
  network?: RoadNetwork,
) {
  const junctions = network?.nodes ?? nodes
  for (const n of junctions)
    if (signalized(n, network) && visible(n))
      for (const id of n.custom ? n.drives : n.next) {
        const b = junctions[id]
        k.at(n.center.x, 0, n.center.z, bearing(n, b))
        const go = green(n, t, eastWest(n, b), network)
        const stage = phase(n, t)
        const amber = go && stage > greenEnd(n, eastWest(n, b), network) - 1.15
        k.add(
          'c',
          3.39,
          go ? (amber ? 1.85 : 1.708) : 1.992,
          -3.31,
          0.104,
          0.021,
          0.104,
          go ? (amber ? 0xffab1c : 0x14d985) : 0xf43724,
          [10,4],
          0,
          0,
          pi / 2,
        )
      }
  k.at()
}
function track(k: Kit) {
  rails(k,true)
  const h = 5.26
  for (let i = 0; i < Math.ceil(length); i++) {
    let step = length / Math.ceil(length),
      a = rail((i + 0.5) * step)
    k.at(a.x, h, a.z, a.a)
    k.box(0, -0.37, 0, 1.12, 0.66, 2.96, 0xd4dad6)
    for (let s of [-1, 1]) {
      k.box(0, 0.01, 1.43 * s, 1.09, 0.41, 0.16, 0x9ba9ae)
    }
    bearer(k,.09,.68)
    if (i % 8 === 0 && !(a.z > 59 && Math.abs(a.x - 30) < 4.5)) {
      // Keep the elevated deck and lighting continuous, but bridge over streets and station halls.
      const occupied =
        edges.some((e) => segmentDist(a, e.a, e.b) < 6.38) ||
        stations.some((s) => {
          const station = rail(s.d)
          return (
            Math.abs(station.x - a.x) < (station.a ? 4.6 : 8.9) &&
            Math.abs(station.z - a.z) < (station.a ? 8.9 : 4.6)
          )
        })
      for (let s of [-1, 1]) k.box(0, 0.085, 1.53 * s, 0.74, 0.21, 0.14, 0xffbd69, 9)
      k.box(0, -0.74, 0, 1.14, 0.36, 2.72, iron)
      if (occupied) continue
      k.add('round', 0, -3.54, 0, 1.03, 5.42, 1.72, 0xc9cbc2)
      k.box(0, -5.79, 0, 1.55, 0.47, 2.28, iron)
    }
  }
  k.at()
  for (const x of [5, 55]) {
    for (const s of [-1, 1]) {
      k.rod(x, -0.9, 60 + s * 3.47, x, 21, 60 + s * 1.82, 0.89, coral, 0, 'b')
      k.box(x, 21.13, 60 + s * 1.82, 0.78, 0.25, 0.76, gold, 9)
      for (let j of [-1, 1])
        for (let i = 1; i < 9; i++)
          k.rod(
            x,
            14.61 + i * 0.72,
            60 + s * 2.06,
            x + i * 2.9 * j,
            h + 0.14,
            60 + s * 1.43,
            0.108,
            cream,
            i % 4 === 0 ? 3 : 0,
          )
      k.box(x, 0.36, 60 + 3.39 * s, 2.3, 2.28, 2.48, iron)
    }
    k.box(x, 13, 60, 0.9, 1, 4.92, coral)
    k.box(x, 19, 60, 0.86, 0.84, 4.04, coral)
    k.box(x, 4.38, 60, 1.02, 0.8, 7.4, coral)
  }
  for (let [i, st] of stations.entries()) {
    const a = rail(st.d)
    k.at(a.x, h, a.z, a.a)
    k.box(0, -0.47, 0, 23, 0.85, 8.5, stone)
    for (let s of [-1, 1]) {
      coping(k,true,0,s)
      k.box(0, 0.21, s * 2.98, 22.8, 0.48, 2.8, paving, [46,22.8,2.8])
      k.box(0, 0.47, s * 1.8, 22.78, 0.06, 0.18, gold, [46,22.78,.18,1])
    }
    platformCanopy(k, i)
    k.box(0, -2.82, 0, 16, 4.6, 6.9, glass, [1, 15, 2, 1])
    if (i === 1) {
      for (let j = 0; j < 24; j++) {
        const rise = ((j + 1) * 5.47) / 24
        k.box(10.4, rise - 5.09, -11.28 + (j + 0.5) * 0.292, 1.79, 0.14, 0.33, paving)
        k.box(10.4, rise - 5.057, -11.28 + j * 0.292, 1.78, 0.092, 0.062, gold, 3)
        if (j % 3 === 0)
          for (const s of [-1, 1]) k.cyl(10.4 + s * 0.86, rise - 4.78, -11.16 + j * 0.292, 0.048, 0.55, ink)
      }
      for (const s of [-1, 1]) {
        k.rod(10.4 + s * 0.86, -4.37, -11.3, 10.4 + s * 0.86, 1.095, -4.27, 0.069, cream)
        k.rod(10.4 + s * 0.69, -5.31, -11.3, 10.4 + s * 0.69, 0.144, -4.27, 0.287, stone)
      }
    }
    if (!i) k.box(0, -5.31, -5.8, 15, 0.42, 5.7, stone)
  }
  // Across the two bus lanes from the air terminal to the elevated concourse.
  k.at(276, 4.48, -16)
  k.box(0, 0, 0, 15.8, 0.37, 3.8, cream)
  for (const s of [-1, 1]) {
    k.box(0, 0.49, s * 1.72, 15.8, 0.64, 0.12, glass)
    k.box(0, 0.847, s * 1.72, 15.8, 0.09, 0.12, cream)
  }
  for (let i = 0; i < 6; i++) k.box(-7.52 + i * 0.35, 0.633 - i * 0.174, 0, 0.364, 0.24, 2.828, paving)
  k.box(0, 2.48, 0, 16, 0.29, 3.81, paper)
  for (const s of [-1, 1]) {
    k.box(0, 2.21, 1.722 * s, 15.76, 0.12, 0.1, gold, 3)
    for (let i = -7; i <= 7; i += 1.4) k.box(i, 1.3, 1.701 * s, 0.084, 2.28, 0.1, cream)
  }
  k.at()
}

function shore(k: Kit, r: () => number) {
  for (const coast of [west, east]) {
    k.at()
    concrete(k,coast)
    const stations:[number,number,number][]=[]
    k.add(land(coast), 0, -0.68, 0, 1, 1.36, 1, 0xc9d6ae, 8)
    for (let j = 0; j < coast.length; j++) {
      const [x, z] = coast[j],
        [X, Z] = coast[(j + 1) % coast.length]
      const d = Math.hypot(X - x, Z - z),
        a = Math.atan2(z - Z, X - x)
      k.at((x + X) * 0.5, 0, (z + Z) * 0.5, a)
      const bays = x === 42 && X === 42 && (z === 39 && Z === 19 || z === -51 && Z === -73)
      if (bays) cherryPromenade(k, d, paving)
      const corner = x === 42 && (z === 19 || z === -73) ? 1 : X === 42 && (Z === -51 || Z === 39) ? -1 : 0
      const slices = Math.ceil(d / 1.8)
      for (let q = 0; q < slices; q++) {
        const dx = ((q + 0.5) * d) / slices - d / 2
        const X1 = (x + X) / 2 + dx * cos(a),
          Z1 = (z + Z) / 2 - dx * sin(a)
        if (forestClearance(X1, Z1) || !clearOfStreet(X1, Z1, 6.7)) continue
        const width = d / slices + 0.018
        if (!bays && !(corner && cherryCorner(k, dx, width, d, corner, Math.abs(X-x)/d, Math.abs(Z-z)/d, paving))) {
          k.box(dx, 0.1, 0.63, width, 0.15, 2.48, paving, [46,width,2.48])
        }
        stations.push([j,q,slices])
        if(q%9===3&&q<slices-1)cleat(k,dx)
      }

      for (let i = -d * 0.5 + 2; i < d * 0.5; i += 5.8) {
        let X1 = (x + X) / 2 + i * cos(a),
          Z1 = (z + Z) / 2 - i * sin(a)
        if (
          parkingReserve({ x: X1, z: Z1 }, 2.7) ||
          !clearOfStreet(X1 + sin(a) * 1.6, Z1 + cos(a) * 1.6, 5.95)
        )
          continue
        if (forestClearance(X1, Z1)) continue
        if (X1 > 137 && Math.min(Math.abs(Z1 - 14), Math.abs(Z1 + 46)) < 6.3) continue
        if (X1 > 0 && X1 < 65 && (Math.abs(Z1 - 14) < 6 || Math.abs(Z1 + 46) < 6 || Math.abs(Z1 + 136) < 7))
          continue
        if (X1 > 40 && X1 < 66 && Z1 < 43) continue
        if (z > 38 && Z > 38) palm(k, i, 1.43, 2.4 + r() * 2, r)
        else if (r() < 0.7) {
          const size = 2.5 + r() * 2
          // Keep the stair supports, tactile paving and lift lobby clear.
          if (X1 > 8 && X1 < 15 && Z1 > -22 && Z1 < 2) {
            r()
            r()
            r()
          } else tree(k, i, 1.61, size, r)
        }
        k.box(i, 0.33, -0.66, 0.35, 0.28, 0.22, gold, 9)
      }
    }
    parapet(k,coast,stations)
  }
  k.at()
  for (let x of [-113, -102, -91, -49, -37]) {
    k.box(x, -0.31, 59, 2.15, 0.48, 13, clay)
    k.box(x, -0.33, 69, 1.45, 0.35, 8.5, clay)
    for (let j = 0; j < 5; j++) k.cyl(x + 0.7, -0.28, 55 + j * 4, 0.24, 1.15, ink)
  }
  for (let x = -124; x < 5; x += 3.4)
    if ((x <= -91 || x >= -58) && clearOfStreet(x, 50, 5.9)) shrub(k, x, 50, 1 + r(), r)
}
import { linkZ } from './places.ts'
import { worksGround } from './works.ts'
export function landscape(k: Kit, dynamicShore = false) {
  const r = rand(44)
  relief(k)
  northBank(k)
  if (!dynamicShore) districtTerrain(k)
  shore(k, r)
  parkingLots(k)
  roads(k, r)
  viaduct(k)
  track(k)
  riverRail(k)
  coastLife(k, r)
  village(k)
  worksGround(k)
  seaside(k)
  k.flush()
}

function coastLife(k: Kit, r: () => number) {
  // Two waterfront avenues, orchards between the railway and the outer roads
  for (const x of [8.1, 61, -127, 136]) {
    for (let i = -76; i < 45; i += 3.42) {
      if (x === 136 && Math.min(Math.abs(i - 14), Math.abs(i + 46)) < 6.4) continue
      if (x === 61 && ((i > 16 && i < 42) || i < -50)) continue
      if (x > 0 && x < 100 && Math.min(Math.abs(i - 14), Math.abs(i + 46)) < 6.1) continue
      if (!clearOfStreet(x, i, 7.12)) continue
      k.at(x, 0, i)
      k.box(0, 0.021, 0, 1.61, 0.051, 3.46, 0xead4af)
      for (let a of [-1, 1]) {
        if (r() < 0.61) tree(k, a * 1.49, 0, 2 + r() * 2.5, r, 0.1, r() < 0.21)
        else shrub(k, a * 1.68, 0, 1.3, r)
      }
      if (x === 8.1 && i > -36 && i < 3) {
        k.box(2.72, 0.16, 0, 1.18, 0.31, 3.43, 0xdaae84)
        k.box(3.27, 0.58, 0, 0.12, 0.12, 3.43, cream, 3)
      }
      if (r() < 0.23) bench(k, -1.1, 0.2, pi * 0.5)
    }
  }
  k.at()
  for (const z of [29, -61]) {
    k.add('round', 54, 0.003, z, 19.32, 0.035, 19.36, 0x99c976, 8)
    k.box(44.12, 0.054, z, 1.52, 0.12, 19.81, 0xe4d2ad)
    for (let i = -8; i <= 8; i += 4) {
      // A flush, slotted tree grate in the waterside promenade.
      cherryGrate(k,43.35,z+i)
      tree(k, 43.35, z + i, 2.25 + r(), r, .16, true)
      if (i % 8 === 0) bench(k, 44.58, z + i, 1.57)
    }
    for (let i = 46; i <= 62; i += 2) shrub(k, i, z + 10.56, 0.88, r)
  }
  for (let x = -123; x < 134; x += 2.75)
    if ((x < 6 || x > 65) && edges.every((e) => segmentDist({ x, z: -83 }, e.a, e.b) > 6.5))
      tree(k, x, -83.26, 2.37 + r(), r)
  for (let x = 66; x < 133; x += 3.28) {
    if (edges.every((e) => segmentDist({ x, z: 60 }, e.a, e.b) > 6.46)) {
      if (clearOfStreet(x, 53, 6.3)) tree(k, x, 53.31, 2.4 + r(), r, 0.13, true)
      if (clearOfStreet(x, 67, 6.3)) shrub(k, x, 67, 1.63, r)
    }
  }
  for (let x of [-113, -102, -91, -49, -37]) {
    for (let z of [66, 72])
      if (r() < 0.81) {
        k.at(x + 2.7, 0, z)
        k.add('round', 0, -0.51, 0, 2.35, 0.93, 5.19, paper)
        k.add('round', 0, -0.005, 0, 1.63, 0.32, 3.2, 0xb98862)
        k.add('round', 0, 0.33, -0.4, 1.79, 0.78, 2.12, glass, [1, 2, 1, 21])
        k.box(0, 0.77, -0.42, 1.92, 0.12, 2.42, paper)
        k.cyl(0.41, 1.05, -0.62, 0.084, 0.67, iron)
      }
  }
  k.at()
  for (let x = -124; x <= 135; x += 2.5) {
    if (x > 5 && x < 64) continue
    const z = x > 45 ? -174.7 : -204.7
    if (x > 122 || x < -120) continue
    const p = project({ x, z })
    if (clearOfStreet(p.x, p.z, 6.22)) tree(k, p.x, p.z, 2.6 + r() * 2.6, r, 0.05, r() < 0.12)
  }
  airport(k)
  // Container wharf
  k.box(-149, -0.7, -28, 28, 1.62, 50, 0xb5b5ad)
  for (let x = -151; x <= -144; x += 3.21)
    for (let z = -47; z < -6; z += 5.13) {
      const h = 1 + Math.floor(r() * 3)
      for (let j = 0; j < h; j++)
        k.box(
          x,
          0.92 + j * 1.67,
          z,
          2.07,
          1.64,
          4.57,
          pick([0xd75a3b, 0x517b9a, 0x197c82, 0xeec052, cream], r),
        )
    }
  for (let z of [-41, -18]) {
    for (let s of [-1, 1]) {
      k.rod(-162, 0, z + 2 * s, -158, 11, z + 2 * s, 0.68, coral)
      k.rod(-154, 0, z + 2 * s, -158, 11, z + 2 * s, 0.68, coral)
      k.rod(-170, 9, z + 2 * s, -158, 15, z + 2 * s, 0.22, coral)
      k.rod(-158, 15, z + 2 * s, -152, 9, z + 2 * s, 0.24, coral)
    }
    k.box(-158, 12, z, 0.65, 6, 0.66, coral)
    k.box(-161, 9, z, 21, 0.6, 4.9, coral)
    k.box(-163, 8.2, z, 2, 1.19, 2, cream)
  }
  k.add('round', -170, -0.69, -31, 8, 2.14, 34, ink)
  k.box(-170, 2.17, -44, 6.13, 3.6, 6.4, cream, [2, 5, 2, 56])
  for (let z = -37; z < -16; z += 4.7)
    for (let s of [-1, 1])
      k.box(-170 + 1.7 * s, 1.28, z, 2.97, 2.1, 4.58, pick([0xcb533d, 0x377c95, 0xcb9146], r))
}

// A headland has its own forest, rocks and shelf. Do not plant a river
// clump when this independent surface runs back over the strip of mud.
function openBank(x:number,z:number){
  for(const [id,[a,c,w,,d]] of hills.entries()){
    if(Math.abs(x-a)>w+3||Math.abs(z-c)>d+3)continue
    for(let u=-3;u<=3;u++)for(let v=-3;v<=3;v++)
      if(headland(id,(x+u-a)/w,(z+v-c)/d)>-1.3)return false
  }
  return true
}
function northBank(k: Kit) {
  const r = rand(88271), bed = shoreBed(k)
  const cuts:{patch:number;plant:()=>void}[]=[]
  let pockets=0
  // Keep consuming the existing seed sequence for the few plants removed
  // beneath the bridge. The rest of the old city's forest stays in place.
  const cleared = new Kit(k.material)
  for (const poly of banks) {
    k.at().add(land(poly), 0, -0.68, 0, 1, 1.36, 1, 0xadca84, 8)
    bankRim(k,poly)
    for (let j = 0; j < poly.length; j++) {
      const [x, z] = poly[j],
        [X, Z] = poly[(j + 1) % poly.length]
      const d = Math.hypot(X - x, Z - z)
      k.at((x + X) / 2, 0, (z + Z) / 2, Math.atan2(z - Z, X - x))
      if (!forestClearance(x, z) && clearOfStreet(x, z, 6.7) && !inBridgeReserve({ x, z }) &&
          (x < 276 || Math.abs(z - linkZ(x)) > 5.4))
        bed.stone(-d / 2, -.59, -.47, 2.72, 1.62, 2.16, 0xada28f, j * 2.46)
      for (let i = 1; i < d; i += 1.84) {
        const p = { x: x + ((X - x) * i) / d, z: z + ((Z - z) * i) / d }
        if (
          (p.x > 276 && Math.abs(p.z - linkZ(p.x)) < 5.4) ||
          forestClearance(p.x, p.z) ||
          !clearOfStreet(p.x, p.z, 5.8)
        )
          continue
        const s = 1.2 + r() * 1.5
        const coast = inBridgeReserve(p) ? cleared : k
        const h=1.28+r()*.65,a=r()*pi
        if(coast===k)bed.stone(i-d/2,-.55,-.68,s,h,1.79,0xb3aa97,a)
        if (r() < 0.36) shrub(coast, i - d / 2, 0.42, 1.1, r)
        const patch=sin(p.x*.47+p.z*.51)+.49*cos(p.x*.73-p.z*.628)
        if(coast!==k)continue
        if(patch>.42)pockets++
        // Centre of the two plantings, measured from the wet side of the bank.
        const px=p.x+(.21*(X-x)+1.17*(Z-z))/d,pz=p.z+(.21*(Z-z)-1.17*(X-x))/d
        if(patch<=0||!openBank(px,pz))continue
        cuts.push({patch,plant:()=>{
          k.at((x+X)/2,0,(z+Z)/2,Math.atan2(z-Z,X-x))
          bed.plant(i-d/2,-.91,-1.294,1.17+.36*patch,j+i)
          bed.plant(i-d/2+.421,-.825,-1.043,.811+.261*patch,j-i)
        }})
      }
    }
    k.at()
    // Groves grow behind the buildable street frontages.
    for (let j = 0; j < 15700; j++) {
      const x = -351 + r() * 680,
        z = -600 + r() * 362
      if (
        (x > 275 && Math.abs(z - linkZ(x)) < 8.45) ||
        forestClearance(x, z) ||
        !inside({ x, z }, poly) ||
        !clearOfStreet(x, z, 21.3)
      )
        continue
      const grove = sin(x * 0.052 + z * 0.031) + 0.65 * cos(z * 0.16) + sin(x * 0.112 - z * 0.059)
      if (grove < -0.48) continue
      const town = valleyName({ x, z })
      const groveKit = inBridgeReserve({ x, z }) ? cleared : k
      if (town === '风铃海岸' && z > -292 && r() < 0.54) palm(groveKit, x, z, 3.1 + r() * 2.21, r)
      else if (r() < 0.79) {
        const density=shelter(x,z,3.1,-grove*.37)
        scatter(groveKit,valleyFloor,x,z,density,(x,z)=>inside({x,z},poly) && !forestClearance(x,z))
        tree(
          groveKit,
          x,
          z,
          ((town === '杉谷西麓' ? 4.9 : 3.1) + 1.2 * grove + r() * 3.46)*(.736+.346*density),
          r,
          -0.1,
          town === '白石溪' ? r() < 0.16 : r() < 0.039,
          town === '枫林台地' ? (r() < 0.61 ? themes[town].accent : 0xe2a445) : undefined,
        )
      } else shrub(groveKit, x, z, 1.1 + r() * 1.9, r)
    }
  }
  // Preserve the original density by moving displaced clumps to the next
  // most sheltered stretches. This must not advance the city's RNG.
  cuts.sort((a,b)=>b.patch-a.patch)
  for(const cut of cuts.slice(0,pockets))cut.plant()
  bed.finish()
  k.at()
}

import { banks } from './valley.ts'
import { districtShore } from './planning.ts'
import { ferry } from './places.ts'
import { worksOutline, beachOutline, mountainFoot, farmOutline } from './places.ts'
import { cycleOutline } from './cycleArt.ts'
import { mod } from './math.ts'
import * as T from 'three'
import { west, east, airIsland, hills, headland } from './map.ts'
import { cos, sin, clamp } from './math.ts'
export const sea = -0.87
// Coloured shallows and breaking surf share this distance field. Rasterise only
// narrow strips around the quays, airfield and the actual beach ellipses.
export function coastTexture(stage = 0) {
  const N = 1280,
    m = N / 1120
  const data = new Uint8Array(N * N).fill(255)
  const paint = (ax: number, az: number, bx: number, bz: number, r: number, rz = 0) => {
    const vx = bx - ax,
      vz = bz - az,
      L = vx * vx + vz * vz
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) + 490 - 34) * m)),
      x1 = Math.min(N, Math.ceil((Math.max(ax, bx) + 490 + 34) * m))
    const z0 = Math.max(0, Math.floor((Math.min(az, bz) + 677 - 34) * m)),
      z1 = Math.min(N, Math.ceil((Math.max(az, bz) + 677 + 34) * m))
    for (let j = z0; j < z1; j++)
      for (let i = x0; i < x1; i++) {
        const dx = (i + 0.5) / m - 490 - ax,
          dz = (j + 0.5) / m - 677 - az
        const t = L ? clamp((dx * vx + dz * vz) / L) : 0
        const d = rz
          ? (Math.sqrt((dx / r) ** 2 + (dz / rz) ** 2) - 1) * rz
          : Math.sqrt((dx - vx * t) ** 2 + (dz - vz * t) ** 2) - r
        const id = j * N + i
        data[id] = Math.min(data[id], Math.max(0, Math.round(d * 10)))
      }
  }
  for (const [id, [x, z, w, , d]] of hills.entries()) {
    for (let j = -d; j <= d; j++)
      for (let i = -w; i <= w; i++) {
        const land = headland(id, i / w, j / d) > sea
        if (
          headland(id, (i + 1) / w, j / d) > sea !== land ||
          headland(id, i / w, (j + 1) / d) > sea !== land
        )
          paint(x + i, z + j, x + i + 0.5, z + j + 0.5, 0.45)
      }
  }
  const airport = airIsland
  for (const outline of [
    west,
    east,
    airport,
    worksOutline,
    districtShore(stage),
    cycleOutline,
    beachOutline,
    mountainFoot,
    farmOutline,
    ...banks,
  ]) {
    for (let i = 0; i < outline.length; i++) {
      const [x, z] = outline[i],
        [X, Z] = outline[(i + 1) % outline.length]
      paint(x, z, X, Z, outline === beachOutline ? 2.24 : outline === airport ? 0 : 0.85)
    }
  }
  paint(-163, -53, -163, -3, 0.3)
  const tex = new T.DataTexture(data, N, N, T.RedFormat)
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
export function waterGrid() {
  const mesh = new T.PlaneGeometry(2, 2, 184, 172).rotateX(-Math.PI / 2)
  const p = mesh.getAttribute('position')
  const extent = (u: number) => u * 273 + Math.sign(u) * Math.max(0, Math.abs(u) - 0.865) * 14400
  for (let j = 0; j < p.count; j++) p.setXYZ(j, extent(p.getX(j)), 0, extent(p.getZ(j)) - 45)
  return mesh
}
// x, z and signed velocity in world coordinates. Rendering and boat traffic use
// the same simulation clock, including pause, rain, and fast forward.
// Four separate sailings. Away from the piers, inbound and outbound lanes
// cross the horizon. A vessel is never turned around in front of the city.
const shipping = [
  [393, 270],
  [344, 38],
  [554, 17],
  [1, 0],
  [74, 12],
]
const phaseAt = (i: number, t: number) =>
  i === 3 ? t : mod(t + shipping[i][1], shipping[i][0]) / shipping[i][0]
export function portCalls(t: number) {
  const leg = (i: number, out: string, back: string) => {
    const phase = phaseAt(i, t)
    return phase < 0.012 || phase > 0.988 ? '靠港' : phase < 0.5 ? out : back
  }
  return {
    recycle: '回收驳船 · ' + leg(4, '智造岛 → 分选码头', '分选码头 → 智造岛'),
    freight: '货轮 · ' + leg(2, '西港 → 白鹭港', '白鹭港 → 西港'),
    river: '客船 · ' + leg(1, '晴屿湾 → 岚川', '岚川 → 晴屿湾'),
  }
}
export function vessels(t: number) {
  // Channel traffic turns at its home port and travels to open sea. The
  // through service enters off the west edge and leaves beyond the south.
  const westbound = (p: number) => {
    const u = 0.5 - 0.5 * cos(p * 2 * Math.PI)
    return {
      x: -171 - 715 * u ** 3 + 1.96 * sin(p * 2 * Math.PI),
      z: -29 + 167 * sin(Math.min(u * 3.25, 1) * Math.PI * 0.5),
    }
  }
  const channel = (p: number) => ({
    x: 29 + 3.24 * sin(p * 2 * Math.PI),
    z: -71 + 352 * (1 - cos(p * 2 * Math.PI)),
  })
  const merchant = (p: number) => ({ x: -818 + 1130 * p, z: 148 + 620 * p ** 5.7 })
  // Stay clear of the viaduct and both quays even at the turning circles.
  const recycler = (p: number) => {
    const a = p * Math.PI * 2
    const u = 0.5 - 0.5 * cos(a)
    return { x: 468 - 11 * u * u + 2.2 * sin(a), z: -246 + 35 * u }
  }
  return [merchant, channel, westbound, ferry, recycler].map((path, i) => {
    const loop = shipping[i][0],
      p = phaseAt(i, t)
    const a = path(p),
      b = path(p + 0.001 / loop)
    return new T.Vector4(a.x, a.z, 1000 * (b.x - a.x), 1000 * (b.z - a.z))
  })
}
// At altitude, one mirror texel spans more than a passing car moves
// between captures. Bound the motion to one texel at typical street speed.
// Panning, relighting and continuous water displacement are independent.
export function mirrorInterval(eyeY: number, projectionY: number, height: number) {
  const texel = 2 * (eyeY - sea) / (projectionY * height)
  return clamp(texel / 6, .105, .34)
}
export function reflectCamera(c: T.PerspectiveCamera, m: T.PerspectiveCamera) {
  m.copy(c)
  m.position.y = 2 * sea - c.position.y
  const dir = c.getWorldDirection(new T.Vector3())
  dir.y = -dir.y
  m.up.set(0, -1, 0)
  m.lookAt(m.position.clone().add(dir))
  m.updateMatrixWorld()
  return new T.Matrix4().multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
}

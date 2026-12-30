import { fitTrail, treadAt, walkingSurface } from './trailFrame.ts'
import { cos, sin, pi, TAU, mod, clamp, lerp, smooth, dist, type Point } from './math.ts'
export const airportShift = 92
export const runways = [281, 319, 365, 403]
function roundCoast(poly: number[][]) {
  for (let i = 0; i < 2; i++) {
    const next: number[][] = []
    for (const [j, a] of poly.entries()) {
      const b = poly[(j + 1) % poly.length]
      for (const t of [0.19, 0.81]) next.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)])
    }
    poly = next
  }
  return poly
}
export const farmOutline = roundCoast([
  [-363, -7],
  [-360, -25],
  [-348, -39],
  [-327, -43],
  [-309, -39],
  [-287, -46],
  [-273, -34],
  [-265, -20],
  [-251, -5],
  [-255, 12],
  [-251, 27],
  [-267, 46],
  [-292, 50],
  [-311, 47],
  [-326, 54],
  [-342, 43],
  [-340, 35],
  [-357, 23],
])
export const beachOutline = roundCoast([
  [56, 77],
  [82, 75],
  [108, 77],
  [134, 75],
  [148, 70],
  [180, 71],
  [223, 72],
  [248, 89],
  [256, 133],
  [250, 182],
  [229, 216],
  [186, 224],
  [151, 217],
  [114, 225],
  [64, 218],
  [46, 196],
  [46, 144],
  [47, 98],
])
export const worksOutline = roundCoast([
  [340, -384],
  [345, -392],
  [438, -395],
  [509, -393],
  [520, -387],
  [521, -259],
  [507, -251],
  [355, -252],
  [340, -261],
])
export const linkZ = (x: number) => -317.98 - (x - 276.706) * 0.1535
export const onLink = (p: Point) => p.x >= 276 && p.x <= 344 && Math.abs(p.z - linkZ(p.x)) < 4.1
export const mountain = { x: -192, z: -118, w: 58, d: 52 }
// Preserve the eastern switchbacks. Expose a long western spur and
// undercut the southern and northern bays along the same measured contour.
function radial(a: number) {
  const west = smooth(-cos(a) * 3.7)
  return (
    1 + west * (0.21 * cos(3 * a + 0.53) + 0.145 * sin(7 * a) + 0.078 * cos(12 * a) + 0.042 * sin(21 * a))
  )
}
export const mountainFoot = Array.from({ length: 88 }, (_, i) => {
  const a = (i / 88) * TAU
  return [mountain.x + mountain.w * cos(a) * radial(a), mountain.z + mountain.d * sin(a) * radial(a)]
})
export function ridgeY(x: number, z: number) {
  const u = (x - mountain.x) / mountain.w,
    v = (z - mountain.z) / mountain.d
  const raw = Math.hypot(u, v)
  const d = raw / (1 + (radial(Math.atan2(v, u)) - 1) * smooth((raw - 0.33) * 2.3))
  const ridge =
    sin(12 * u + 5 * v + sin(v * 7)) * 2.3 +
    cos(15 * v - 3 * u) * 1.4 +
    cos(20 * u + 7 * v) * 0.64 +
    sin(31 * v - 18 * u) * 0.5
  const peak = 44.4 * Math.max(0, 1 - d ** 1.32) ** 1.34
  return Math.max(-1, Math.min(42, peak - 1 + ridge * smooth((1 - d) * 4) * smooth(d * 5)))
}
// One winding trail from the waterfront to the summit. Rendering and walking
// interpolate the same measured path, including every bend of the switchbacks.
const waypoints = [
  [-137, -97],
  [-146, -99],
  [-158, -86],
  [-165, -87],
  [-156, -102],
  [-154, -116],
  [-161, -126],
  [-166, -123],
  [-163, -110],
  [-169, -102],
  [-180, -97],
  [-184, -100],
  [-175, -106],
  [-172, -115],
  [-179, -125],
  [-187, -129],
  [-191, -127],
  [-187, -124],
  [-183, -122],
  [-186, -119],
  [-190, -119],
]
function trailPoints() {
  const path: { x: number; z: number; y: number; d: number }[] = []
  let d = 0
  for (let i = 0; i < waypoints.length - 1; i++) {
    const n = Math.ceil(
      Math.hypot(waypoints[i][0] - waypoints[i + 1][0], waypoints[i][1] - waypoints[i + 1][1]) / 0.42,
    )
    for (let j = 0; j <= n; j++) {
      if (i && j === 0) continue
      const t = j / n
      const axis = (k: number) => {
        const p = waypoints[Math.max(0, i - 1)][k],
          q = waypoints[i][k],
          r = waypoints[i + 1][k],
          s = waypoints[Math.min(waypoints.length - 1, i + 2)][k]
        return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)))
      }
      const x = axis(0),
        z = axis(1)
      const deck =
        i < waypoints.length - 5 ? 0 : lerp(39.6, 45.03, smooth((i + t - waypoints.length + 5) / 3))
      const y = Math.max(deck, Math.max(0, ridgeY(x, z)) + 0.34)
      const last = path.at(-1)
      if (last) d += Math.hypot(x - last.x, z - last.z, y - last.y)
      path.push({ x, z, y, d })
    }
  }
  return path
}
export const trail = fitTrail(trailPoints(),ridgeY)
export const boardHeight=walkingSurface(trail)
export const trailLength = trail.at(-1)!.d
export function trailAt(u: number) {
  const d = clamp(u) * trailLength
  let i = 0,
    j = trail.length - 1
  while (j - i > 1) {
    const mid = (i + j) >> 1
    if (trail[mid].d < d) i = mid
    else j = mid
  }
  const a = trail[i],
    b = trail[j],
    t = (d - a.d) / (b.d - a.d)
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t) }
}
export function trailGround(p: Point) {
  let d = 1.25,
    nearest = -1
  if (p.x < -197 || p.x > -135 || p.z > -83 || p.z < -133) return -10
  for (const [i,q] of trail.entries()) {
    if (Math.abs(p.x - q.x) > d || Math.abs(p.z - q.z) > d) continue
    const a = dist(p, q)
    if (a < d) {
      nearest = i
      d = a
    }
  }
  return nearest<0?-10:boardHeight(p.x,p.z)??treadAt(p,trail,nearest)
}
// A continuous haul rope. All distances are measured in the local horizontal
// plane, with +x pointing downhill. Cabins stay upright on the grade.
export const cableYaw = -Math.atan2(34, 49),
  gauge = 2.3,
  hanger = 2.92
const span = Math.hypot(49, 34),
  arc = pi * gauge
export function cableLine(u: number, side: number) {
  const x = -147 - 49 * u + side * gauge * sin(cableYaw),
    z = -80 - 34 * u + side * gauge * cos(cableYaw)
  const d = span * Math.min(u, 1 - u)
  // A level apron and a tangent blend at the terminals. The three pylons
  // remain on the same grade profile, with a little sag between the saddles.
  const flat = u < 0.5 ? 1.65 : 6.24
  const t = u + ((u < 0.5 ? -1 : 1) * Math.min(d, flat) * (1 - smooth((d - flat) / (14.67 - flat)))) / span
  const y = 8.25 + 40.85 * t + 10.65 * sin(pi * t) - 0.45 * sin(pi * mod(t * 4, 1)) ** 2
  return { x, y, z }
}
// Look out from the mountain on the climb. The lift crosses this line
// twice. Start moving the camera forward before a pylon reaches the
// hiker, then ease back into the wide view on the far side of the bend.
export const climbPitch=.565
const towers=[.25,.5,.75].map(u=>cableLine(u,0))
const approaches=trail.flatMap(p=>{
  const angle=Math.atan2(p.x+192,p.z+118)
  const x=sin(angle),z=cos(angle)
  return towers.flatMap(tower=>{
    const dx=tower.x-p.x,dz=tower.z-p.z
    const along=dx*x+dz*z
    if(along<0||along>=7||Math.abs(dx*z-dz*x)>1.12)return []
    return [{d:p.d,limit:Math.max(2.57,(Math.hypot(dx,dz)-.91)/cos(climbPitch))}]
  })
})
export function climbRange(distance:number){
  let range=7
  for(const p of approaches){
    const gap=distance-p.d
    const limit=p.limit+.417*(Math.sqrt(gap*gap+2.25)-1.5)
    range=Math.min(range,limit)
  }
  // Round the point where the two shots rejoin at full width.
  return range<6?range:range+(range-6)**2*(7-range)
}
export function returnRope(u: number, q: number) {
  const c = cableLine(u, 0),
    f = u ? -1 : 1
  return { ...c, x: c.x + f * gauge * sin(q + cableYaw), z: c.z + f * gauge * cos(q + cableYaw) }
}
export function gondola(t: number, i: number) {
  const phase = mod(t / 76 + i / 8, 1),
    rising = phase < 0.5
  const side = rising ? -1 : 1
  const d = (phase * 2 - (rising ? 0 : 1)) * (span + arc)
  const u = rising ? clamp(d / span) : 1 - clamp(d / span)
  const q = Math.max(0, (d - span) / gauge)
  const pos = d <= span ? cableLine(u, side) : returnRope(u, q)
  return { ...pos, y: pos.y - hanger, side, u, yaw: cableYaw + q + (rising ? 0 : pi) }
}
export const ferryPort = { x: -110, z: 79 },
  islandJetty = { x: -268, z: 56 }
export function ferry(t: number) {
  const phase = mod(t + 19, 150),
    out = phase < 75
  const u = clamp(((out ? phase : 150 - phase) - 6) / 63)
  const turn = smooth((phase - 69) / 12) + smooth((phase + 6) / 12) - 1 + smooth((phase - 144) / 12)
  const x = lerp(ferryPort.x, islandJetty.x, u),
    z = lerp(ferryPort.z, islandJetty.z, u) + 24 * sin(pi * u)
  return {
    x,
    z,
    y: -0.69 + sin(t * 1.4) * 0.045,
    a: Math.atan2(23 - 24 * pi * cos(pi * u), -158) + pi * turn,
    u,
    out,
  }
}

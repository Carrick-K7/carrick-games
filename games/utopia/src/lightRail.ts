import { BufferGeometry, Float32BufferAttribute, type Vector3, LatheGeometry, Vector2 } from 'three'
import { custom, gold, ink, iron, labels, paper, type Kit } from './kit.ts'
import { gangway, railWheel, roofUnit, sealing, sill } from './railHardware.ts'
import { transitPane } from './transitGlass.ts'
import { coachLeaf, passengerSpace } from './coach.ts'
import { stations } from './map.ts'
import { pi, smooth } from './math.ts'
import { layover, stops, trainPoint } from './northLine.ts'
import type { Train } from './simulation.ts'

const trainColors = [0xea4434, 0x008f88, 0x376cbd]
const black = 0x172e40, silver = 0xb5c7cb, warm = 0xffeca8, red = 0xfe5134
const pitch = 4.46

// Successive horizontal sections of a driving car. Round the corners in
// plan, rake the nose back above the lamps and crown the roof. Both cabs
// share these buffers, with the rear cab turned around in its own frame.
type Section = [y: number, nose: number, width: number, radius: number]
function shell(...bands: Section[][]) {
  const vertices: number[] = [], indices: number[] = []
  for (const rows of bands) {
    let previous = 0
    for (const [j, [y, x, w, r]] of rows.entries()) {
      const first = vertices.length / 3
      for (let corner = 0; corner < 4; corner++) {
        const front = corner === 0 || corner === 3
        const radius = front ? r : .19
        const u = front ? x - radius : -2.12 + radius - (w - .974) * .5
        const v = (corner < 2 ? 1 : -1) * (w - radius)
        for (let i = 0; i <= 4; i++) {
          const a = (corner + i / 4) * pi / 2
          vertices.push(u + radius * Math.cos(a), y, v + radius * Math.sin(a))
        }
      }
      const n = vertices.length / 3 - first
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n
        if (j > 0) indices.push(previous + i, first + i, previous + next, first + i, first + next, previous + next)
      }
      // Flat cap normals should not pull the windows' normals down.
      if (j === 0 || j === rows.length - 1) {
        const cap = first + n
        vertices.push(...vertices.slice(first * 3))
        for (let i = 1; i < n - 1; i++) {
          if (j === 0) indices.push(cap, cap + i, cap + i + 1)
          else indices.push(cap, cap + i + 1, cap + i)
        }
      }
      previous = first
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}

const body = shell(
  [[.24, 1.91, .87, .32], [.31, 2.05, .949, .38], [.55, 2.157, .974, .39],
   [.79, 2.146, .974, .39], [.932, 2.11, .974, .38]],
  [[1.56, 1.815, .974, .36], [1.675, 1.729, .966, .35], [1.792, 1.595, .906, .31],
   [1.867, 1.474, .75, .27], [1.895, 1.381, .53, .21]],
)
const windscreen = shell([[.923, 2.125, .989, .396], [1.568, 1.819, .989, .36]])
const belt = shell([[.586, 2.17, 1, .412], [.784, 2.16, 1, .412]])

// Rounded shoulders continue the leading car's crown across the
// intermediate modules. Share the lower and upper sections as one shape.
const coach = shell(
  [[.24, 2.073, .88, .18], [.312, 2.111, .955, .183], [.405, 2.12, .974, .19]],
  [[1.559, 2.12, .974, .19], [1.663, 2.116, .966, .184], [1.806, 2.075, .901, .18],
   [1.863, 2.016, .782, .17], [1.895, 1.936, .58, .153]],
)

// Two concentric headlight units on each side. The polished lip and
// flared reflector are one continuous stamped profile, in the +X axis.
const stamp=new LatheGeometry([
  [.117,.016],[.424,0],[.445,.043],[.445,.108],[.431,.13],
  [.38,.13],[.366,.113],[.347,.097],[.199,.045],[.117,.039],[.117,.016],
].map(([r,z])=>new Vector2(r,z)),48)
// Close both returns with shared indices. The generated duplicate at
// 2π differs slightly from zero and can miss a ray tangent to the seam.
const rings=stamp.index!
const stride=stamp.attributes.position.count/49
for(let i=0;i<rings.count;i++){
  const j=rings.getX(i)
  rings.setX(i,Math.floor(j/stride)%48*stride+(j%stride)%(stride-1))
}
stamp.computeVertexNormals()
export const projector=custom(stamp)
const aperture=.139
function headlight(k:Kit,side:number,lead:boolean){
  const tint=lead?warm:red
  for(const j of [-1,1]){
    const z=side*(.412+.065*j)
    k.add(projector,2.199,.696,z,aperture,aperture,aperture,0xa6b6bd,49,0,0,-pi/2)
    k.add('disc',2.206,.696,z,.047,.003,.047,tint,j>0?10:9,0,0,pi/2)
    k.add(transitPane,2.219,.696,z,.12,.12,1,lead?0x94bfcb:0xf86a4f,[0,2],pi/2)
    for(const h of [.619,.766])k.add('pole',2.201,h,side*(.419+j*.15),.013,.006,.013,iron,49,0,0,-pi/2)
  }
}

// The sign atlas already contains every station name. The north line
// shows the terminus, the clockwise loop shows the next stop.
function cab(k: Kit, t: Train, lead: boolean, color: number, near: boolean, detail: boolean) {
  k.add(body, 0, 0, 0, 1, 1, 1, paper, detail ? 48 : 0)
  k.add(windscreen, 0, 0, 0, 1, 1, 1, 0x244358, detail ? 52 : 21)
  k.add(belt, 0, 0, 0, 1, 1, 1, color, 48)
  for (const s of [-1, 1]) {
    k.add('round', 2.17, .69, s * .419, .062, .186, .344, black)
    if (detail) headlight(k,s,lead)
    else k.box(2.202, .7, s * .419, .021, .085, .239, lead ? warm : red, 10)
    if (!near) continue
    k.box(2.203, .689, s * .555, .022, .123, detail?.017:.029, lead ? warm : red, 9)
    if (detail) {
      k.add('c', 2.096, .99, s * .422, .052, .061, .052, iron, 49, pi/2, pi/2)
      k.rod(2.068, 1.058, .026 * s, 2.013, 1.172, .264 * s, .021, black, 50, 'b')
      k.box(2.204, .623, s * .419, .016, .014, .236, silver, 49)
      k.box(2.141, .383, .343 * s, .055, .073, .241, 0x394851, 49)
    }
    k.rod(2.103, .985, .43 * s, 2.046, 1.104, .091 * s, .021, black)
  }
  if (!near) return
  k.box(2.067, .383, 0, .119, .111, 1.101, ink)
  k.box(2.135, .382, 0, .067, .113, .308, black)
  k.add('b', 1.895, 1.427, 0, .045, .24, 1.124, black, 0, 0, 0, .443)
  const station = t.north ? stops[t.north > 0 ? stops.length - 1 : 0] : stations[t.station]
  k.add('plane', 1.922, 1.439, 0, 1.064, .201, 1, black, [5, labels.indexOf(station.name), labels.length], pi / 2, -.443)
  k.add('b', 2.012, 1.184, 0, .03, .542, .045, black, 0, 0, 0, .443)
}

function doors(k: Kit, color: number, s: number, opening: number, detail: boolean, cabin: boolean) {
  // One pair at either waiting position prescribed by skyway().
  for (const x of [-.87, .87]) {
    if (!cabin) k.box(x, .99, 1.001 * s, .675, 1.245, .025, black)
    k.box(x, .391, 1.018 * s, .676, .046, .045, silver)
    if (detail) sill(k, x, s, !!opening && !cabin)
    if (opening) {
      k.box(x, 1.558, 1.017 * s, .584, .032, .012, warm, 16)
      k.box(x, .434, 1.018 * s, .577, .024, .011, gold, 3)
    }
    for (const slide of [-1, 1]) {
      const a = x + slide * (.158 + opening * .32)
      if (detail) sealing(k, s, a, slide, cabin)
      if (cabin) coachLeaf(k, a, s)
      else {
        k.box(a, .991, 1.024 * s, .306, 1.143, .02, silver, detail ? 49 : 0)
        k.add('round', a, 1.203, 1.038 * s, .242, .019, .574, black, 21, 0, pi / 2)
      }
      k.box(a, .685, 1.037 * s, .306, .198, .01, color, 48)
    }
  }
}

function bogies(k: Kit, t: Train, offset: number, y: number, eye?: Vector3) {
  // Train position is an arc length on the loop and a Z ordinate on the
  // river line. Sample the actual track under each axle on a bend.
  const gauge = t.north ? .67 : .68, top = y + (t.north ? .055 : 0)
  for (const d of [-1.36, 1.36]) {
    const q = trainPoint(t, offset + d)
    k.at(q.x, top, q.z, q.a)
    k.box(0, .214, 0, .638, .105, 1.43, ink)
    for (const s of [-1, 1]) {
      if (eye) {
        // Measure each cap in the axle's frame, including on bends. A
        // camera at a carriage door cannot inspect the opposing fasteners.
        const dx = eye.x - q.x, dz = eye.z - q.z
        const sn = Math.sin(q.a), cs = Math.cos(q.a)
        const out = s * (sn * dx + cs * dz) - gauge - .0875
        const r2 = (cs * dx - sn * dz)**2 + (eye.y - top - .14)**2 + out*out
        const fine = r2 > 8**2 ? 'distant' : out > 0 && r2 < 3.2**2
        const travel = t.d * (t.north || 1) + offset + d
        railWheel(k, s, gauge, -(travel / .14) % (2*pi), fine)
        continue
      }
      k.add('c', 0, .14, s * gauge, .28, .141, .28, black, 0, 0, pi / 2)
      k.add('c', 0, .14, s * (gauge + .072), .16, .025, .16, iron, 0, 0, pi / 2)
    }
  }
}

export function express(k: Kit, tr: Train, near: boolean, eye?: Vector3) {
  const color = tr.north ? 0x137f72 : trainColors[tr.id], y = tr.y - .01
  const through = tr.north && tr.station !== 0 && tr.station !== stops.length - 1
  const stop = tr.north ? layover : 7
  const open = tr.speed === 0 ? smooth(tr.hold / .6) * smooth((stop - tr.hold) / .6) : 0
  let prev
  for (let i = -2; i <= 2; i++) {
    const p = trainPoint(tr, i * pitch)
    const dist2 = near && eye ? (eye.x-p.x)**2 + (eye.y-y-1)**2 + (eye.z-p.z)**2 : Infinity
    const detail = dist2 < 18**2
    if (prev) {
      // The distance between car centres grows on the river line's oblique section.
      const dx = p.x - prev.x, dz = p.z - prev.z
      k.at(p.x - dx / 2, y, p.z - dz / 2, Math.atan2(-dz, dx))
      const span = Math.hypot(dx, dz) - 3.85
      if (detail) gangway(k, span)
      else {
        k.box(0, .935, 0, span, 1.265, 1.385, black)
        if (near) k.box(0, .935, 0, .107, 1.337, 1.445, ink)
      }
    }
    prev = p
    k.at(p.x, y, p.z, p.a + (i === -2 ? pi : 0))
    if (Math.abs(i) === 2) cab(k, tr, i > 0, color, near, detail)
    else if (detail) {
      k.add(coach, 0, 0, 0, 1, 1, 1, paper, 48)
      passengerSpace(k, color)
    } else {
      k.add('round', 0, 1, 0, 4.23, 1.52, 1.95, paper)
      k.add('round', 0, 1.245, 0, 4.247, .645, 1.98, black, [1, 5, 1, 2])
      k.add('round', 0, .685, 0, 4.26, .198, 2, color, 48)
      k.add('round', 0, 1.79, 0, 4.21, .21, 1.87, 0xedece3)
    }
    k.box(0, .236, 0, 3.7, .271, 1.231, ink)
    if (!near) {
      for (const s of [-1, 1]) k.box(.87 * s, 1.098, 0, .09, .986, 2.015, silver)
      continue
    }
    for (const s of [-1, 1]) {
      const platform = !through || (i === -2 ? s > 0 : s < 0)
      const cabin = detail && Math.abs(i) < 2
      doors(k, color, s, platform ? open : 0, detail, cabin)
      if (cabin) {
        roofUnit(k, s)
        continue
      }
      k.box(s * .321, 1.242, 0, .036, .646, 1.999, iron)
      if (detail) {
        k.box(0, .923, s * .993, 3.177, .043, .014, black, 50)
        k.box(0, 1.55, s * .993, 3.177, .044, .014, black, 50)
        k.box(0, .561, s * .982, 3.224, .017, .021, silver, 49)
        k.box(-1.628, 1.24, s * .992, .027, .636, .014, black, 50)
        roofUnit(k, s)
        continue
      }
      k.box(-.28, 1.953, s * .36, 1.68, .139, .526, silver)
      for (let q = -1; q <= 1; q++)
        k.box(-.28 + .318 * q, 2.027, s * .36, .149, .018, .39, iron)
    }
    bogies(k, tr, i * pitch, y, detail ? eye : undefined)
  }
}

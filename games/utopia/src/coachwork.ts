import { enamelPaint, smokedGlass } from './vehicleSurface.ts'
import * as T from 'three'
import { custom, type Kit, cream, ink, iron } from './kit.ts'
import { clamp, cos, pi, sin, smooth } from './math.ts'
import { fleet } from './fleet.ts'

const trim = 0x263645, silver = 0xc9d7d9

// Loft a series of closed contours. Split the end faces so the flat
// bumpers don't pull the light off the curved shoulders of the car.
function loft(rows: number[][]) {
  const points = rows.flat(), n = rows[0].length / 3, index: number[] = []
  for (let r = 1; r < rows.length; r++) for (let j = 0; j < n; j++) {
    const a = (r - 1) * n + j, b = (r - 1) * n + (j + 1) % n
    index.push(a, b, a + n, a + n, b, b + n)
  }
  for (const cap of [0, rows.length - 1]) {
    const start = points.length / 3
    points.push(...rows[cap])
    for (let j = 1; j < n - 1; j++) {
      const v = start + j
      if (cap === 0) index.push(start, v + 1, v)
      else index.push(start, v, v + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return custom(g)
}

// Cut wheel wells into the sill at the real axle centres. Tuck the
// corners in towards the bumper, and drop the bonnet towards the grille.
function body(l: number, width: number, belt: number, r: number, van: boolean, flat=false) {
  const end = l / 2, axle = l * (van ? .344 : .317), arch = r + .027
  const rows: number[][] = []
  const section = (x: number, sill: number) => {
    const t = Math.abs(x) / end
    const corner = smooth((t - .8) / .2)
    const hood = !flat && x > 0 ? smooth((t - .55) / .45) : 0
    const z = width * (.5 - .054 * corner)
    const h = belt - (van ? .008 : .047) * hood - .012 * corner
    const waist = h - .059
    rows.push([
      x, sill, -.922 * z, x, sill + .018, -.989 * z,
      x, waist, -z, x, h - .021, -.969 * z, x, h, -.86 * z,
      x, h + .01, 0,
      x, h, .86 * z, x, h - .021, .969 * z, x, waist, z,
      x, sill + .018, .989 * z, x, sill, .922 * z,
    ])
  }
  section(-end, .224)
  for (const s of [-1, 1]) {
    const center = axle * s
    section(center - arch - .012, .175)
    for (let i = 0; i <= 12; i++) {
      const a = i * pi / 12
      section(center - arch * cos(a), r + arch * sin(a))
    }
    section(center + arch + .012, .175)
  }
  section(end, .226)
  return loft(rows)
}

// A horizontal ring in the XZ plane, swept upward. The roof and glazing
// share the same radiused plan at the drip rail.
function ring(y: number, f: number, back: number, z: number, corner: number) {
  const row: number[] = []
  for (const s of [-1, 1]) {
    const x = s < 0 ? back : f
    row.push(x - s * corner, y, s * z, x - s * corner * .23, y, s * (z - corner * .26),
      x, y, s * (z - corner), x, y, -s * (z - corner),
      x - s * corner * .23, y, -s * (z - corner * .26), x - s * corner, y, -s * z)
  }
  return row
}

function design(t: number) {
  if ([2, 3, 10, 11, 13].includes(t)) return
  const [, l, w] = fleet[t]
  const estate = t === 4, sports = t === 5, mini = t === 6, suv = t === 7
  const pickup = t === 8, camper = t === 9, family = t === 12
  const high = family || camper || suv || pickup
  const r = high ? .24 : sports ? .193 : .208
  const belt = sports ? .58 : high ? .77 : .677
  const ch = camper ? .57 : family ? .48 : high ? .445 : mini ? .39 : sports ? .255 : .343
  const ratio = camper ? .94 : family ? .85 : suv ? .778 : pickup ? .51 : mini ? .789 : estate ? .798 : .702
  const cx = pickup ? .27 : mini || camper ? 0 : estate || suv ? -.128 : -.062
  const front = cx + ratio * l * .5, back = cx - ratio * l * .5
  const rake = camper ? .075 : sports ? .335 : high ? .223 : mini ? .214 : .30
  const tail = camper || pickup ? .042 : family || estate || suv || mini ? .127 : sports ? .386 : .262
  const h = belt + ch, f = front - rake, b = back + tail
  const window = loft([
    ring(belt - .034, front, back, w * .46, .106),
    ring(h - .027, f + .014, b - .014, w * .422, .091),
    ring(h + .005, f - .008, b + .008, w * .416, .08),
  ])
  const roof = loft([
    ring(h - .039, f + .041, b - .041, w * .446, .102),
    ring(h + .012, f + .017, b - .017, w * .441, .097),
    ring(h + .047, f - .066, b + .066, w * .386, .09),
    ring(h + .058, f - .135, b + .135, w * .288, .07),
  ])
  return { body: body(l, w, belt, r, camper), roof, window, h, ch, belt, r, front, back,
    cx, f, b, w, l, estate, sports, mini, suv, pickup, camper, family }
}
export const models = fleet.map((_, i) => design(i))
type Model = NonNullable<(typeof models)[number]>

export function greenhouse(k: Kit, m: Model, paint: number, close: boolean, detail: boolean) {
  const { w, h, belt, front, back, f, b, cx, camper, family, suv, estate, mini, sports, pickup } = m
  k.add(m.window, 0, 0, 0, 1, 1, 1, 0x2b465e, smokedGlass)
  k.add(m.roof, 0, 0, 0, 1, 1, 1, camper || mini ? cream : paint, enamelPaint)
  if (!close) return
  for (const s of [-1, 1]) {
    const z = s * w
    k.rod(front - .06, belt - .003, .451 * z, f - .032, h, .415 * z, .047, paint, 0, 'b')
    k.rod(back + .06, belt - .003, .451 * z, b + .032, h, .415 * z, .062, paint, 0, 'b')
    if (!sports && !pickup) {
      k.rod(cx - .068, belt, .462 * z, cx - .086, h - .012, .426 * z, .044, trim, 0, 'b')
      if (suv || family || estate || camper) {
        const x = b + .214
        k.rod(x, belt, .462 * z, x, h - .012, .426 * z, .053, paint, 0, 'b')
        k.add('round', (f + b) / 2, h + .065, .352 * z, (f - b) * .97, .061, .049, iron)
      }
    }
    k.box(cx, belt - .029, z * .482, front - back - .05, .019, .021, silver)
    k.add('round', front - .164, belt + .045, z * .524, .135, .078, .099, paint, enamelPaint)
    if (!detail) continue
    k.rod(front - .19, belt + .012, z * .437, front - .147, belt + .042, z * .517, .029, trim, 0, 'b')
    k.box(front - .232, belt + .045, z * .524, .006, .05, .069, 0x8da8b7)
    // Pressed door hems stop inside the clear span between the two arches.
    const edge=m.l*(camper?.344:.317)-m.r-.067
    const hem=trim
    for(const end of [-1,1]){
      k.rod(edge*end,.227,z*.495,edge*end,belt-.063,z*.499,.009,hem,50,'b')
      k.rod(edge*end,belt-.063,z*.499,edge*end,belt-.026,z*.485,.009,hem,50,'b')
    }
    k.box(0,.225,.494*z,edge*2,.009,.012,hem,50)
    if(s===-1){
      const u=-edge-.098,v=belt-.119
      k.add('c',u,v,.5*z,.109,.009,.109,trim,50,0,pi/2)
      k.add('c',u,v,.504*z,.092,.007,.092,paint,enamelPaint,0,pi/2)
      k.box(u+.026,v,.508*z,.016,.006,.005,iron,49)
    }
    const split = cx - .065, sill = m.l * .634 - m.r * 2 - .064
    k.add('round', 0, .196, z * .49, sill, .046, .038, trim)
    if (!sports && !pickup) k.box(split, (belt + .18) / 2, z * .499, .009, belt - .266, .008, ink)
    k.add('round', split + .119, belt - .102, z * .5, .124, .028, .023, silver)
    if (!sports && !pickup && !mini)
      k.add('round', clamp(back + .254, -.54, -.25), belt - .102, z * .5, .122, .026, .023, silver)
    k.add('round', front * .42, belt - .025, .488 * z, .16, .018, .016, silver)
  }
  if (detail) {
    if(!camper){
      const u=b+.171
      k.add('round',u,h+.061,0,.108,.024,.061,trim,50)
      k.rod(u+.006,h+.071,0,u-.06,h+.147,0,.021,trim,50,'b')
    }
    const glassX = (y: number) => front + .006 + (f + .014 - front) * (y + .034) / (m.ch + .007)
    for (const z of [-.326, .016])
      k.rod(glassX(.021), belt + .021, z * w, glassX(.062), belt + .062, (z + .298) * w, .014, trim, 0, 'b')
  }
}

// The flat-front vehicles have a straight belt line. Use the same swept
// arch as the cars, centred on the axle shared by doors and running gear.
export const commercial = fleet.map(([,length,width],kind)=>{
  if(models[kind])return
  const bus=kind===2 || kind===11 || kind===13
  return body(length,width,bus ? .73 : .68,bus ? .24 : .208,false,true)
})

// The three reserve fleets use the existing seven-seater wheelbase.
export const responseShell = [.208,.24].map(
  radius=>body(fleet[12][1],fleet[12][2],.72,radius,false,true))

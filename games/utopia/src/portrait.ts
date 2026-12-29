import * as T from 'three'
import { portraitSurface as finish } from './portraitSurface.ts'
import { asleep } from './childhood.ts'
import { type Kit, cream, custom } from './kit.ts'
import { cos, pi, sin, smooth } from './math.ts'
import type { Person } from './simulation.ts'

type Look = { skin: number; hair: number; accent: number; style: number; glasses: boolean; senior: boolean; bag?: number }
// A broad forehead, soft cheek and slightly tucked chin. Keep the brow
// plane and the rear contour compatible with all seven hairstyles.
function visage() {
  const g = new T.SphereGeometry(.5, 44, 30), p = g.attributes.position
  for (let i=0; i<p.count; i++) {
    const y=p.getY(i), chin=1-smooth((y+.455)/.262)
    const cheek=Math.exp(-(((y+.13)*8)**2))
    p.setXYZ(i,p.getX(i)*(1-.052*chin),y,p.getZ(i)*(1+.026*cheek-.115*chin))
  }
  g.computeVertexNormals()
  // This geometry has a shared silhouette but retains its UV seam.
  const n=g.attributes.normal
  for(let j=0;j<=30;j++){
    const start=j*45, end=start+44
    const v=new T.Vector3().fromBufferAttribute(n,start).add(new T.Vector3().fromBufferAttribute(n,end)).normalize()
    n.setXYZ(start,v.x,v.y,v.z)
    n.setXYZ(end,v.x,v.y,v.z)
    if(j===0||j===30)for(let i=start;i<=end;i++)n.setXYZ(i,0,j===0?1:-1,0)
  }
  return custom(g)
}
const face = visage()

// Taper a cast line in three dimensions. Animation changes the rise and
// span around one centre instead of pivoting two rods on a sharp corner.
function expression(bend:number, taper:number) {
  const g=new T.SphereGeometry(.5,10,18).rotateX(Math.PI/2), p=g.attributes.position
  for(let i=0;i<p.count;i++) {
    const z=p.getZ(i), t=z*2, radius=1-taper*t*t
    p.setXYZ(i,p.getX(i)*radius-.207*t*t,p.getY(i)*radius+bend*t*t,z)
  }
  g.computeVertexNormals()
  return custom(g)
}
const smileLine=expression(1.05,.24), browLine=expression(-.534,.3), eyelid=expression(.71,.24)
const iris=custom(new T.SphereGeometry(.5,20,14))
const nose=custom(new T.SphereGeometry(.5,16,12))

const rims = custom(new T.TorusGeometry(.5, .031, 9, 36))
const dot = custom(new T.SphereGeometry(.5, 10, 7))
const crown = custom(new T.SphereGeometry(.5, 16, 7, 0, pi * 2, 0, pi * .58))
const coffee = 0x493c38, pupil = 0x292438

// Sweep from the crown to the hairline. The front edge clears the eyebrows,
// the temples reach the ears and the rear curves down to the nape.
function hairline() {
  const g = new T.SphereGeometry(.5, 40, 18, 0, 2 * pi, 0, 2.7)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const a = 2 * pi * g.attributes.uv.getX(i), u = -cos(a)
    const end = 1.77 - .65 * u + .25 * (1 - smooth((u + .8) / .6))
    const b = end * (1 - g.attributes.uv.getY(i))
    pos.setXYZ(i, u * sin(b) / 2, cos(b) / 2, sin(a) * sin(b) / 2)
  }
  // Analytic normals keep both sides of the seam on the same highlight.
  const normals = g.attributes.normal
  for (let i=0; i<pos.count; i++) {
    normals.setXYZ(i, pos.getX(i)*2, pos.getY(i)*2, pos.getZ(i)*2)
  }
  return custom(g)
}
export const scalp = hairline()

// A lock turns from root to tip. The shallow ridges follow that turn,
// including across the wider fringe. No floating highlight geometry.
function sweptLock(side: number, curl: number) {
  const g = new T.SphereGeometry(.5, 28, 26).rotateX(pi/2)
  const p = g.attributes.position
  for(let i=0; i<p.count; i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const t=z*side, twist=.45*t, a=Math.atan2(y,x)-twist
    const ridges=.019*cos(7*a)+.007*cos(14*a)
    const width=(1-.514*t+ridges)*(1-.167*t*t)
    const rise=curl*(.078-.51*t*t-.102*t)
    p.setXYZ(i,x*width-.261*t*t,(y+.127*t*x)*width+rise,z)
  }
  g.computeVertexNormals()
  const n=g.attributes.normal, start=new T.Vector3(), end=new T.Vector3()
  for(let j=0;j<=26;j++){
    const i=j*29
    start.fromBufferAttribute(n,i).add(end.fromBufferAttribute(n,i+28)).normalize()
    n.setXYZ(i,start.x,start.y,start.z)
    n.setXYZ(i+28,start.x,start.y,start.z)
  }
  return custom(g)
}
const partLeft=sweptLock(-1,1), partRight=sweptLock(1,1), curl=sweptLock(1,.51)
const sidePart=(s:number)=>s>0?partRight:partLeft
const brushed:[number,number]=[finish.hair,2]
const knot=new T.SphereGeometry(.5,30,20)
const bun=custom(knot)
const tail=custom(new T.SphereGeometry(.5,22,18))

function haircut(k: Kit, y: number, style: number, look: Look, accent: number, inBed: boolean, tied: boolean) {
  const c = look.hair
  k.add(scalp, -.007, y + .015, 0, .391, .409, .412, c, [finish.hair,1])
  if (!inBed && (style === 1 || style === 4 || style === 6)) {
    // A high bun, a soft ponytail or two short loops. Let the hair down
    // against the pillow instead of resting on the hair clasp.
    if (style === 4) {
      k.add(bun, -.142, y + .171, 0, .17, .183, .177, c, finish.hair)
      k.add('orb', -.123, y + .132, 0, .186, .044, .181, accent, 0, 0, 0, .53)
    } else if (style === 6) {
      for (const s of [-1, 1]) {
        k.add(bun, -.157, y + .027, s * .121, .14, .151, .125, c, finish.hair)
        k.add(dot, -.137, y + .04, s * .136, .103, .042, .112, accent, 0, 0, 0, .55)
      }
    } else {
      k.add(bun, -.163, y + .024, 0, .14, .145, .169, c, finish.hair)
      // Turn the ends under to clear a rucksack when walking.
      const drop = tied ? .047 : .087
      k.add(tail, -.191, y - drop, 0, .121, tied ? .181 : .27, .148, c, finish.hair, 0, 0, -.21)
      k.add('orb', -.191, y - .009, 0, .142, .038, .157, accent)
      k.add(dot, -.194, y - .007, .077, .026, .026, .019, cream)
    }
  }
  if (style === 3 && !inBed) {
    k.add(crown, -.008, y + .102, 0, .409, .281, .441, accent)
    k.add('orb', .145, y + .094, 0, .289, .036, .361, accent)
    k.add(dot, -.008, y + .241, 0, .046, .032, .046, accent)
    k.add(dot, .181, y + .152, 0, .012, .051, .06, cream, 0, 0, 0, .45)
    k.add(dot, .188, y + .154, 0, .009, .024, .032, accent, 0, 0, 0, .45)
    for (const s of [-1, 1]) k.add(dot, .015, y + .165, s * .195, .023, .023, .013, coffee)
  } else if (style === 2 || style === 6) {
    for (let i = -2; i <= 2; i++) {
      const h = y + .127 + .01 * sin(2 * i)
      k.add(curl, .126-.012*i*i, h, i*.061, .123, .119, .13, c, brushed, -.23*i, .14*sin(i*4), .18)
    }
  } else {
    const sweep = style === 5 || style === 0 ? -1 : 1
    const lift=style===4?.023:style===0?.012:0
    k.add(sidePart(-sweep), .12, y+.129+lift, -.041*sweep, .136, .121, .266, c, brushed, .306*sweep, -.14*sweep)
    k.add(sidePart(sweep), .118, y+.124+lift*.52, .093*sweep, .114, .101, .152, c, brushed, -.442*sweep, .19*sweep)
    k.add(sidePart(-sweep), .093, y+.162, -.037*sweep, .134, .091, .229, c, brushed, .36*sweep, -.12*sweep)
    if (style === 5 && !inBed) {
      for (const h of [.062, .082]) k.add(dot, .104, y + h, .159, .064, .013, .016, accent, 0, .63, -.23)
    }
  }
}

export function head(k: Kit, p: Pick<Person, 'id' | 'age' | 'action' | 'farm' | 'visit'>, look: Look, y: number, time: number, night = asleep(p.visit), capped=false) {
  const { skin, hair, senior } = look
  const infant = p.age < 6, school = !infant && p.age < 12 && !p.visit
  // Field workers tuck up their hair under the wide straw hat.
  const field = p.age >= 18 && p.farm !== undefined && !p.visit
  const style = school ? 3 : infant ? 2 : field && look.style === 3 ? 0 : field && look.style === 4 ? 1 : look.style
  const resting = asleep(p.visit) && (p.visit?.motion?.lie ?? 1) > .8
  const glasses = !infant && look.glasses && !night
  k.add(face, .024, y, 0, .338, .362, .37, skin, finish.face)
  const tied = !p.visit && (p.age < 18 || look.bag === 0 || look.bag === 1)
  if(capped) k.add(scalp, -.007, y+.004, 0, .378, .373, .393, hair, [finish.hair,1])
  else haircut(k, y, style, look, school ? 0xffcd4d : look.accent, night, tied)

  // Tiny shifts of gaze follow the activity. The blink closes over the eye
  // highlight and holds shut while asleep, independent of the clock speed.
  const phase = (time + p.id * .421) % (3.4 + (p.id % 6) * .34)
  const open = resting ? 0 : smooth((Math.abs(phase - .094) - .03) / .064)
  const reading = /阅读|读绘本|写作业|读书/.test(p.action)
  const waiting = /等候过街|候车|等待车辆/.test(p.action)
  const happy = /小聚|茶聚|演奏|野餐|用餐|故事|布偶/.test(p.action)
  const gaze = (waiting ? .009 : .003) * sin(1.87 * time + p.id)
  const smile = resting || reading ? 0 : (happy ? 1 : .5) * (.7 + .3 * cos(2.1 * time + p.id))
  const brow = (waiting ? .006 : 0) + .003 * smile
  for (const s of [-1, 1]) {
    const z = .069 * s
    k.add(dot, .012, y - .023, s * .181, .061, .077, .048, skin, 12)
    k.add(dot, .022, y - .022, s * .198, .03, .043, .014, 0xd5846a, 12)
    k.add(tail, .051, y + .056, s * .171, .119, style === 5 ? .216 : .125, .059, hair, finish.hair, 0, 0, -.19)
    if (style === 5)
      k.add(tail, -.073, y - .05, s * .146, .213, .241, .112, hair, finish.hair, 0, .067 * s)
    if (senior)
      k.add(dot, .073, y + .037, s * .184, .042, .08, .025, 0xc2b4a2, 0, 0, 0, .33)

    const h = y - .008 - (reading ? .006 : 0)
    const height = (infant ? .055 : senior ? .039 : .047) - smile * .005
    const x = .179 - gaze * s * .34
    if (open > .07) {
      k.add(iris, x, h, z + gaze, .022, open * height, infant ? .034 : .03, pupil, finish.eye, -.33 * s)
      if (open > .48)
        k.add(dot, x + .01, h + .009 * open, z + gaze - .004, .008, .012 * open, .01, cream, 11)
    } else {
      k.add(eyelid, .181, h-.004, z, .0064, .0062, .038, pupil, 0, -.371*s)
    }
    k.add(browLine, glasses ? .172 : .179, y + (glasses ? .056 : .037) + brow, z, .0082, senior ? .011 : .008, .047, hair, 0, -.4 * s, -.088 * s)
    if (glasses) {
      k.add(rims, .197, y - .008, z, .111, .104, .108, coffee, finish.rim, pi / 2)
      k.rod(.197, y - .007, s * .123, .021, y - .002, s * .19, .0072, coffee, finish.rim, 'pole')
      k.add(dot, .197, y - .007, s * .123, .013, .013, .013, 0xc89964, finish.rim)
      k.add(dot, .192, y-.024, s*.019, .013, .02, .008, 0xbe885d, finish.rim, -.24*s)
    }
  }
  k.add(smileLine, .182, y-.066, 0, .0073, .005 + smile * .007, .041 + smile * .016, 0x913e3c)
  if (glasses) k.rod(.197, y - .007, -.017, .197, y - .007, .017, .0078, coffee, finish.rim, 'pole')
  k.add(nose, .19, y - .036, 0, .021, .022, .026, skin, 12)
}

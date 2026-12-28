import { wear } from './woven.ts'
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { cream, custom, gold, ink, type Kit } from './kit.ts'
import { pi, sin, cos, smooth } from './math.ts'
import type { Visit } from './venues.ts'
import { dwelling, unit } from './units.ts'

export const padded = custom(new RoundedBoxGeometry(1, 1, 1, 2, .32))
const brass = 0xf3b85f, strap = 0x754734
const sets = [0x548f91, 0x797eae, 0xcf776b, 0x6890ae, 0x849355]

// Change at the bedroom threshold. Keep the same set on the way back to
// the aisle, even if the home routine was interrupted by a departure.
export function inPajamas(v?: Visit) {
  if (!v || !dwelling(v.l)) return false
  if (v.phase === '就寝休息' && (v.still || v.floor)) return true
  if (v.phase !== '就寝休息' && v.phase !== '准备出门') return false
  return !!v.floor || v.z < unit(v.l, v.unit).front - 3.49
}

export const pajamaColor = (id: number) => sets[id % sets.length]
export function pajamas(k: Kit, bob: number, c: number, young: boolean) {
  const trim = young ? 0xffcf66 : cream
  // Rolled cotton collar, piping and a little crescent on the breast pocket.
  k.add('pole', 0, .668 + bob, 0, .179, .036, .219, trim)
  for (const s of [-1, 1])
    k.rod(.082, .668 + bob, .076 * s, .123, .569 + bob, 0, .019, trim, 0, 'pole')
  k.rod(.122, .57 + bob, 0, .119, .381 + bob, 0, .009, trim)
  for (let i = 0; i < 3; i++) k.add('soft', .123, .423 + bob + i * .058, -.012, .013, .016, .016, trim)
  k.add(padded, .105, .524 + bob, .077, .014, .062, .062, c, 0, -.42)
  k.add('soft', .115, .523 + bob, .078, .011, .037, .036, 0xffd972, 0, -.42)
  k.add('soft', .118, .528 + bob, .084, .011, .031, .031, c, 0, -.42)
  k.add('pole', 0, .37 + bob, 0, .24, .031, .316, c)
  k.add('pole', 0, .358 + bob, 0, .241, .009, .317, trim)
}

// Shoulder straps are a continuous strip with a rounded edge. Sweep a
// flattened section from inside the bag, over the shoulder and down to
// the stitched anchor on the jacket. The narrow part never faces the neck.
function webbing(side:number) {
  const path = new CatmullRomCurve3([
    [-.15,.074,.09],[-.111,.122,.099],[-.049,.16,.104],[.012,.173,.103],
    [.075,.141,.1],[.096,.087,.099],[.092,.009,.107],
    [.091,-.045,.121],[.053,-.075,.147],[-.024,-.081,.157],
    [-.093,-.082,.128],[-.145,-.087,.103],
  ].map(([x,y,z])=>new Vector3(x,y,side*z)))
  const g=new BufferGeometry(), pos=[], uv=[], index=[]
  const N=56,around=16
  const out=new Vector3(), across=new Vector3(), point=new Vector3()
  const rounded=(n:number)=>Math.sign(n)*Math.pow(Math.abs(n),.52)
  for(let i=0;i<=N;i++){
    const t=i/N, center=path.getPointAt(t), tangent=path.getTangentAt(t)
    out.set(-tangent.y,tangent.x,0).normalize()
    across.crossVectors(tangent,out).normalize()
    for(let j=0;j<around;j++){
      const a=2*pi*j/around, width=rounded(sin(a))
      point.copy(center).addScaledVector(out,.0089*rounded(cos(a))).addScaledVector(across,(.0176-.0098*smooth((t-.52)/.18))*width)
      pos.push(point.x,point.y,point.z)
      uv.push(.5+.5*width,t)
      if(i){
        const k=i*around+j, next=i*around+(j+1)%around
        index.push(k-around,next-around,k,next-around,next,k)
      }
    }
  }
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return custom(g)
}
const rightBand=webbing(1), leftBand=webbing(-1)

export function pack(k: Kit, bag: number, accent: number, bob: number, swing: number) {
  const y = .509 + bob, z = .008 * swing
  const travel = bag === 0
  const h = travel ? .26 : .243, w = travel ? .246 : .263
  const flap = travel ? 0x46596c : strap, tab = travel ? accent : 0xb67a48
  k.add(padded, -.157, y, z, .139, h, w, accent, wear.jacket)
  k.add(padded, -.223, y - .052, z, .043, .113, w * .86, accent, wear.jacket)
  k.add(padded, -.208, y + .052, z, .059, h * .48, w * .938, flap, wear.strap)
  for (const s of [-1, 1]) {
    const u = z + .064 * s
    k.add(padded, -.246, y - .008, u, .013, .097, .026, tab, wear.strap)
    k.add(padded, -.254, y - .015, u, .008, .023, .033, brass)
    k.box(-.259, y - .013, u, .003, .009, .021, strap)
    k.add(s>0?rightBand:leftBand,0,y,0,1,1,1,flap,wear.webbing)
    k.add(padded,.102,y-.021,.116*s,.023,.021,.043,brass,0,-.27*s,0,-.31)
    k.add(padded,.113,y-.021,.12*s,.006,.008,.032,flap,wear.strap,-.27*s,0,-.31)
  }
  if (travel) {
    k.add('pole', -.163, y + .012, z + .134, .063, .141, .063, 0x629996)
    k.add('pole', -.163, y + .089, z + .134, .048, .02, .048, cream)
    k.add(padded, -.174, y - .036, z + .128, .091, .105, .082, flap, wear.strap)
  }
}

export function wristCheck(time: number, id: number) {
  const beat = (time + id * .49) % 5.7
  return smooth(beat / .51) * (1 - smooth((beat - 1.33) / .5))
}

export function handShape(k: Kit, x: number, y: number, z: number, side: number, skin: number,
  grasp: boolean, reach: number) {
  const bend = reach * pi / 2
  const finger = .027 * sin(bend), drop = .027 * cos(bend)
  k.add('orb', x, y, z, .083, .09, .078, skin, 12, 0, 0, bend)
  // Thumb opposes the curled fingertips on an umbrella or a book.
  k.add('soft', x + (grasp ? .026 : .031), y + (grasp ? .013 : .007), z - side * .021,
    .039, .055, .038, skin, 12, 0, 0, grasp ? -.87 : -.47)
  for (let i = -1; i <= 1; i++)
    k.add('soft', x + finger + i * .02 * cos(bend), y - drop + i * .02 * sin(bend),
      z - side * (grasp ? .016 : .004), .037, .048, .055, skin, 12, 0, 0, bend)
}

const arm = new Vector3(), across = new Vector3(), normal = new Vector3()
const body = new Matrix4(), local = new Matrix4()

// Fit the band to the actual forearm, including its sideways turn while
// reading the dial. Rotate the dial inwards and up towards the eyes.
export function wristwatch(k: Kit, x: number, y: number, z: number,
  ex: number, ey: number, ez: number, check: number) {
  arm.set(ex - x, ey - y, ez - z)
  const length = arm.length()
  arm.normalize()
  normal.set(-check, check, check - 1)
  across.crossVectors(arm, normal).normalize()
  normal.crossVectors(across, arm)
  body.copy(k.base)
  const d = length * .425
  local.makeBasis(across, arm, normal).setPosition(x + d * arm.x, y + d * arm.y, z + d * arm.z)
  k.base.multiply(local)
  k.add('pole', 0, 0, 0, .101, .021, .101, strap)
  k.add('pole', 0, 0, .05, .044, .009, .044, gold, 0, 0, pi / 2)
  k.add('pole', 0, 0, .055, .035, .004, .035, ink, 0, 0, pi / 2)
  k.box(0, .004, .058, .003, .013, .003, cream)
  k.box(.004, 0, .058, .01, .003, .003, cream)
  k.base.copy(body)
}

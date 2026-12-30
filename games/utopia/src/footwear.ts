import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { wear } from './woven.ts'
import { type Kit, custom, cream, shapes } from './kit.ts'
import { cos, pi, sin } from './math.ts'

// Sections measured up from the ground, with the origin at the ankle.
// Narrow the heel, roll up the toe and taper the instep back to the cuff.
type Section = [height: number, heel: number, toe: number, radius: number, rocker?: number]
function last(rows: Section[]) {
  const positions: number[] = [], indices: number[] = [], n = 36
  for (const [j, [y, heel, toe, radius, rocker = 0]] of rows.entries()) {
    for (let i = 0; i < n; i++) {
      const angle = i * 2 * pi / n, c = cos(angle)
      positions.push(
        (toe + heel + (toe - heel) * c) / 2,
        y - 0.078 + rocker * Math.max(0, c) ** 3,
        radius * sin(angle) * (1 + 0.09 * c),
      )
      const a = j * n + i, next = j * n + (i + 1) % n
      if (j) indices.push(a - n, a, next - n, a, next, next - n)
    }
  }
  for (const j of [0, rows.length - 1]) {
    const [y, heel, toe] = rows[j], center = positions.length / 3
    positions.push((heel + toe) / 2, y - 0.078, 0)
    for (let i = 0; i < n; i++) {
      const a = j * n + i, next = j * n + (i + 1) % n
      if (j) indices.push(center, next, a)
      else indices.push(center, a, next)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return custom(g)
}

export const outsole = last([
  [0, -0.044, 0.108, 0.043],
  [.0016, -.051, .115, .051, .006],
  [0.004, -0.056, 0.119, 0.054, 0.009],
  [.008, -.0578, .121, .056, .0105],
  [0.013, -0.058, 0.122, 0.056, 0.012],
  [.017, -.0577, .1214, .056, .0128],
  [0.019, -0.056, 0.12, 0.055, 0.013],
])
// Use exactly the rendered outsole, including the rolled toe and the
// projecting welt. The ankle rotates before the two soles are seated.
export function uphillSole(deck:(x:number,z:number)=>number|undefined,x:number,z:number,a:number,
  base:number,foot:number,lateral:number,scale:number,pitch:number) {
  const c=cos(a)*scale,s=sin(a)*scale
  x+=foot*c+lateral*s
  z+=lateral*c-foot*s
  const tap=(u:number,v:number)=>deck(x+u*c+v*s,z+v*c-u*s)??base-.036
  pitch+=Math.atan2(tap(.108,0)-tap(-.044,0),.152*scale)
  const cp=cos(pitch),sp=sin(pitch)
  const p=shapes[outsole].attributes.position
  let level=-Infinity
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),h=p.getY(i)
    const floor=tap(cp*u-sp*h,p.getZ(i))
    level=Math.max(level,(floor-base+.00115)/scale-sp*u-cp*h)
  }
  return {level,pitch}
}
const leather:Section[]=[
  [.013, -.053, .116, .053, .012],
  [.022, -.056, .119, .055, .01],
  [.031, -.056, .119, .056, .006],
  [.041, -.056, .116, .056, .002],
  [.047, -.055, .112, .0555],
  [.051, -.055, .106, .055],
  [.055, -.055, .098, .0548],
  [.059, -.0545, .088, .0543],
  [.065, -.054, .078, .054],
  [.074, -.054, .066, .053],
  [.084, -.054, .055, .053],
  [.089, -.053, .051, .052],
  [.092, -.05, .048, .048],
]
export const upper=last(leather)

// Follow the upper's curved cross sections. All parts share the original
// ankle origin, including under a raised toe and through the shoe change.
function vamp(row: number, z: number, lift: number) {
  const lo=Math.floor(row), a=leather[lo], b=leather[lo+1]
  const [y,heel,toe,r]=a.map((v,i)=>v!+(b[i]!-v!)*(row-lo))
  let c=1
  for(let i=0;i<4;i++)c=Math.sqrt(1-(z/(r*(1+.09*c)))**2)
  const x=(toe+heel+(toe-heel)*c)*.5
  return new T.Vector3(x+.54*lift,y-.078+.84*lift,z)
}

function lacing() {
  const bundles:T.BufferGeometry[]=[], edges:T.BufferGeometry[]=[]
  for(const side of [-1,1]) {
    for(let j=0;j<3;j++){
      const row=6.42+j*1.12
      const pts=[]
      for(let n=0;n<=12;n++){
        const t=n/12, arch=Math.sin(Math.PI*t)
        const lift=-.001+.005*arch**.3+(side===1?.00486*arch**4:0)
        pts.push(vamp(row+t*1.12,(t-.5)*.055*side,lift))
      }
      bundles.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.0022,7,false))
    }
    // Narrow bound edges on each side of the tongue.
    const pts=[5.98,6.65,7.4,8.18,9.25,10.15,10.72].map((row,i)=>vamp(row,.03*side,i===0||i===6?-.0017:.0009))
    edges.push(new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.0013,6,false))
  }
  bundles.push(...edges)
  const merged=mergeGeometries(bundles)
  for(const part of bundles)part.dispose()
  return custom(merged)
}
export const laces=lacing()
export const wool = 0xfff1db
export const sock = last([
  [0, -0.036, 0.1, 0.034],
  [0.009, -0.049, 0.111, 0.045, 0.003],
  [0.027, -0.051, 0.115, 0.047],
  [0.045, -0.05, 0.104, 0.047],
  [0.062, -0.049, 0.064, 0.048],
  [0.082, -0.05, 0.051, 0.051],
  [0.103, -0.052, 0.052, 0.052],
])

export function drawFoot(k: Kit, x: number, y: number, z: number, angle: number,
  shod: boolean, shoes: number, near: boolean) {
  if (!shod) {
    k.add(sock, x, y, z, 1, 1, 1, wool, wear.sock, 0, 0, angle)
    return
  }
  k.add(outsole, x, y, z, 1, 1, 1, cream, wear.sole, 0, 0, angle)
  k.add(upper, x, y, z, 1, 1, 1, shoes, wear.upper, 0, 0, angle)
  if (!near) return
  k.add(laces, x, y, z, 1, 1, 1, cream, wear.cotton, 0, 0, angle)
  const c = cos(angle), s = sin(angle)
  // The heel tab follows the back of the last even as the toe comes up.
  k.add('soft', x - .054 * c + .017 * s, y - .054 * s - .017 * c, z, .013, .047, .044, cream, 0, 0, 0, angle)
  k.add('soft', x - .061 * c + .016 * s, y - .061 * s - .016 * c, z, .004, .008, .023, shoes, 0, 0, 0, angle)
}

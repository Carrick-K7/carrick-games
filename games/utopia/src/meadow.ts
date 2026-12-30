import { BufferGeometry, Float32BufferAttribute } from 'three'
import { herb, varieties, type MeadowSite } from './wildflowers.ts'
import type { Ground } from './landform.ts'
import { custom, groundCover, fineFoliage, distantCanopies, shapes, type Kit } from './kit.ts'
import { cos, rand, sin, TAU } from './math.ts'

// One shared mesh per planting style. UV.x grades a leaf from base to
// tip or a petal from the pollen outwards. UV.y selects blade, corolla or pollen.
function patch(flowers: boolean, ring = false, kind=0) {
  const site:MeadowSite={leaves:[],buds:[]}
  const p: number[] = [], n: number[] = [], uv: number[] = [], indices: number[] = []
  function point(x: number, y: number, z: number, nx: number, ny: number, nz: number, light: number, tone = 0) {
    p.push(x, y, z)
    n.push(nx, ny, nz)
    uv.push(light, tone)
    return p.length / 3 - 1
  }
  // Both sides share the same soft normal, even when backlit.
  const tri = (a: number, b: number, c: number) => indices.push(a, b, c, a, c, b)
  const r = rand(6714)
  for (let i = 0; i < (flowers ? 16 : 23); i++) {
    const a = i * 2.399 + .4 * r(), radius = ring ? .328 + .054 * r() : .05 + .232 * r()
    const angle = a + (r() - .5) * 1.8, dx = cos(angle), dz = sin(angle)
    const x = radius * cos(a), z = radius * sin(a)
    const reach = ring ? .015 + .063 * r() : .132 + .286 * r() - .84 * radius
    const h = (.64 + .438 * r()) * (1 - radius)
    const width = .023 + .019 * r()
    site.leaves.push({x,z,dx,dz,reach,h,width})
    const edge = (t: number, side: number) => {
      const bend = reach * t * t, w = side * width * (1 - .42 * t)
      return point(x + dx * bend - dz * w, h * t - .052 * (1 - t), z + dz * bend + dx * w,
        dx - dz * side * .52, .32 + .54 * t, dz + dx * side * .52, t)
    }
    const l = edge(0, -1), b = edge(0, 1), u = edge(.59, -1), v = edge(.59, 1)
    tri(l, b, u)
    tri(u, b, v)
    tri(u, v, edge(1, 0))
  }

  // Stems and cups have coincident centres so the wind moves them together.
  function bloom(x: number, h: number, z: number, size: number, tone: number) {
    const cx = x * (ring ? 1.093 : 1.3), cz = z * (ring ? 1.093 : 1.3)
    tone=varieties[kind].palette[tone-1]
    site.buds.push({x,z,cx,cz,h,size,tone})
    for (const axis of [0, TAU / 4]) {
      const dx = cos(axis), dz = sin(axis)
      const stem = (t: number, w: number) =>
        point((t ? cx : x) + dx * w, t ? h : -.052, (t ? cz : z) + dz * w, -dz, .61, dx, t)
      const l = stem(0, -.009), b = stem(0, .009), u = stem(1, -.006), v = stem(1, .006)
      tri(l, b, u)
      tri(u, b, v)
    }
    const center = point(cx, h, cz, -x, 1, -z, 0, tone)
    for (let j = 0; j < 5; j++) {
      function petal(shift: number, extent: number) {
        const a = j * TAU / 5 + tone + shift
        const u = cos(a) * extent, v = sin(a) * extent
        const y = .37 * extent + (u * x + v * z) * 3.2
        return point(cx + size * u, h + size * y, cz + size * v,
          -.33 * u - x, 1, -.33 * v - z, extent, tone)
      }
      const tip = petal(0, 1)
      tri(center, petal(-.56, .738), tip)
      tri(center, tip, petal(.56, .738))
    }
  }
  if (ring) {
    bloom(.306, .932, -.149, .064, 1)
    bloom(-.289, .821, .184, .06, 2)
  } else if (flowers) {
    bloom(.213, .976, -.085, .079, 1)
    bloom(-.197, .855, .126, .071, 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(p, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(n, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  const close=herb(site,kind),far=custom(geometry)
  groundCover.add(close)
  fineFoliage.add(close)
  fineFoliage.add(far)
  distantCanopies.set(close,far)
  return close
}

// Give the widest roadside trunk and its roots their own empty centre.
const border = patch(true, true)
export function treeBed(k: Kit, z: number, angle: number) {
  const near = k.near
  k.near = true
  k.add(border, 0, .372, z, .86, .28, .86, 0x77964c, [4, 1, 0, 2], angle)
  k.near = near
}

const plain = patch(false), wind = [4, 1, 0, 1]
export const flowering=varieties.map((_,i)=>patch(true,false,i))
// Stable across seasons, plot rebuilds and order of creation. A planted
// clump keeps its own colours when the camera approaches or recedes.
export function variety(k:Kit,x:number,z:number){
  const m=k.base.elements
  const X=Math.round(17*(m[12]+m[0]*x+m[8]*z)),Z=Math.round(17*(m[14]+m[2]*x+m[10]*z))
  return pattern(X,Z)
}
function pattern(X:number,Z:number){
  const h=Math.imul(X,73856093)^Math.imul(Z,19349663)
  const bits=Math.imul(h^(h>>>16),0x27d4eb2d)
  return ((bits^(bits>>>15))>>>0)%varieties.length
}
export function meadow(
  k: Kit,
  x: number,
  y: number,
  z: number,
  d: number,
  h: number,
  a: number,
  c = 0x708f46,
  flowers: boolean | 'planter' = false,
  setback = 0,
) {
  const near = k.near
  k.near = true
  // A shrub and the flower bed beneath it are a single planting unit.
  // Preserve their pairing even when the entire local assembly rotates.
  const id=flowers==='planter' ? flowering[pattern(Math.round(17*x),Math.round(17*z))] :
    flowers ? flowering[variety(k,x,z)] : plain
  // Growing crops keep their existing single draw on dynamic kits.
  // Choose the species at the original site before moving the flower strip.
  k.add(k.dynamic ? distantCanopies.get(id)! : id, x+setback*sin(a), y, z+setback*cos(a), d, h, d, c, wind, a)
  k.near = near
}

const feet=new Map<string,number[][]>()
function footprint(kind:string) {
  let markers=feet.get(kind)
  if(markers)return markers
  markers=[]
  for(const id of [kind,distantCanopies.get(kind)!]){
    const p=shapes[id].attributes.position
    for(let i=0;i<p.count;i++)if(p.getY(i)<0)markers.push([p.getX(i),p.getZ(i)])
  }
  feet.set(kind,markers)
  return markers
}

// Called only in the world's unrotated planting frame. Match the local
// tangent with a shear so stems remain upright. At the crest of a sharp
// fold, bring the plants closer together until both sets of roots fit.
export function bankGrass(k:Kit,land:Ground,x:number,z:number,d:number,h:number,
  a:number,c=0x708f46,flowers=false) {
  const id=flowers?flowering[variety(k,x,z)]:plain
  const roots=footprint(id)
  const cs=cos(a),sn=sin(a)
  let gx=0,gz=0,base=0
  for(let iteration=0;iteration<=6;iteration++){
    const r=.227*d
    gx=(land(x+r,z)-land(x-r,z))/(2*r)
    gz=(land(x,z+r)-land(x,z-r))/(2*r)
    base=Infinity
    let high=-Infinity
    for(const [u,v] of roots){
      const dx=(cs*u+sn*v)*d,dz=(-sn*u+cs*v)*d
      const y=land(x+dx,z+dz)-gx*dx-gz*dz
      base=Math.min(base,y)
      high=Math.max(high,y)
    }
    if(high-base<h*.195||iteration===6)break
    d*=.728
  }
  const near=k.near
  k.near=true
  const matrix=k.at(x,base-.003,z).base.elements
  matrix[1]=gx
  matrix[9]=gz
  k.add(id,0,0,0,d,h,d,c,wind,a)
  k.at()
  k.near=near
}

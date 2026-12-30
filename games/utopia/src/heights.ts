import { mountainPath, scenicPlatform } from './mountainPath.ts'
import { cableCars, drive, haul, saddles } from './ropeway.ts'
import { alpine } from './watershed.ts'
import { reliefGrid, type Ground } from './landform.ts'
import { scatter, shelter } from './litter.ts'
import { bankGrass } from './meadow.ts'
import { Kit, cream, ink, iron, gold } from './kit.ts'
import {
  cableLine,
  cableYaw,
  climbPitch,
  climbRange,
  trail,
  ridgeY,
  trailGround,
} from './places.ts'
import { cos, sin, rand, pi } from './math.ts'
import { tree } from './botany.ts'

const timber = 0xa7734a,
  steel = 0x485864
function platform(k: Kit, u: number) {
  const base = cableLine(u, 0),
    floor = base.y - 4.27
  k.at(base.x, floor, base.z, cableYaw + u * pi)
  k.box(0.74, 0, 0, 8.9, 0.4, 9.66, 0xb59878)
  // An open viewing gallery keeps the turning cabin visible from the outside.
  for (let j = -4; j <= 4; j++) k.cyl(5, 0.61, j, 0.084, 0.85, steel)
  k.box(5, 1.04, 0, 0.115, 0.087, 8.55, steel)
  k.box(5, 0.66, 0, 0.064, 0.058, 8.55, cream)
  k.add('round', 2.61, 5.22, 0, 5.78, 0.48, 9.91, cream)
  k.add('round', 2.61, 4.96, 0, 5.81, 0.18, 9.94, 0xc24125)
  k.cyl(0, 4.49, 0, 2.08, 0.23, steel)
  drive(k)
  k.cyl(0, 4.68, 0, 0.67, 0.58, ink)
  k.cyl(0, 2.25, 0, 0.47, 4.4, steel)
  for (const z of [-4.36, 4.36]) {
    k.box(0.78, 0.21, z * 0.77, 8.56, 0.025, 0.105, 0xffcf64)
    k.box(2.6, 4.82, z * 0.88, 4.92, 0.08, 0.085, gold, 3)
    for (const x of [-3.26, 0.28, 4.72]) {
      const a = cableYaw + u * pi
      const len =
        floor -
        Math.max(-2, ridgeY(base.x + x * cos(a) + z * sin(a), base.z + z * cos(a) - x * sin(a))) +
        1.21
      if (x > 0) k.cyl(x, 2.5, z, 0.2, 5, steel)
      k.cyl(x, -len / 2, z, 0.5, len, iron)
    }
  }
}
function tramway(k: Kit) {
  k.at()
  for (let i = 0; i <= 4; i++) {
    const p = cableLine(i / 4, 0),
      y = ridgeY(p.x, p.z)
    if (i > 0 && i < 4) {
      k.at(p.x, p.y, p.z, cableYaw)
      const h = p.y - y
      k.cyl(0, -h * 0.5, 0, 0.58, h + 1.12, steel)
      k.cyl(0, -h, 0, 1.75, 1.82, iron)
      k.box(0, 0.57, 0, 0.38, 0.27, 5.42, steel)
      for (const s of [-1, 1]) {
        k.rod(0, -2, 0, 0, 0.51, s * 1.07, 0.22, steel)
        saddles(k, i/4, s)
        k.box(0, 0.77, s * 2.51, 0.28, 0.18, 0.32, gold, 9)
      }
    } else platform(k, i / 4)
  }
  haul(k)
  // Quayside walkway and switchback steps to the lower station.
  k.box(-142, -0.64, -84, 13, 1.41, 16, 0xc6bca5)
  for (let i = 0; i < 20; i++) k.box(-136 - i * 0.39, 0.1 + i * 0.1, -80, 0.415, 0.2 + i * 0.2, 3.4, timber)
  k.rod(-136, 1, -78.42, -143.5, 4.92, -78.42, 0.109, cream)
  // A raised viewing deck links the last trail bend to the uphill cabin.
  scenicPlatform(k,ridgeY)

}
// Keep trees along the walk. Only replant a tree if its mature crown can
// intersect the view from the trail. The route and weather seed stay fixed.
const views=trail.map(p=>{
  const a=Math.atan2(p.x+192,p.z+118)
  return {p,x:sin(a),z:cos(a),span:climbRange(p.d)*cos(climbPitch)}
})
function standClear(x:number,y:number,z:number,size:number){
  const reach=.497*size+.412
  for(const v of views){
    const dx=x-v.p.x,dz=z-v.p.z
    if(Math.abs(dx)>11||Math.abs(dz)>11)continue
    const t=Math.max(0,Math.min(v.span,dx*v.x+dz*v.z))
    if((dx-t*v.x)**2+(dz-t*v.z)**2>reach*reach)continue
    const line=v.p.y+.66+t*Math.tan(climbPitch)
    if(line>y-.7 && line<y+size*1.17+.23)return false
  }
  return true
}
type Trunk={x:number;z:number;size:number}
function shoulder(x:number,z:number,size:number,ground:Ground,grove:Trunk[]){
  const y=ground(x,z)
  const spaced=(u:number,v:number)=>grove.every(p=>(u-p.x)**2+(v-p.z)**2>(.046*(size+p.size)+.125)**2)
  if(!spaced(x,z)||!standClear(x,y,z,size)){
    // Search a spiral around the same patch on the same slope. Do not
    // transfer the tree to the other cliff or into the lift clearance.
    for(let i=1;i<=288;i++){
      const a=i*2.399963+x*.431+z*.689,r=.546*Math.sqrt(i)
      const u=x+r*cos(a),v=z+r*sin(a)
      if(u< -275||u> -111||v< -193||v> -43)continue
      if(u>=-204&&Math.abs(v+80-(u+147)*34/49)<8.2)continue
      const h=ground(u,v)
      if(h<.12||h>=34||Math.abs(h-y)>5.4||trailGround({x:u,z:v})>0)continue
      if(spaced(u,v)&&standClear(u,h,v,size))return {x:u,y:h,z:v}
    }
  }
  return {x,y,z}
}
export function highlands(k: Kit) {
  alpine(k)
  const r = rand(421),grove:Trunk[]=[]
  const slope=reliefGrid(-192,-118,168,156,213,197,ridgeY)
  k.at().add(slope.id, -192, 0, -118, 1, 1, 1, 0x8ca458, slope.rock)
  for (let i = 0; i < 1690; i++) {
    const x = -275 + r() * 164,
      z = -193 + r() * 150,
      y = ridgeY(x, z)
    if (
      y < 0 ||
      y > 38 ||
      trailGround({ x, z }) > 0 ||
      (Math.abs(z + 80 - ((x + 147) * 34) / 49) < 8.2 && x >= -204)
    )
      continue
    const m = sin(x * 0.37) + cos(z * 0.43) + sin(x * 0.18 + z * 0.11)
    if (m > -0.65 && r() < 0.65 && y < 34) {
      const c=shelter(x,z,y,-m*.382)*Math.min(1,(37-y)/9)
      scatter(k,slope.ground,x,z,c,(u,w)=>trailGround({x:u,z:w})<=0)
      const size=(2.66+r()*4.32)*(.783+.363*c)
      const p=shoulder(x,z,size,slope.ground,grove)
      grove.push({x:p.x,z:p.z,size})
      tree(k,p.x,p.z,size,r,p.y-.315)
    } else if (m < -0.65)
      k.add('boulder', x, y - 0.31, z, 1.9 + r(), 1 + r() * 1.5, 1.5 + r() * 2, 0x9c9786, 60, r() * pi, 0.2, 0.26)
    else bankGrass(k,slope.ground,x,z,1.74,.87,pi*r())
  }
  mountainPath(k,slope.ground)
  tramway(k)
}
export const cabins = cableCars

import * as T from 'three'
import type { Lot } from './city.ts'
import { lotAngle } from './curves.ts'
import { type Kit, custom, cream, ink } from './kit.ts'
import { zinc } from './porchSurface.ts'

// A rolled return from the stone collar to just below the water line.
// Keep the foot and the horizontal tread inside the pool's outline.
const rail = custom(new T.TubeGeometry(new T.CatmullRomCurve3([
  [0,0], [0,.226], [-.022,.286], [-.079,.316], [-.14,.313], [-.194,.278],
  [-.208,.227], [-.208,-.036],
].map(([x,y])=>new T.Vector3(x,y,0))),48,.014,12,false))

export function plunge(k: Kit, l: Lot) {
  const previous=k.near
  const x=1.35,z=3.05
  k.box(x,.24,z,3.74,.16,1.75,0xc2bcad)
  // The top face of the water is recessed 0.029 units below the coping.
  const yaw=lotAngle(l)
  k.box(x,.333,z,3.432,.038,1.532,0x4daeb4,[94,Math.cos(yaw),Math.sin(yaw)])
  for(const s of [-1,1]){
    k.box(x,.341,z+s*.82,3.74,.062,.11,0xcac4b5)
    k.box(x+s*1.7925,.341,z,.155,.062,1.53,0xcac4b5)
  }
  k.near=true
  for(const s of [-1,1]){
    for(let i=-5;i<=5;i++)
      k.add('round',x+.34*i,.36,z+s*.821,.336,.042,.13,cream,[95,0])
    for(let i=-2;i<=2;i++)
      k.add('round',x+1.795*s,.36,z+.302*i,.177,.042,.298,cream,[95,0])
    k.box(x,.28,z+s*.876,3.73,.027,.009,0x62a3a7)
    k.box(x+s*1.871,.28,z,.009,.027,1.75,0x62a3a7)
    const v=z+s*.193
    k.cyl(x+1.796,.384,v,.079,.012,ink,zinc)
    k.cyl(x+1.796,.393,v,.057,.016,0xabc4c9,zinc)
    k.add(rail,x+1.796,.393,v,1,1,1,0xb3c9ce,zinc)
  }
  k.add('round',x+1.588,.376,z,.081,.028,.379,0x9fbaba,zinc)
  for(const i of [-1,0,1]) k.box(x+1.588+i*.02,.391,z,.007,.003,.33,ink)
  k.near=previous
}

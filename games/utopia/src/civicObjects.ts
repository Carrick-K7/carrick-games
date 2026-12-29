import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { closeCastings, custom, distantCanopies } from './kit.ts'
import { lathe } from './pottery.ts'

// Preserve the centre, footprint and top of each object on both sides of
// the transition. These meshes use Kit's casting range, not a room switch.
export const civicParts=new Set<string>()
export function civicPair(high:string,low:string){
  civicParts.add(high)
  closeCastings.add(high)
  distantCanopies.set(high,low)
  return high
}
export function turned(points:number[][], n=44){
  return civicPair(lathe(points,n),lathe(points,12))
}
export const shell=civicPair(custom(new RoundedBoxGeometry(1,1,1,2,.106)),
  custom(new RoundedBoxGeometry(1,1,1,1,.106)))
export const thin=civicPair(custom(new RoundedBoxGeometry(1,1,1,1,.072)),'b')
export const stem=civicPair(custom(new T.CylinderGeometry(.5,.5,1,24)),'c')
export const bulb=civicPair(custom(new T.SphereGeometry(.5,40,24)),'orb')
export const ring=civicPair(custom(new T.TorusGeometry(.46,.04,10,68)),custom(new T.TorusGeometry(.46,.04,5,18)))
export function arc(points:number[][],radius:number){
  const c=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)))
  const shape=(a:number,b:number)=>custom(new T.TubeGeometry(c,a,radius,b))
  return civicPair(shape(42,12),shape(14,6))
}

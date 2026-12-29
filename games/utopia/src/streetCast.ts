import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { custom, streetGroups } from './kit.ts'
import { civicPair, arc as bend, turned as spin } from './civicObjects.ts'

// A bench in the eastern suburbs must not pull every bench in the harbour
// into its close view. Keep the same shapes at short range, with a separate
// spatial index from the untiled small objects in a single room.
function street(key:string) {
  streetGroups.add(key)
  return key
}
export function pair(near:string,far:string) { return street(civicPair(near,far)) }
export function cord(points:number[][],r:number) { return street(bend(points,r)) }
export function turned(points:number[][],count:number){ return street(spin(points,count)) }
export const rounded=pair(custom(new RoundedBoxGeometry(1,1,1,2,.106)),'b')

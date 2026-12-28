import * as T from 'three'
import { custom } from './kit.ts'

// Turn a profile without zero-area faces at the axis. Keep split UV seams
// but normalize all normals after the turn. The working lip is at y=.136.
export function lathe(points:number[][],segments=36) {
  const g = new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),segments)
  const ids=g.index!.array, cleaned:number[]=[]
  for(let i=0;i<ids.length;i+=3) {
    const a=ids[i], b=ids[i+1], c=ids[i+2]
    const axial=(j:number)=>points[j%points.length][0]===0?1:0
    if(axial(a)+axial(b)+axial(c)<2) cleaned.push(a,b,c)
  }
  g.setIndex(cleaned)
  g.normalizeNormals()
  return custom(g)
}
export const cup = lathe([
  [0,.004],[.041,.004],[.045,.003],[.046,.001],[.048,0],[.054,0],[.056,.001],[.058,.003],
  [.059,.006],[.058,.014],[.061,.018],[.068,.023],[.077,.031],[.085,.042],[.091,.056],
  [.096,.074],[.099,.092],[.101,.107],[.104,.126],[.103,.133],[.101,.1355],[.098,.136],
  [.095,.135],[.094,.132],[.09,.11],[.086,.077],[.08,.057],[.07,.041],[.056,.03],[.041,.024],[0,.022],
],64)
export const saucer = lathe([[0,.03],[.21,.03],[.22,0],[.264,0],[.275,.07],[.295,.13],[.36,.19],
  [.465,.578],[.487,.78],[.5,.95],[.493,1],[.471,1],[.455,.935],[.392,.669],[.35,.528],[.272,.476],[0,.466]],56)
// The upright cup has both ends of its handle seated in the fired wall.
// Flatten the attachment tangents so the top joint stays outside the drink.
export const upright = custom(new T.TubeGeometry(new T.CatmullRomCurve3([
  [.0974,.109],[.119,.109],[.143,.098],[.148,.077],[.139,.055],[.113,.0415],[.078,.0415],
].map(([x,y])=>new T.Vector3(x,y,0))),48,.0097,16))

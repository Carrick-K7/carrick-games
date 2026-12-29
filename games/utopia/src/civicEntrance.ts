import * as T from 'three'
import type { CivicKind } from './city.ts'
import { type Kit, cream, custom, gold, labels, paper, sign } from './kit.ts'
import { bulb, civicPair, ring, shell, stem, thin } from './civicObjects.ts'
import { elevation as e } from './facadeSurface.ts'

const plaque={hospital:'综合医院',school:'社区学校',fire:'消防救援站',police:'街区警局'}
function relief(points:number[][]){
  const s=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
  const face=(bevelSegments:number)=>custom(new T.ExtrudeGeometry(s,
    {depth:.059,bevelThickness:.012,bevelSize:.012,bevelSegments}))
  return civicPair(face(4),face(1))
}
const shield=relief([[0,-.705],[-.379,-.449],[-.566,-.111],[-.59,.412],[-.291,.487],[0,.63],
  [.291,.487],[.59,.412],[.566,-.111],[.379,-.449]])
const flame=relief([[.013,-.507],[-.24,-.448],[-.371,-.294],[-.399,-.096],
 [-.347,.099],[-.219,.209],[-.216,.071],[-.139,.008],[-.092,.168],[-.145,.419],
 [-.086,.591],[.034,.447],[.196,.315],[.273,.141],[.281,.017],[.371,.157],
 [.414,-.023],[.39,-.236],[.272,-.417]])
const compass=relief(Array.from({length:16},(_,i)=>{
  const r=i%2?.127:i%4?.261:.398
  return [Math.sin(i*Math.PI/8)*r,Math.cos(i*Math.PI/8)*r]
}))

export function publicEntrance(k:Kit,kind:CivicKind,color:number){
  const prev=k.near
  k.near=true
  k.add(shell,0,2.45,3.835,2.281,.43,.093,color,e.steel)
  const index=labels.indexOf(plaque[kind])
  if(index<0)throw Error('Civic title '+kind)
  sign(k,0,2.45,3.884,1.666,.359,0x183947,index)
  for(const a of [-1,1]){
    k.add(thin,0,2.45+a*.191,3.881,2.136,.013,.014,0xf5d3a0,e.bronze)
    for(const b of [-1,1])k.rod(a*1.003,2.45+b*.132,3.874,a*1.003,2.45+b*.132,3.897,.047,gold,e.bronze,stem)
  }
  if(kind==='police'){
    k.add(shield,0,4.179,2.794,1.21,1.21,1,0xe8a741,e.bronze)
    k.add(shield,0,4.179,2.877,1.055,1.055,.73,0x154a83,e.steel)
    k.add(compass,0,4.152,2.941,1,1,1,0xffdf82,e.bronze)
    k.add(ring,0,4.152,2.944,.925,.925,.67,cream,e.steel)
    k.add(bulb,0,4.152,3.015,.16,.16,.067,gold,e.bronze)
  }
  if(kind==='fire'){
    k.add(ring,0,4.19,2.957,1.397,1.397,.74,0xe2a457,e.bronze)
    k.add(flame,0,4.166,2.969,1,1,1,color,e.steel)
    k.add(flame,0,4.029,3.049,.498,.598,.49,0xfccd64,e.bronze)
  }
  if(kind==='fire')for(const a of [-1,1]){
    const x=a*2.52
    for(const b of [-1,1]){
      k.add(thin,x+1.122*b,1.344,2.611,.065,2.259,.064,0x788b98,e.steel)
      for(let i=0;i<7;i++) k.add(thin,x+1.193*b,.42+i*.317,2.534,.061,.157,.027,gold,e.bronze,0,0,b*.36)
      k.add(thin,x+.673*b,.783,2.619,.22,.044,.031,0x305170,e.steel)
    }
    k.add(thin,x,.247,2.591,2.222,.058,.065,0x354159,e.dark)
    k.add(thin,x,2.647,2.593,1.868,.047,.084,paper,16)
    k.add(thin,x,1.575,2.607,2.151,.205,.042,0x426784,e.balustrade(2.15,.205))
    for(let i=-1;i<=1;i++) k.add(thin,x+.545*i,1.575,2.631,.04,.203,.039,cream,e.steel)
    k.add(bulb,x,2.922,2.525,.183,.214,.185,0xffb349,16)
  }
  k.near=prev
}

import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { type Kit, custom, cream, gold, iron, ink } from './kit.ts'
import { pair, rounded, cord } from './streetCast.ts'
import { elevation as m } from './facadeSurface.ts'
import { pi, TAU } from './math.ts'

const base=.189, radius=.346, axle=base+radius, front=.61, rear=-.45
const navy=0x213846, teal=0x0f7070, rubber=0x24303b

// The local X axis is the axle. Quarter-turn sampling fixes the tyre patch
// to the same paving height in both profiles. The mudguard leaves 0.013
// city units of clearance and the rim has its own rolled bead.
function hoop(r:number,tube:number,arc=TAU){
  function torus(n:number,m:number) {
    return custom(new T.TorusGeometry(r,tube,m,n,arc).rotateZ((pi-arc)/2).rotateY(pi/2))
  }
  return pair(torus(80,12),torus(32,6))
}
export const tyre=hoop(.321,.025), rim=hoop(.291,.012)
const guard=hoop(.373,.014,2.48)

// Lace alternate spokes onto opposite hub flanges. This whole assembly
// shares one geometry and disappears with the other close fittings.
function lace(){
  const up=new T.Vector3(0,1,0)
  const pieces=Array.from({length:24},(_,i)=>{
    const s=i%2?1:-1, a=i*TAU/24, b=a+(i%4>=2?1:-1)*.742
    const start=new T.Vector3(s*.033,.032*Math.sin(b),.032*Math.cos(b))
    const tip=new T.Vector3(0,.287*Math.sin(a),.287*Math.cos(a))
    const axis=tip.clone().sub(start), p=tip.clone().lerp(start,.5)
    return new T.CylinderGeometry(.0031,.0031,axis.length(),5,1,true)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()))
      .translate(p.x,p.y,p.z)
  })
  return custom(mergeGeometries(pieces))
}
export const spokes=lace()
const stem=cord([[-.276,1.294,.461],[-.162,1.294,.485],[-.106,1.239,.553],
                 [0,1.232,.574],[.106,1.239,.553],[.162,1.294,.485],[.276,1.294,.461]],.017)
const rack=cord([[0,0,-.251],[0,.45,-.251],[0,.606,-.23],[0,.638,-.137],
                 [0,.638,.138],[0,.606,.23],[0,.45,.251],[0,0,.251]],.023)
const saddle=(()=>{
  // A broad padded rear curves into a narrower nose above the clamp.
  const path=new T.Shape()
  path.moveTo(0,-.145)
  path.bezierCurveTo(.154,-.145,.154,-.049,.082,.026)
  path.bezierCurveTo(.022,.102,.063,.167,0,.167)
  path.bezierCurveTo(-.063,.167,-.022,.102,-.082,.026)
  path.bezierCurveTo(-.154,-.049,-.154,-.145,0,-.145)
  function pad(n:number) {
    return custom(new T.ExtrudeGeometry(path,{depth:.038, bevelSegments:n,bevelSize:.012,
      bevelThickness:.013,curveSegments:n*3}).translate(0,0,-.019).rotateX(pi/2))
  }
  return pair(pad(4),pad(1))
})()

export function bicycle(k:Kit,x:number,i:number) {
  const color=[teal,0xb95532,0xd29634,teal,0x33628a][i]
  const near=k.near
  for(const z of [rear,front]){
    k.add(tyre,x,axle,z,1,1,1,rubber)
    k.add(rim,x,axle,z,1,1,1,0xb4c6c8,m.steel)
    k.add(guard,x,axle,z,2.78,1,1,color,m.steel)
    k.rod(x-.082,axle,z,x+.082,axle,z,.055,iron,m.steel,'pole')
    k.near=true
    k.add(spokes,x,axle,z,1,1,1,0xbcc9cb,m.steel)
    for(const s of [-1,1]){
      k.rod(x+s*.028,axle,z,x+s*.038,axle,z,.078,ink,m.dark,'pole')
      k.rod(x+s*.066,axle,z,x+s*.066,axle+.157,z-.332,.014,iron,m.steel,'pole')
    }
    k.near=near
  }
  const cy=.498, cz=.022
  for(const s of [-1,1]){
    const u=x+s*.065
    k.rod(u,axle,rear,u,cy,cz,.034,color,m.steel,'pole')
    k.rod(u,axle,rear,u,.875,-.171,.031,color,m.steel,'pole')
    k.rod(u,.875,-.171,x+s*.016,.938,-.113,.031,color,m.steel,'pole')
    k.rod(u,axle,front,u,.947,.496,.041,color,m.steel,'pole')
  }
  k.rod(x-.077,.948,.494,x+.077,.948,.494,.057,color,m.steel,'pole')
  k.rod(x,cy,cz,x,.971,-.118,.058,color,m.steel,'pole')
  k.rod(x,cy,cz,x,.968,.492,.065,color,m.steel,'pole')
  k.rod(x,.875,-.089,x,.993,.478,.043,color,m.steel,'pole')
  k.rod(x,.93,.493,x,1.126,.438,.068,color,m.steel,'pole')
  k.rod(x,1.111,.441,x,1.226,.419,.034,iron,m.steel,'pole')
  k.rod(x,1.194,.419,x,1.233,.579,.04,ink,m.dark,'pole')
  k.add(stem,x,0,0,1,1,1,iron,m.steel)
  for(const s of [-1,1])
    k.rod(x+s*.17,1.294,.482,x+s*.311,1.294,.454,.051,rubber,0,'pole')
  k.rod(x,.951,-.11,x,1.091,-.153,.037,iron,m.steel,'pole')
  k.add(saddle,x,1.113,-.155,1,1,1,navy)

  // Positive Z is the nose. The crank and the two strands sit on the
  // right, outboard of the stays, leaving the wheel and pedals free.
  k.rod(x-.128,cy,cz,x+.128,cy,cz,.069,ink,m.dark,'pole')
  for(const [y,z,r] of [[cy,cz,.105],[axle,rear,.052]]){
    k.rod(x+.084,y,z,x+.098,y,z,2*r,iron,m.steel,'pole')
    k.rod(x+.098,y,z,x+.104,y,z,r*.97,ink,m.dark,'pole')
  }
  for(const s of [-1,1]){
    k.rod(x+.09,cy+s*.104,cz,x+.09,axle+s*.051,rear,.015,navy,m.dark,'pole')
    const u=x+s*.124, y=cy+s*.121,z=cz+s*.103
    k.rod(u,cy,cz,u,y,z,.027,cream,m.steel,'pole')
    k.add(rounded,x+s*.177,y,z,.142,.039,.105,ink,m.dark)
    k.near=true
    k.box(x+s*.177,y,z+.052,.113,.014,.011,gold,3)
    k.near=near
  }
  k.add(rounded,x,.971,.553,.111,.092,.099,ink,m.dark)
  k.add(rounded,x,.971,.603,.092,.071,.017,0xffe2aa,3)
  k.add(rounded,x,.773,-.781,.092,.065,.048,0xde4931,3)
  k.rod(x,.767,-.76,x,.722,-.746,.019,ink,m.dark,'pole')

  // A real floor-mounted loop takes a D lock through the front triangle.
  k.add(rack,x-.272,base,.208,1,1,1,0x425c69,m.steel)
  for(const s of [-1,1]){
    k.cyl(x-.272,base+.014,.208+s*.251,.136,.029,iron,m.steel)
    k.near=true
    k.rod(x-.272,.831,.27+s*.09,x+.055,.808,.27+s*.09,.022,ink,m.dark,'pole')
    k.near=near
  }
  k.rod(x+.055,.808,.164,x+.055,.808,.379,.031,gold,m.bronze,'pole')
}

export function cycleShelter(k:Kit) {
  for(const s of [-1,1]){
    k.rod(s*2.26,1.946,-1.871,s*2.26,2.77,.618,.098,ink,m.steel,'b')
    k.cyl(s*2.26,.235,-1.92,.363,.094,iron,m.steel)
    k.box(0,2.959,s*1.708-.54,5.319,.157,.117,teal,m.steel)
    k.box(s*2.566,2.933,-.54,.115,.213,3.37,teal,m.steel)
    k.box(s*1.392,2.704,-.463,1.444,.048,.099,0xffe6b5,9)
  }
  for(let i=-4;i<=4;i++){
    k.box(i*.513,3.025,-.54,.046,.036,3.332,0x93b9b2,m.steel)
    k.box(i*.513,1.439,-1.908,.039,2.479,.066,iron,m.steel)
  }
  for(let i=0;i<5;i++)bicycle(k,(i-2)*.94,i)
}

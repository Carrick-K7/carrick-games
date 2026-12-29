import { pillow, seam } from './bedroom.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { custom, shapes, type Kit, cream, ink, gold, iron, paper } from './kit.ts'
import { lathe } from './pottery.ts'
import { elevation as e } from './facadeSurface.ts'
import { furnishing as material } from './houseSurface.ts'

const sides=[-1,1], silver=0x91a3a7
const soft=custom(new RoundedBoxGeometry(1,1,1,1,.119))
const cover=custom(new RoundedBoxGeometry(1,1,1,2,.158))
const wheel=custom(new T.CylinderGeometry(.5,.5,1,14))
const bell=lathe([[0,0],[.105,0],[.111,.006],[.111,.017],[.106,.022],
  [.094,.025],[.094,.042],[.089,.057],[.074,.076],[.048,.091],[.023,.094],[0,.094]],32)
const cup=lathe([[0,0],[.053,0],[.058,.009],[.061,.147],[.06,.154],[.055,.154],
  [.054,.144],[.05,.025],[0,.025]],22)
const handle=custom(new T.TorusGeometry(.036,.007,6,18))
const shade=lathe([[.134,0],[.182,0],[.184,.005],[.136,.22],[.127,.22],[.174,.008],[.134,0]],38)

function shell(){
  const g=new RoundedBoxGeometry(1,1,1,2,.189)
  const p=g.attributes.position, normal=g.attributes.normal
  // Concave across the shoulders, light lumbar support at the lower edge.
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    p.setZ(i,p.getZ(i)-1.48*x*x+.62*y*y+.59*y)
    const nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i)
    const u=nx+2.96*x*nz,v=ny-(1.24*y+.59)*nz
    const l=Math.hypot(u,v,nz)
    normal.setXYZ(i,u/l,v/l,nz/l)
  }
  return custom(g)
}
export const shaped=shell()

export function taskChair(k:Kit,x:number,z:number,dir:number,c:number){
  const yaw=dir>0?0:Math.PI
  // Five casters, each tangent to the .218 section floor.
  k.cyl(x,.364,z,.077,.177,iron,e.dark)
  k.cyl(x,.411,z,.053,.068,silver,e.steel)
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.4+Math.PI*.1
    const dx=Math.cos(a),dz=Math.sin(a),u=x+.212*dx,v=z+.212*dz
    k.rod(x,.344,z,u,.292,v,.039,iron,e.steel,'post')
    k.rod(u,.253,v,u,.299,v,.031,silver,e.steel,'post')
    k.add(wheel,u,.248,v,.06,.036,.06,ink,e.dark,-a,Math.PI/2)
  }
  k.add(soft,x,.452,z,.456,.045,.419,ink,e.dark)
  k.add(soft,x,.495,z,.482,.085,.426,c,material.seat(.482,.426))
  k.add(shaped,x,.773,z+dir*.192,.472,.49,.077,c,material.side(.472,.49),yaw)
  k.add(soft,x,.62,z+dir*.225,.075,.307,.036,ink,e.dark)
  k.box(x,.472,z+dir*.198,.064,.038,.084,ink,e.dark)
  for(const s of sides){
    k.rod(x+s*.186,.448,z,x+s*.253,.507,z,.039,silver,e.steel,'post')
    k.rod(x+s*.253,.507,z,x+s*.253,.639,z,.039,silver,e.steel,'post')
    k.add(soft,x+s*.253,.65,z,.075,.037,.247,ink,e.dark)
  }
}

export function monitor(k:Kit,x:number,z:number,dir:number){
  const yaw=dir>0?0:Math.PI
  k.add('round',x,.815,z,.286,.03,.164,iron,e.steel)
  k.add(soft,x,.963,z,.083,.295,.054,silver,e.steel)
  k.add(soft,x,1.144,z+dir*.041,.679,.387,.079,ink,e.dark)
  k.box(x,1.144,z+dir*.081,.63,.335,.012,0x326572,[38,1],yaw)
  k.box(x+.24*dir,.966,z+dir*.081,.021,.006,.008,0x68eca9,3)
  k.add(soft,x,.814,z+dir*.367,.448,.028,.153,iron,e.steel)
  k.box(x,.832,z+dir*.367,.425,.009,.132,ink,[38,0],yaw)
  k.ball(x+.312*dir,.824,z+dir*.359,.087,.048,.124,silver,e.steel)
  k.box(x+.312*dir,.849,z+dir*.339,.011,.007,.024,ink)
}

export function sampleCup(k:Kit,x:number,y:number,z:number) {
  k.add(cup,x,y,z,1,1,1,cream,[99,6])
  k.add(handle,x+.068,y+.083,z,1,1,1,cream,[99,6])
  k.cyl(x,y+.131,z,.108,.003,0x6d402c)
}

export function serviceBell(k:Kit,x:number,y:number,z:number){
  k.cyl(x,y+.011,z,.238,.022,0x44312b,material.oak)
  k.add(bell,x,y+.022,z,1,1,1,0xc08c3d,e.bronze)
  k.cyl(x,y+.128,z,.024,.037,silver,e.steel)
  k.cyl(x,y+.149,z,.055,.014,gold,e.bronze)
}

export function suiteLamp(k:Kit,y:number,z:number){
  k.cyl(0,y+.018,z,.278,.036,0xb17d44,e.bronze)
  k.cyl(0,y+.18,z,.039,.312,silver,e.steel)
  k.add(shade,0,y+.29,z,1,1,1,0xffcc8f,material.shade)
  k.ball(0,y+.389,z,.136,.15,.136,0xffdfb2,10)
  k.cyl(0,y+.513,z,.057,.039,gold,e.bronze)
}

// Sweep the runner over the two sides of a mattress. Its two gold bands
// use the same bends, a hair outboard of the fabric on the drop.
function drape(trim:boolean){
  const surface=(a:number,r:number)=>[.987+Math.sin(a)*r,.892+Math.cos(a)*r]
  const half=(r:number)=>{
    const path=[surface(0,r)]
    for(let i=1;i<=12;i++)path.push(surface(i*Math.PI/24,r))
    return [...path,[.987+r,.674]]
  }
  const curve=(r:number)=>{
    const right=half(r)
    return [...right.map(([x,y])=>[-x,y]).reverse(),...right]
  }
  const path=[...curve(trim?.096:.092),...curve(trim?.09:.0595).reverse()]
  const depth=trim?.014:.381
  const g=new T.ExtrudeGeometry(new T.Shape(path.map(([x,y])=>new T.Vector2(x,y))),
    {depth,bevelEnabled:false}).translate(0,0,-depth*.5)
  return custom(g)
}
const runner=drape(false), stripe=drape(true)
const inclination=Math.PI/2-.218
function restHeight(){
  const p=shapes[pillow].getAttribute('position')
  let y=0
  for(let j=0;j<p.count;j++)
    y=Math.min(y,.207*p.getY(j)*Math.cos(inclination)-.389*p.getZ(j)*Math.sin(inclination))
  return .8155-y
}
const height=restHeight()

export function guestBeds(k:Kit,d:number){
  const colour=[0x247679,0x356580,0xae5434][d]
  for(const s of sides){
    const x=s*1.379
    k.add('round',x,.292,-1.438,1.92,.148,2.843,0x6a4537,material.oak)
    k.add('round',x,.46,-1.438,2.078,.19,2.94,0xa66c45,material.oak)
    k.add(cover,x,.684,-1.421,2.036,.263,2.881,paper,material.seat(2.036,2.881))
    k.add(cover,x,.882,-.843,2.088,.139,1.896,cream,material.seat(2.088,1.896))
    k.add(runner,x,0,-.344,1,1,1,colour,material.seat(2.098,.381))
    k.add(cover,x,.956,-1.645,2.069,.05,.259,0xe4dcc2,material.seat(2.069,.259))
    for(const j of sides){
      k.add(pillow,x+j*.497,.9205,-2.425,.926,.21,.647,paper,material.seat(.926,.647),-.027*j)
      k.add(seam,x+j*.497,.9205,-2.425,.926,.21,.647,0xd4c5a5,material.edge,-.027*j)
      k.add(pillow,x+j*.493,height,-2.016,.709,.207,.389,colour,material.side(.709,.389),0,inclination)
      k.add(seam,x+j*.493,height,-2.016,.709,.207,.389,0xc5ac69,material.edge,0,inclination)
      k.add(stripe,x,0,-.344+.156*j,1,1,1,gold,material.edge)
    }
    k.add(soft,x,.838,-2.989,2.152,1.165,.17,colour,material.side(2.152,1.165))
    for(let i=-2;i<=2;i++)k.add(soft,x+.399*i,1.06,-2.889,.384,.606,.098,colour,material.side(.384,.606))
    k.box(x,1.441,-2.998,2.186,.049,.23,0xb3804d,material.oak)
  }
}

// Rest the binding and the textile against both planes after all three
// rotations. The corners of a tilted cushion sit lower than its centreline.
function restThrow(sign:number){
  const yaw=sign*.086,pitch=Math.PI/2-.225,roll=-sign*.163
  const mat=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'))
    .scale(new T.Vector3(.46,.16,.42))
  const point=new T.Vector3(),low=new T.Vector3(Infinity,Infinity,Infinity)
  for(const shape of [seam,pillow]){
    const p=shapes[shape].getAttribute('position')
    for(let j=0;j<p.count;j++)low.min(point.fromBufferAttribute(p,j).applyMatrix4(mat))
  }
  return {yaw,pitch,roll,y:-low.y,z:-low.z}
}
const throws=sides.map(restThrow)
const timber=0x855138

export function waitingSofa(k:Kit,x:number,z:number,w:number,c=0x276b68,floor=.218){
  // Recess the plinth and leave a shadow line under the two piped seat pads.
  k.add(soft,x,floor+.067,z,w-.193,.134,.773,timber,material.oak)
  k.add(soft,x,floor+.193,z,w-.016,.135,.907,c,material.side(w,.135))
  k.add(cover,x,floor+.55,z-.362,w,.77,.262,c,material.side(w,.77))
  const width=w*.5-.214, top=floor+.4725
  for(const [i,s] of sides.entries()){
    const dx=x+s*(w*.5-.098)
    k.add(cover,dx,floor+.421,z+.041,.196,.454,.828,c,material.back(.828,.454))
    k.add(cover,x+s*(width+.009)*.5,top-.106,z+.108,width,.212,.674,c,material.seat(width,.674))
    const trim=s>0?0xffbb63:cream,p=throws[i]
    const tx=x+s*(w*.5-.481),ty=top+p.y,tz=z-.231+p.z
    k.add(pillow,tx,ty,tz,.46,.16,.42,trim,material.side(.46,.42),p.yaw,p.pitch,p.roll)
    k.add(seam,tx,ty,tz,.46,.16,.42,s>0?0xb46632:0xc8ab85,material.edge,p.yaw,p.pitch,p.roll)
  }
}

export function visitorChair(k:Kit,x:number,z:number,dir:number,c=0x276b68,floor=.218){
  k.add(cover,x,floor+.254,z,.482,.149,.446,c,material.seat(.482,.446))
  k.add(shaped,x,floor+.515,z+dir*.203,.49,.476,.078,c,material.side(.49,.476),dir>0?0:Math.PI)
  for(const i of sides)for(const j of sides){
    const u=x+.175*i,v=z+.14*j
    k.cyl(u,floor+.105,v,.041,.164,timber,material.oak)
    k.cyl(u,floor+.014,v,.044,.028,gold,e.steel)
  }
}

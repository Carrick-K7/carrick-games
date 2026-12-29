import * as T from 'three'
import { type Kit, cream, ink, iron, gold, custom } from './kit.ts'
import { pair, turned, rounded, cord } from './streetCast.ts'
import { rosette, daisy } from './civicBeds.ts'
import { elevation as m } from './facadeSurface.ts'
import { finish } from './finishes.ts'
import { sin, cos, TAU } from './math.ts'

// A slatted bench in the parent lot's local frame. Keep the back and two
// cast end supports in their original street footprints.
export function gardenSeat(k:Kit,x:number,z:number,a:number){
  const c=cos(a),s=sin(a),near=k.near
  const part=(type:string,u:number,y:number,v:number,w:number,h:number,d:number,color:number,fx:number|number[])=>{
    k.add(type,x+c*u+s*v,y,z+c*v-s*u,w,h,d,color,fx,a)
  }
  part('b',0,.59,-.21,1.42,.34,.09,0x775136,finish.rail)
  for(const t of [-1,1]){
    part('b',t*.51,.2,0,.115,.4,.44,ink,m.dark)
    part(rounded,t*.51,.347,0,.129,.055,.477,iron,m.steel)
    part(rounded,t*.51,.565,-.274,.071,.375,.06,iron,m.steel)
    part(rounded,t*.51,.196,0,.157,.067,.479,iron,m.steel)
    part(rounded,t*.51,.513,.119,.061,.256,.057,ink,m.dark)
    part(rounded,t*.51,.637,-.022,.066,.053,.365,iron,m.steel)
    part(rounded,t*.51,.665,-.022,.081,.031,.37,0xb87b4b,finish.top)
  }
  for(let j=0;j<4;j++)
    part(rounded,0,.399,-.135+j*.103,1.444,.055,.093,j%2?0xc88756:0xb17850,finish.rail)
  for(let j=0;j<3;j++){
    const y=.49+j*.107
    part(rounded,0,y,-.146,1.444,.098,.046,j===1?0xc98952:0xd2935d,finish.rail)
    k.near=true
    for(const d of [-1,1])part('orb',d*.51,y,-.119,.026,.026,.012,ink,m.steel)
    k.near=near
  }
}

const coping=turned([[.411,-.054],[.481,-.054],[.497,-.039],[.501,.022],[.498,.042],[.487,.056],
  [.437,.056],[.418,.036],[.411,.012],[.411,-.054]],88)
const stem=turned([[0,.391],[.283,.391],[.293,.431],[.292,.483],[.252,.505],[.241,.549],
  [.188,.561],[.135,.719],[.17,.892],[.245,.951],[.24,.993],[0,.993]],56)
const bowl=turned([[0,.942],[.239,.942],[.358,1.029],[.609,1.089],[.636,1.117],[.636,1.167],
  [.623,1.19],[.596,1.194],[.572,1.183],[.571,1.159],[.461,1.133],[0,1.097]],72)
const flow=cord(Array.from({length:12},(_,i)=>{
  const t=i/11
  return [.532+.511*t,1.21+.239*t-1.028*t*t,0]
}),.017)
// The 68 mm stream clears the lip at the crown of the parabola.
const spout=turned([[0,-.5],[.359,-.5],[.39,-.434],[.39,.204],[.485,.268],
  [.5,.432],[.46,.5],[.289,.5],[.273,.408],[.273,-.278],[0,-.278]],36)
const splash=pair(custom(new T.SphereGeometry(.5,18,10)),custom(new T.SphereGeometry(.5,7,4)))
const brass=0xcea360, mist=0xb9ede2
export function cascade(k:Kit,x:number,z:number,size:number){
  const diameter=size*.36,near=k.near
  const axes=k.base.elements
  const surface=(d:number)=>[94,axes[0],-axes[2],d]
  k.cyl(x,.28,z,diameter,.25,cream,42)
  k.cyl(x,.415,z,size*.31,.046,0x42c1c5,surface(size*.31))
  k.add(coping,x,.438,z,diameter,1,diameter,0xedd8b7,42)
  k.add(stem,x,0,z,1,1,1,0xe9e1c9,42)
  for(const h of [.537,.926])k.cyl(x,h,z,.504,.025,brass,m.bronze)
  k.add(bowl,x,0,z,1,1,1,cream,42)
  k.cyl(x,1.144,z,1.168,.061,0x349fab,surface(1.168))
  k.cyl(x,1.197,z,.113,.078,brass,m.bronze)
  k.add(splash,x,1.248,z,.113,.156,.113,mist,[3,8,0])
  for(let i=0;i<9;i++){
    const a=i*TAU/9,c=cos(a),s=sin(a)
    k.add(flow,x,0,z,1,1,1,mist,[3,7,a*3.1],-a)
    k.add(splash,x+c*1.037,.443,z+s*1.037,.077,.064,.068,0x87dbce,[3,8,a*3.1])
    k.near=true
    k.cyl(x+c*.545,1.186,z+s*.545,.059,.078,brass,m.bronze)
    k.rod(x+c*.513,1.215,z+s*.513,x+c*.632,1.217,z+s*.632,.084,brass,m.bronze,spout)
    k.near=near
  }
}

// Three rolled fins on the rotary. Keep every section closed and weld the
// end plates to the same contour. The taper and twist are continuous through
// both profile levels. The radial footprint stays within the stone basin.
function foil(levels:number,sides:number) {
  const points:number[]=[],uv:number[]=[],tri:number[]=[]
  for(let j=0;j<=levels;j++){
    const t=j/levels,twist=.14+t*1.186, a=.29+.436*sin(t*3.392)+.242*t
    const width=.276+.127*sin(t*3.37)-.194*t
    for(let i=0;i<sides;i++){
      const b=TAU*i/sides, v=width*cos(b),u=(.104-.055*t)*sin(b)
      points.push(a+u*cos(twist)+v*sin(twist),t*2.598,
        u*-sin(twist)+v*cos(twist)+.431*t*t)
      uv.push(i/sides,t)
      if(!j)continue
      const n=(j-1)*sides+i,next=(j-1)*sides+(i+1)%sides
      tri.push(n,next,n+sides,next,next+sides,n+sides)
    }
  }
  const offset=levels*sides
  for(let j=1;j<sides-1;j++)tri.push(0,j+1,j,offset,offset+j,offset+j+1)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(tri)
  geometry.computeVertexNormals()
  return custom(geometry)
}
export const current=pair(foil(36,20),foil(12,8))

export function currentGarden(k:Kit){
  const near=k.near
  k.add(coping,0,.809,0,3.39,1,3.39,cream,42)
  k.cyl(0,.831,0,1.47,.212,0xe4d5bf,42)
  k.cyl(0,.958,0,1.38,.06,ink,m.dark)
  for(let i=0;i<3;i++){
    k.add(current,0,.981,0,1,1-i*.133,1,i===1?0xeab357:0x258994,i===1?m.bronze:m.steel,i*TAU/3)
    const a=(i+.5)*TAU/3,u=cos(a)*1.137,v=sin(a)*1.137
    k.cyl(u,.858,v,.217,.116,ink,m.steel)
    k.cyl(u,.926,v,.158,.035,0xffddb1,9)
  }
  k.near=true
  for(let i=0;i<24;i++){
    const a=TAU*(i+.5)/24
    for(let j=0;j<3;j++){
      const t=a+(j-1)*.045, x=2.369*cos(t),z=2.369*sin(t)
      k.add(rosette,x,.409,z,.216,.203,.216,j===1?0x426829:0x7ba039,0,-t)
      k.add('pole',x,.487,z,.019,.16,.019,0x486e31)
      k.add(daisy,x,.557,z,.151,.132,.151,i%3?0xf2b949:cream,0,t,.16*Math.sin(3*t))
      k.add('orb',x,.572,z,.055,.054,.055,gold)
    }
  }
  k.near=near
}

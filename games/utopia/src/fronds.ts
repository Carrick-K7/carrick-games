import * as T from 'three'
import { sin, cos, pi, TAU, rand } from './math.ts'

// One frond has a tapered rachis. Each folded leaflet is rooted at a
// side seam of the rachis and twists downwards in its own plane.
export function feather(){
  const p:number[]=[],uv:number[]=[],index:number[]=[],n:number[]=[]
  const random=rand(769)
  const arc=(x:number)=>.95*x-1.07*x*x
  const tri=(a:number,b:number,c:number)=>index.push(a,b,c,a,c,b)
  const ring=8,sections=48
  const point=(x:number,y:number,z:number,u:number,v:number,normal:T.Vector3)=>{
    const id=p.length/3
    p.push(x,y,z)
    uv.push(u,v)
    normal.normalize().toArray(n,id*3)
    return id
  }
  for(let j=0;j<=sections;j++){
    const t=j/sections,r=.0169*(1-.854*t)
    for(let i=0;i<ring;i++){
      const y=cos(TAU*i/ring),z=sin(TAU*i/ring)
      const v=point(t,arc(t)+r*y,r*z,t,1,new T.Vector3((2.14*t-.95)*y,y,z))
      if(j){
        const w=j*ring+(i+1)%ring
        index.push(v-ring,w-ring,v,w-ring,w,v)
      }
    }
  }
  for(const end of [0,1]){
    const origin=point(end,arc(end),0,end,1,new T.Vector3(2*end-1,0,0))
    const offset=end*ring*sections
    for(let j=0;j<ring;j++){
      const a=offset+j,b=offset+(j+1)%ring
      if(end)index.push(origin,a,b)
      else index.push(origin,b,a)
    }
  }

  for(const sign of [-1,1])for(let j=2;j<=44;j+=2){
    const row=j+(sign>0?1:0),t=row/sections
    const h=(.319+.681*sin(t*pi)**.714)*(.902+.186*random())
    const drop=.133+.049*random(),fwd=.118+.061*random(),z=.148+.049*random()
    const roll=(.611+random()*.633)*sign
    const flank=sign<0?6:2
    let left=(row-1)*ring+flank,mid=row*ring+flank,right=(row+1)*ring+flank
    for(let i=1;i<=6;i++){
      const s=i/6
      const width=.017*(1-.82*s*s)*(.91+.09*sin(s*pi))
      const blade=(side:number)=>{
        const x=t+h*fwd*s+width*side
        const curl=-.008*Math.abs(side)*sin(pi*s)+.012*roll*side*s
        const y=arc(x)-drop*h*s*s+.026*h*sin(s*pi)+curl
        const normal=new T.Vector3(2.14*x-.95+side*.38-roll*s*.59,1,sign*(s*1.73-.39))
        return point(x,y,sign*(.0169*(1-.854*t)*(1-s)+z*h*s),s,side?.043:.759,normal)
      }
      if(i===6){
        const tip=blade(0)
        tri(left,mid,tip)
        tri(mid,right,tip)
      }else{
        const a=blade(-1),b=blade(0),c=blade(1)
        tri(left,mid,a)
        tri(a,mid,b)
        tri(mid,right,b)
        tri(b,right,c)
        left=a
        mid=b
        right=c
      }
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,values,width] of [['position',p,3],['normal',n,3],['uv',uv,2]] as const)
    g.setAttribute(name,new T.Float32BufferAttribute(values,width))
  g.setIndex(index)
  return g
}

import * as T from 'three'
import { custom, type Kit, cream, ink, gold } from './kit.ts'
import { cup, lathe, saucer, upright } from './pottery.ts'
import { cafeFinish as glaze } from './cafeSurface.ts'
import { furnishing as f } from './houseSurface.ts'

// The seat keeps the flat central support plane. The front of the back
// cushion dips into the two buttons on either side of its centre.
function stuffed(back:boolean) {
  // Keep samples on the *faces* as well as the edge arcs. A filleted
  // box with just two centre triangles cannot carry button indentations.
  const steps=back?48:32, radius=back?.202:.144
  const g=new T.BoxGeometry(1,1,1,steps,steps,steps)
  const p=g.attributes.position, normals=g.attributes.normal
  const q=new T.Vector3(), core=new T.Vector3(), n=new T.Vector3()
  for(let i=0;i<p.count;i++){
    q.fromBufferAttribute(p,i)
    core.copy(q).clampScalar(radius-.5,.5-radius)
    n.subVectors(q,core).normalize()
    q.copy(core).addScaledVector(n,radius)
    const {x,y,z}=q
    // Transport the normal with the inverse transpose of each local
    // deformation. Adjacent charts share the same analytic edge normal.
    if(back){
      const dy=y-.102, left=z+.2248, right=z-.2248
      const a=.236*Math.exp(-51*(dy*dy+left*left))
      const b=.236*Math.exp(-51*(dy*dy+right*right))
      const crown=.068*Math.exp(-4.6*(y*y+z*z))
      const f=.932+crown-a-b
      n.x/=f
      n.y-=x*n.x*(102*dy*(a+b)-9.2*y*crown)
      n.z-=x*n.x*(102*(left*a+right*b)-9.2*z*crown)
      q.x*=f
    }else{
      const dx=x-T.MathUtils.clamp(x,-.25,.25), dz=z-T.MathUtils.clamp(z,-.25,.25)
      const f=1-1.28*(dx*dx+dz*dz)
      n.y/=f
      n.x+=2.56*y*n.y*dx
      n.z+=2.56*y*n.y*dz
      q.y*=f
    }
    p.setXYZ(i,q.x,q.y,q.z)
    n.normalize()
    normals.setXYZ(i,n.x,n.y,n.z)
  }
  return custom(g)
}
export const seatPad=stuffed(false), cushion=stuffed(true)

function border(w:number,d:number,r:number){
  const path=new T.CurvePath<T.Vector3>()
  const ends:T.Vector3[]=[]
  for(let i=0;i<4;i++){
    const x=(w*.5-r)*(i===0||i===3?1:-1)
    const z=(d*.5-r)*(i<2?1:-1)
    for(let a=0;a<=12;a++){
      const t=(i+a/12)*Math.PI/2
      ends.push(new T.Vector3(x+r*Math.cos(t),0,z+r*Math.sin(t)))
    }
  }
  ends.forEach((p,i)=>path.add(new T.LineCurve3(p,ends[(i+1)%ends.length])))
  return custom(new T.TubeGeometry(path,152,.005,8,true))
}
export const seatWelt=border(.476,.441,.068), stoolWelt=border(.392,.378,.056)
export const plate=lathe([[0,0],[.078,0],[.081,.004],[.094,.006],[.114,.013],
  [.13,.019],[.134,.022],[.134,.024],[.131,.027],[.122,.026],[.107,.022],
  [.092,.016],[.081,.013],[.074,.012],[0,.012]],52)
const fruit=lathe([[0,.009],[.012,.003],[.018,0],[.028,.002],[.038,.013],[.046,.031],
  [.052,.049],[.053,.064],[.048,.081],[.038,.09],[.026,.094],[.017,.094],
  [.009,.088],[.004,.08],[0,.079]],38)
const orange=lathe([[0,.005],[.014,.001],[.02,0],[.027,.002],[.038,.008],[.047,.021],
  [.052,.031],[.053,.044],[.051,.058],[.046,.069],[.037,.08],[.028,.085],[.016,.087],
  [.01,.085],[.005,.081],[0,.08]],48)
const ring=custom(new T.TorusGeometry(.124,.0019,8,52).rotateX(Math.PI/2))
export function morningPlate(k:Kit,x:number,z:number,c:number,meal:boolean,count:number){
  k.add(plate,x,.6825,z,1,1,1,cream,glaze.porcelain)
  k.add(ring,x,.708,z,1,1,1,c,glaze.porcelain)
  k.add('lowring',x,.702,z,.203,.203,.107,c,glaze.porcelain,0,Math.PI/2)
  if(!meal){
    for(let i=0;i<count;i++){
      const u=x+Math.sin(2.094*i)*.063,v=z+Math.cos(2.094*i)*.063
      k.add(i?orange:fruit,u,.696,v,1,1,1,i===0?0xb94535:i===1?0xf3a238:0xec892c,[97,12,9.43])
      k.rod(u,.773,v,u+.011,.805,v-.005,.005,0x684231)
      k.add('orb',u+.022,.798,v,.042,.011,.024,0x5e874c,f.leaves,.21,0,.462)
      k.rod(u+.007,.792,v-.001,u+.041,.807,v-.003,.0019,0xacc775)
    }
    return
  }
  k.add('orb',x,.71,z+.025,.145,.026,.117,0xf8f7ec,glaze.porcelain)
  k.add('orb',x,.73,z+.025,.073,.034,.073,gold,f.fruit)
  for(let i=-1;i<=1;i++){
    const u=x+i*.055
    k.add('orb',u,.72,z-.055,.052,.047,.054,i?0xb84b31:0x7caa46,f.fruit)
    k.add('soft',u,.743,z-.055,.036,.007,.026,0x4f8043,f.leaves)
  }
  for(const s of [-1,1]){
    const u=x+.158+s*.012
    k.rod(u,.689,z-.101,u,.689,z+.118,.01,0x734435,glaze.crosspiece)
    k.rod(u,.689,z+.081,u,.689,z+.094,.011,gold,glaze.brass)
  }
}

// All three settings use the same fired profile at different scales.
// The foot sits on the actual plate surface, the liquid below its lip.
export function teacup(k:Kit,x:number,y:number,z:number,c:number,drink:number,
  size:number,mirror=1,coaster=false){
  const width=.313*size
  if(coaster)k.add('disc',x,y+.005,z,width,.01,width,0x754833,f.oak)
  else k.add(saucer,x,y,z,width,.014,width,cream,glaze.porcelain)
  const base=y+(coaster?.01:.00652)
  const yaw=mirror<0?Math.PI:0
  const h=size*1.26
  k.add(cup,x,base,z,size,h,size,c,glaze.cup,yaw)
  k.add(upright,x,base,z,size,h,size,c,glaze.porcelain,yaw)
  k.add('disc',x,base+.117*h,z,.186*size,.004*h,.186*size,drink,
    drink===gold?glaze.porcelain:glaze.coffee)
}
export function framed(k:Kit,x:number,y:number,z:number,w:number,h:number,s:number) {
  for(const a of [-1,1]){
    k.box(x-s*.031,y+a*(h/2-.009),z,.021,.018,w,0x9b643c,f.drawer)
    k.box(x-s*.031,y,z+a*(w/2-.009),.021,h-.036,.018,0x9b643c,f.upright)
    k.rod(x-s*.035,y+a*(h/2-.023),z-w/2+.02,x-s*.035,y+a*(h/2-.023),z+w/2-.02,.005,
      0xe5bd7e,glaze.brass)
    for(const b of [-1,1])
      k.rod(x-s*.04,y+a*(h/2-.009),z+b*(w/2-.009),
        x-s*.044,y+a*(h/2-.009),z+b*(w/2-.009),.006,ink,glaze.brushed)
  }
}

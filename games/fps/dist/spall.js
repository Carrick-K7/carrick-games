import * as T from './vendor/three.core.js'

// Profiles are broken corners of the apron, a folded painted flange and
// split pallet stock. Keep flat fracture facets and a bevel on the crust.
const outlines=[
 [[-.5,-.32],[-.24,-.5],[.31,-.47],[.5,-.28],[.34,.42],[.06,.5],[-.46,.19]],
 [[-.5,-.48],[-.21,-.5],[.37,-.41],[.5,-.07],[.41,.36],[-.35,.5],[-.49,.39]],
 [[-.5,-.42],[.13,-.5],[.37,-.33],[.5,-.29],[.21,.14],[.38,.42],[-.34,.5],[-.25,.19]]
]
const palette=[
 [0x89867d,0xb6b3a6,0x746f63,0x655e56,0x4a4235],
 [0x344848,0x929189,0x374246,0x6a4730,0x251b17],
 [0xb68a54,0xdbc092,0x95643a,0x71472a,0x503821]
]
export function chip(kind){
 const profile=outlines[kind],tints=palette[kind],n=profile.length
 const p=[],uv=[],color=[],idx=[],c=new T.Color(),lower=[],lip=[],top=[]
 function face(a,b,d,tint,j){
  const i=p.length/3
  c.setHex(tints[tint]).multiplyScalar(.92+.19*Math.cos(j*4.79))
  for(const pt of [a,b,d]){
   p.push(...pt);color.push(c.r,c.g,c.b)
   uv.push(pt[0]+.5,pt[2]+.5)
  }
  idx.push(i,i+1,i+2)
 }
 for(let j=0;j<n;j++){
  const [x,z]=profile[j]
  const y=kind===1?.08+.82*Math.max(0,x+.081):kind===2?.229+.11*Math.sin(j*4.15):.294+.139*Math.cos(j*2.16)
  lower.push([.91*x,kind===1?y-.28:-.31-.19*Math.sin(2*j)**2,.91*z])
  lip.push([x,y-.106,z])
  top.push([x*.94,y,z*.94])
 }
 const cx=[0,[.531,.09,.262][kind],0],base=[0,kind===1?-.2:-.47,0]
 for(let j=0;j<n;j++){
  const k=(j+1)%n
  face(top[k],top[j],cx,kind===2&&j%4===2?1:0,j)
  face(lower[j],lower[k],base,4,j)
  face(top[j],top[k],lip[k],1,j)
  face(top[j],lip[k],lip[j],1,j+3)
  face(lip[j],lip[k],lower[j],j%2?2:3,j+2)
  face(lip[k],lower[k],lower[j],2,j)
 }
 const g=new T.BufferGeometry()
 for(const [name,data,size] of [['position',p,3],['color',color,3],['uv',uv,2]])
  g.setAttribute(name,new T.Float32BufferAttribute(data,size))
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere()
 // Only these unique points participate in the moving support plane.
 g.userData.support=[...lower,...lip,...top,cx,base]
 return g
}

export function scatter(b){
 let seed=b.index*349+992
 const rand=(lo,hi)=>lo+(hi-lo)*(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
 const items=[]
 for(let i=0;i<27;i++){
  // Alternate edges so a shorter draw distance never removes one side.
  const sign=i%2===0?1:-1,side=i%4<2
  const kind=(i+(i>>2))%3
  const width=rand(.081,.36)*(kind===2?1.24:1),depth=width*rand(.32,.74)*(kind===2?.43:1)
  const h=kind===0?rand(.032,.085):kind===1?.029:rand(.018,.048)
  const radius=Math.hypot(width,depth,h)*.743
  // The short ends open into the fork gap between the two stacks.
  // Start beyond the sill by the bounding radius, including tumble.
  const x=b.x+(side?sign*(b.w*.5+radius):rand(-.14,.14)*b.w)
  const z=b.z+(side?rand(-.361,.361)*b.d:sign*(b.d*.5+radius))
  const y=rand(.06,.19),vy=rand(1.26,3.14)
  const life=(vy+Math.sqrt(vy*vy+25*y))/12.5
  const tangent=rand(-.47,.47),range=side?rand(.43,2.18):rand(.34,.86)
  const start=rand(.004,.054)
  items.push({kind,x,y,z,vy,width,depth,h,life,start,
   dx:side?sign*Math.max(range-radius*.82,.24):tangent*.16,
   dz:side?tangent:sign*Math.max(range-radius*.82,.24),
   rot:rand(-1.72,1.72),angle:rand(-3,3),spin:rand(-9,9)})
 }
 return items
}
const part=new T.Object3D()
export function flight(item,support,time){
 const t=time-item.start
 if(t<0)return null
 const dt=Math.min(t,item.life),u=Math.max(0,t-item.life)
 const trace=dt/item.life,along=.874*trace+.126*(1-(1-Math.min(u/.36,1))**2)
 const bounce=Math.sin(Math.min(1,u/.217)*Math.PI)*.092
 const height=dt<item.life?item.y+item.vy*dt-6.25*dt*dt:0
 const lift=height+bounce
 part.rotation.set((item.rot+item.spin*dt)*(1-trace)+2*bounce,item.angle+along*item.spin,lift*.86)
 part.scale.set(item.width,item.h,item.depth)
 part.position.set(item.x+item.dx*along,0,item.z+item.dz*along)
 part.updateMatrix()
 const m=part.matrix.elements
 let floor=Infinity
 for(const [x,y,z] of support)floor=Math.min(floor,m[1]*x+m[5]*y+m[9]*z)
 m[13]=lift-floor+.0006
 return {matrix:part.matrix,lift}
}

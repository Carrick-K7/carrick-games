import {TAU,cos,sin,sp,mix} from './mesh.mjs'

// Millimetres from the centre of the closure, measured along the actual
// faceted wrist. A smooth ellipse alone leaves a gap over the coarse LOD.
export function wristWrap(hi){
 // Retain both vertices next to the badge on the opening mesh. Take
 // alternate vertices beyond them and close at the back of the wrist.
 const facets=hi?24:13,center=hi?12:6,width=48.5,depth=43,power=.86
 const rim=[]
 for(let k=0;k<=facets;k++){
  const i=k-center
  const a=(hi?i:2*i-Math.sign(i))*TAU/24
  const x=sin(a),z=-cos(a)
  const u=width*sp(x,power),v=depth*sp(z,power)
  const dx=sp(x,2-power)/width,dz=sp(z,2-power)/depth
  const len=Math.hypot(dx,dz),last=rim[k-1]
  const arc=last?last.arc+Math.hypot(last.x-u,last.z-v):0
  rim.push({x:u,z:v,nx:dx/len,nz:dz/len,arc,a})
 }
 const mid=rim[center].arc
 for(const r of rim)r.arc-=mid
 const at=(distance,height,offset)=>{
  if(distance<rim[0].arc||distance>rim.at(-1).arc)throw Error('Point beyond wrist seam')
  const k=Math.max(1,rim.findIndex(r=>r.arc>=distance))
  const a=rim[k-1],b=rim[k]
  const t=(distance-a.arc)/(b.arc-a.arc)
  return [mix(a.x,b.x,t)+offset*mix(a.nx,b.nx,t),height,mix(a.z,b.z,t)+offset*mix(a.nz,b.nz,t)]
 }
 return {at,rim,facets,width,depth,power}
}

export function wristBand(g,hi,solid,fabric){
 // The raised binding rides over the shirt with a recessed turned hem.
 const {rim,at,width,depth,power}=wristWrap(hi)
 // Unroll each strip around its perimeter once. Measure the fold in
 // cross section so the weave keeps its density around the rolled lip.
 function band(rows,tint,wrinkled=false){
  const n=wrinkled&&!hi?12:rim.length-1
  const points=[],light=[],across=[0],along=[0]
  for(const [i,[y,w,d,tone]] of rows.entries()){
   for(let k=0;k<n;k++){
    const a=wrinkled||hi?k*TAU/n:rim[k].a-TAU/4
    const fold=wrinkled?sin(8*a+i*.077)+.56*sin(11*a-i*.11)+.36*sin(3*a):0
    const r=1+fold*(i<2?.004:.012)
    points.push([w*sp(cos(a),power)*r,y+.58*fold,d*sp(sin(a),power)*r])
    light.push(tone*(1+.074*fold))
   }
   if(i){
    const [v,b,c]=rows[i-1]
    along.push(along[i-1]+.002*Math.hypot(y-v,(w-b+d-c)*.5))
   }
  }
  const ring=points.slice(n,n*2)
  for(let i=0;i<n;i++){
   const [x,,z]=ring[i],next=ring[(i+1)%n]
   across.push(across[i]+.002*Math.hypot(x-next[0],z-next[2]))
  }
  const size=points.length
  fabric(tint)
  g.project={chart:()=>(face,j)=>{
   if(j>=size)return [points[j][0]*.002,points[j][2]*.002]
   const k=j%n
   const last=k===0&&Math.floor(face/2)%n===n-1
   return [across[last?n:k],along[Math.floor(j/n)]]
  }}
  g.shell(points,n,null,light)
 }
 band(hi?[[24,46,41,.65],[27.8,52.3,48.6,1.09],[29.1,51.8,48,.84],
  [31,54,50,1.04],[42.2,58,55,.97],[43.4,57.4,54.6,.72],[44.7,58.4,55.5,1.08],[50,53,49,.75]]
  :[[24,46,41,.65],[28,52,48,.92],[44,58,55,1.02],[50,53,49,.75]],1.04,true)
 const edges=hi?[[3.2,width,depth,.93],[20.8,width,depth,.93]]:[]
 band([[-4,42,38,.65],[1,width,depth,1.09],...edges,[23,width,depth,1.09],[26,46,40,.67]],.69)

 // Sweep each bevel along the band, inserting a column at every change
 // of direction. The underside is buried under its supporting surface.
 const flap=(u,w,h,under,top,radius,bevel,lean=0)=>{
  const half=h/2,span=w/2,points=[],light=[]
  const bevelled=hi&&w>=13
  const cuts=bevelled?[0,radius]:[0]
  const ends=cuts.filter(t=>t<span-.22).map(t=>span-t)
  const columns=ends.flatMap(x=>[-x,x])
  for(const r of rim){
   const x=r.arc-u
   if(Math.abs(x)<span&&columns.every(v=>Math.abs(x-v)>.6))columns.push(x)
  }
  for(const x of columns.sort((a,b)=>a-b)){
   const edge=span-Math.abs(x)
   const trim=Math.max(0,radius-edge)
   const b=!bevelled?half:half-.38*trim
   const y=top-bevel*Math.max(0,1-edge/radius)
   const section=bevelled?[[b-bevel,y,1],[-b+bevel,y,1],[-b,y-bevel,1.09],
    [-b,under,.68],[b,under,.68],[b,y-bevel,1.09]]:
    [[b,top,1],[-b,top,1],[-b,under,.68],[b,under,.68]]
   for(const [v,d,tint] of section){
    points.push(at(u+x+lean*v,12+v,d))
    light.push(tint*(edge===0?.9:1))
   }
  }
  const cap=g.project
  const size=points.length,scale=g.mat==='weave'?.002:.011
  const d=top-under,path=[0,h,h+d,2*h+d,2*(h+d)]
  g.project={chart(verts,faces){
   const end=cap.chart(verts,faces)
   return (face,j)=>{
    if(j>=size)return end(face,j)
    const sides=bevelled?6:4,k=j%sides
    const x=columns[Math.floor(j/sides)],side=Math.floor(face/2)%sides
    const v=points[j][1]-12
    if(!bevelled)return [(x+lean*v)*scale,path[k===0&&side===3?4:k]*scale]
    // Unfold around the two bevels, with a single extra island on
    // the buried underside. Maintain the cut-outs at each corner.
    const trim=Math.max(0,radius-span+Math.abs(x))
    const q=bevel*trim/radius
    const turn=k===3||k===4?d-q-bevel:0
    const seam=k===0||k===1?0:bevel*(Math.SQRT2-1)+turn
    const flat=side===3?2*h+v:v+Math.sign(v)*(seam+.42*trim)
    return [x*scale,flat*scale]
   }
  }}
  g.shell(points,bevelled?6:4,null,light)
  g.project=cap
 }
 // A bound, doubled-back strap passes under the rubber badge on one
 // side and through a low-profile keeper on the opposite side.
 fabric(.83);flap(-28.5,27,18.8,-1,1.16,1.95,.55)
 fabric(.78);flap(28.5,27,13.2,-1,1.09,1.75,.52)
 solid(0x222320);flap(0,38.5,20.6,-1.1,1.85,2.65,.71)
 solid(0x393a34);flap(0,35.5,17.4,1.04,2.51,2.14,.45)
 solid(0x34342b);flap(24.9,6.6,20.4,-.6,2.45,1.86,.67)
 if(hi){
  solid(0x504d3e);flap(24.9,4.1,17.9,1.54,2.96,1.16,.34)
  solid(0x262722);flap(24.9,2.2,12.3,2.1,3.11,.71,.32)
 }
 // Low relief instead of three white rods protruding from the badge.
 solid(0x797665)
 for(const i of [-1,0,1])flap(5.2*i,2.34,8.7,1.42,3.26,.77,.37,-.68)
 if(!hi)return
 // Sink the ends of each thread. Keep a break under the fastener.
 solid(0x7d735e)
 const strip=[[0,3,1],[1,3,4],[1,4,2],[2,4,5],[2,5,0],[0,5,3],[0,1,2],[3,5,4]]
 const thread=(a,b,y,h)=>{
  const vertices=[],normals=[]
  for(const s of [a,b]){
   const end=s===a?-1:1
   vertices.push(at(s+end*.22,y+.45,h-.29),at(s-end*.23,y,h+.46),at(s+end*.22,y-.45,h-.29))
   // On this narrow strip a diagonal contributes two triangles at one
   // tip and one at the other. Use the round thread's section instead.
   const [x,,z]=at(s,y,0),[u,,v]=at(s,y,1)
   const width=Math.hypot(u-x,v-z),nx=(u-x)/width,nz=(v-z)/width
   const turn=end*.03
   normals.push([-.18*nx,1,-.18*nz],[nx-turn*nz,0,nz+turn*nx],[-.18*nx,-1,-.18*nz])
  }
  // Open each triangular stitch along its buried edge. The caps
  // fold out from the first side and share its two corner normals.
  g.project={chart:()=>(face,j)=>{
   const k=j%3
   const cap=face>=6&&k===2
   const x=cap?-.84:k===1?.23:-.22
   const y=cap?.65:k===0&&face>=4&&face<6?2.65:.875*k
   return [(j<3?x:b-a-x)*.011,y*.011]
  }}
  g.poly(vertices,strip,normals)
 }
 for(let j=1;j<rim.length;j++){
  const {arc:start}=rim[j-1],{arc:end}=rim[j]
  const a=mix(start,end,.17),b=mix(start,end,.83)
  if(b<-43||a>29)for(const y of [3.2,20.8])thread(a,b,y,0)
 }
 for(const y of [6.1,17.9])for(let i=0;i<5;i++){
  const s=-39.6+i*4
  thread(s,s+2.92,y,1.16)
 }
}

import {courses} from './transit-data.js'
import {segments,along,project} from './geometry.js'
import {C,S,clamp,PI} from './geo.js'
const {hypot,atan2,abs,min,max}=Math
export const routes=[],platforms=[]
export const markets=[
 {name:'华创里社区店',place:'稼先路 1998 号 · 华创里购物中心',status:'已核实开业',a:.268,x:-514,z:-2607.5,drive:[-529,-2582,-1.3],url:'huachuangli'},
 {name:'海达和成店',place:'五和大道 118 号 · 和成世纪名园',status:'模拟开放 · 营业待核',a:PI,x:-916,z:135,drive:[-935,96,1.49],url:'haida'}
]
export function marketDoor(i,d=5){const {a,x,z}=markets[i];return [x-d*S(a),z+d*C(a),a]}
// Coordinates in the storefront frame. d is positive on the pavement.
export function doorway(m,x,z){
 const u=x-m.x,v=z-m.z
 return [u*C(m.a)+v*S(m.a),v*C(m.a)-u*S(m.a)]
}
export function shopNearby(x,z,level=0){
 if(abs(level)>1.65)return -1
 return markets.findIndex(m=>{
  if(abs(m.x-x)>14||abs(m.z-z)>14)return false
  const [u,d]=doorway(m,x,z)
  return d>.25&&d<=11.6&&abs(u)<Math.min(5,2.15+d*.49)
 })
}
export function entersDoor(i,x,z,px,pz){
 const m=markets[i],[u,d]=doorway(m,x,z)
 return abs(u)<1.38&&d>0&&d<=1.25&&((x-px)*S(m.a)-(z-pz)*C(m.a))>.0001
}
// Match clicks against the actual glass plane in the street camera.
export function pointsAtDoor(i,cam,nx,ny,aspect){
 const m=markets[i],[x,y,z,a,p]=cam,[u,d]=doorway(m,x,z)
 const f=Math.tan(cam[6]/2),h=a-m.a,k=C(p)+ny*f*S(p)
 const normal=k*C(h)-nx*f*aspect*S(h)
 if(normal<.08||d<.34||d>14)return false
 const t=(d-.27)/normal
 return abs(u+t*(k*S(h)+nx*f*aspect*C(h)))<2.62&&abs(y+t*(ny*f*C(p)-S(p))-1.94)<1.94
}
export function reserved(x,z){
 for(let s of markets)if(abs(x-s.x)<20&&abs(z-s.z)<15)return true
 for(let p of platforms)if(abs(x-p.x)<11&&abs(z-p.z)<11&&hypot(x-p.x,z-p.z)<9.2)return true
 return false
}
export function nearest(route,x,z,at=0,range=1e6){
 let dist=Infinity,d=0,side=0,angle=0
 const path=route.path
 let lo=0,hi=path.length-1
 while(lo<hi){const m=lo+hi>>1;if(path[m].at+path[m].l<at-range)lo=m+1;else hi=m}
 for(let i=lo;i<path.length;i++){
  const q=path[i];if(q.at>at+range)break
  const t=project(q,x,z),dx=x-q.x-q.u*t,dz=z-q.z-q.v*t,dd=dx*dx+dz*dz
  if(dd<dist){dist=dd;d=q.at+t;side=-dx*q.v+dz*q.u;angle=q.a}
 }
 return {d,dist:Math.sqrt(dist),side,angle}
}
export function pose(route,d,span=3.4){
 const p=route.path,[x,z]=along(p,d),[a,b]=along(p,d-span),[c,e]=along(p,d+span)
 return [x,z,atan2(c-a,b-e)]
}
function smooth(line,n){
 const buf=[]
 for(let i=0;i<line.length;i++){
  let x=0,z=0,m=0
  for(let j=-n;j<=n;j++){
   let q=line[i+j];if(!q)q=j<0?[2*line[0][0]-line[-i-j][0],2*line[0][1]-line[-i-j][1]]:[2*line.at(-1)[0]-line[2*line.length-2-i-j][0],2*line.at(-1)[1]-line[2*line.length-2-i-j][1]]
   const k=n+1-abs(j);x+=q[0]*k;z+=q[1]*k;m+=k
  }
  buf.push([x/m,z/m])
 }
 return buf
}
// One physically shared kerb per stop and direction. The vehicle reference point
// follows from the kerb, not from an arbitrarily smoothed route through the stop.
export const berthOffset=1.54
const fade=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
function platformAt(name,x,z,h,w,way,tag,reference){
 const u=x+w*C(h),v=z+w*S(h)
 let p=platforms.find(o=>o.name===name&&hypot(u-o.x,v-o.z)<7&&C(o.h-h)>.96)
 if(!p){
  p={x:u,z:v,h,name,lines:[],way,tag,reference:!!reference}
  platforms.push(p)
 }
 return p
}
function compile({no,kind,rev,stops,ar}){
 const raw=segments(ar),total=raw.lengthM,n=Math.ceil(total/2),step=total/n,rows=[],ramp=[]
 const nodes=stops.map(([name,id,h,w,tag,way,ref])=>{
  const [x,z]=ar[id],p=platformAt(name,x,z,h,w,way,tag,ref)
  return {name,tag,h:p.h,w,platform:p,d:raw[id]?.at??total,way}
 })
 let seg=0
 for(let i=0;i<=n;i++){
  const d=i*step
  while(seg<raw.length-1&&raw[seg+1].at<=d)seg++
  const [x,z,h]=along(raw,d)
  const [,,w,,outer]=ar[seg],near=nodes.reduce((a,b)=>min(a,abs(d-b.d)),1e4)
  const side=w-berthOffset,run=outer
  const a=along(raw,d-13)[2],b=along(raw,d+13)[2]
  const m=(side+(run-side)*fade((near-9)/32))*(1-(S(b-a)>0?.80:.11)*clamp((1-C(a-b))*1.8,0,1))
  ramp.push(outer===0?1:0)
  rows.push([x+C(h)*m,z+S(h)*m])
 }
 // Soften steering through successive bends before imposing the final straight
 // berth tangents. Keep a one-to-one distance table for the speed envelope.
 const poly=smooth(smooth(rows,6),3),short=smooth(smooth(rows,4),2)
 for(let i=0;i<=n;i++){
  let f=0
  for(let j=-6;j<=6;j++)if(ramp[i+j])f=max(f,1-abs(j)/7)
  if(f)for(let j=0;j<2;j++)poly[i][j]+=(short[i][j]-poly[i][j])*f
 }
 // Turn-dependent blending. Larger radius for turns across the opposing
 // flow. Preserve the kerb lane and the much narrower slip roads.
 const weight=new Float32Array(n+1)
 for(let i=1;i<raw.length;i++){
  const a=raw[i].a-raw[i-1].a,angle=atan2(S(a),C(a))
  if(abs(angle)<.95)continue
  const at=raw[i].at/step
  let amount=angle<0?1:min(ar[i][2],ar[i-1][2])<4?.37:.99
  for(let j=max(0,Math.floor(at)-22);j<=min(n,Math.ceil(at)+22);j++){
   weight[j]=max(weight[j],amount*fade((22-abs(at-j))/12))
  }
 }
 const swept=smooth(smooth(rows,10),6)
 for(let i=0;i<=n;i++)if(weight[i])for(let j=0;j<2;j++)poly[i][j]+=(swept[i][j]-poly[i][j])*weight[i]
 let ni=0
 for(let i=0;i<=n;i++){
  const d=i*step
  while(ni<nodes.length-1&&d>(nodes[ni].d+nodes[ni+1].d)/2)ni++
  const s=nodes[ni],p=s.platform,t=d-s.d,f=fade((29-abs(t))/20)
  if(!f)continue
  const x=p.x-berthOffset*C(p.h)+t*S(p.h),z=p.z-berthOffset*S(p.h)-t*C(p.h)
  poly[i][0]+=(x-poly[i][0])*f
  poly[i][1]+=(z-poly[i][1])*f
 }
 const path=segments(poly),route={no,kind,rev,path,poly,length:path.lengthM,stops:nodes}
 if(path.length!==n)throw Error('Degenerate curve on '+no)
 for(let s of nodes){
  const id=min(path.length-1,Math.floor(s.d/step)),offset=s.d/step-id
  s.at=path[id].at+offset*path[id].l
  const [x,z,h]=pose(route,s.at)
  Object.assign(s,{x,z,h})
  s.platform.lines.push([no,nodes.at(-1).name,rev])
 }
 // Backward speed envelope limits lateral acceleration through turns and ramps.
 let next=13.2
 for(let i=path.length-1;i>=0;i--){
  const q=path[i],a=path[max(0,i-2)].a,b=path[min(path.length-1,i+2)].a
  const k=abs(atan2(S(a-b),C(a-b)))/7.5
  next=q.limit=min(13.2,Math.sqrt(next*next+3.4*q.l),Math.sqrt(1.62/max(k,.0001)))
 }
 return route
}
export function prepareNetwork(){
 if(routes.length)return
 for(let s of courses)routes.push(compile(s))
}
export function runAt(r,d){
 let lo=0,hi=r.path.length-1
 while(lo<hi){let m=lo+hi>>1;if(r.path[m].at+r.path[m].l<d)lo=m+1;else hi=m}
 return r.path[lo]
}
export function routeByNo(n,dir=0){
 return routes.find(o=>o.no===n&&o.rev===dir)||routes[0]
}


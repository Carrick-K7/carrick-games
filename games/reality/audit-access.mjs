// Audit the geometry the player actually gets, including simulated roads and obstacles.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync} from 'node:fs'
global.document={createElement:()=>createCanvas(1,1),getElementById(){}}
global.location={search:'cpu'}
const {roads,buildings}=await import('./dist/geodata.js')
const {road,wet,inside,objectHit,makeCity,pointIn,along,project}=await import('./dist/city.js')
const {initPaint,nightWindows}=await import('./dist/paint.js')
const {setCollector}=await import('./dist/render.js')
const {hills,makeLevels,deckAt}=await import('./dist/levels.js')
const {rim}=await import('./dist/edge.js')
const {clearance}=await import('./dist/dynamics.js')
const {fleet}=await import('./dist/motors.js')
const {min,max,abs,hypot,round,cos,sin,ceil}=Math
const quick=process.argv.includes('--topology')
if(!quick){setCollector(b=>b.clear());initPaint();nightWindows();makeCity()}else makeLevels()
const byPoint=new Map(),ends=[],parent=roads.map((_,i)=>i)
const root=i=>i===parent[i]?i:parent[i]=root(parent[i])
const join=(a,b)=>parent[root(a)]=root(b)
let length=0
const ref=(w,d)=>w.level?.(d)||0
const link=(x,z,h)=>x+','+z+','+round(h*2)
const ids=roads.map(w=>w.id)
for(const [i,w] of roads.entries()){
 length+=w.seg.lengthM
 for(const q of w.seg)for(const [x,z,d] of [[q.x,q.z,q.at],[q.x1,q.z1,q.at+q.l]]){
  const key=link(x,z,ref(w,d)),prev=byPoint.get(key)
  if(prev){join(prev.i,i);prev.n++}
  else byPoint.set(key,{i,n:1})
 }
}
const shape=buildings.map(b=>[b,Math.min(...b.p.map(p=>p[0])),Math.max(...b.p.map(p=>p[0])),Math.min(...b.p.map(p=>p[1])),Math.max(...b.p.map(p=>p[1]))])
const overlaps=(x,z,r)=>shape.filter(([b,l,a,u,v])=>x+r>=l&&x-r<=a&&z+r>=u&&z-r<=v&&pointIn(b.p,x,z,r)).map(([b])=>b.id)
for(const [i,w] of roads.entries())for(const dir of [-1,1]){
 const d=dir<0?0:w.seg.lengthM,[x,z,a]=along(w.seg,d),h=ref(w,d),[xx,zz]=dir<0?w.p[0]:w.p.at(-1)
 if(byPoint.get(link(xx,zz,h))?.n!==1)continue
 const border=rim(x,z)<.055,near=[]
 if(!border)for(const [j,t] of roads.entries()){
  if(i===j)continue
  let best
  for(const q of t.seg){
   const k=project(q,x,z),u=q.x+q.u*k,v=q.z+q.v*k,r=hypot(u-x,v-z)
   if(r>100||abs(h-ref(t,q.at+k))>.6||best&&best.r<=r)continue
   const f=dir*((u-x)*sin(a)-(v-z)*cos(a))/(r||1),g=r-t.w
   best={j,r,g,f,u,v,n:t.n,id:t.id,dir:cos(q.a-a)*dir,k:t.k,deck:t.deck||0}
  }
  if(best)near.push(best)
 }
 near.sort((a,b)=>a.g-b.g)
 let to=near.find(t=>t.f>.54)||near[0]
 if(to){
  let blk=new Set()
  for(let j=0;j<=to.r;j+=1.5)for(const b of overlaps(x+(to.u-x)*j/to.r,z+(to.v-z)*j/to.r,1.3))blk.add(b)
  to.blk=[...blk]
 }
 ends.push({i,id:w.id,dir,x,z,a:a+(dir<0?Math.PI:0),h,border,k:w.k,n:w.n,w:w.w,o:w.o,near:near.slice(0,3),to})
}
const groups=()=>{let g={};for(const [i,w] of roads.entries())(g[root(i)]??=[]).push(i);return Object.values(g).sort((a,b)=>b.length-a.length)}
const exact=groups()
for(const e of ends)for(const t of e.near)if(t.g<=-.01)join(e.i,t.j)
const connected=groups()
const failed=[],all=[],continuous=[],m=fleet[Number(process.env.CAR||0)]
let count=0,scanned=0,tails=0,buried=0
if(!quick)for(const [i,w] of roads.entries()){
 let total=w.seg.lengthM,steps=ceil(total/.95),last,miss=0,passes=0
 const spread=max(0,w.w-m.W-.12),offsets=[0]
 for(let j=1;j<=ceil(spread/.65);j++)offsets.push(j*spread/ceil(spread/.65),-j*spread/ceil(spread/.65))
 for(let k=0;k<=steps;k++){
  const d=total*k/steps,h=ref(w,d),[x,z,a]=along(w.seg,d)
  count++
  if(!w.deck){
   for(const off of [-w.w,0,w.w])if(hills(x-off*Math.cos(a),z-off*Math.sin(a))>.119)buried++
  }
  let ok=false
  for(const u of offsets){
   const [px,pz]=along(w.seg,d,u)
   if(clearance(px,pz,a,m,h)){ok=true;break}
  }
  if(ok){passes++;last=null;continue}
  if(rim(x,z)<m.L+m.W){last=null;continue}
  if(!last){last={i,id:w.id,n:w.n,k:w.k,d,x,z,h,deck:w.deck||0,block:overlaps(x,z,2.2),obj:objectHit(x,z,m.W,h+.67),terrain:hills(x,z),length:total};failed.push(last)}
  last.end=d;miss++
 }
 if(miss)all.push({i,id:w.id,n:w.n,miss,passes})
 // Follow one uninterrupted centre trace, using the previous bridge or
 // tunnel level at the next sample. Smooth the tangent across each bend.
 let previous=null
 const stepCount=ceil(total/.46)
 for(let j=0;j<=stepCount;j++){
  const at=j*total/stepCount,[x,z]=along(w.seg,at),h=ref(w,at)
  if(rim(x,z)<m.L+m.W){previous=null;tails++;continue}
  const [bx,bz]=along(w.seg,max(0,at-1.74)),[ax,az]=along(w.seg,min(total,at+1.74))
  const yaw=Math.atan2(ax-bx,bz-az),lvl=previous?.deck??h
  const floor=deckAt(x,z,lvl,yaw),elev=floor||hills(x,z)
  scanned++
  const fits=clearance(x,z,yaw,m,lvl,previous),correct=abs(h-floor)<1.21
  if(!fits||!correct){
   let before=continuous.at(-1)
   if(!before||before.i!==i||at-before.to>1.1){
    before={i,id:w.id,n:w.n,x,z,at,h,floor,level:correct,hit:objectHit(x,z,m.W,h+.67),block:overlaps(x,z,2.64),total,profile:[-1.71,0,1.71].map(t=>{let a=x+sin(yaw)*t,b=z-cos(yaw)*t;return [deckAt(a,b,floor,yaw),objectHit(a,b,m.W,elev+.67),wet(a,b),hills(a,b)]})}
    continuous.push(before)
   }
   before.to=at
  }
  previous={x,z,deck:correct?floor:h,elev:correct?elev:h}
 }

}
const summary={ways:roads.length,metres:round(length),endpoints:ends.length,border:ends.filter(e=>e.border).length,internal:ends.filter(e=>!e.border).length,exact:exact.length,connected:connected.length,main:connected[0].length,samples:count,buried,failures:failed.length,affected:all.length,vehicle:m.title,scanned,tails,continuous:continuous.length}
console.log(summary)
writeFileSync(process.argv[2]||'access.json',JSON.stringify({summary,ids,ends,exact,connected,failed,all,continuous,ways:roads.map(({id,n,k,p,deck,w,o})=>({id,n,k,p,deck,w,o}))}))


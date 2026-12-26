// Check the complete directed route from each signpost to its fork, then
// follow the selected arm to its exit marker. A nearby parallel carriageway,
// a planar crossing or the other arm of the fork cannot pass this check.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {db} from './qa/vehicles-scene.mjs'
import {tiles,cell,inBlock} from './dist/sg-net.js'
import {roadGraph,nextArcs} from './dist/sg-directions.js'
import {advanceTurn,routeOptions,openLanes} from './dist/sg-rights.js'
import {edgeIndex} from './dist/sg-road.js'
import {prepareBusway,coachPath} from './dist/sg-busway.js'
import {tunnelHeight} from './dist/sg-grades.js'
import {prepareExits,exitTile,crownHeight} from './dist/sg-exits.js'
import {setCollector} from './dist/render.js'
import {model} from './dist/geo.js'
const {min,max,round,abs,hypot,sin,cos}=Math
const read=p=>JSON.parse(gunzipSync(readFileSync('qa/roads-'+p+'.json.gz')))
const {ways,nodes}=read('motorway-nodes'),rows=read('exits'),prior=read('exit-history')
const before=new Map(prior.nodes.map(([id,...p])=>[id,p]))
const g=roadGraph(),o=routeOptions({mode:'car',now:Date.UTC(2026,11,21,12)})
const active=rows.filter(q=>q.exit!=null)
const forks=new Set(active.map(q=>q.approach))
const refs=new Set(),keys=new Set(),decisions=new Set(),pins=[]
const compare=(a,b,e=.0006)=>assert(abs(a-b)<=e,[a,b,e].join(' '))
prepareBusway()
const installed=prepareExits()
assert.equal(installed.length,216)
assert.equal(active.length,216)
assert.equal(forks.size,216)
assert.equal(before.size,256)
assert.equal(nodes.length,rows.length)
function moves(a,h=advanceTurn(0,a.id)){
 const out=[]
 nextArcs(g,a,h,o,(b,history,mask,angle)=>out.push({b,history,mask,angle}))
 return out.sort((x,y)=>x.angle-y.angle)
}
// Distance starts at the *beginning* of the source arc. Enumerate by
// permitted forward movements, independent of sign placement heuristics.
function forward(first,h,metres,accept,pre=false){
 const work=[[first,h,0]]
 for(let i=0;i<work.length;i++){
  const [a,context,d]=work[i]
  if(accept(a,d))return true
  const next=d+a.l
  if(next>metres+.06||pre&&forks.has(a.i))continue
  for(const r of moves(a,context))work.push([r.b,r.history,next])
  assert(work.length<10000)
 }
 return false
}
const arc=(site,pin)=>{
 const [id,i,mm,,,,y,h,r,cx,mount]=pin
 const a=g.arc(i),t=mm*.001
 assert.equal(a.id,id)
 assert.equal(site.w,a.w)
 assert(t>=0&&t<=a.l+.0006)
 compare(a.x+t*a.u,site.x,.001)
 compare(a.z+t*a.v,site.z,.001)
 compare(a.u,site.u,.000001)
 compare(a.v,site.v,.000001)
 assert.equal(site.h,h*1e-6)
 assert.equal(site.r,r*.001)
 assert.equal(site.cx,cx*.001)
 assert.equal(site.mount,mount)
 assert.equal(site.elev,y*.001)
 const d=(a.w.offsets?.[min(a.from,a.to)/2]||0)+(a.m>0?t:a.l-t)
 const s=a.w.deck?.find(f=>f[8]+f[5]+.0006>=d)
 assert(!a.w.deck||s)
 const level=s?s[6]+(s[7]-s[6])*(d-s[8])/s[5]:a.w.b1Level?.(d)??0
 compare(site.elev,level)
 return a
}
for(const [i,q]of rows.entries()){
 const [oid,x,z,tags,incident]=nodes[i]
 const [old,recent]=before.get(oid)
 assert.deepEqual([q.oid,q.x,q.z,q.ref],[oid,x,z,tags.ref||''])
 assert.deepEqual([q.old,q.recent],[old?1+old[0]:0,recent?1+recent[0]:0])
 if(!q.exit){
  assert(!old&&!recent&&!q.advance&&!q.confirm&&q.reason)
  if(q.ref)assert(['companion','noSplit'].includes(q.reason))
  if(q.reason==='companion'){
   const main=active.find(r=>r.oid===q.related)
   assert.equal(q.ref,main.ref)
   assert(hypot(q.x-main.x,q.z-main.z)<70)
   assert.equal(incident.length,0)
  }
  continue
 }
 const key=[q.code,q.approach,q.exit,q.ref].join('/')
 assert(q.ref&&!keys.has(key));keys.add(key)
 const a=g.arc(q.approach),arms=moves(a)
 assert(incident.some(([id,j])=>a.id===id&&a.to===j))
 assert.deepEqual(arms.map(r=>[r.b.i,r.b.id,r.mask]),q.arms)
 const at=arms.findIndex(r=>r.b.id===q.exit),exit=arms[at]
 assert.equal(arms.length,2)
 assert.equal(at?1:-1,q.side)
 assert.equal(exit.mask,q.mask)
 const through=openLanes(a.w,a.m,o)
 assert(q.mask&(q.side<0?through&-through:1<<(31-Math.clz32(through))))
 const [target,tag,ds]=q.wording
 const w=db.roads[target]
 const src=ways[target]?.[1][tag]??(tag==='name'?db.names[w[4]]:w.sg[5])
 const names=[...new Set(src.split(/[;|]/).map(s=>s.trim()).filter(Boolean))]
 assert.deepEqual(names,q.names)
 assert(forward(exit.b,exit.history,ds*.1,(b,d)=>b.id===target&&abs(d-ds*.1)<.051))
 if(old?.[0])assert.deepEqual([q.code,q.names.slice(0,2),q.side],[old[3],old[4].slice(0,2),old[5]])
 if(recent)assert.equal(q.exit,recent[2])
 const sign=installed.find(s=>round(s.source[0]*10)===x&&round(s.source[1]*10)===z)
 assert(sign&&!decisions.has(sign));decisions.add(sign)
 assert.deepEqual([sign.ref,sign.names,sign.code,sign.exit,sign.side,sign.lanes],
  [q.ref,q.names.slice(0,2),q.code,q.exit,q.side,q.mask])
 assert.equal(sign.distance,q.advance[3]*.1)
 assert(sign.distance>=50&&sign.distance<=450&&sign.distance%25===0)
 assert(!q.limit||q.limit-q.advance[3]>=390)
 // A 12 m tree level with any surface sign would hide its legend.
 // Check both outside edges of the face and the first 16 m upstream.
 if(!sign.tunnel&&sign.elev<5){
  for(const back of [0,8,16])for(const side of [-1,1]){
   const r=sign.cx+side*3.1
   const X=sign.x-sign.v*r-sign.u*back,Z=sign.z+sign.u*r-sign.v*back
   if(!tiles.has(cell(X,Z)))continue
   const h=crownHeight(X,Z,12)
   assert(h>2&&h<sign.elev+5.7-.1*back,key)
  }
 }
 const start=arc(sign,q.advance),end=arc(sign.marker,q.confirm)
 const length=sign.distance+q.advance[2]*.001,after=q.confirm[3]*.1-q.confirm[2]*.001
 assert(forward(start,advanceTurn(0,start.id),length,(b,d)=>b.i===a.i&&abs(d+b.l-length)<.001,true),key)
 assert(forward(exit.b,exit.history,after,(b,d)=>b.i===end.i&&abs(d-after)<.001),key)
 for(const [pin,list,marker]of [[q.advance,q.refs,false],[q.confirm,q.markers,true]]){
  const id=pin[11]
  if(!id)continue
  const ref=list.find(row=>row[0]===id)
  assert(ref&&!refs.has(id)&&ref[7]>=780)
  refs.add(id)
  assert.equal(ref[1]===3072,marker)
  assert(abs(ref[5]-pin[3])<=(marker?0:125))
 }
}
let surfaces=0,posts=0,panels=0
function clearance(site,plate,paved,marker){
 const {u,v,x,z,r,cx,elev,mount,w}=site
 const label=mount+' '+w[8]
 const pos=(t,gap=0)=>[x-v*t-u*gap,z+u*t-v*gap]
 assert(site.installed&&plate.name)
 assert.equal(plate.h,site.h)
 assert.equal(!!plate.exit,marker)
 const tunnel=mount==='bore'||mount==='tunnel'
 const span=marker?1.135:tunnel?3.175:2.855
 const high=marker?mount==='bore'?.585:.75:tunnel?.665:2.9
 const bottom=plate.y-high*.5,top=plate.y+high*.5
 const gap=tunnel?0:mount==='marker'?.09:.318
 const [px,pz]=pos(cx,gap)
 compare(plate.x,px);compare(plate.z,pz)
 pins.push({x:px,z:pz,y:plate.y,h:site.h,span,label})
 if(tunnel){
  assert(w.tunnel&&elev<=-5.45)
  assert(top-elev<tunnelHeight(w)&&bottom-elev>=4.64,label)
  assert(abs(cx)+span<w[1]*.05)
  return
 }
 const [sx,sz]=pos(r)
 const postTop=elev+(mount==='marker'?3.6:marker?5.94:7.52)
 assert(!paved(-1,sx,elev,sz,elev>.6?.27:.4,postTop)&&!coachPath(sx,sz,.45),label)
 for(let k=0;k<=12;k++)assert(!inBlock(sx,sz,elev+(postTop-elev)*k/12),label)
 posts++
 if(mount!=='marker'){
  const beam=elev+(marker?5.76:7.34)
  for(let k=0;k<=60;k++){
   const [bx,bz]=pos(r+(cx-r)*k/60)
   assert(!paved(-1,bx,beam-.15,bz,.16,beam+.15)&&!inBlock(bx,bz,beam),label)
  }
 }
 for(let k=-30;k<=30;k++){
  const [X,Z]=pos(cx+span*k/30,gap)
  if(mount==='marker'){
   assert(!paved(-1,X,elev,Z,.43,top)&&!coachPath(X,Z,1.32),label)
  }else{
   assert(bottom-elev>5&&!paved(-1,X,bottom,Z,.07,top),label)
  }
  assert(!inBlock(X,Z,bottom)&&!inBlock(X,Z,top),label)
  surfaces++
 }
}
setCollector(a=>a)
try{
 for(const tile of tiles.values()){
  const boards=tile.exitSigns,plates=tile.exitMarkers
  if(!boards.length&&!plates.length)continue
  tile.labels=[]
  const mesh=model(()=>exitTile(tile)),paved=edgeIndex(tile)
  assert.equal(tile.labels.length,boards.length+plates.length)
  for(const [i,p] of [...boards,...plates].entries()){
   assert.equal(tiles.get(cell(p.x,p.z)),tile)
   const label=tile.labels[i],marker=i>=boards.length
   if(marker)assert.equal(label.name,'EXIT  '+p.ref)
   else assert.deepEqual([label.side,label.distance,label.ref,label.express],[p.side,p.distance,p.ref,p.code])
   clearance(p,label,paved,marker)
   panels++
  }
  mesh.clear()
 }
}finally{setCollector(null)}
assert.equal(panels,432)
for(const [i,p]of pins.entries())for(const a of pins.slice(0,i)){
 if(abs(p.y-a.y)>1.1||cos(p.h-a.h)<.8)continue
 const dx=a.x-p.x,dz=a.z-p.z
 if(abs(dx*cos(p.h)+dz*sin(p.h))>p.span+a.span)continue
 assert(abs(dx*sin(p.h)-dz*cos(p.h))>20,p.label+' vs '+a.label)
}
assert.deepEqual([1,2].map(n=>rows.filter(q=>q.old===n).length),[6,161])
assert.deepEqual([1,2].map(n=>rows.filter(q=>q.recent===n).length),[6,178])
assert.equal(rows.filter(q=>q.ref&&!q.old).length,52)
assert.equal(rows.filter(q=>!q.ref).length,37)
assert.deepEqual(rows.filter(q=>q.old===1).map(q=>q.oid),
 [133662174,243208164,249799919,564822835,566531236,3168625114])
assert.deepEqual(active.filter(q=>q.side>0).map(q=>q.exit),[34,4085])
assert.equal(active.filter(q=>q.advance[11]).length,40)
assert.equal(active.filter(q=>q.confirm[11]).length,73)
console.log('Expressway signs',{junctions:rows.length,exits:active.length,panels,posts,surfaces,anchors:refs.size})

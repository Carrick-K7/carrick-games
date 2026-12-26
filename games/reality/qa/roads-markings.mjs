// Attach a surveyed arrow to an actual lane without reversing a carriageway,
// inventing a turn or overriding a downstream no-turn relation. Retain a
// separate lineage table for reassessment when the map is updated.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {tiles,cell} from '../dist/sg-net.js'
import {roadGraph,nextArcs} from '../dist/sg-directions.js'
import {busLane,wayOpen,openLanes,laneCount,arrows,slipApproach,offset,advanceTurn,routeOptions} from '../dist/sg-rights.js'
import {words,strokes,markLength,validMarkings} from '../dist/sg-marking-schema.js'

const {round,min,max,floor,ceil,sin,cos,hypot,abs,PI}=Math
const folder=process.argv[2]
assert(folder,'Run node qa/roads-markings.mjs <work-directory> after qa/roads-markings.py')
const read=k=>JSON.parse(gunzipSync(readFileSync(join(folder,'mark-'+k+'.json.gz'))))
function save(file,data){
 const bytes=gzipSync(JSON.stringify(data),{level:9})
 writeFileSync(join(folder,file),bytes)
 console.log(file,bytes.length)
}
const graph=roadGraph(),now=Date.UTC(2026,11,21,12)
const modes=['car','taxi','bus'].map(mode=>routeOptions({mode,now}))
const grid=new Map(),key=(x,z)=>floor(x/24)+floor(z/24)*65536
const segments=(x,z)=>grid.get(key(x,z))||[]
for(const tile of tiles.values())for(const s of tile.r){
 const [id,x,z,u,v,len]=s,w=db.roads[id]
 if(w[0]>5||w.b1||w.duplicateOf!=null||w[3]&16)continue
 const r=w[1]*.05+5
 const X=x+u*len,Z=z+v*len
 for(let i=floor((min(x,X)-r)/24);i<=floor((max(x,X)+r)/24);i++)
  for(let j=floor((min(z,Z)-r)/24);j<=floor((max(z,Z)+r)/24);j++){
   const k=i+j*65536
   if(!grid.has(k))grid.set(k,[])
   grid.get(k).push(s)
  }
}
const actions=new Map()
function movements(w,d,lane){
 const id=w[8],k=id*64+(d<0?32:0)+lane
 if(actions.has(k))return actions.get(k)
 const edge=graph.arc(d>0?graph.base[id+1]-2:graph.base[id]+1)
 let result=0
 for(const o of modes){
  if(!wayOpen(w,d,o)||!(openLanes(w,d,o)&1<<lane))continue
  nextArcs(graph,edge,advanceTurn(0,id),o,(b,state,mask,angle)=>{
   if(!(mask&1<<lane))return
   result|=angle<-.47?1:angle>.47?4:2
  })
 }
 actions.set(k,result)
 return result
}
const stats={points:{},lines:{}}
function count(set,reason){
 set[reason]=(set[reason]||0)+1
}
const peak=routeOptions({now:Date.UTC(2026,11,21,8)})
const grouped=new Map()
const excluded=new Set([11955,105688,14190,14266,129979])
function symbol([oid,code,X,Z,bearing]){
 const kind=typeof code==='number'?code:8+words.indexOf(code)
 const arrow=kind<8
 const u=sin(bearing*PI/1800),v=-cos(bearing*PI/1800),x=X*.1,z=Z*.1
 let chosen,rank=Infinity
 for(const s of segments(x,z)){
  const [id,a,b,f,g,len,,,start]=s,w=db.roads[id]
  if(excluded.has(id)||w[7]<markLength(kind)+.4||w.sg[24]==='no')continue
  const dot=u*f+v*g,d=dot<0?-1:1
  if(abs(dot)<.952)continue
  const t=(x-a)*f+(z-b)*g
  if(t<-.16||t>len+.16)continue
  const left=((x-a)*g-(z-b)*f)*d,width=w[1]*.1/w[2]
  const lane=round((w[1]*.05-left)/width-.5)
  if(lane<0||lane>=laneCount(w,d))continue
  const gap=abs(left-offset(w,lane))
  if(gap>min(width*.405,1.27))continue
  const at=round(10*(start+t)),half=markLength(kind)*.5
  if(at*.1<half+.12||at*.1>w[7]-half-.12)continue
  const score=gap+14*(1-abs(dot))+max(0,-t,t-len)*2
  if(score>=rank||!modes.some(o=>wayOpen(w,d,o)&&openLanes(w,d,o)&1<<lane))continue
  rank=score
  chosen={oid,id,at,lane,d,kind,score}
 }
 if(!chosen)return count(stats.points,arrow?'unassignedArrow':'unassignedText')
 const {id,at,lane,d}=chosen,w=db.roads[id]
 if(arrow){
  const tagged=arrows(w,d)?.[lane]
  if(tagged){
   // A shared lane before the early pocket can display both movements.
   // Keep the observed stop-line arrows for the later turn as well.
   const before=d>0?w[7]-at*.1:at*.1
   const pocket=!lane&&slipApproach(id)===d&&before<45&&kind===(tagged|1)
   if(tagged!==kind&&!pocket)return count(stats.points,'differentLaneArrow')
  }else{
   const allowed=movements(w,d,lane)
   if((allowed&kind)!==kind)return count(stats.points,'differentJunction')
  }
 }else if(code==='BUS'&&(!busLane(w,d,lane,peak)||lane!==0)){
  return count(stats.points,'unknownBusLane')
 }
 if(!grouped.has(id))grouped.set(id,[])
 grouped.get(id).push(chosen)
}
for(const file of ['Arrow','WordMarkings'])for(const row of read(file))symbol(row)
const ribbons=[],roadIds=[]
for(const id of [...grouped.keys()].sort((a,b)=>a-b)){
 const marked=[]
 // Exact lane evidence wins over a weak match. Keep space between words.
 for(const q of grouped.get(id).sort((a,b)=>a.score-b.score||a.oid-b.oid)){
  if(marked.some(p=>p.lane===q.lane&&p.d===q.d&&
   abs(p.at-q.at)<5*(markLength(p.kind)+markLength(q.kind))+3)){
   count(stats.points,'overlap')
   continue
  }
  marked.push(q)
  count(stats.points,q.kind<8?'arrow':'text')
 }
 marked.sort((a,b)=>a.at-b.at||a.lane-b.lane)
 ribbons.push([id,...marked.flatMap(p=>[p.at,p.d*(p.lane+1),p.kind])])
 roadIds.push([id,...marked.map(p=>p.oid)])
}
console.log('Lanes',ribbons.length,stats.points)
// At-grade polylines stay in LTA map coordinates. Keep only complete
// strokes supported by game asphalt. Never drape a flat grid onto a ramp.
const groups=new Map(),reserved=new Map()
const full=routeOptions({now:Date.UTC(2026,11,21,13)})
const busType=new Set(['L','Q','A1','A3','A6','A7'])
function busStripe(oid,part,k,p,totals){
 const red=['Q','A6','A7'].includes(k)
 const runs=[]
 let last
 for(let j=2;j<p.length;j+=2){
  const x=p[j-2]*.1,z=p[j-1]*.1,dx=p[j]*.1-x,dz=p[j+1]*.1-z,l=hypot(dx,dz)
  const n=ceil(l/.84)
  for(let i=0;i<=n;i++){
   const X=x+dx*i/n,Z=z+dz*i/n
   let best=.96,r
   for(const [id,a,b,u,v,len,h,y,start]of segments(X,Z)){
    const w=db.roads[id],dot=abs(dx*u+dz*v)/l
    if(h||y||dot<.945||w.sg[24]==='no')continue
    const t=(X-a)*u+(Z-b)*v
    if(t<0||t>len)continue
    const side=(X-a)*v-(Z-b)*u,d=side>0?1:-1
    if(laneCount(w,d)<2||!wayOpen(w,d,modes[2])||!busLane(w,d,0,peak)||busLane(w,d,0,full)!==red)continue
    const gap=abs(abs(side)-(w[1]*.05-w[1]*.1/w[2]))+(1-dot)*8
    if(gap>=best)continue
    best=gap;r={id,d,at:round(10*(start+t))}
   }
   if(!r){last=null;continue}
   if(last&&last.id===r.id&&last.d===r.d&&abs(last.at-r.at)<=12){
    last.at=r.at;last.lo=min(last.lo,r.at);last.hi=max(last.hi,r.at)
   }else{
    last={...r,lo:r.at,hi:r.at}
    runs.push(last)
   }
  }
 }
 let used=false
 for(const {id,d,lo,hi}of runs){
  if(hi-lo<15)continue
  const key=d*(id+1)
  if(!reserved.has(key))reserved.set(key,[])
  const a=reserved.get(key)
  if(a.some(r=>r.lo<hi&&lo<r.hi))continue
  a.push({lo,hi,k,oid,part})
  used=true
 }
 count(totals,used?'accepted':'bus')
}
function trimBar(p){
 // A stop line can extend across a wider real kerb. Clip only the ends,
 // never the middle, and retain at least 55% of the original geometry.
 const matches=[]
 let distance=0
 for(let j=2;j<p.length;j+=2){
  const x=p[j-2]*.1,z=p[j-1]*.1,dx=p[j]*.1-x,dz=p[j+1]*.1-z,l=hypot(dx,dz)
  if(distance+l>65)return
  const n=ceil(l/.26)
  for(let i=0;i<=n;i++){
   const X=round(10*(x+dx*i/n)),Z=round(10*(z+dz*i/n))
   const covered=segments(X*.1,Z*.1).some(([id,a,b,u,v,len,h,y])=>{
    if(h||y)return false
    const w=db.roads[id],t=(X*.1-a)*u+(Z*.1-b)*v
    return t>=-.08&&t<len+.08&&abs((X*.1-a)*v-(Z*.1-b)*u)<w[1]*.05-.16
   })
   if(covered)matches.push({j,d:distance+l*i/n,X,Z})
  }
  distance+=l
 }
 const a=matches[0],b=matches.at(-1)
 if(!a||b.d-a.d<max(1.5,distance*.55))return
 const q=[a.X,a.Z,...p.slice(a.j,b.j),b.X,b.Z]
 for(let j=q.length-2;j>0;j-=2)if(q[j]===q[j-2]&&q[j+1]===q[j-1])q.splice(j,2)
 return q
}
function line([oid,part,k,...p]){
 const totals=stats.lines[k]??={}
 if(busType.has(k))return busStripe(oid,part,k,p,totals)
 if(['J','A4','D','D1'].includes(k)){
  p=trimBar(p)
  if(!p)return count(totals,'kerb')
 }
 let distance=0,dots=0,match=0
 for(let j=2;j<p.length;j+=2){
  const x=p[j-2]*.1,z=p[j-1]*.1,dx=p[j]*.1-x,dz=p[j+1]*.1-z,l=hypot(dx,dz)
  if(!l||l>110||distance+l>235)return count(totals,'length')
  distance+=l
  const n=ceil(l/.91)
  for(let i=0;i<=n;i++){
   const X=x+dx*i/n,Z=z+dz*i/n
   let best=Infinity,angle
   for(const [id,a,b,u,v,len,h,y]of segments(X,Z)){
    if(h||y)continue
    const w=db.roads[id]
    const t=(X-a)*u+(Z-b)*v
    const side=abs((X-a)*v-(Z-b)*u)
    if(t<-.16||t>len+.16||side>w[1]*.05-.11)continue
    if(side>=best)continue
    best=side;angle=abs(dx*u+dz*v)/l
   }
   if(!Number.isFinite(best))return count(totals,'unpaved')
   if(angle<.58)match+=l/(n+1)
   dots+=l/(n+1)
  }
 }
 // A J line along an expressway shoulder is not a stop bar. Likewise
 // never draw a bus lane or its red extension on a normal carriageway.
 if(k==='J'&&(distance<2.3||distance>28||match<dots*.71))return count(totals,'shoulder')
 if(distance<.5)return count(totals,'length')
 const key=cell(p[0]*.1,p[1]*.1)
 if(!tiles.has(key))return count(totals,'outside')
 if(!groups.has(key))groups.set(key,{trace:[key],lineage:[key]})
 for(let j=p.length-1;j>=2;j--)p[j]-=p[j-2]
 const {trace,lineage}=groups.get(key)
 trace.push(strokes.indexOf(k),p.length/2,...p)
 lineage.push(oid,part)
 count(totals,'accepted')
}
for(const row of read('lines'))line(row)
const listed=[...groups.entries()].sort(([a],[b])=>a-b).map(([,q])=>q)
console.log('Tiles',listed.length,stats.lines)
const bus=[],busId=[]
for(const [road,runs]of [...reserved].sort(([a],[b])=>a-b)){
 runs.sort((a,b)=>a.lo-b.lo)
 bus.push([road,...runs.flatMap(r=>[r.lo,r.hi,strokes.indexOf(r.k)])])
 busId.push([road,...runs.flatMap(r=>[r.oid,r.part])])
}
// A dotted line is a turning break, not a public through lane. Bind
// it to a specific permitted turn in the unreserved street graph.
// Crossings are available even when a device omits decorative markings.
const ordinary=[Date.UTC(2026,11,21,7),Date.UTC(2026,11,20,12)].map(now=>
 routeOptions({mode:'car',now,local:true}))
const turns=[]
for(const [key,runs]of [...reserved].sort(([a],[b])=>a-b)){
 const id=abs(key)-1,w=db.roads[id],m=Math.sign(key)
 const periods=ordinary.filter(o=>wayOpen(w,m,o)&&openLanes(w,m,o)&1)
 if(!periods.length)continue
 const walk=runs.map(r=>({...r,start:m>0?r.lo:round(w[7]*10)-r.hi,
  end:m>0?r.hi:round(w[7]*10)-r.lo}))
 let t=0
 for(let j=m>0?graph.base[id]:graph.base[id+1]-1;j>=graph.base[id]&&j<graph.base[id+1];j+=2*m){
  const a=graph.arc(j)
  t+=a.l
  const end=round(t*10)
  const gap=walk.find(r=>(r.k==='A1'||r.k==='A6')&&r.start<=end-60&&
   r.end>=end-135&&r.end-r.start>=60&&!walk.some(q=>
    (q.k==='Q'||q.k==='L')&&q.start>=r.end&&q.start<end-5))
  if(!gap)continue
  const exits=new Set()
  for(const o of periods)nextArcs(graph,a,advanceTurn(0,id),o,(b,ctx,mask,h)=>{
   if(b.w!==w&&mask===1&&h<=-.24&&h>=-2.38)exits.add((b.id+1)*b.m)
  })
  for(const exit of exits)turns.push([key,a.to,exit,gap.oid,gap.part])
 }
}
const body='// LTA LaneMarkings (Singapore Open Data Licence), OSM contributors (ODbL).\n'+
 '// Generated by qa/roads-markings.mjs. Left turn only at a dotted break.\n'+
 'export const busOpenings='+JSON.stringify(turns.map(r=>r.slice(0,3)))+'\n'
writeFileSync(join(folder,'sg-bus-openings.js'),body)
console.log('Bus turn openings',turns.length)
const data=[1,ribbons,listed.map(q=>q.trace),bus]
assert(validMarkings(data))
save('markings.bin',data)
save('roads-markings.json.gz',{date:'2026-12-26',source:'LTA Singapore Open Data Licence, OSM contributors ODbL 1.0',
 stats,roads:roadIds,tiles:listed.map(q=>q.lineage),bus:busId,turns})

// The sign register stores position, type and facing, not the printed
// destinations. Use the original OSM junction, its connected arms and
// downstream tags for the wording. Choose a safe site before baking.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {tiles,cell,inBlock} from '../dist/sg-net.js'
import {roadGraph,nextArcs} from '../dist/sg-directions.js'
import {advanceTurn,wayOpen,routeOptions} from '../dist/sg-rights.js'
import {edgeIndex} from '../dist/sg-road.js'
import {prepareBusway,coachPath} from '../dist/sg-busway.js'
const {min,max,abs,sin,cos,atan2,hypot,round,PI}=Math
const folder=process.argv[2]
assert(folder)
const read=p=>JSON.parse(gunzipSync(readFileSync(p)))
const {ways,nodes}=read('qa/roads-motorway-nodes.json.gz')
const before=new Map(read('qa/roads-exit-history.json.gz').nodes.map(([node,p,q])=>[node,[p,q]]))
const raw=read(join(folder,'sign-observations.json.gz')).signs
const advance=new Set([3313,3396,3387,3065,3243,3477,3481,3322,3389,3390])
const signs=raw.filter(p=>p[4]!=null&&(p[1]===3072||advance.has(p[1])))
const opts=routeOptions({mode:'car',now:Date.UTC(2026,11,21,12)})
const g=roadGraph()
prepareBusway()
// Same direction as the numbered exit, with the declared source of each
// wording. Where a link has no destination of its own use the downstream
// link, only if it is reachable by a short continuous forward traversal.
const extra=new Map([
 [25455304,[39,'destination:ref']],[133662042,[49175]],[133745582,[1490,'destination:ref']],
 [135079181,[139438,'destination',2446]],[137481583,[3030]],[139642645,[118847,'destination:ref']],
 [139686954,[2435]],[139696267,[29,'destination:ref']],[139701133,[3944,'destination:ref']],
 [139743964,[4514,'destination:ref']],[148145984,[34,'destination:ref']],[148997038,[26,'destination:ref']],
 [158044158,[7909,'destination',7908]],[158046300,[28,'destination:ref']],[158067317,[101268,'destination:ref']],
 [158067840,[33]],[243494149,[59387,'destination:ref']],[244985683,[61259]],
 [567844782,[7167]],[568465418,[90086,'destination:ref']],[626489000,[4347,'name']],
 [1110671989,[31037]],[1363487255,[16530]],[1492343905,[128107,'name',131605]],
 [1541260094,[1261]],[2674754115,[12827]],[2706536622,[4085]],
 [6064305393,[2233,'destination:ref']],[6309963192,[110518]],[6605064339,[104244]],
 [6698118574,[106056]],[13119320371,[138886,'destination',91565]]
])
const none=new Map([
 [10796879481,'companion'],[10796929257,'companion'],[5726594740,'noSplit'],[566531297,'merge'],
 [391224424,'unresolvedRef']
])
const move=(a,context=advanceTurn(0,a.id))=>{
 const list=[]
 nextArcs(g,a,context,opts,(b,h,mask,angle)=>list.push({b,h,mask,angle}))
 return list.sort((l,r)=>l.angle-r.angle)
}
const get=(id,k)=>ways[id]?.[1][k]??(k==='name'?db.names[db.roads[id][4]]:db.roads[id].sg[5])
function follow(arm,target){
 const queue=[[arm,0]],seen=new Set()
 while(queue.length){
  const [p,d]=queue.shift()
  if(p.b.id===target)return round(d*10)
  if(d>600||seen.has(p.b.i))continue
  seen.add(p.b.i)
  for(const next of move(p.b,p.h))queue.push([next,d+p.b.l])
 }
 throw Error('Disconnected legend '+[arm.b.id,target])
}
function exitRecord([oid,x,z,tags,incident]){
 const [old,recent]=before.get(oid)
 const record={oid,x,z,ref:tags.ref||'',old:old?old[0]+1:0,recent:recent?recent[0]+1:0}
 const cases=[]
 for(const [id,j]of incident){
  if(!j||!wayOpen(db.roads[id],1,opts))continue
  const a=g.arc(g.base[id]+j-2),arms=move(a)
  if(arms.length===2)cases.push({a,arms})
 }
 if(!cases.length){
  const reason=none.get(oid)
  assert(reason)
  return {...record,reason,related:reason==='companion'?1363487255:0}
 }
 assert.equal(cases.length,1)
 const [{a,arms}]=cases
 const code=ways[a.id][1].ref||({98226:'KPE',119315:'ECP'})[a.id]||''
 Object.assign(record,{approach:a.i,code,arms:arms.map(({b,mask})=>[b.i,b.id,mask])})
 if(!tags.ref){
  const kind=ways[a.id][1].highway
  return {...record,reason:tags.noref==='yes'?'noref':none.get(oid)||
   (kind==='motorway_link'?'rampFork':'feeder')}
 }
 const [id,tag='destination',target=id]=extra.get(oid)||[recent?.[2]]
 const index=arms.findIndex(p=>p.b.id===id)
 assert(index>=0,'unmatched '+[oid,id])
 const selected=arms[index]
 const names=[...new Set(get(target,tag)?.split(/[;|]/).map(v=>v.trim()).filter(Boolean))]
 assert(names.length,'unlabelled '+[oid,id])
 const after=follow(selected,target)
 Object.assign(record,{exit:id,side:index?1:-1,mask:selected.mask,wording:[target,tag,after],names})
 return record
}
const records=nodes.map(exitRecord)
const active=records.filter(q=>q.exit!=null)
const decisions=new Set(active.map(q=>q.approach))
assert.equal(active.length,216)
assert.equal(new Set(active.map(q=>[q.code,q.approach,q.exit,q.ref].join('/'))).size,active.length)
function earlier(a){
 const choices=[]
 for(let i=g.first[a.i^1];i;i=g.next[i]){
  if(i===a.i)continue
  const b=g.arc(i^1)
  if(!wayOpen(b.w,b.m,opts)||b.w[0]>2)continue
  if(!move(b).some(q=>q.b.i===a.i))continue
  const dot=a.u*b.u+a.v*b.v
  if(dot<.64)continue
  const rank=dot+(b.id===a.id?4:0)+(a.w[4]&&b.w[4]===a.w[4]?2:0)+(b.w[3]&8?0:.4)
  choices.push([rank,b])
 }
 return choices.sort(([x],[y])=>y-x)[0]?.[1]
}
function upstream(q){
 let a=g.arc(q.approach),length=0,limit=Infinity
 const path=[]
 while(a&&length<500&&path.length<120){
  if(path.length&&decisions.has(a.i))limit=min(limit,length)
  path.push([a,length])
  length+=a.l
  a=earlier(a)
 }
 return {path,limit}
}
function elevation(a,t){
 const w=a.w
 if(!w.deck&&!w.b1Level)return 0
 const d=(w.offsets[min(a.from,a.to)/2]||0)+(a.m>0?t:a.l-t)
 if(!w.deck)return w.b1Level(d)
 const s=w.deck.find(f=>f[8]+f[5]>=d)||w.deck.at(-1)
 return s[6]+(s[7]-s[6])*min(1,max(0,(d-s[8])/s[5]))
}
const pose=(a,t)=>({id:a.id,i:a.i,t,x:a.x+a.u*t,z:a.z+a.v*t,u:a.u,v:a.v,
 h:atan2(a.u,-a.v),y:elevation(a,t),edge:a.w[1]*.05})
function sample(path,n){
 for(const [a,end]of path){
  if(end+a.l<n||a.l<.1)continue
  return pose(a,end+a.l-n)
 }
}
function references(q,path){
 const result=[]
 for(const row of signs){
  const [oid,code,X,Z,head]=row
  const h=head*PI/1800,x=X*.1,z=Z*.1
  if(hypot(x-q.x*.1,z-q.z*.1)>530)continue
  let best
  for(const [a,end]of path){
   const t=min(a.l,max(0,(x-a.x)*a.u+(z-a.z)*a.v))
   const dx=x-a.x-a.u*t,dz=z-a.z-a.v*t
   const gap=hypot(dx,dz),r=dz*a.u-dx*a.v
   const dot=a.u*sin(h)-a.v*cos(h)
   if(dot<.78||gap>a.w[1]*.05+6.5||best&&gap>=best.gap)continue
   if((code===3155||code===3396||code===3387)&&q.side>0)continue
   if((code===3072||code===3396)&&q.side*r<-.5)continue
   best={gap,d:end+a.l-t,r,dot}
  }
  if(best)result.push([...row,round(best.d*10),round(best.r*10),round(best.dot*1000)])
 }
 return result.sort((a,b)=>a[5]-b[5])
}
// Junctions where distance along a different carriageway would give the
// wrong ordering. A through driver must meet these boards in fork order.
const occupied=[]
const crossing=new Map()
function blockers(p){
 const k=cell(p.x,p.z)
 if(!tiles.has(k))return
 if(!crossing.has(k))crossing.set(k,edgeIndex(tiles.get(k)))
 return crossing.get(k)
}
const world=(p,r)=>[p.x-p.v*r,p.z+p.u*r]
function surfaceMount(p,q){
 const paved=blockers(p)
 if(!paved)return null
 const shell=p.y<=-5.45&&db.roads[p.id].tunnel
 if(shell&&p.edge>=3.18)return [0,q.side*max(0,p.edge-3.41),'tunnel']
 if(p.y<-.1)return null
 // Keep the panel over the eligible lane group. The support may stand
 // on the other verge, independently of the arrow on the panel.
 const cx=q.side*max(0,p.edge-2.86)
 for(let a=cx-2.86;a<=cx+2.9;a+=.35){
  const [x,z]=world(p,a)
  if(paved(-1,x,p.y+5.7,z,.36,p.y+8.75)||inBlock(x,z,p.y+5.7)||inBlock(x,z,p.y+8.6))return null
 }
 const bridge=p.y>.6
 for(const d of [q.side,-q.side])for(const margin of bridge?[.36]:[1.25,2.15,3.08,4.36,5.6]){
  const r=d*(p.edge+margin),[x,z]=world(p,r)
  const pad=bridge?.29:.72
  if(paved(-1,x,p.y,z,pad,p.y+7.6)||coachPath(x,z,.6))continue
  let clear=true
  for(let y=0;y<=7.66;y+=.95)if(inBlock(x,z,p.y+y))clear=false
  const start=min(cx-2.88,r),end=max(cx+2.88,r)
  for(let a=start;a<end;a+=.42){
   const [x,z]=world(p,a)
   if(paved(-1,x,p.y+7.14,z,.25,p.y+7.56)||inBlock(x,z,p.y+7.3))clear=false
  }
  if(clear)return [r,cx,bridge?'parapet':d===q.side?'near':'far']
 }
 return null
}
const pin=(p,n,r,cx,m,oid)=>[p.id,p.i,round(p.t*1000),round(n*10),round(p.x*1000),round(p.z*1000),
 round(p.y*1000),round(p.h*1e6),round(r*1000),round(cx*1000),m,oid||0]
function select(q,path,limit){
 const options=[]
 // The registry does not give the number on an advance sign. Use its
 // station only on the same directed approach and inside the previous
 // decision point. Keep the nominal distance a multiple of 25 metres.
 // The advance plate may follow an earlier exit marker. Allow the
 // marker at 14 m and a further 25 m before this board. This separates
 // KPE 1 and 1A in the same tunnel, the closest pair (89.121 m).
 const available=limit-39
 for(const [oid,code,,,,dm]of q.refs){
  if(!advance.has(code)||dm<715||dm>4540||dm*.1>available+12.5)continue
  options.push([round(dm/250)*25,oid])
 }
 options.sort(([a],[b])=>abs(a-300)-abs(b-300))
 for(const n of [300,250,200,350,150,400,100,450,125,175,225,275,325,375,425,75,50]){
  if(n<=available)options.push([n,0])
 }
 const rejected={}
 function reject(what){rejected[what]=(rejected[what]||0)+1}
 q.attempts=rejected
 const tested=new Set()
 for(const [n,oid]of options){
  if(tested.has(n)||n>available)continue
  tested.add(n)
  const p=sample(path,n)
  if(!p){reject('noRoute');continue}
  if(occupied.some(r=>hypot(p.x-r.x,p.z-r.z)<46&&abs(p.y-r.y)<2&&p.u*r.u+p.v*r.v>.1)){
   reject('adjacent');continue
  }
  const m=surfaceMount(p,q)
  if(!m){reject('mount');continue}
  occupied.push(p)
  return pin(p,n,...m,oid)
 }
 return null
}
function ramp(q){
 const a=g.arc(q.approach),first=move(a).find(r=>r.b.id===q.exit)
 let at=first,d=0
 const segments=[]
 while(at&&d<155&&segments.length<40){
  const {b,h}=at
  segments.push([b,d])
  d+=b.l
  const options=move(b,h)
  if(options.length>1||!options[0]||options[0].b.w[0]>2)break
  at=options[0]
 }
 return segments
}
function confirm(q){
 const seg=ramp(q),markers=[]
 for(const row of signs){
  const [oid,code,X,Z,head]=row
  if(code!==3072||hypot(q.x-X,q.z-Z)>1600)continue
  const h=head*PI/1800
  let best
  for(const [a,d]of seg){
   const t=min(a.l,max(0,(X*.1-a.x)*a.u+(Z*.1-a.z)*a.v)),p=pose(a,t)
   const dot=a.u*sin(h)-a.v*cos(h),dx=X*.1-p.x,dz=Z*.1-p.z
   const gap=hypot(dx,dz),r=dz*p.u-dx*p.v
   if(dot<.78||gap>p.edge+5.5||best&&gap>best.gap)continue
   best={row:[...row,round((d+t)*10),round(r*10),round(dot*1000)],gap}
  }
  if(best)markers.push(best.row)
 }
 q.markers=markers
 const options=markers.map(([oid,,,,,dm,r])=>[dm*.1,Math.sign(r)||q.side,oid])
 // Preserve the tested 854e post and both ends of the full 2.27 m face.
 if(q.exit===3987)options.unshift([14,-1,0])
 for(const n of [14,20,25,32,40,50,63,75,90,105,120,8,4,0]){
  for(const d of [q.side,-q.side])options.push([n,d,0])
 }
 for(const [n,d,oid]of options){
  const hit=seg.find(([a,s])=>a.l>.01&&s<=n&&s+a.l>=n)
  if(!hit)continue
  const p=pose(hit[0],n-hit[1]),paved=blockers(p)
  if(!paved||p.y<-.1||p.y>.6)continue
  // A five-centimetre lateral adjustment can retain the surveyed
  // station between two carriageways without losing edge clearance.
  for(const extra of [1.8,2.24,2.85,3.5])for(const shift of [0,-.05,.05]){
   const r=d*(p.edge+extra)+shift
   let clear=true
   // Include both outer edges. Stepping from -1.14 in 14 cm
   // increments stopped 35 mm short of the 854e-side face at PIE 8A.
   for(let k=-30;k<=30;k++){
    const [X,Z]=world(p,r+1.14*k/30),x=X-p.u*.09,z=Z-p.v*.09
    if(paved(-1,x,p.y,z,.5,p.y+4)||coachPath(x,z,1.75)||
     inBlock(x,z,p.y)||inBlock(x,z,p.y+3.5))clear=false
   }
   if(clear)return pin(p,n,r,r,'marker',oid)
  }
 }
 // Narrow bridges and bores have no roadside space. A confirmation
 // plate may sit above the exit lane only if the entire width clears.
 for(const [n,d,oid]of options){
  if(n<6)continue
  const hit=seg.find(([a,s])=>a.l>.01&&s<=n&&s+a.l>=n)
  if(!hit)continue
  const p=pose(hit[0],n-hit[1]),paved=blockers(p)
  if(!paved)continue
  const bore=p.y<=-5.45&&hit[0].w.tunnel
  if(bore&&p.edge>1.23)return pin(p,n,0,0,'bore',oid)
  if(p.y<-.1)continue
  const bridge=p.y>.6,r=d*(p.edge+(bridge?.36:1.2)),pad=bridge?.29:.68
  const [px,pz]=world(p,r)
  if(paved(-1,px,p.y,pz,pad,p.y+6.11)||coachPath(px,pz,.65))continue
  let clear=true
  for(let h=0;h<=6;h++)if(inBlock(px,pz,p.y+h))clear=false
  const cx=d*max(0,p.edge-1.18)
  for(let a=min(r,cx-1.2);a<=max(r,cx+1.2);a+=.24){
   const [x,z]=world(p,a)
   if(paved(-1,x,p.y+5.1,z,.31,p.y+6.11)||inBlock(x,z,p.y+5.55))clear=false
  }
  if(clear)return pin(p,n,r,cx,'over',oid)
 }
 return null
}
const by=field=>Object.fromEntries([...new Set(records.map(field))].map(k=>[k,records.filter(q=>field(q)===k).length]))
for(const q of active){
 const {path,limit}=upstream(q)
 q.refs=references(q,path)
 q.limit=Number.isFinite(limit)?round(limit*10):0
 q.advance=select(q,path,limit)
 q.confirm=confirm(q)
 if(!q.advance||!q.recent||q.old===1||q.recent===1||q.side>0)
  console.log(q.oid,q.code,q.ref,q.exit,q.names.slice(0,2).join(';'),q.side,'limit',q.limit,
   q.advance?.slice(3).filter((_,i)=>[0,7,8].includes(i)).join()||'none',q.confirm?.[3]??'-',q.attempts)
}
console.log('summary',by(q=>q.advance?.[10]??q.reason??'none'))
console.log('advances',active.filter(q=>q.advance).length,'markers',active.filter(q=>q.confirm).length,
 'LTA',active.filter(q=>q.advance?.at(-1)).length,active.filter(q=>q.confirm?.at(-1)).length)
writeFileSync(join(folder,'exit-trace.json'),JSON.stringify(records))
console.log('confirmations',by(q=>q.confirm?.[10]??(q.advance?'none':'omitted')))
const compact=pin=>pin&&[pin[0],...pin.slice(4,11)]
const table=active.map(q=>[
 q.x,q.z,q.code,q.ref,q.side,q.exit,q.mask,q.names.slice(0,2),q.advance?.[3]*.1,
 compact(q.advance),compact(q.confirm)
])
const banner='// Singapore exits. © OpenStreetMap contributors, ODbL 1.0. Contains LTA sign data under the Singapore Open Data Licence.\n'
writeFileSync(join(folder,'sg-exit-data.js'),banner+'export const exitSites=[\n'+table.map(q=>' '+JSON.stringify(q)).join(',\n')+'\n]\n')
writeFileSync(join(folder,'roads-exits.json.gz'),gzipSync(JSON.stringify(records),{level:9}))

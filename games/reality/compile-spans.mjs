// Build the walking surface separately from the motor lanes. OSM layer
// gives the stacking order. All rises and cross sections are estimates.
import {tunnelHeight} from './dist/sg-grades.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {indexData,nearby,inBlock} from './dist/sg-net.js'
import {createCanvas} from '@napi-rs/canvas'

const {round,min,max,hypot,abs,ceil}=Math
const directory=process.argv[2]
assert(directory,'Usage: node compile-spans.mjs <work directory>')
const read=f=>JSON.parse(gunzipSync(readFileSync(f)))
const {timestamp,spans,stairs,links}=read(join(directory,'walkways.json.gz'))
const raw=k=>read('dist/sg/'+k+'.bin')
globalThis.document={getElementById(){},createElement:()=>createCanvas(1,1)}
const {masks}=await import('./dist/sg-world.js')
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),masks,raw('streets'),raw('volumes'))
const foot=raw('streets')[3]
const meters=a=>a.map(x=>x*.1)
const paths=new Map(),node=new Map(),clusters=new Map()
// Sheltered connection between the two Jurong East platforms and the
// MRT walkway. The individual OSM links omit the roof tag.
const covered=new Set([880986672,1500207412,880986675,1230580888])
const flags=(t,osm)=>(t.covered==='yes'||covered.has(osm)?1:0)|(t.lit==='yes'?2:0)|(t.foot==='no'?4:0)
const width=(t,fallback)=>round(10*max(1.2,min(4,parseFloat(t.width)||fallback)))
// Clip an edge to the swept pavement. Keep both heights at the crossing
// to handle roads which change grade under a long diagonal footbridge.
function crossings(p,pad,fn){
 for(let i=2;i<p.length;i+=2){
  const x=p[i-2],z=p[i-1],a=p[i]-x,b=p[i+1]-z
  nearby(x+a*.5,z+b*.5,o=>{
   for(const s of o.r){
    const [id,X,Z,u,v,len,y,end]=s
    const w=db.roads[id]
    if(w[0]>6||!w.tunnel&&min(y,end)<-.01)continue
    const d=(x-X)*u+(z-Z)*v,f=(z-Z)*u-(x-X)*v,c=a*u+b*v,e=b*u-a*v
    const side=w[1]*.05+pad
    if(max(d,d+c)<-pad||min(d,d+c)>len+pad||min(f,f+e)>side||max(f,f+e)<-side)continue
    let lo=0,hi=1
    if(abs(c)>.00001){
     const j=(-pad-d)/c,k=(len+pad-d)/c
     lo=max(lo,min(j,k));hi=min(hi,max(j,k))
    }
    if(abs(e)>.00001){
     const j=(-side-f)/e,k=(side-f)/e
     lo=max(lo,min(j,k));hi=min(hi,max(j,k))
    }
    if(hi<=lo)continue
    const at=t=>y+(end-y)*max(0,min(1,(d+c*t)/len))
    // The deck still has to clear vehicles on an open ramp. A fully
    // covered tunnel has its own roof, below the ground-level landing.
    const high=max(at(lo),at(hi))
    if(w.tunnel&&high< -tunnelHeight(w,s)-.71)continue
    fn(id,w[6],min(at(lo),at(hi)),high,i,lo,hi)
   }
  },ceil((hypot(a,b)*.5+90)/240))
 }
}
for(const [k,[osm,nn,t]] of Object.entries(spans)){
 const id=+k,src=foot[id]
 assert(src[0]===3&&src[1].length===2*nn.length)
 const p=meters(src[1]),gap=width(t,t.highway==='cycleway'?3:2.6)
 const meta={id,osm,p,nn,gap,bits:flags(t,osm),layer:+t.layer||1,edges:[]}
 for(const n of nn){
  let adj=node.get(n)
  if(!adj)node.set(n,adj=[])
  adj.push(meta)
 }
 paths.set(id,meta)
}
for(const path of paths.values()){
 if(path.group)continue
 const group={id:path.id,items:[path],bottom:0,top:Infinity,over:new Set(),under:new Set(),unresolved:new Set()}
 clusters.set(path.id,group);path.group=group
 for(const part of group.items){
  for(const n of part.nn)for(const e of node.get(n))if(!e.group){
   e.group=group;group.items.push(e)
  }
  crossings(part.p,part.gap*.05+.22,(id,layer,low,high)=>{
   // A bridge designation over a stream need not mean a raised carriageway.
   // The PIE cycleway changes from layer 1 to 2 at a shared node
   // under the same ramp. The ECP beside Rhu Cross runs over the paths.
   const overhead=(layer>part.layer||id===8105||id===138009||id===112389)&&low>=4.5
   part.edges.push([id,overhead?1:0,round(low*100),round(high*100)])
   if(overhead){
    group.under.add(id)
    group.top=min(group.top,low-1.02-(part.bits&1?2.76:2.18))
   }else{
    group.over.add(id)
    group.bottom=max(group.bottom,high+6.32)
    if(layer>part.layer&&low>1.3)group.unresolved.add(id)
   }
  })
 }
}
function distance(p){
 const d=[0]
 for(let i=2;i<p.length;i+=2)d.push(d.at(-1)+hypot(p[i]-p[i-2],p[i+1]-p[i-1]))
 return d
}
const flights=[]
for(let [id,nn,t,points] of stairs){
 if(t.foot==='no')continue
 const a=node.get(nn[0])?.[0],b=node.get(nn.at(-1))?.[0]
 if(!a&&!b)continue
 const start=a?.group,end=b?.group
 if(a)a.group.stair=true
 if(b)b.group.stair=true
 flights.push({id,nn,t,points,start,end})
}
for(const c of clusters.values()){
 // A short bridge connecting a stair and a kerb is a landing over a drain.
 // A flight with no intersecting road is left at the lower landing.
 const base=c.over.size?c.bottom:c.under.size?min(c.top,1.35):.15
 c.h=max(15,ceil(base*100-.0001))
 if(c.h>round(c.top*100))for(const id of c.under)c.unresolved.add(id)
}
const rows=[],stairsOut=[],rejected=[],details=[]
for(const {id,osm,gap,bits,layer,group,edges} of paths.values()){
 rows.push([id,group.h,gap,bits])
 details.push([id,osm,layer,group.id,group.h,edges])
}
for(const {id,nn,t,points:rawPoints,start,end} of flights){
 // The top of the Jurong East flight is above the bus lane. Keep
 // the last 2.8 m level, then descend fully inside the concourse.
 const points=rawPoints.slice(),landing=[]
 if(id===1230580888){
  assert.deepEqual(points,[-87862,20064,-87752,19988])
  landing.push(...points.splice(-2,2,-87775,20004))
 }
 // At the other end of the bridge, finish the climb before the
 // transverse deck so its 38 cm edge beam cannot cut across the steps.
 if(id===880986675){
  assert.deepEqual(points,[-87601,19700,-87760,19513])
  landing.push(...points.splice(0,2,-87613,19686))
 }
 const p=meters(points),d=distance(p),len=d.at(-1)
 const from=start?.h??0,to=end?.h??0,rise=abs(from-to)*.01
 const gap=width(t,1.9)
 if(rise<.6||len<rise*1.07||len>75){
  rejected.push([id,'grade']);continue
 }
 if(!start&&!links[nn[0]]||!end&&!links[nn.at(-1)]){
  rejected.push([id,'landing']);continue
 }
 let hit=false
 crossings(p,gap*.05+.23,(way,l,low,high,i,lo,hi)=>{
  const y=u=>(from+(to-from)*(d[i/2-1]+(d[i/2]-d[i/2-1])*u)/len)*.01
  if(max(y(lo),y(hi))+.25>low&&min(y(lo),y(hi))<high+6.24)hit=true
 })
 if(hit){rejected.push([id,'road']);continue}
 for(let j=1;j<d.length;j++){
  const n=ceil((d[j]-d[j-1])*3)
  for(let k=0;k<=n;k++){
   const at=k/n,x=p[j*2-2]*(1-at)+p[j*2]*at,z=p[j*2-1]*(1-at)+p[j*2+1]*at
   const y=(from+(to-from)*(d[j-1]+at*(d[j]-d[j-1]))/len)*.01
   if(inBlock(x,z,y))hit=true
  }
 }
 if(hit){rejected.push([id,'wall']);continue}
 const tagged=Number(t.step_count)
 const count=tagged>=rise*4&&tagged<=rise*9?tagged:ceil(rise/.164)
 stairsOut.push([id,from,to,gap,flags(t,id),count,points,...landing])
}
const review=[...clusters.values()].filter(g=>g.unresolved.size)
 .map(g=>[g.id,g.h,round(g.top*100),[...g.unresolved]])
const report={timestamp,details,review,rejected}
console.log('Paths',rows.length,'groups',clusters.size,'over roads',rows.filter(r=>r[1]>600).length)
console.log('Stairs',flights.length,stairsOut.length,'issues',review.length,review.slice(0,15))
console.log('HarbourFront',rows.find(r=>r[0]===37),stairsOut.filter(r=>[166563023,469423275,681732972].includes(r[0])))
const block=rows=>'[\n'+rows.map(a=>JSON.stringify(a)).join(',\n')+'\n]'
const out='// OSM contributors, ODbL 1.0. Generated with compile-spans.mjs.\n'+
 '// Path index, deck cm, width dm, covered/lit/no-foot flags.\n'+
 'export const walkways='+block(rows)+'\n'+
 '// OSM way, start/end cm, width dm, flags, risers, centreline dm.\n'+
 'export const stairways='+block(stairsOut)+'\n'
writeFileSync(join(directory,'sg-walk-data.js'),out)
writeFileSync(join(directory,'footbridges.json.gz'),gzipSync(JSON.stringify(report),{level:9}))

// © OpenStreetMap contributors, ODbL. Fit a grade-separated road profile,
// including the road outside each tag where vehicles enter and emerge.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {indexData,tiles,nearby} from './dist/sg-net.js'
import {busAccess,raisedRoofs,fineGrade} from './dist/sg-grades.js'
import {crossings,decodeRefs} from './qa/crossings.mjs'
const {min,max,abs,hypot,ceil,round}=Math
const dir=process.argv[2]
assert(dir,'Usage: node compile-tunnels.mjs <work directory>')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
const raw=k=>load('sg/'+k+'.bin')
const extra=JSON.parse(gunzipSync(readFileSync('qa/roads-open.json.gz')))
const refs=decodeRefs(load('validation/junctions.json.gz'),extra)
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'),true,false)
assert.equal(refs.length,db.roads.length)
const {roads,names}=db
const ids=new Map(),depth=[],edges=[],lengths=[],lines=[],original=[],capacity=[]
const dot=(ref=0)=>{
 if(ref&&ids.has(ref))return ids.get(ref)
 const i=depth.length
 if(ref)ids.set(ref,i)
 depth.push(0);original.push(0)
 return i
}
function connect(a,b,delta,dl){
 ;(edges[a]??=[]).push(b,delta)
 ;(edges[b]??=[]).push(a,delta)
 ;(lengths[a]??=[]).push(dl)
 ;(lengths[b]??=[]).push(dl)
}
const tunnels=[],spiral=new Set()
for(const [i,r] of refs.entries()){
 const w=roads[i],coords=w[5],v=[dot(r[0])],d=[0]
 const link={v,d,tube:!!(w[3]&4),i}
 lines.push(link)
 if(w[0]>6||w.b1)continue
 if(link.tube)tunnels.push(link)
 let s=0
 // The expressway slip off Magazine Road and the short Create Way
 // connector climb from below grade directly to an elevated road.
 const grade=i===136786||i===114293?.104:i===4025||i===7395?.088:
  busAccess.has(i)?.092:w[0]===6?.156:w[0]<2?.069:.086
 if(w.deck)original[v[0]]=w.deck[0][6]
 for(let j=1;j<r.length;j++){
  const len=hypot(coords[2*j]-coords[2*j-2],coords[2*j+1]-coords[2*j-1])
  if(len<.02)continue
  const n=ceil(len/(w[0]===6&&!w.deck||fineGrade(i)?3:13)),dl=len/n
  for(let k=1;k<=n;k++){
   const a=v.at(-1),b=dot(k===n?r[j]:null)
   if(w.deck)original[b]=w.deck[v.length-1][7]
   // The short return around Amber Close crosses its own feeder
   // three times. A more gradual transition would hit the upper lane.
   if([135641,112580,135630,124264].includes(i)){spiral.add(a);spiral.add(b)}
   connect(a,b,max(dl*grade,abs(original[b]-original[a])),dl)
   s+=dl;v.push(b);d.push(s)
  }
 }
}
const tests=[],joins=[],tapers=[]
// A turning or merging lane widens into its neighbour before the
// centrelines meet. Resolve these short overlaps on a single slab.
// This imposes no new turn or access permission.
const common=new Map()
function platform(...ranges){
 const refs=ranges.flatMap(([id,a,b])=>lines[id].v.slice(a,b))
 for(const i of refs)common.set(i,refs)
}
// CTE, Magazine Road, KPE and the Marina Coastal Expressway approaches.
platform([138013,-5],[4019,-5])
platform([119554,0,3],[4023,0,3])
platform([9641,0,2],[4025,0,2],[92856,0,2])
platform([16938,19],[9384,30])
platform([8245,0,4],[14025,0,4])
platform([98221,-2],[55676,-3])
// Shorter joins on access roads, including Create Way and Mandai Lake.
platform([136786,0,2],[136787,0])
platform([139139,0,4],[130607,-3])
// The two short driveways leave the outer edge of the Zoo turnaround.
// Continue the slab across the full sweep of the coach before climbing.
platform([137743,0,5])
platform([137742,-5])
platform([140982,0],[140972,0,2])
platform([141362,0],[141265,-6])
platform([137477,0,3],[72253,1,5])
platform([142680,11,14],[142681,0,2])
platform([133053,0,3],[133054,-2])
// Flat turn landings and the paired entrance and return driveway.
platform([136611,11,19])
platform([142790,1],[142791,0,7],[117609,-2],[142793,-2])
platform([133736,7,10])
platform([112580,2,5])
platform([112580,9,12])
// Keep the vertical curve in the approaches to these two very short
// hairpins. A single sample cannot absorb the full change in gradient.
const bends=new Set([...lines[133736].v.slice(1,8),...lines[136611].v.slice(6,25)])
function overlap(i,j,a,b){
 const common=refs[i].filter(n=>refs[j].includes(n))
 if(!common.length)return Infinity
 return min(...common.map(n=>abs(lines[i].d[lines[i].v.indexOf(ids.get(n))]-a)+abs(lines[j].d[lines[j].v.indexOf(ids.get(n))]-b)))
}
function nodes(i,at,reach){
 const {d,v}=lines[i]
 let left=0,right=d.length-1
 while(left+1<right&&d[left+1]<at-reach)left++
 while(right>left+1&&d[right-1]>at+reach)right--
 return v.slice(left,right+1)
}
const counts=crossings(db,tiles,nearby,refs,(type,t)=>{
 if(type==='join'){joins.push(t);return}
 if(type!=='tunnels')return
 let {i,j,priority,a,b,di,dj,y,Y}=t
 if(priority>0||priority===0&&!(roads[i][3]&4)){
  ;[i,j]=[j,i];[a,b]=[b,a];[di,dj]=[dj,di];[y,Y]=[Y,y]
 }
 const dist=overlap(i,j,a,b)
 const x=round(t.X*10),z=round(t.Z*10)
 const taper=dist<1||(i===2234&&j===2414)
 if(taper)tapers.push([i,j,x,z,round(dist*10)])
 // Near-parallel tangents on a helical driveway can project farther
 // than the circumference of the whole turn. Stop before the next turn.
 const arc=roads[i][0]===6?dist*.12:Infinity
 if(i===136249&&j===129526){
  // The spiral ends just past the crossing. Extend the lower landing
  // to the end of the turn, across the full width of the upper deck.
  const line=lines[i],lower=nodes(i,a,min(di,arc))
  tests.push({i,j,lower:line.v.slice(line.v.indexOf(lower[0])),upper:nodes(j,b,min(dj,arc)),a,b,X:x,Z:z,y,Y,taper})
  return
 }
 tests.push({i,j,lower:nodes(i,a,min(di,arc)),upper:nodes(j,b,min(dj,arc)),a,b,X:x,Z:z,y,Y,taper})
})
// Existing bridge heights are the upper boundary on how far a nearby
// entrance can descend. Propagate that constraint to the approach.
const rim=[]
for(let i=0;i<original.length;i++){
 depth[i]=-original[i]
 if(original[i]>.0001){capacity[i]=-original[i];rim.push(i)}
 else capacity[i]=20
}
for(let u=0;u<rim.length;u++){
 const i=rim[u],list=edges[i]
 if(!list)continue
 for(let j=0;j<list.length;j+=2){
  const k=list[j],h=capacity[i]+list[j+1]
  if(capacity[k]<h+.00001)continue
  capacity[k]=h;rim.push(k)
 }
}
function lift(list,value,queue){
 for(const e of list)if(depth[e]<min(capacity[e],value)-.00001){
  depth[e]=min(capacity[e],value);queue.push(e)
 }
}
function spread(q){
 for(let u=0;u<q.length;u++){
  const i=q[u],list=edges[i]
  if(!list)continue
  for(const k of common.get(i)||[])lift([k],depth[i],q)
  for(let j=0;j<list.length;j+=2){
   const k=list[j],step=lengths[i][j>>1]
   let delta=list[j+1]
   // Round the bottom of a descent and hold a broad junction level.
   // A sudden transition from a garage ramp to a flat slab would put
   // the slab inside the front bumper, despite matching at the vertex.
   if(list.length>=6||edges[k].length>=6)delta=min(delta,step*(spiral.has(i)?.046:.018))
   for(let n=0;n<list.length;n+=2){
    if(list[n]===k)continue
    const incoming=(depth[list[n]]-depth[i])/lengths[i][n>>1]
    delta=min(delta,step*((spiral.has(i)?.044:.035)+max(0,incoming)))
   }
   // The bottom transition may not draw the sidewalk and through
   // lanes down with a short driveway. Where the approach is short,
   // shorten the rounding before increasing the designed gradient.
   const bound=depth[i]<=3.35&&limit[i]!==0&&!common.has(i)&&!bends.has(i)?limit[k]??Infinity:Infinity
   const h=min(capacity[k],max(depth[i]-list[j+1],min(depth[i]-delta,bound)))
   if(depth[k]>h-.00001)continue
   depth[k]=h;q.push(k)
  }
 }
}
const queue=[]
// Ramp down into underground car parks along service roads only. A
// driveway does not lower an otherwise level main street outside it.
const street=[],limit=[]
for(const {i,v} of lines)if((roads[i][0]<6||busAccess.has(i))&&!roads[i].b1){
 for(const k of v)if(limit[k]==null){limit[k]=0;street.push(k)}
}
for(let u=0;u<street.length;u++){
 const i=street[u],list=edges[i]
 if(!list)continue
 for(let j=0;j<list.length;j+=2){
  const k=list[j],d=limit[i]+list[j+1]*(spiral.has(i)?1:.78)
  if(d>=3.35||limit[k]!=null&&limit[k]<d+.00001)continue
  limit[k]=d;street.push(k)
 }
}
for(const {i,v,d} of tunnels){
 const w=roads[i]
 if(w[0]===6&&!busAccess.has(i)){
  for(const k of v)lift([k],limit[k]??3.35,queue)
 }else lift(v,raisedRoofs.has(i)?.42:6.45,queue)
}
// Keep the service access beside the platform on the same level as
// the Mandai Lake Road concourse. Both carry layer -1.
lift(lines[140972].v,6.45,queue)
spread(queue)
const required=t=>{
 if(t.taper)return -100
 const top=roads[t.j].b1?-t.Y:max(...t.upper.map(id=>depth[id]))
 return top+(roads[t.i][0]===6&&!busAccess.has(t.i)?2.72:roads[t.i][0]<4?5.72:5.06)
}
for(let step=0;step<32;step++){
 const q=[]
 for(const t of tests){
  if(roads[t.i].b1)continue
  lift(t.lower,required(t),q)
 }
 console.log('Pass',step,q.length)
 if(!q.length)break
 spread(q)
}
const errors=[],raised=[],summary={},rows=[],flat=[],details=[]
for(const t of tests){
 const actual=roads[t.i].b1?-t.y:min(...t.lower.map(id=>depth[id]))
 const need=required(t)
 if(actual<need-.002)errors.push([t.i,t.j,t.X,t.Z,round(need*10),round(actual*10),roads[t.i][0],roads[t.j][0],roads[t.i][6],roads[t.j][6]])
 details.push([t.i,t.j,t.X,t.Z,round(need*1000),round(actual*1000)])
}
for(const {i,tube,v,d} of lines){
 if(v.length<=1)continue
 const w=roads[i],h=v.map(x=>depth[x]),deep=max(...h)
 if(deep<=.0001){if(tube)flat.push(i);continue}
 const group=(tube?'t':'a')+w[0]
 summary[group]=(summary[group]||0)+1
 if(v.some(x=>depth[x]>.001&&original[x]>.001))raised.push([i,names[w[4]],w[0],w[3],round(deep*10),round(max(...v.map(x=>original[x]))*10)])
 rows.push([i,v.map(x=>round(-depth[x]*1000))])
}
console.log('tunnels',tunnels.length,'crossings',counts.tunnels,'unconstrained',flat.length,'changed profiles',rows.length,summary,'conflicting',errors.length,'above grade',raised.length,'seams',joins.length)
console.log('errors',JSON.stringify(errors.slice(0,25)))
console.log('raised',JSON.stringify(raised.slice(0,16)))
console.log('tapers',JSON.stringify(tapers))
if(joins.length)console.log('junctions',JSON.stringify(joins.slice(0,4)))
const data={counts,joins,errors,raised,flat,details,tapers}
assert.deepEqual(errors,[])
assert.deepEqual(raised,[])
assert.deepEqual(joins,[])
assert.deepEqual(flat,[])
writeFileSync(join(dir,'tunnels.json.gz'),gzipSync(JSON.stringify(data),{level:9}))
writeFileSync(join(dir,'sg-tunnel-data.js'),'// © OSM contributors, ODbL. Vertical profiles in mm. See compile-tunnels.mjs.\nexport const tunnels=new Map([\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n])\n')

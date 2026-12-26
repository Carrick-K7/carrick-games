// Constrain the profiles on both sides of each flyover using the complete
// approach graph. No online queries and no change in the route length.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {indexData,tiles,nearby} from './dist/sg-net.js'
import {lowSpans,fineGrade} from './dist/sg-grades.js'
import {crossings,decodeRefs} from './qa/crossings.mjs'
const {min,max,abs,round,ceil,hypot}=Math
const dir=process.argv[2]
assert(dir,'Usage: node compile-decks.mjs <work directory>')
const load=k=>JSON.parse(gunzipSync(readFileSync('dist/'+k)))
const raw=k=>load('sg/'+k+'.bin')
const extra=JSON.parse(gunzipSync(readFileSync('qa/roads-open.json.gz')))
const refs=decodeRefs(load('validation/junctions.json.gz'),extra)
const db=indexData(...['roads','blocks','land','transit','places'].map(raw),[],raw('streets'),raw('volumes'),false)
assert.equal(refs.length,db.roads.length)
const {roads}=db
// Points in metres share an unknown only when their source node matches.
// Insert extra, local samples at the same resolution as elevated strips.
// The 14 m entrance to the car park next to 43902 also connects the
// upper approach to the lower driveway. Apply the same 15.6% ceiling
// used by the short garage ramps in compile-tunnels to this one loop.
const garage=new Set([99441,156561,113492,43905])
const point=new Map(),edges=[],lines=[],level=[],main=new Set()
// Kim Keat Road and Whampoa Drive span canals. The generic crown for
// elevated roads overstates the vertical curve on these short spans.
// Estimated intermediate samples (mm). Retain both shared landings
// and run the usual grade and clearance constraints over the result.
const canals=new Map([[8862,[196]],[8864,[348,304]],[117129,[304,348]]])
function vertex(ref){
 if(ref&&point.has(ref))return point.get(ref)
 const id=level.length
 if(ref)point.set(ref,id)
 level.push(0)
 return id
}
for(let i=0;i<refs.length;i++){
 const w=roads[i],a=w[5],ids=[vertex(refs[i][0])],dist=[0],raw=[w.deck?.[0][6]||0]
 const line={i,ids,dist,raw};lines.push(line)
 if(w[0]>6||w.b1)continue
 level[ids[0]]=max(level[ids[0]],raw[0])
 for(let j=2;j<a.length;j+=2){
  const length=hypot(a[j]-a[j-2],a[j+1]-a[j-1])
  if(length<.02)continue
  const n=ceil(length/(fineGrade(i)?3:13)),step=length/n
  for(let k=1;k<=n;k++){
   const head=ids.at(-1),id=vertex(k===n?refs[i][j/2]:null)
   const y=w.deck?.[ids.length-1]?.[7]||0
   const deck=canals.get(i)
   level[id]=max(level[id],deck&&ids.length<=deck.length?deck[ids.length-1]/1000:y)
   const rise=garage.has(i)?step*.156:step/11
   ;(edges[head]??=[]).push(id,rise,step)
   ;(edges[id]??=[]).push(head,rise,step)
   if(w[0]<6){main.add(head);main.add(id)}
   ids.push(id);dist.push(dist.at(-1)+step);raw.push(y)
  }
 }
 if(w.deck)assert.equal(ids.length,w.deck.length+1)
 if(canals.has(i))assert.equal(canals.get(i).length,ids.length-2)
}
// Lorong 2 Toa Payoh wraps over PIE. Its two 1:11 ramps previously
// ended at horizontal decks in a single joint, grounding a coach on
// its middle axle. Round off each crest, preserving the joint heights,
// shared vertices and the clearance constraints on the road beneath.
const loop=lines[6629].ids
for(const [i,mm]of [[1,5910],[2,6110],[3,6140],[4,5950],[5,5680],
 [-6,5660],[-5,5940],[-4,6140],[-3,6160],[-2,5980]]){
 level[loop.at(i)]=mm/1000
}
// The 854e slip road over PIE has 1.5–5 m vertices. A short cubic
// taper meets 1:11 at the grade break and rejoins the flat span 40 m
// later with zero slope. Endpoints stay shared with both approach ways.
const slip=lines[8958]
for(const [k,s] of slip.dist.entries()){
 const d=min(s,slip.dist.at(-1)-s)
 if(d>0&&d<40)level[slip.ids[k]]+=d/11*(1-d/40)**2
}
// Thomson Rd to PIE. Round the two ends of the raised loop into
// the grade of each ramp while leaving the common endpoints fixed.
for(const i of [8836,3961]){
 const {ids,dist}=lines[i]
 for(const [k,s]of dist.entries()){
  const d=i===8836?s:dist.at(-1)-s
  if(d>0&&d<48)level[ids[k]]+=d/11*(1-d/48)**2
 }
}
// Bukit Batok: the bridge 612900763 starts at the garage above the
// southern bus driveway. The two are nearly parallel, so a centreline
// intersection test cannot detect the clearance at the bottom bend.
const batok=lines[52778]
assert.equal(batok.ids.length,5)
for(const [j,h]of [6.16,6.05,5.56].entries())level[batok.ids[j]]=h
function range(id,x,r){
 const {ids,dist}=lines[id]
 // Include the endpoints of both interpolated strips touched by this
 // crossing. The ramp must start outside the entire lower carriageway.
 let first=0,last=dist.length-1
 while(first+1<last&&dist[first+1]<x-r+.0001)first++
 while(last>first+1&&dist[last-1]>x+r-.0001)last--
 return ids.slice(first,last+1)
}
const clearance=[],joins=[],other=[]
// Approaches whose pavement extends well into the adjoining lane. These
// are height constraints only. No extra turn or node is introduced.
const merges=new Map()
function sharedPaving(...sections){
 const points=sections.flatMap(([i,j,k])=>lines[i].ids.slice(j,k))
 for(const a of points)merges.set(a,points)
}
// Taper of the West Coast Highway slip road and the broad junction
// south of the Woodlands checkpoint, including the far edge of the box.
sharedPaving([4190,0,3],[6123,0,3],[56746,-2])
sharedPaving([7938,0,3],[7935,-3],[11722,-2],[17238,0,2])
// T4 Departure Drive starts immediately beside the T4 Way fork. Until
// their two widths separate, neither pavement can overhang the other.
sharedPaving([32152,1,5],[32155,1],[93137,0,3],[102979,0,3])
// Crossings above the KPE and CTE and the NUS College Link merge.
// The short service connector sits inside the flared Aljunied Road
// verge. Hold the platform out to the end of the overlapping pavement.
sharedPaving([62252,0,1],[62253,0,2],[26079,0],[94031,-2])
sharedPaving([17819,-8],[94699,0],[136751,0,2])
sharedPaving([9631,-4],[15,-3],[121180,0,2])
// KJE exit for Choa Chu Kang Drive. The outside lane of 105525
// becomes 9027 while the other three lanes rise on 16950. Ramp
// centres are only 5 m apart after 11 m of diverging pavement.
sharedPaving([9027,1,3],[16950,1,2])
// At Thomson Rd the first 9.6 m of the slip road lie inside
// the carriageway. Lift both ribbons together before they diverge.
sharedPaving([6628,0,2],[4925,0,2])
// The first bend carries three axles across two consecutive
// strips. Ease onto the bank and off the through carriageway.
level[lines[6628].ids[2]]=1.46
for(const [i,y]of [.94,.552,.185].entries())level[lines[4925].ids[i+2]]=y
// Four short service-road ramps fold back over their own approach. Keep
// sufficient headroom for ordinary cars. Do not route coaches under them.
const counts=crossings(db,tiles,nearby,refs,(type,r)=>{
 if(type==='join'){joins.push(r);return}
 if(type!=='bridges'){
  if(type==='other'&&(roads[r.i].deck||roads[r.j].deck))other.push(r)
  return
 }
 let {i,j,a,b,di,dj,priority}=r
 if(priority<0){[i,j]=[j,i];[a,b]=[b,a];[di,dj]=[dj,di]}
 const upper=range(i,a,di),lower=range(j,b,dj)
 const limit=lowSpans.has(i)&&roads[j][0]===6?2.72:5.5
 clearance.push({i,j,upper,lower,limit,x:round(r.X*10),z:round(r.Z*10),gap:r.y-r.Y,sin:r.sin})
})
function smooth(queue){
 for(let k=0;k<queue.length;k++){
  const from=queue[k],e=edges[from]
  if(!e)continue
  for(let j=0;j<e.length;j+=3){
   const to=e[j],a=edges[to],step=e[j+2]
   // Vertical curves at the foot of a ramp. A 1:11 slope meeting
   // horizontal pavement can put the bumper into the asphalt. Limit
   // the difference between consecutive grades as well as each grade.
   let h=level[from]-e[j+1]
   if((a.length>=9||e.length>=9)&&main.has(from)&&main.has(to))h=max(h,level[from]-step*.029)
   for(let k=0;k<a.length;k+=3){
    if(a[k]===from)continue
    const after=a[k+2]
    h=max(h,(level[from]*after+level[a[k]]*step-.042*step*after)/(step+after))
   }
   if(level[to]+.00001>=h)continue
   level[to]=h;queue.push(to)
  }
  for(const to of merges.get(from)||[]){
   if(level[to]>=level[from])continue
   level[to]=level[from];queue.push(to)
  }
 }
}
const highest=ids=>max(...ids.map(id=>level[id])),lowest=ids=>min(...ids.map(id=>level[id]))
smooth(level.flatMap((h,j)=>h?[j]:[]))
let iterations=0
for(;iterations<36;iterations++){
 const queue=[]
 for(const {upper,lower,limit} of clearance){
  // Enforce the constraint on the millimetres actually shipped.
  if(round(lowest(upper)*1000)-round(highest(lower)*1000)>=round(limit*1000))continue
  const target=highest(lower)+limit+.0006
  for(const id of upper)if(level[id]+.00001<target){
   level[id]=target;queue.push(id)
  }
 }
 console.log('Iteration',iterations,'raised',queue.length)
 if(!queue.length)break
 smooth(queue)
}
const rows=[],conflicts=[]
for(const p of clearance){
 const gap=lowest(p.upper)-highest(p.lower)
 if(round(lowest(p.upper)*1000)-round(highest(p.lower)*1000)<round(p.limit*1000)||highest(p.upper)>23)
  conflicts.push([p.i,p.j,p.x,p.z,+gap.toFixed(2),+p.sin.toFixed(3),+highest(p.upper).toFixed(1)])
}
for(const {i,ids,raw} of lines){
 if(ids.length<2)continue
 if(ids.some((j,k)=>abs(raw[k]-level[j])>.0001))
  rows.push([i,ids.map(j=>round(level[j]*1000))])
}
const summary={counts,raised:rows.length,joins,other,conflicts,iterations,
 bridges:clearance.map(p=>[p.i,p.j,p.x,p.z,round(abs(p.gap)*1000),round(lowest(p.upper)*1000)-round(highest(p.lower)*1000),round(p.limit*1000)])}
console.log(counts,rows.length,'changes',joins.length,'mismatched joins',other.length,'unmarked',conflicts.length,'conflicts')
for(const c of conflicts.slice(0,16))console.log(c.join(' '))
writeFileSync(join(dir,'decks.json.gz'),gzipSync(JSON.stringify(summary),{level:9}))
assert(!conflicts.length,'Constrained road elevations did not converge')
writeFileSync(join(dir,'sg-deck-data.js'),'// OSM contributors, ODbL. Estimated elevations in mm. See compile-decks.mjs.\n'+
 'export const decks=new Map([\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n])\n')

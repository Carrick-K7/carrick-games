// Reject an entire mapped way when its swept lanes miss usable land,
// intersect a structure, or cannot connect to an indexed road by node ID.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {db} from './vehicles-scene.mjs'
import {onLand,address,stops} from './roads-ground.mjs'
import {inBlock,dry,junctionKey} from '../dist/sg-net.js'
import {arcBarrier,arcWalk} from '../dist/sg-arc.js'
import {footBlock} from '../dist/sg-boon.js'
import {stopObstacle} from '../dist/sg-kerbs.js'
import {cargoZone} from '../dist/sg-airline.js'
import {routeOptions,wayOpen,openLanes,controlOpen} from '../dist/sg-rights.js'
const work=process.argv[2]
assert(work)
const read=key=>JSON.parse(gunzipSync(readFileSync(join(work,key))))
const {date,rows,at,gates,rejected,priorities,local}=read('roads-access.json.gz')
const {min,max,hypot,abs,ceil,round}=Math
const bits=['car','taxi','bus'].map(mode=>routeOptions({mode,now:Date.UTC(2026,11,21,12),local:true}))
// When the extra approaches are fitted, the Aljunied and Changi
// landings rise with them. Verify the paired profile at the exact shared
// OSM vertex before treating either one as a root above grade.
const raisedRoots=new Map([[4687318948,474871007],[6469136446,1561325273]])
const roots=new Map(db.roads.slice(db.accessStart).filter(w=>w.deck).map(w=>[w.spur,w]))
const anchors=new Map()
for(const [n,v] of Object.entries(at)){
 let rights=0
 for(const [id,j]of v){
  const w=db.roads[id]
  assert(w&&id<144063)
  if(w[0]===7||w.b1||w[3]&4)continue
  if(w.deck){
   const d=w.offsets[j/2]??w[7],s=w.deck.find(t=>t[5]+t[8]>=d)||w.deck.at(-1)
   const y=s[6]+(s[7]-s[6])*max(0,min(1,(d-s[8])/s[5]))
   if(abs(y)>.45){
    const companion=roots.get(raisedRoots.get(+n))
    if(!companion||junctionKey(companion,0)!==junctionKey(w,j)||abs(companion.deck[0][6]-y)>.001)continue
   }
  }
  const key=junctionKey(w,j)
  for(const o of bits)if(controlOpen(key,o)&&[1,-1].some(m=>wayOpen(w,m,o)&&openLanes(w,m,o)))rights|=o.bit
 }
 if(rights)anchors.set(+n,rights)
}
let samples=0,compared=0
function blocked(x,z){
 samples++
 if(cargoZone(x,z))return 'controlled'
 if(inBlock(x,z))return 'building'
 if(arcBarrier(arcWalk(x,z)))return 'barrier'
 if(footBlock(x,z)||stops.has(address(x,z))&&stopObstacle(x,z,0))return 'shelter'
 const land=onLand(x,z)
 if(!(samples%4001)){
  assert.equal(dry(x,z),land)
  compared++
 }
 if(!land)return 'water'
}
const geometry=[]
function collision(r){
 const [,,p,,width,lanes,,,,,,,coach]=r
 const margin=coach?1.43:1.18
 const span=width*.1/lanes
 const widthSamples=coach?[-margin,-1.31,-.98,-.46,0,.46,.98,1.31,margin]:[-margin,-.98,-.46,0,.46,.98,margin]
 if(span<2*margin+.05)return 'narrow'
 for(let j=2;j<p.length;j+=2){
  const x=p[j-2]*.1,z=p[j-1]*.1,dx=p[j]*.1-x,dz=p[j+1]*.1-z
  const l=hypot(dx,dz)
  if(l<.02)return 'subDecimetre'
  const u=dx/l,v=dz/l,n=ceil(l/.23)
  // A 4.9 m car can put its bonnet and rear outside the swept tyre
  // strip at a bend. At an actual terminal the car may stop before
  // the end of the road, so only extrapolate across shared vertices.
  for(const end of [0,1]){
   const k=end?j:j-2
   if((!k||k===p.length-2)&&!at[r[1][k/2]])continue
   const depth=end?1:-1
   for(let lane=0;lane<lanes;lane++)for(const h of widthSamples){
    const lateral=width*.05-(lane+.5)*span+h
    for(let i=1;i<=(coach?13:5);i++){
     const along=depth*i*.49
     const q=blocked(p[k]*.1+u*along+v*lateral,p[k+1]*.1+v*along-u*lateral)
     if(q)return q
    }
   }
  }
  for(let i=0;i<=n;i++)for(let lane=0;lane<lanes;lane++)for(const h of widthSamples){
   const lateral=width*.05-(lane+.5)*span+h
   const q=blocked(x+dx*i/n+v*lateral,z+dz*i/n-u*lateral)
   if(q)return q
  }
 }
}
for(const row of rows){
 const reason=collision(row)
 if(reason)(rejected[reason]??=[]).push(row[0])
 else geometry.push(row)
}
// Connected components for each vehicle mode are initially undirected.
// These are only a load-time filter. One-way, timed, vehicle-specific,
// lane and turn constraints are enforced on the final directed graph.
const byNode=new Map()
for(const row of geometry)for(const n of row[1]){
 if(!byNode.has(n))byNode.set(n,[])
 byNode.get(n).push(row)
}
const reachable=new Map()
for(const {bit}of bits){
 const queue=[],seen=new Set()
 for(const [n,mask]of anchors)if(mask&bit&&byNode.has(n)){queue.push(n);seen.add(n)}
 for(let i=0;i<queue.length;i++){
  const n=queue[i]
  if(!((gates[n]??7)&bit))continue
  for(const row of byNode.get(n)){
   if(!(row[11]&bit)||bit===4&&row[9]&&!row[12]||(reachable.get(row)&bit))continue
   reachable.set(row,(reachable.get(row)||0)|bit)
   for(const a of row[1])if(!seen.has(a)){queue.push(a);seen.add(a)}
  }
 }
}
// Include destination-only entrance roads on the original map in
// their own compound. Permission to enter one compound never opens a
// shortcut across an unrelated estate on the route.
const zoneMembers=[...geometry.filter(row=>reachable.has(row)&&row[9]),...local]
const owners=new Map()
for(const row of zoneMembers)for(const n of row[1]){
 if(!owners.has(n))owners.set(n,[])
 owners.get(n).push(row)
}
const zones=new Map()
let next=0
for(const row of zoneMembers){
 if(zones.has(row))continue
 const zone=++next,queue=[row]
 zones.set(row,zone)
 for(let k=0;k<queue.length;k++)for(const n of queue[k][1])for(const v of owners.get(n)){
  if(zones.has(v))continue
  queue.push(v);zones.set(v,zone)
 }
}
const source='© OpenStreetMap contributors, ODbL 1.0'
const ids=[],road=[],levels=[],refs=[],attrs=[],tags=new Map()
const priorityRefs=priorities.map(nodes=>nodes.map((v,i)=>i?v-nodes[i-1]:v))
// Keep the nominal source estimates separate from the width that
// physically fits between two buildings. The car or bus sweep above
// checks the occupied lanes; this second pass fits their empty margins.
// No supplementary road is allowed to cut through a ground floor.
const surveyed=new Set(read('roads-supplement.json.gz').adjacent
 .filter(row=>row[3].width).map(row=>row[0]))
// Two dead ends round onto the tip of a solid corner in the decimetre
// projection. Stop the last strip just before the wall. Keep every source
// vertex and link, and prohibit this treatment on any junction.
const endCaps=new Map([[526590546,[47761,30063]],[1263000253,[32567,50661]]])
const usable=[]
let vergeChecks=0
function fit(oid,p,k,width,lanes,modes,nodes){
 if(k!==6||surveyed.has(oid))return
 const end=endCaps.get(oid)
 if(end){
  assert(!at[nodes.at(-1)]&&byNode.get(nodes.at(-1)).length===1)
  assert(hypot(end[0]-p.at(-2),end[1]-p.at(-1))<2.3)
  p=p.slice(0,-2).concat(end)
 }
 let value=width
 for(const step of [.065,.013]){
  if(step<.02&&value===width)break
  for(let j=2;j<p.length;j+=2){
   const x=p[j-2]*.1,z=p[j-1]*.1,dx=p[j]*.1-x,dz=p[j+1]*.1-z
   const length=hypot(dx,dz),u=dx/length,v=dz/length
   const n=ceil(length/step)
   for(let i=0;i<=n;i++){
    const a=x+dx*i/n,b=z+dz*i/n
    for(const d of [-1,1]){
     while(true){
      const side=d*(value*.05+.018),X=a+v*side,Z=b-u*side
      ++vergeChecks
      if(!inBlock(X,Z)&&onLand(X,Z)&&!inBlock(a+v*d*value*.05,b-u*d*value*.05))break
      value--
      assert(value>=lanes*(modes&4?28:23),'Insufficient carriageway '+oid)
     }
    }
   }
  }
 }
 if(value<width)usable.push([oid,value])
}
let metres=0,access=0,carparks=0,places=0
for(const row of geometry){
 const [oid,nodes,p,k,width,lanes,flags,name,fields,lot,aliases]=row
 if(!reachable.has(row)){(rejected.noOpenRoot??=[]).push(oid);continue}
 let distance=0
 for(let j=2;j<p.length;j+=2)distance+=.1*hypot(p[j]-p[j-2],p[j+1]-p[j-1])
 metres+=distance
 if(lot){places++;carparks+=distance}
 else access+=distance
 const t=JSON.stringify(fields)
 if(!tags.has(t)){tags.set(t,attrs.length);attrs.push(fields)}
 const delta=p.map((x,i)=>i<2?x:x-p[i-2])
 fit(oid,p,k,width,lanes,reachable.get(row),nodes)
 ids.push(oid)
 road.push([oid,k,width,lanes,flags,name||0,delta,tags.get(t),zones.get(row)||0,reachable.get(row),...(aliases.length?[aliases]:[])])
 refs.push(nodes.map((v,i)=>i?v-nodes[i-1]:v))
 levels.push(reachable.get(row))
}
for(const a of Object.values(rejected))a.sort((a,b)=>a-b)
const stats={ways:road.length,parking:places,areas:next,through:road.length-places,
 metres:round(metres),parkingMetres:round(carparks),throughMetres:round(access),samples,compared,
 rejected:Object.fromEntries(Object.entries(rejected).map(([k,a])=>[k,a.length]))}
assert.equal(new Set([...ids,...Object.values(rejected).flat()]).size,30417)
console.log('Additional access',stats,'verge checks',vergeChecks,'fitted',usable.length)
const text='// '+source+'. Generated by qa/roads-access.mjs from '+date+'.\n'+
 'export const localLinks='+JSON.stringify(local.map(a=>[a[0],zones.get(a)]))+'\n'+
 'export const accessTags='+JSON.stringify(attrs)+'\n'+
 'export const endCaps=new Map('+JSON.stringify([...endCaps])+')\n'+
 'export const usableWidths=new Map('+JSON.stringify(usable)+')\n'+
 'export const accessWays=()=>[\n'+road.map(a=>JSON.stringify(a)).join(',\n')+'\n]\n'
writeFileSync(join(work,'sg-access-data.js'),text)
writeFileSync(join(work,'roads-open.json.gz'),gzipSync(JSON.stringify({source,date,stats,ids,levels,priorityRefs,refs,rejected})))

// Do not inflate coverage or bypass passenger restrictions with another
// name for the same geometry. Preserve every source ID for data audits.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {model} from './dist/geo.js'
import {setCollector} from './dist/render.js'
import {roadStrip} from './dist/sg-road.js'
import {tiles,junctionKey} from './dist/sg-net.js'
import {routeOptions,wayOpen,openLanes,offset,advanceTurn,turnOpen} from './dist/sg-rights.js'
import {roadAnchor} from './dist/sg-directions.js'
import {cargoZone} from './dist/sg-airline.js'

const now=Date.UTC(2026,11,21,12)
const plans=['car','taxi','bus','foot'].map(mode=>routeOptions({mode,local:true,now}))
const [car,,bus]=plans
const shadows=db.roads.filter(w=>w.duplicateOf!=null)
assert.deepEqual(shadows.map(w=>[w[8],w.duplicateOf]),[[135163,43769],[142693,142694],[143375,137828],[143527,143525]])
const source=new Set()
let copies=0
setCollector(batch=>batch)
try{
 for(const tile of tiles.values())for(const s of tile.r){
  source.add(s[0])
  if(db.roads[s[0]].duplicateOf==null)continue
  const mesh=model(()=>roadStrip(s,true,[],()=>{},()=>false))
  assert(!mesh.length,'duplicate surface '+s[0])
  ++copies
 }
}finally{setCollector(null)}
assert.equal(copies,38)
for(const w of shadows){
 const b=db.roads[w.duplicateOf],a=w[5],c=b[5],tail=c.length-a.length
 assert(source.has(w[8])&&source.has(b[8]))
 const reverse=junctionKey(w,0)!==junctionKey(b,tail)
 assert(!reverse||!(w[3]&1)&&!(b[3]&1))
 for(let j=0;j<a.length;j+=2){
  const i=reverse?c.length-2-j:j+tail
  assert.equal(junctionKey(w,j),junctionKey(b,i))
  assert.equal(a[j],c[i])
  assert.equal(a[j+1],c[i+1])
 }
 if(w.deck||b.deck){
  const cut=b.deck.length-w.deck.length
  for(const [j,s] of w.deck.entries()){
   const t=b.deck[j+cut]
   for(const k of [1,2,3,4,5,6,7])assert(Math.abs(s[k]-t[k])<.001)
  }
 }
 for(const o of plans)for(const m of [1,-1])assert(!wayOpen(w,m,o))
}
const last=db.roads[143373],to=db.roads[137828]
const via=advanceTurn(advanceTurn(0,143372),143373)
for(const o of plans.slice(0,3)){
 assert(!turnOpen(last,last[5].length-2,1,to,1,via,o))
 assert(turnOpen(last,last[5].length-2,1,to,1,0,o))
}
let roads=0,sourceSegments=0,sourceDirections=0,metres=0
let segments=0,directions=0
for(const tile of tiles.values())for(const s of tile.r){
 const w=db.roads[s[0]]
 const n=[1,-1].filter(m=>wayOpen(w,m,car)).length
 if(n){++segments;directions+=n}
}
let zone=0,authorized=0,samples=0
for(const w of db.roads){
 const p=w[5]
 const n=[1,-1].filter(m=>wayOpen(w,m,car)).length
 if(n){
  ++roads
  metres+=w[7]
  sourceSegments+=p.length/2-1
  sourceDirections+=n*(p.length/2-1)
 }
 let hit=false
 for(let k=2;k<p.length;k+=2){
  const x0=p[k-2],z0=p[k-1],x1=p[k],z1=p[k+1]
  const pad=.05*w[1]+.2
  if(Math.max(x0,x1)+pad<19290||Math.min(x0,x1)-pad>20010||
     Math.max(z0,z1)+pad< -3843.7||Math.min(z0,z1)-pad> -2270)continue
  const u=x1-x0,v=z1-z0,l=Math.hypot(u,v)
  for(let j=0,n=Math.max(1,Math.ceil(l/.2));j<=n;j++){
   const x=x0+u*j/n,z=z0+v*j/n
   ++samples
   if(cargoZone(x,z))hit=true
   for(let i=0;i<w[2]&&l;i++){
    const r=offset(w,i)
    ++samples
    if(cargoZone(x+v/l*r,z-u/l*r))hit=true
   }
  }
 }
 if(!hit)continue
 ++zone
 for(const o of plans)for(const m of [1,-1]){
  if(!wayOpen(w,m,o)||!openLanes(w,m,o))continue
  assert.equal(o.mode,'bus','public access at '+w[8])
 }
 if(wayOpen(w,1,bus))++authorized
}
for(const road of [106070,138000]){
 const [x,z]=db.roads[road][5]
 for(const o of [car,plans[1]])assert(!roadAnchor({x,z,road},o).length)
 assert.equal(!!roadAnchor({x,z,road},bus).length,road===106070)
}
console.log({roads,segments,directions,sourceSegments,sourceDirections,metres,zone,authorized,samples})
assert.equal(zone,90)
assert.equal(authorized,67)
assert.equal(roads,145266)
assert.equal(sourceSegments,388421)
// Retain the prior permission tally. Only the two single-edge links
// now ruled out in reverse can change it.
let withdrawn=0
for(const id of [32911,141036]){
 const w=db.roads[id]
 assert(!(w[3]&1)&&wayOpen(w,1,car)&&!wayOpen(w,-1,car))
 withdrawn+=w[5].length/2-1
}
assert.equal(withdrawn,2)
assert.equal(sourceDirections+withdrawn,575500)
// The only omitted lengths are the tips of two parking bays that
// rounded onto the corner of a wall. Check against the original
// decimetre coordinates before comparing the source length.
let tips=0
for(const [id,x,z]of [[149395,47762,30062],[161590,32566,50663]]){
 const p=db.roads[id][5],[a,b,X,Z]=p.slice(-4)
 const tip=Math.hypot(x*.1-a,z*.1-b)-Math.hypot(X-a,Z-b)
 assert(tip>0&&tip<.23)
 tips+=tip
}
assert(Math.abs(metres+tips-8118385.078)<.001)
assert(Math.abs(metres-8118384.715)<.001)

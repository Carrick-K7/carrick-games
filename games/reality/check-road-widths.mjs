// Check pavement independently of the estimator's sampling interval.
// A narrower estimate cannot be used to shorten a through road, waive
// a permission or cut a doorway in a building.
import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {onLand} from './qa/roads-ground.mjs'
import {inBlock,track,point,onTrack,drivingDeck,junctionKey} from './dist/sg-net.js'
import {personalCars} from './dist/sg-cars.js'
import {accessWays,usableWidths,endCaps} from './dist/sg-access-data.js'
import {routeOptions,wayOpen,advanceTurn,offset} from './dist/sg-rights.js'
import {roadGraph,nextArcs} from './dist/sg-directions.js'
const {drive}=await import('./dist/sg-service.js')
const {cos,sin,hypot,abs,min,max,ceil}=Math
const nominal=new Map(accessWays().map(r=>[r[0],r[2]]))
const ends=new Set(),carWidth=max(...personalCars.map(v=>v.W))
let narrowed=0,samples=0,both=0,passing=Infinity,coach=0
for(const w of db.roads.slice(db.accessStart)){
 const id=w.spur,tip=endCaps.get(id)
 if(tip){
  const p=w[5]
  assert.deepEqual(p.slice(-2),tip.map(v=>v*.1))
  ends.add(junctionKey(w,p.length-2))
 }
 if(!usableWidths.has(id)){
  assert.equal(w[1],nominal.get(id))
  if(!tip)continue
 }else{
  assert(w[1]<nominal.get(id))
  assert.equal(usableWidths.get(id),w[1])
  ++narrowed
 }
 assert.equal(w[0],6)
 const half=w[1]*.05,width=w.traffic&4?1.275:carWidth
 const sides=[-half,0,half]
 if(w.traffic&4)++coach
 for(let lane=0;lane<w[2];lane++){
  const centre=offset(w,lane)
  sides.push(centre-width,centre,centre+width)
  if(lane===0)continue
  const gap=offset(w,lane-1)-centre-2*width
  assert(gap>.28)
  if(!(w[3]&1)){++both;passing=min(passing,gap)}
 }
 for(const {x,z,u,v,l}of track(w[5])){
  const n=ceil(l/.073)
  for(let j=0;j<=n;j++)for(const side of sides){
   const X=x+l*j/n*u+v*side,Z=z+l*j/n*v-u*side
   ++samples
   assert(!inBlock(X,Z)&&onLand(X,Z),'verge or lane blocked '+[w[8],id,X,Z])
  }
 }
}
assert.equal(narrowed,255)
assert.equal(narrowed,usableWidths.size)
assert.equal(coach,1)
assert.equal(ends.size,2)
let matches=0
for(const w of db.roads)for(let j=0;j<w[5].length;j+=2)if(ends.has(junctionKey(w,j)))++matches
assert.equal(matches,ends.size,'a through link cannot be trimmed')
console.log('Supplementary aisle widths',{narrowed,coach,samples,both,passing})

// OSM 367288306 has an estimated 3.2 m ribbon. Its old right verge
// entered a solid wall. The visit-only rule and the one-way exit remain.
const way=db.roads[146270],line=track(way[5])
assert(inBlock(-2035.1834045293024,8376.610822653938))
assert.equal(way.spur,367288306)
assert.equal(nominal.get(way.spur),32)
assert.equal(way[1],25)
const graph=roadGraph(),now=Date.UTC(2026,11,21,12)
function exits(id,o){
 const result=new Set()
 nextArcs(graph,graph.arc(graph.base[id+1]-2),advanceTurn(0,id),o,b=>result.add(b.id*b.m))
 return result
}
for(const mode of ['car','taxi','bus']){
 const o=routeOptions({mode,now,local:true})
 assert(!wayOpen(way,1,{...o,local:false}))
 assert(!wayOpen(way,-1,o))
 assert.equal(wayOpen(way,1,o),mode!=='bus')
 if(mode==='bus')continue
 assert(exits(10378,o).has(146270))
 assert.deepEqual(exits(146270,o),new Set([78622,-33005]))
}
// Pure pursuit only supplies steering and accelerator inputs. At 60 Hz
// sample both tyre edges plus the body from bonnet to rear overhang.
// Check the hard wall separately from the outermost tyre on pavement.
const runs=[]
for(const spec of personalCars){
 const c={spec:spec.id,...point(line,0),v:0,travel:0,steer:0,door:0,elev:.073}
 let at=0,steps=0,deviation=0,tyre=0
 while(at<line.total-.08&&steps++<3000){
  const q=point(line,at+3.15)
  const x=q.x-c.x,z=q.z-c.z,side=x*cos(c.h)+z*sin(c.h)
  const steer=Math.atan(2*spec.wheel*side/(x*x+z*z))*(1+(c.v/13.4)**2)/spec.turn
  drive(c,1/60,c.v<2.25?.58:0,min(1,max(-1,steer)),false)
  const d=onTrack(line,c)
  assert(d.d>at&&drivingDeck(c.x,c.z,0,c.h))
  deviation=max(deviation,d.dist)
  at=d.d
  function sample(w,l,wheel){
   const X=c.x+cos(c.h)*w-sin(c.h)*l,Z=c.z+sin(c.h)*w+cos(c.h)*l
   assert(!inBlock(X,Z)&&onLand(X,Z))
   if(!wheel)return
   const a=onTrack(line,{x:X,z:Z})
   if(a.d>0&&a.d<line.total)tyre=max(tyre,a.dist)
  }
  for(const d of [-1,1]){
   for(const a of spec.axles)for(const e of [-1,1])sample(d*(a.track+e*a.width*.5),a.z,true)
   for(let j=-10;j<=10;j++)sample(d*spec.W,spec.L*j/10)
   for(let j=-4;j<=4;j++)sample(j*spec.W/5,d*spec.L)
  }
 }
 assert(at>87.65&&deviation<.39&&tyre<way[1]*.05-.05)
 runs.push([spec.id,steps,+at.toFixed(3),+deviation.toFixed(3),+(way[1]*.05-tyre).toFixed(3)])
}
console.log('Drive-through, model / frames / distance / centre error / tyre margin',runs)

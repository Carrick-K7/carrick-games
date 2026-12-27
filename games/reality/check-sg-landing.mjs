import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {routeOptions} from './dist/sg-rights.js'
import {carLanding,taxiLanding,busLanding} from './dist/sg-landing.js'
import {marks,parking,nearRoad,dry,inBlock,tiles,cell} from './dist/sg-net.js'

const {sin,cos,abs}=Math
function spawn(slug){
 const p=marks.find(t=>t.slug===slug),q=parking(p.x,p.z)
 return {x:q.x,z:q.z,h:q.h,elev:q.elev+.073}
}
for(const slug of ['ntu','adm','palawan','bl7']){
 const c=spawn(slug)
 const taxi=taxiLanding(c),bus=busLanding(c)
 assert(taxi&&bus,slug)
 for(const [p,back] of [[taxi,.63],[bus,.14]]){
  const left=(c.x-p.x)*cos(c.h)+(c.z-p.z)*sin(c.h)
  assert(left>1.9&&left<3.6)
  assert(abs((c.x-p.x)*sin(c.h)-(c.z-p.z)*cos(c.h)-back)<1e-6)
  const r=nearRoad(p.x,p.z,1,true)
  assert(r.d>r.w[1]*.05+.3)
  assert(dry(p.x,p.z)&&!inBlock(p.x,p.z))
 }
 assert.equal(taxiLanding({...c,h:c.h+Math.PI}),null,'opposite kerb')
 assert.equal(taxiLanding({...c,h:c.h+.4}),null,'oblique door')
 assert.equal(taxiLanding({...c,elev:5.573}),null,'flyover')
 assert.equal(taxiLanding({...c,elev:-6.377}),null,'underground')
}
const c=spawn('ntu'),p=taxiLanding(c)
const o=tiles.get(cell(p.x,p.z)),x=p.x,z=p.z
const ring=[x-.6,z-.6,x+.6,z-.6,x+.6,z+.6,x-.6,z+.6]
function obstacle(list,record,label){
 list.push(record)
 try{assert.equal(taxiLanding(c),null,label)}finally{list.pop()}
}
obstacle(o.d,[x,z,'tree'],'mapped tree')
obstacle(o.g,[2,ring,[]],'green verge')
obstacle(o.t,[x,z],'bus stop')
obstacle(o.r,[80350,x,z-5,0,1,10,0,0],'intersecting carriageway')
const solids=db.solids.get(cell(x,z))||[]
if(!solids.length)db.solids.set(cell(x,z),solids)
const wall=Object.assign([0,30,0,ring],{floor:null,bounds:{left:x-.6,right:x+.6,top:z-.6,bottom:z+.6}})
obstacle(solids,wall,'building')
assert.deepEqual(taxiLanding(c),p)
assert.equal(taxiLanding(spawn('flyer')),null,'expressway')
// Guidance may use a public service drive where a fare pickup cannot.
const options=routeOptions({mode:'car',now:Date.UTC(2026,11,21,8)})
for(const id of [296,714,1008]){
 const w=db.roads[id]
 assert.equal(w[0],6)
 const [x,z,X,Z]=w[5],h=Math.atan2(X-x,z-Z),d=w[1]*.05-1.48
 const pose={x:(x+X)*.5-cos(h)*d,z:(z+Z)*.5-sin(h)*d,h,elev:.073}
 const landing=carLanding(pose,options)
 assert(landing&&landing.y===1.67&&dry(landing.x,landing.z)&&!inBlock(landing.x,landing.z))
 assert.equal(taxiLanding(pose),null)
 assert.equal(carLanding({...pose,h:h+Math.PI},options),null)
 if(!(w[3]&1)){
  const width=w[1]
  w[1]=44
  try{assert.equal(carLanding(pose,options),null)}finally{w[1]=width}
 }
}
console.log('Left-side landings, obstacle sweep and grade separation passed')

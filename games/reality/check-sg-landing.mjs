import assert from 'node:assert/strict'
import {db} from './qa/vehicles-scene.mjs'
import {taxiLanding,busLanding} from './dist/sg-landing.js'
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
console.log('Left-side landings, obstacle sweep and grade separation passed')

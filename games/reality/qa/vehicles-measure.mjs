// Measure the actual surface batches after nose rake and panel rounding.
// Nothing in this check is read back from a stored render or a prior pass.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {db} from './vehicles-scene.mjs'
import {setCollector} from '../dist/render.js'
import {prepareSGFleet,sgEye} from '../dist/sg-fleet.js'
import {fleetSpecs} from '../dist/sg-coaches.js'
import {doorLeaves} from '../dist/sg-doors.js'
import {personalCars} from '../dist/sg-cars.js'
import {kerb,platformAt,pioneerStops} from '../dist/sg-kerbs.js'
import {busTrip} from '../dist/sg-net.js'
import {busPose} from '../dist/sg-service.js'

// Individual source links and model limitations are in vehicles-sources.md.
const dimensions={
 taxi:[4540,1760,1470],A22:[11980,2500,null],B9TL:[12000,2500,null],A95:[12000,2550,null],
 'A95-3':[12500,2550,4400],LCK6126EVG:[11990,2550,3200],BC12A04:[11995,2550,3250],
 K230UB:[12000,2550,null],Citaro:[11950,2550,3076],e200:[4949,1880,1468],
 carrera:[4542,1852,1302],jazz:[4095,1725,1567]
}
const {abs,cos,sin,max,min,round}=Math,shells=new Map()
assert.equal(Object.values(dimensions).flat().filter(n=>n!=null).length,32)
const gallery=JSON.parse(readFileSync(new URL('vehicles-gallery.json',import.meta.url)))
const references={...gallery.models,...gallery.passengerCars}
assert.deepEqual(Object.keys(references).sort(),Object.keys(dimensions).sort())
for(const [model,photos] of Object.entries(references)){
 assert(photos.length&&new Set(photos.map(p=>p.url)).size===photos.length,model+' photo references')
 for(const p of photos){
  const url=new URL(p.url)
  assert(url.protocol==='https:'&&p.view,model+' photo provenance')
  if(fleetSpecs[model]){
   assert(url.hostname==='landtransportguru.net'&&/^\d{4}-(0[1-9]|1[012])$/.test(p.uploaded))
   if(url.pathname.includes('/uploads/'))assert(url.pathname.includes('/uploads/'+p.uploaded.replace('-','/')+'/'))
  }else assert(p.source&&(p.taken||p.published||p.modelYear),model+' source and date')
 }
}
console.log('Vehicle photo references',Object.values(references).flat().length)
const mm=v=>round(v*1000)
setCollector(batch=>batch)
prepareSGFleet((name,batch)=>{
 let lo=Infinity,hi=-Infinity,w=0,h=0
 for(const b of batch.values())for(let j=0;j<b.length;j+=8){
  const x=abs(b[j]),y=b[j+1],z=b[j+2]
  // Exclude bus mirror arms and passenger-car mirror pods. Exclude the
  // added taxi sign from the XW50 hatchback's catalogue height.
  if(fleetSpecs[name]?x>1.14&&z< -4.76&&y>1.54:x>.755&&z>-.97&&z<-.4&&y>.735&&y<1.223)continue
  if(name==='taxi'&&x>.226&&x<.264&&abs(z-.109)<.094&&y>1.465)continue
  lo=min(lo,z);hi=max(hi,z);w=max(w,x*2);h=max(h,y)
 }
 shells.set(name,[hi-lo,w,h].map(mm))
})
assert.equal(shells.size,Object.keys(dimensions).length)
const report=Object.keys(dimensions).map(model=>{
 const actual=shells.get(model),reference=dimensions[model]
 const coach=fleetSpecs[model],car=personalCars.find(p=>p.id===model)
 const axles=coach?.axles??car?.axles.map(a=>a.z)??[-1.375,1.325]
 const eye=sgEye({x:0,z:0,elev:0,h:0,spec:coach?'bus':model,model})
 const error=actual.map((v,i)=>reference[i]==null?null:+(100*(v/reference[i]-1)).toFixed(3))
 assert(eye[0]>0)
 if(coach){
  // The leaf centre sits 8 mm inside the nominal edge. A narrow shell
  // with a door still mounted at the old width leaves a visible seam.
  for(const i of coach.doors.keys()){
   const leaves=doorLeaves(model,i,0)
   assert.equal(leaves.length,model==='A95-3'&&i===2?1:2)
   for(const leaf of leaves)assert(abs(mm(leaf.x)+reference[1]/2-8)<=1,model+' closure outside the body frame')
  }
 }
 console.log(model,actual,error)
 assert(error.every(v=>v==null||abs(v)<=2),model+' exceeds the body envelope tolerance')
 return {model,reference,actual,error,axles:axles.map(mm),spacing:axles.slice(1).map((n,j)=>mm(n-axles[j])),eye:eye.slice(0,3).map(mm)}
})

const trip=busTrip(db.lines.find(([no,d])=>no==='179'&&!d)),doors=[]
for(const id of pioneerStops){
 const stop=trip.list.find(s=>s.id===id),k=kerb(id)
 assert(stop&&k,id)
 const pose=busPose(trip,stop.d)
 for(const [model,spec] of Object.entries(fleetSpecs))for(const [door,d] of spec.doors.entries()){
  const point=left=>[pose.x-left*cos(pose.h)-d*sin(pose.h),pose.z-left*sin(pose.h)+d*cos(pose.h)]
  const [x,z]=point(3.2),y=platformAt(x,z,pose.elev)
  const u=(x-k.x)*cos(k.h)+(z-k.z)*sin(k.h)
  assert(Number.isFinite(y)&&abs(u)+.65<=6.45,model+' outside '+id+' platform')
  doors.push({id,model,door:door+1,along:mm(u),endMargin:mm(6.45-abs(u)-.65)})
 }
}
assert.equal(doors.length,pioneerStops.length*19)
console.log('Pioneer platform alignments',doors.length,'minimum end margin (mm)',min(...doors.map(d=>d.endMargin)))
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({report,doors},null,1)+'\n')

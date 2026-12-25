import assert from 'node:assert/strict'
import {db} from './qa/service-check.mjs'
import {tiles} from './dist/sg-net.js'
import {setCollector} from './dist/render.js'
import {initPaint} from './dist/paint.js'
import {model} from './dist/geo.js'
import {roadStrip,edgeIndex,prepareRoad} from './dist/sg-road.js'

// Lorong 2 changes grade at the short approach to the PIE slip road.
// Measure all three painted arrows on the actual inclined road mesh.
initPaint(true)
prepareRoad()
const [s]=db.roads[129979].deck
const [,x,z,u,v,length,lo,hi]=s
const tile=[...tiles.values()].find(t=>t.r.includes(s))
assert(length>6&&length<8&&hi>lo)
let faces=0
setCollector(batch=>batch)
try{
 const mesh=model(()=>roadStrip(s,true,[],()=>{},edgeIndex(tile)))
 for(const [tex,points] of mesh){
  if(!tex)continue
  for(let i=0;i<points.length;i+=24){
   const tri=[0,8,16].map(j=>{
    const dx=points[i+j]-x,dz=points[i+j+2]-z
    return {t:dx*u+dz*v,r:dz*u-dx*v,y:points[i+j+1]}
   })
   const span=k=>Math.max(...tri.map(p=>p[k]))-Math.min(...tri.map(p=>p[k]))
   if(Math.abs(span('t')-4.3)>.01||Math.abs(span('r')-1.69)>.01)continue
   for(const p of tri){
    assert(p.t>=-.001&&p.t<length+.001)
    const height=p.y-lo-(hi-lo)*p.t/length
    assert(height>.048&&height<.075,'floating arrow '+height)
   }
   faces++
  }
 }
}finally{setCollector(null)}
assert.equal(faces,6)
console.log('Lorong 2 Toa Payoh: three approach arrows follow the ramp')

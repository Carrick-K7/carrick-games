// Compare both sides of a vehicle switch with the same focal length,
// time and transform. The wings are an off-screen change, measured here
// at their pass distance as an additional check of the cold-load fallback.
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {loadArt} from './framebench.cjs'
import {profileError} from './profile-error.mjs'
import {Round} from '../dist/sim.js'
import {dress} from '../dist/collection.js'
import {paint} from '../dist/geo.js'
import {rover,helicopter} from '../dist/models.js'
import {rollAtlas,parked} from '../dist/fleet.js'
import {Raster} from '../dist/raster.js'
import * as T from '../dist/vendor/three.core.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
const art=await loadArt(),m=dress(paint(art),art)
const side=768,cam=new T.PerspectiveCamera(66,1,.04,400)
const draw=new Raster(createCanvas(1,1),null)
draw.setSize(side,side)
const map=new Round({format:0,team:0,seed:771})
const cars=map.boxes.filter(b=>b.type==='car'),pairs=[]
// A silhouette check misses the flash of a pale painted hub replacing a
// dark metal one. Sample the same physical disc on either side of each
// threshold. The six wheels remain visible against the road on both axes.
const hubs=[]
function hubLight(buf,center,radius){
 const u=side*(center.x+1)*.5,v=side*(1-center.y)*.5
 let sum=0,count=0
 for(let y=Math.floor(v-radius);y<=Math.ceil(v+radius);y++){
  for(let x=Math.floor(u-radius);x<=Math.ceil(u+radius);x++){
   if(Math.hypot(x+.5-u,y+.5-v)>radius)continue
   const c=buf[y*side+x]
   assert(c,'Missing surface in a wheel hub')
   sum+=(c&255)*.2126+(c>>8&255)*.7152+(c>>16&255)*.0722
   count++
  }
 }
 assert(count>0)
 return sum/count
}
function checkAxles(models,height,radius,band){
 for(const s of [-1,1])for(const yaw of [-.25,0,.25]){
  cam.position.set(s*radius*Math.cos(yaw),1.55,radius*Math.sin(yaw))
  cam.lookAt(0,1.1,0)
  const frames=models.slice(band,band+2).map(model=>{
   model.visible=true
   draw.buf.fill(0);draw.clearDepth();draw.render(model,cam)
   return draw.buf.slice()
  })
  for(const axle of [373,593,739]){
   const center=new T.Vector3(s*1.088,.579195,(axle-543.5)*.00915)
   const top=center.clone()
   top.y+=.227
   top.project(cam);center.project(cam)
   const r=(top.y-center.y)*side*.5
   const levels=frames.map(frame=>hubLight(frame,center,r))
   hubs.push({height,radius,band,s,yaw,axle,levels,delta:Math.abs(levels[0]-levels[1])})
  }
 }
}
for(const soft of [false,true]){
 const height=soft?540:1080
 cam.zoom=height/side
 cam.updateProjectionMatrix()
 function compare(name,layers,d,y,margin){
  for(const radius of [d*(1-margin),d])for(const elevation of [0,.24]){
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    cam.position.set(Math.sin(a)*radius*Math.cos(elevation),y+Math.sin(elevation)*radius,Math.cos(a)*radius*Math.cos(elevation))
    cam.lookAt(0,y,0)
    const masks=layers.map(model=>{
     model.visible=true
     draw.buf.fill(0);draw.clearDepth();draw.render(model,cam)
     for(let j=0;j<side;j++){
      assert(!draw.buf[j]&&!draw.buf[(side-1)*side+j])
      assert(!draw.buf[j*side]&&!draw.buf[j*side+side-1])
     }
     return draw.buf.slice()
    })
    pairs.push({mode:soft?'software':'gpu',tier:name,radius,elevation,i,...profileError(...masks,side,side)})
   }
  }
 }
 const car=rover(m,soft)
 rollAtlas(car,2.555)
 const models=car.levels.map(x=>x.object)
 compare('armour',models.slice(0,2),soft?6:16,1.25,.075)
 compare('distant',models.slice(1),soft?14:44,1.25,.075)
 checkAxles(models,height,soft?6:16,0)
 checkAxles(models,height,soft?14:44,1)
 for(const wreck of [false,true]){
  const b=cars.find(o=>!!o.c===wreck)
  const lod=parked(m,b,soft).children[0]
  compare(wreck?'burnt':'courier',lod.levels.map(x=>x.object),soft?12:31,1.25,.09)
 }
 const skies=[2,0].map(level=>{
  const {heli,blades,tail}=helicopter(m,level)
  blades.rotation.y=34*2.75;tail.rotation.x=38*2.75
  return heli
 })
 compare('kestrel',skies,82,1.5,1-64/82)
}
// These limits measure the two silhouettes in screen pixels, using
// the same clock and camera for both meshes. A small rail or mirror
// can disappear without appreciably moving the 95th percentile.
if(process.argv.includes('--check')){
 const limits={armour:2,distant:1,courier:2,burnt:2,kestrel:2}
 assert.equal(pairs.length,480)
 assert.equal(hubs.length,72)
 for(const h of hubs)assert(h.delta<=8,'Hub brightness step '+JSON.stringify(h))
 for(const [name,max] of Object.entries(limits)){
  for(const mode of ['gpu','software']){
   const batch=pairs.filter(r=>r.tier===name&&r.mode===mode)
   assert.equal(batch.length,48)
   const seen=new Set()
   for(const r of batch){
    const angle=[r.radius,r.elevation,r.i].join('/')
    const key=[name,mode,angle].join(' ')
    assert(r.total>0 && r.overlap>=.9,key+' overlap '+r.overlap)
    assert(r.p95<=1 && r.worst<=max,key+' distances '+r.p95+'/'+r.worst)
    seen.add(angle)
   }
   assert.equal(seen.size,48)
  }
 }
}
console.log(JSON.stringify({side,pairs,hubs}))

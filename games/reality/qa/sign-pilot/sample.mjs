// Reuse the normal offline Singapore scene, including tile LOD, terrain, fleet and font setup.
import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const out=process.argv[2]
assert(out&&!existsSync(out),'Choose a fresh output directory')
assert(!process.env.FILM&&!process.env.RECORD&&!process.env.HIDE_NAMES&&!process.env.RAIN)
process.env.SERVICE_DAY='2026-12-27'
process.env.WIDTH='1280'
process.argv.push('--initialise-only')
await import('../../render-sg.mjs')

const {kerb,platformAt,stopObstacle}=await import('../../dist/sg-kerbs.js')
const {db,busTrip}=await import('../../dist/sg-net.js')
const {busPose}=await import('../../dist/sg-service.js')
const {startFrame,staticWorld,finish,view,sky,software}=await import('../../dist/render.js')
const {drawWorld}=await import('../../dist/sg-world.js')
const {sgEye,drawSGVehicle}=await import('../../dist/sg-fleet.js')
const {drawLots}=await import('../../dist/lot-model.js')
const {drawGarages}=await import('../../dist/sg-garage-art.js')
const {onGround}=await import('../../dist/sg-hills.js')
const {vehicle}=await import('../../dist/sg-dispatch.js')

const width=view.width,height=view.height,ratio=width/height
assert(software&&width===1280&&height===720)
const canvas=createCanvas(width,height),g=canvas.getContext('2d')
const trip=busTrip(db.lines.find(l=>l[0]==='179'&&l[1]===0)),stop=trip.list[13]
const k=kerb('27111')
assert.equal(stop.platform,k.wait)
const {sin,cos}=Math
const local=(u,v)=>({x:k.x+u*cos(k.h)-v*sin(k.h),z:k.z+u*sin(k.h)+v*cos(k.h)})
const sign=local(5.64,1.06)
const shots=[]
function snap(id,camera,p,distance){
 startFrame(camera)
 staticWorld(camera,()=>drawWorld(camera,ratio,false,p))
 drawLots('sg',camera,p,onGround)
 drawGarages(camera,p,drawSGVehicle)
 if(p)drawSGVehicle(p,true)
 finish()
 g.drawImage(sky,0,0);g.drawImage(view,0,0)
 const png=canvas.toBuffer('image/png')
 writeFileSync(join(out,id+'.png'),png)
 shots.push({id,camera,distance,sha256:createHash('sha256').update(png).digest('hex')})
}
for(const [label,mode] of [['day',0],['night',2]]){
 for(const [kind,{x,z}] of [['wait',k.wait],['walk',k.exit],['oblique',local(3.88,-.05)],['reverse',local(6.35,-.33)]]){
  const y=platformAt(x,z,0)
  assert.equal(y,.15)
  assert(!stopObstacle(x,z,y))
  const h=Math.atan2(sign.x-x,z-sign.z),d=Math.hypot(sign.x-x,sign.z-z)
  snap(kind+'-'+label,[x,y+1.67,z,h,kind==='reverse'?-.23:0,mode,1.062,.404],null,d)
 }
 const at=stop.d-10
 const c={...busPose(trip,at),...vehicle('179'),spec:'bus',route:'179',dest:trip.list.at(-1).name,
  door:0,travel:at,v:4,steer:0,clock:mode?'22:00':'12:00',night:mode===2}
 const cam=[...sgEye(c,0,0,1,mode,ratio),.59]
 snap('approach-'+label,cam,c,Math.hypot(sign.x-cam[0],sign.z-cam[2]))
}
const pioneer=kerb('22521')
const {x,z,y}=pioneer.wait
const angle=pioneer.h
const dx=pioneer.x+5.64*cos(angle)-1.06*sin(angle)-x
const dz=pioneer.z+5.64*sin(angle)+1.06*cos(angle)-z
for(const [label,mode] of [['day',0],['night',2]]){
 snap('22521-wait-'+label,[x,y,z,Math.atan2(dx,-dz),0,mode,1.062,.404],null,Math.hypot(dx,dz))
}
writeFileSync(join(out,'cameras.json'),JSON.stringify(shots,null,2)+'\n')
console.log(shots.map(x=>[x.id,+x.distance.toFixed(2)]))

// Called by render-sg.mjs. The production camera sequence is independent
// of the paint being compared. Never write to the reference frames.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {join} from 'node:path'
import {db,busTrip,nearRoad,drivingDeck} from '../../dist/sg-net.js'
import {busPose} from '../../dist/sg-service.js'
import {incline} from '../../dist/sg-relief.js'
import {startFrame,staticWorld,finish,sky,view,software} from '../../dist/render.js'
import {drawWorld} from '../../dist/sg-world.js'
import {precipitation,spaceAt,drawRain} from '../../dist/sg-atmosphere.js'
import {rainOptions} from '../../dist/sg-weather.js'
import {drawGarages} from '../../dist/sg-garage-art.js'
import {drawSGVehicle} from '../../dist/sg-fleet.js'
import {drawLots} from '../../dist/lot-model.js'
import {onGround} from '../../dist/sg-hills.js'

export function capture(output,buffer,stills=false){
 const W=buffer.width,H=buffer.height,g=buffer.getContext('2d')
 assert(software&&W*9===H*16)
 assert.equal(fs.readdirSync(output).length,0,'Use an empty output directory')
 const day='2026-12-27',fps=24,speed=8,nFrames=3*fps
 assert.equal(process.env.SERVICE_DAY,day)
 const hash=b=>createHash('sha256').update(b).digest('hex')
 const read=f=>fs.readFileSync(join('dist',f))
 const rawReference=read('validation/record-27111.json')
 const reference=JSON.parse(rawReference)
 const metadata={serviceDay:day,backend:'CPU WASM',width:W,height:H,speedMPS:speed,fps,clipFrames:stills?0:nFrames,
  sha256:{'record-27111.json':hash(rawReference),'render.wasm':hash(read('render.wasm')),
   'sg-road.js':hash(read('sg-road.js')),'sg-asphalt.js':fs.existsSync('dist/sg-asphalt.js')?hash(read('sg-asphalt.js')):null},
  shots:[]}
 const trip=(no,dir)=>busTrip(db.lines.find(l=>l[0]===no&&l[1]===dir))
 const ntu=trip('179',0),central=trip('97',1)
 assert.equal(ntu.list[13].id,'27111')
 const marina=central.list.find(q=>q.id==='03539')
 assert(marina)
 const sites=[
  ['179-m900',ntu,900],
  ['179-s13',ntu,ntu.list[13].d],
  ['marina',central,marina.d+35]
 ]
 const variants=[['day',0,0],['night',2,0],['rain',0,rainOptions.heavy]]
 function roadInfo(p){
  const raw=nearRoad(p.x,p.z,1,false,p.elev-.073)
  const lane=drivingDeck(p.x,p.z,p.elev-.073,p.h)
  const w=lane?db.roads[lane.s[0]]:raw.w
  return {id:w[8],street:db.names[w[4]],lanes:w[2],surface:w.sg?.[9]||'default',tunnel:Boolean(w.tunnel||w[3]&4)}
 }
 function camera(p){
  return [p.x,p.elev+1.97,p.z,p.h,.052-incline(p.x,p.z,p.h)-(p.pitch||0),0,1.07,.5]
 }
 function render(cam,t){
  startFrame(cam)
  staticWorld(cam,()=>drawWorld(cam,W/H,false,null))
  drawLots('sg',cam,null,onGround)
  drawGarages(cam,null,drawSGVehicle)
  const space=spaceAt({x:cam[0],y:cam[1],z:cam[2]})
  assert.equal(space,'street')
  drawRain(cam,t,space)
  finish()
  g.drawImage(sky,0,0);g.drawImage(view,0,0)
  return buffer.toBuffer('image/png')
 }
 function compare(a,b){
  assert.equal(a.length,b.length)
  for(let i=0;i<a.length;i++)assert(Math.abs(a[i]-b[i])<([.051,.001,.051,.00001,.00001,1e-8,1e-8,1e-8][i]),'record-27111 camera mismatch near component '+i+' '+a[i]+' vs '+b[i])
 }
 for(const [name,route,anchor] of sites){
  const before=busPose(route,anchor)
  const start=camera(before)
  const fixed=reference.cameras[name]||start
  if(name!=='marina'){
   const row=reference.trips['179'].records.find(q=>q.id===name+'.webp')
   assert(row&&Math.abs(row.m-anchor)<.051)
   if(name==='179-s13')assert.equal(row.stop,'27111')
   compare(start,fixed)
  }
  const offset=start.slice(0,5).map((a,i)=>fixed[i]-a)
  const shot={name,route:route.no,dir:route.dir,anchor,road:roadInfo(before),camera:fixed,stills:{},motion:[]}
  if(name==='marina')assert(shot.road.surface==='asphalt'&&!shot.road.tunnel,JSON.stringify(shot.road))
  console.log(name,JSON.stringify({anchor,road:shot.road,camera:fixed}))
  for(const [key,mode,rain]of variants){
   const cam=fixed.slice();cam[5]=mode
   precipitation(rain)
   const image=render(cam,71/60)
   const file=name+'-'+key+'.png'
   fs.writeFileSync(join(output,file),image)
   shot.stills[key]={camera:cam,rain,file,sha256:hash(image)}
  }
  if(!stills){
   precipitation(0)
   const frameDir=join(output,name)
   fs.mkdirSync(frameDir)
   for(let frame=0;frame<nFrames;frame++){
    const t=frame/fps,at=anchor+t*speed,p=busPose(route,at)
    const cam=camera(p)
    for(let i=0;i<offset.length;i++)cam[i]+=offset[i]
    const road=roadInfo(p)
    if(name==='marina')assert(road.surface==='asphalt'&&!road.tunnel,JSON.stringify(road))
    const image=frame?render(cam,71/60+t):fs.readFileSync(join(output,shot.stills.day.file))
    const file=join(frameDir,String(frame).padStart(3,'0')+'.png')
    fs.writeFileSync(file,image)
    shot.motion.push({frame,t,at,camera:cam,road:road.id,sha256:hash(image)})
    if((frame+1)%24===0)console.log(name,frame+1,'frames',Math.round(process.memoryUsage.rss()/1048576),'MiB')
   }
   shot.frameDir=name
  }
  metadata.shots.push(shot)
  fs.writeFileSync(join(output,'capture.json'),JSON.stringify(metadata,null,2)+'\n')
 }
 console.log('Finished',output,metadata.shots.length*variants.length,'stills',metadata.shots.length*metadata.clipFrames,'motion frames')
}

// Render paired views of the same car and world. Only the vehicle cues
// change. No captured pixels or external pictures are used as inputs.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createCanvas} from '@napi-rs/canvas'
import {db} from './vehicles-scene.mjs'
import {busTrip} from '../dist/sg-net.js'
import {personalCars} from '../dist/sg-cars.js'
import {fleetSpecs} from '../dist/sg-coaches.js'
import {stepWipers} from '../dist/sg-wipers.js'
import {createWorld,drawWorld} from '../dist/sg-world.js'
import {sgEye,prepareSGFleet,drawSGVehicle,updateSGMirrors} from '../dist/sg-fleet.js'
import {districtLight} from '../dist/sg-sun.js'
import {resize,init,upload,startFrame,staticWorld,finish,sky,view} from '../dist/render.js'
import {busPose} from '../dist/sg-service.js'
const {PI,sin,cos,abs}=Math
const dir=resolve(process.argv[2]),models=process.argv.slice(3)
mkdirSync(dir,{recursive:true})
const w=576,h=324
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet();createWorld();upload(districtLight())
const trip=busTrip(db.lines.find(([no,d])=>no==='179'&&!d))
const stop=trip.list.find(s=>s.id==='22521'),pose=busPose(trip,stop.d)
const paper=createCanvas(w*2,h*5),g=paper.getContext('2d')
const ctx=view.getContext('2d'),records=[]
let t=0
function difference(a,b){
 let count=0
 for(let i=0;i<a.length;i+=4)if(abs(a[i]-b[i])+abs(a[i+1]-b[i+1])+abs(a[i+2]-b[i+2])>17)count++
 return count
}
for(const model of models.length?models:[...personalCars.map(p=>p.id),'taxi',...Object.keys(fleetSpecs)]){
 const bus=!!fleetSpecs[model],spec=bus?'bus':model
 const c={...pose,spec,model,operator:'SBST',route:'179',dest:'Boon Lay Int',clock:'21:35',gear:1,door:0,v:0,steer:0,travel:0}
 const cab=(mode=0)=>[...sgEye(c,0,0,1,mode,w/h),.59]
 function outside(front,mode=2){
  const a=c.h+(front?PI-.104:.104),d=bus?10.47:5.53
  return [c.x-sin(a)*d,c.elev+(bus?1.31:.992),c.z+cos(a)*d,a,.033,mode,bus?.724:.596,.59]
 }
 function frame(i,cam,first){
  startFrame(cam);staticWorld(cam,()=>drawWorld(cam,w/h,false,c))
  drawSGVehicle(c,first);finish()
  const x=i%2*w,y=Math.floor(i/2)*h
  g.drawImage(sky,x,y);g.drawImage(view,x,y)
  return ctx.getImageData(0,0,w,h).data
 }
 function mirrors(mode){
  for(let k=0;k<5;k++)updateSGMirrors(c,mode,t+=.2,(a,r)=>drawWorld(a,r,true,c))
 }
 mirrors(0)
 const dry=frame(0,cab(),true)
 c.wipers=3;c.rain=.98
 stepWipers(c,3.1)
 const wet=frame(1,cab(),true)
 c.wipers=0
 stepWipers(c,.19)
 const mid=frame(2,cab(),true)
 stepWipers(c,.25)
 const after=frame(3,cab(),true)
 Object.assign(c,{rain:0,wipers:3})
 stepWipers(c,2)
 mirrors(2)
 const dark=frame(4,cab(2),true)
 c.night=true
 const beam=frame(5,cab(2),true)
 c.night=false
 const front=frame(6,outside(true),false)
 c.night=true
 const frontLit=frame(7,outside(true),false)
 c.night=false
 const rear=frame(8,outside(false),false)
 c.dusk=true
 const rearLit=frame(9,outside(false),false)
 const entry={model,wet:difference(dry,wet),moving:difference(wet,mid),cleared:difference(wet,after),
  beam:difference(dark,beam),front:difference(front,frontLit),rear:difference(rear,rearLit)}
 console.log(entry)
 records.push(entry)
 writeFileSync(dir+'/'+model+'.webp',paper.toBuffer('image/webp',88))
}
writeFileSync(dir+'/weather.json',JSON.stringify(records,null,1)+'\n')
for(const row of records){
 for(const key of ['wet','moving','cleared','beam'])assert(row[key]>350,row.model+' '+key)
 for(const key of ['front','rear'])assert(row[key]>25,row.model+' '+key)
}

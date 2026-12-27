// Run from games/reality. Produce fresh, lossless frames outside dist/.
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createCanvas} from '@napi-rs/canvas'
import {db} from '../vehicles-scene.mjs'
import {busTrip} from '../../dist/sg-net.js'
import {busPose} from '../../dist/sg-service.js'
import {drawWorld,createWorld} from '../../dist/sg-world.js'
import {districtLight} from '../../dist/sg-sun.js'
import {prepareSGFleet,drawSGVehicle,sgEye} from '../../dist/sg-fleet.js'
import {resize,init,upload,startFrame,staticWorld,finish,sky,view} from '../../dist/render.js'

const output=resolve(process.argv[2]),w=1280,h=720
mkdirSync(output,{recursive:true})
const {PI,sin,cos,atan2}=Math
await init()
resize(w,h);sky.width=w;sky.height=h
prepareSGFleet()
createWorld()
upload(districtLight())
const trip=busTrip(db.lines.find(([no,d])=>no==='179'&&!d))
const pose=busPose(trip,trip.list.find(s=>s.id==='22521').d)
const bus={...pose,spec:'bus',model:'A22',operator:'SBST',route:'179',dest:'Boon Lay Int',
 clock:'12:35',gear:1,door:0,v:0,steer:0,travel:0}
const pic=createCanvas(w,h),ctx=pic.getContext('2d')
function frame(name,cam,changes={},first=false){
 const c={...bus,...changes,night:cam[5]===2}
 startFrame(cam)
 staticWorld(cam,()=>drawWorld(cam,w/h,false,c))
 drawSGVehicle(c,first)
 finish()
 ctx.drawImage(sky,0,0);ctx.drawImage(view,0,0)
 writeFileSync(output+'/'+name+'.png',pic.toBuffer('image/png'))
}
function side(angle,d,eye,look,forward,fov,mode=0){
 const a=bus.h+angle
 return [bus.x-sin(a)*d+sin(bus.h)*forward,bus.elev+eye,bus.z+cos(a)*d-cos(bus.h)*forward,
  a,atan2(eye-look,d),mode,fov,.59]
}
const stop=side(PI/2+.24,5.9,1.67,1.22,3.67,.95)
frame('platform',stop)
frame('boarding',stop,{door:1,open:true})
frame('night',side(PI/2+.24,5.9,1.67,1.22,3.67,.95,2),{door:1,open:true})
frame('bus',side(PI/2+.42,10.18,1.63,1.58,0,.79),{door:1,open:true})
const near=side(PI/2,3.08,.68,.5,3.32,.68)
frame('rim',near)
frame('roll',near,{travel:.158})
frame('left',near,{steer:-.59})
frame('right',near,{steer:.59})
frame('other-side',side(-PI/2,3.08,.68,.5,3.32,.68))
frame('rear',side(PI/2,3.08,.68,.5,-2.58,.68))
frame('B9TL',stop,{model:'B9TL'})
frame('cab',[...sgEye(bus,0,0,1,0,w/h),.59],{},true)
console.log(output,'22521',pose,'MiB',Math.round(process.memoryUsage.rss()/1048576))

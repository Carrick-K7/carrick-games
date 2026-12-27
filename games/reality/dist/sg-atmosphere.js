import {clearTones,atmosphere,draw,surface} from './render.js'
import {face,model,WHITE} from './geo.js'
import {weather,validRain} from './sg-weather.js'
import {hubZone,tunnelAt} from './sg-net.js'
import {terminalFloor} from './sg-terminals.js'
import {garageAt,localPoint} from './sg-garages.js'
import {inConcourse,closeToBL,uv} from './sg-boon.js'
import {groundAt} from './sg-relief.js'

const cloud=[
 {sky:['#435e79','#849bac','#acbac0','#d2d6d3'],cloud:['#405364','#8395a0','#c6ccd1'],fog:[167,183,193]},
 {sky:['#3e435d','#706a7b','#b5837d','#f6c488'],cloud:['#454059','#ae8278','#ebcabb'],fog:[172,143,139]},
 {sky:['#08132b','#102240','#263857','#666477'],cloud:['#1c2540','#384360','#5b6684'],fog:[48,66,94]}
]
export function precipitation(value){
 weather.rain=validRain(value)
 if(!weather.rain)return atmosphere()
 const overcast=.47+.57*weather.rain
 atmosphere(clearTones.map((base,i)=>({
  ...cloud[i],overcast,wet:true,
  fogK:base.fogK*(1+1.75*weather.rain),
  shade:base.shade*(1-.78*overcast),
  light:base.light.map((v,k)=>v*(1-(i===2?.09:.26-k*.043)*overcast))
 })))
}
export function spaceAt(p){
 const g=garageAt(p)
 if(g&&g.id!=='BAY'&&localPoint(g,p).v>0)return p.mall?'hall':'garage'
 const {x,z}=p,ground=p.y!=null?p.y-1.67:(p.elev||0)-.073
 if(ground<-.18&&hubZone(x,z))return 'hall'
 if(ground<.94&&tunnelAt(x,z,ground))return 'tunnel'
 if(Math.abs(ground)<.72&&(p.concourse||closeToBL(x,z)&&inConcourse(...uv(x,z))||terminalFloor(x,z,ground)!=null))return 'hall'
 return 'street'
}

let drops
export function prepareRain(){
 const material=surface(4,32,(g,w,h)=>{
  const stroke=g.createLinearGradient(0,0,0,h)
  for(const [y,a] of [[0,0],[.15,.08],[.79,.29],[1,0]])stroke.addColorStop(y,'rgba(208,228,247,'+a+')')
  g.fillStyle=stroke;g.fillRect(0,0,w,h)
 },6)
 let seed=3249
 const next=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 // Streaks are translucent world geometry. Occlusion by a bus, a roof or
 // a shop front is handled by the same depth buffer as the street scene.
 drops=Array.from({length:3},()=>model(()=>{
  for(let i=0;i<630;i++){
   const h=next()*Math.PI*2,d=3.4+17*next(),x=d*Math.sin(h),z=-d*Math.cos(h),y=next()*10
   const w=.0045+.012*next(),l=.081+.175*next()
   const a=Math.cos(h)*w,b=Math.sin(h)*w,m=l*.16
   face([x-a,y+l,z-b],[x+a,y+l,z+b],[x+a+m,y,z+b],[x-a+m,y,z-b],WHITE,material)
  }
 }))
}
export function drawRain(cam,time,space){
 if(!weather.rain||space!=='street'||!drops||cam[1]>24)return
 const [x,y,z]=cam,base=groundAt(x,z)
 for(let i=0;i<(weather.rain>.6?3:1);i++){
  const shift=(time*(8.8+1.23*i))%10
  for(const level of [0,10])draw(drops[i],x,base+level-shift+Math.max(0,y-5),z)
 }
}

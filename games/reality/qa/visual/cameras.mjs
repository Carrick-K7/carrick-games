// Fixed world coordinates, metres and radians. Never refit to a new mesh.
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const street=JSON.parse(readFileSync(new URL('./street-poses.json',import.meta.url)))
export function aim(x,z,X,Z,y=1.67,target=1.52,fov=1.08){
 return [x,y,z,Math.atan2(X-x,z-Z),Math.atan2(y-target,Math.hypot(X-x,z-Z)),0,fov,.65]
}
export function cameras(group){
 const result={}
 const take=(id,cam,modes=[0,2])=>{
  for(const mode of modes)result[id+mode]=cam.with(5,mode)
 }
 if(group==='sg'||group==='sz'){
  const bank=JSON.parse(readFileSync(new URL('./'+group+'-poses.json',import.meta.url)))
  for(const [name,cam] of Object.entries(bank))take(name+'-',cam)
 }
 if(group==='radar')return Object.fromEntries(Object.entries(cameras('sg')).filter(([,cam])=>cam[5]===0))
 if(group==='lane'){
  const bank=JSON.parse(readFileSync(new URL('./sg-poses.json',import.meta.url)))
  // A vehicle crossing both horizontal edges, with traffic on the
  // opposite grade in the side mirrors. Vehicle positions change by ID.
  for(const stop of [0,11])for(let i=0;i<=16;i++){
   take('lane'+stop+'-'+String(i).padStart(2,'0')+'-',bank['sg-bus-179-s'+stop])
  }
 }
 if(group==='street')for(const [name,pose] of Object.entries(street))take(name,aim(...pose))
 if(group==='tailor'||group==='arcade'){
  // 78 Tanjong Pagar Road. The coordinate frame belongs to the road
  // recess, not to the original footprint wall above the walkway.
  const x=2648.805149692776,z=7901.158008452043,u=.3040401737931976,v=-.9526592112186824
  const from=(a,d,y=1.67,height=1.35,to=0,zoom=1.08)=>aim(x+a*u-d*v,z+a*v+d*u,x+to*u,z+to*v,y,height,zoom)
  if(group==='arcade'){
   for(let i=0;i<=24;i++){
    const s=1.08-i*.09
    take('arc'+String(i).padStart(2,'0')+'-',from(s,1.36,1.67,1.38,s))
   }
  }else{
   take('saved',[2649.7771710428297,1.67,7900.516629090241,-2.832661909666051,0,0,1.062,.65])
   take('window',from(0,1.79,1.58,1.397,0,1.29),[0,1,2])
   take('rack',from(-.88,1.61,1.62,1.43,-.15))
   take('menswear',from(1.09,1.43,1.62,1.42,.19))
   take('brass',from(.29,.804,1.413,1.16,.04))
   take('display',from(-.28,.538,1.582,1.248,-.32,1.23))
   take('portico',from(1.89,1.218,1.67,1.53,.26))
   take('sign',from(.04,1.531,1.64,2.24,0,1.22))
  }
 }
 if(group==='hall'||group==='slide'){
  const [,,x,z]=street.B3
  const u=-.9838195801219376,v=.17916203216277257
  const from=(at,d,y=1.58,height=1.34,to=0,depth=0)=>aim(x+at*u-d*v,z+at*v+d*u,x+to*u+depth*v,z+to*v-depth*u,y,height)
  if(group==='slide'){
   // A two metre sideways walk with the gaze kept parallel to the façade normal.
   for(let i=0;i<=24;i++){
    const s=(i-12)/12
    take('walk'+String(i).padStart(2,'0')+'-',from(s,2.44,1.6,1.31,s))
   }
  }else{
   take('B3',aim(...street.B3),[0,1,2])
   take('axis',from(0,2.5),[0,1,2])
   take('left',from(-1.8,2.1))
   take('right',from(1.8,2.1))
   take('low',from(.62,1.84,.86,1.32))
   take('close',from(0,1.1))
   take('post',from(.24,.91,1.46,1.23,-1.32,1.15))
   take('notice',from(-.43,1.04,1.61,1.34,1.34,1.25))
  }
 }
 if(!Object.keys(result).length)throw Error('Unknown visual scene '+group)
 return result
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const group=process.argv[2]||'hall'
 const city=group==='sz'?'sz':'sg'
 console.log(JSON.stringify({basis:'4de2f0be9f49e7663548274d5773c10fa4a96720',city,group,cameras:cameras(group)}))
}

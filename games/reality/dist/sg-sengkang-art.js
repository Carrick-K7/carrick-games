// The concourse surrounds the bus park. Its entrances share a street
// level with the NE16 hall and the lower landing of the STC link.
import {plane,local,box,pole,PI} from './geo.js'
import {mats} from './paint.js'
import {LIT} from './render.js'
const steel=0x46585d,green=0x127366,ivory=0xe6ede6,yellow=0xffcd46,glass=0x547583
export function sengkangHall(t,signs,sign){
 const {x,z,h,at}=t.face
 const tex=k=>signs.get(t.id+k)
 const hung=(u,v,a,width,board,back=board,y=3.25)=>{
  const [x,z]=at(u,v)
  local(x,0,z,h+a,()=>{
   for(const d of [-.41,.41])pole(d*width,(y+6.02)/2,0,.036,6.02-y,steel,6)
   sign(0,y,0,width,width*.247,tex(board),tex(back))
  })
 }
 // Street level D. The tactile path first turns left towards the hall.
 const e=t.entry
 local(e.x,0,e.z,e.h,()=>{
  box(0,3.97,-3.5,7.75,.24,8.25,ivory,true)
  for(const d of [-1,1]){
   box(3.81*d,3.91,-3.5,.18,.46,8.29,green)
   box(3.52*d,1.98,-.48,.21,3.88,.27,steel)
   plane(3.51*d,.102,-3.51,.11,7.94,green)
  }
  for(const p of [-.38,-3.87,-7.46])plane(0,3.84,p,2.73,.14,ivory,LIT)
  sign(0,3.11,-6.07,4.13,1.04,tex('bus'),tex('street'))
 })
 hung(-44.57,47,0,4.6,'hall','street')
 hung(-39.85,32.39,PI/2,4.52,'south','street')
 hung(-32.24,33,0,5.33,'east','street')
 hung(-40.1,-5,PI/2,4.59,'rail','way')
 hung(-35.63,-31.43,-PI*.23,4.3,'alight','way')
 // The driver can read the direction of the side exit over the near
 // side of the driveway. The sign stays clear of a high-deck bus.
 hung(42.1,11.95,PI/2,4.11,'out','out',5.34)
 local(x,0,z,h,()=>{
  plane(2.2,.046,-6.6,47.9,72.32,0xc2c1bb,mats.road,9,13)
  plane(-32.83,.089,-10.07,8.36,104,0xe6e2d6,mats.pave,6,64)
  plane(33.74,.093,1.5,9.64,68.2,0xe1dccf,mats.pave,7,42)
  plane(-4.82,.088,39.95,67.7,10.5,0xdbded4,mats.pave,42,7)
  for(const u of [-32,-17,-2,13,28,43]){
   box(-29.5,5.82,-u,11.33,.41,.42,steel)
   plane(-32.58,5.59,-u,4.17,.16,ivory,LIT)
   if(u>=43)continue
   box(32.08,5.84,-u,11.74,.36,.44,steel)
   plane(33.47,5.63,-u,4.31,.16,ivory,LIT)
  }
  for(const v of [-24,-9,6,21,36]){
   box(-v,5.73,39.84,.45,.58,10.58,steel)
   plane(-v,5.41,40.04,.16,4.57,ivory,LIT)
  }
  // Continuous public frontage on both long sides. The end gaps
  // remain open where the street links reach Sengkang Square.
  for(const [v,left,right]of [[37.18,-34,53],[-38.67,-30,32]]){
   const n=Math.ceil((right-left)/4.6),size=(right-left)/n
   for(let j=0;j<n;j++){
    const u=left+size*(j+.5)
    box(-v,2.96,-u,.17,5.95,size-.05,glass)
    box(-v,1.36,-u,.22,.1,size,ivory)
    box(-v,.36,-u,.26,.72,size,green)
    box(-v,3.06,-u+size/2,.31,6.13,.16,steel)
    box(-v,5.38,-u,.34,.44,size,green)
   }
  }
  for(const u of [-10,6,21,36])for(const v of [-10.42,7.66]){
   plane(-v,.07,-u,2.87,.15,yellow)
  }
  for(let j=0;j<7;j++)plane(19.46,.074,-47-j*3,.141,1.46,ivory)
  plane(17.68,.077,-70.28,3.07,.31,ivory)
 })
 for(const p of t.reserve)local(p.x,0,p.z,p.h,()=>{
  for(const d of [-1,1]){
   plane(d*1.79,.079,0,.09,13.72,ivory)
   plane(d*1.24,.079,-6.79,1.2,.12,ivory)
  }
 })
 // Screening leaves both passenger doors accessible. Clear sections
 // at the leading and rear doors connect directly to the public trail.
 for(const s of t.stands)local(s.x,0,s.z,s.h,()=>{
  for(const [a,b]of [[-6.7,-6.03],[-3.03,-1.86],[1.54,3.54],[5.68,6.32]]){
   const p=(a+b)/2
   box(-4.08,2.31,p,.069,4.27,b-a,glass)
   for(const y of [.43,1.34])box(-4.08,y,p,.1,.11,b-a,ivory)
   for(const d of [a,b])box(-4.08,2.39,d,.12,4.53,.12,steel)
  }
  box(-4.08,4.62,-.2,.22,.4,13.09,s.zone)
  for(const z of [-4.69,-.04]){
   box(-4.08,4.81,z,.13,.4,.14,steel)
   box(-4.08,4.46,z,.31,.14,1.56,0x71d0a5)
  }
 })
}

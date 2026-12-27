import {parkingDirections} from './sg-garage-walk.js'
import {decks,deckPose} from './sg-garages.js'
import {jmLot,jmApproach,inJM16} from './sg-jm16.js'
// Game lots surveyed against the collision/road layers. These are simulated
// surface bays, not a directory of real car parks or live vacancy information.
const data={
 sg:[
 ['NUS','国大 · 大学城',-5064.113,4951.261,1.373401],
 ['NTU','南大 · 南洋连路',-15290.735,970.115,3.028512],
 ['SEN','圣淘沙 · 英比奥路',-265.659,10538.483,1.626576],
 ['BAY','滨海湾花园附近',4490.921,7567.257,-2.578543],
 ['ECP','东海岸公园',10307.708,5344.667,2.907776],
 ['ORC','乌节路附近',1387.16,5193.665,2.254326],
 ['PGL','榜鹅',9131.016,-6147.126,2.082455],
 ['WDL','兀兰广场附近',-3563.529,-9467.622,1.835107],
 ['SIN','樟宜机场附近',18739.228,-936.42,-1.158535],
 ['BNL','文礼站附近',-12723.27,1405.221,-1.231168],
 ['JM16','裕廊西 659 · JM16 一层',jmLot.x,jmLot.z,jmLot.h,jmApproach]
 ],
 sz:[
 ['VAN','坂田万科广场附近',-53.338,-27.230,-0.176815],
 ['CLD','天安云谷附近',-301.892,-3552.614,2.107556],
 ['YMG','杨美站附近',907.304,120.242,0.309604],
 ['HUA','华为站附近',-264.219,-2457.16,-1.942132],
 ['XUE','雪象站附近',701.405,-3397.277,2.151365],
 ['GYY','光雅园站附近',-1037.553,1264.945,-1.589206],
 ['THS','天虹商场附近',-1215.095,-620.75,-1.207408]
 ]
}
export const bayWidth=3.25,bayLength=6.4
export const lots=Object.fromEntries(Object.entries(data).map(([city,rows])=>[city,rows.map(([id,name,x,z,h,approach])=>({id,name,x,z,h,c:Math.cos(h),s:Math.sin(h),approach}))]))
export const parkingLots=city=>city==='sg'?[...lots.sg,...decks]:lots[city]
export function pose(lot,bay,manual=false,noseIn=false){
 const dx=(bay-2)*bayWidth,dz=manual?8.6:0
 return {...(lot.level?deckPose(lot):{}),x:lot.x+lot.c*dx-lot.s*dz,z:lot.z+lot.s*dx+lot.c*dz,h:lot.h+(noseIn?0:Math.PI)}
}
export function slot(lot,bay){return lot.id+'-0'+bay}
export function parkingBeacon(city,car,person){
 if(!person||!car?.parked||car.released)return null
 const lot=parkingLots(city).find(q=>car.parked.startsWith(q.id+'-'))
 if(!lot||locateLot(city,car.x,car.z)?.lot!==lot)return null
 const info={name:lot.name,code:car.parked,level:lot.level||(lot.approach?'L1':'地面')}
 // Interior coordinates belong to the store, not to the exterior road map.
 if(person.shop!=null)return {...info,metres:null,arrow:''}
 const via=city==='sg'&&parkingDirections(car,person)
 const dx=(via||car).x-person.x,dz=(via||car).z-person.z
 if(via)info.via=via.label
 const angle=Math.atan2(dx,-dz)-person.h
 return {...info,metres:Math.hypot(dx,dz),arrow:'↑↗→↘↓↙←↖'[(Math.round(angle*4/Math.PI)%8+8)%8]}
}
export function locateLot(city,x,z){
 for(const lot of parkingLots(city)){
  const u=x-lot.x,v=z-lot.z
  if(Math.abs(u)>22||Math.abs(v)>22)continue
  const dx=u*lot.c+v*lot.s,dz=v*lot.c-u*lot.s
  if(Math.abs(dx)<=6.05&&dz>=-4.2&&dz<=13.1)return {lot,dx,dz}
 }
 return null
}
// Compute exact projections of the oriented body on both bay axes.
// Dimensions are half-extents in metres, matching the two vehicle engines.
export function assess(city,car,size){
 if(car.bus||car.spec==='bus')return null
 const q=locateLot(city,car.x,car.z)
 if(!q||Math.abs((car.elev||0)-(q.lot.floor||0))>.35||q.lot.level&&car.garage?.id!==q.lot.source)return null
 const {lot,dx,dz}=q,delta=car.h-lot.h
 const c=Math.abs(Math.cos(delta)),s=Math.abs(Math.sin(delta))
 const bay=Math.max(1,Math.min(3,2+Math.round(dx/bayWidth)))
 const offset=dx-(bay-2)*bayWidth
 const side=bayWidth*.5-Math.abs(offset)-size.W*c-size.L*s
 const end=bayLength*.5-Math.abs(dz)-size.L*c-size.W*s
 const angle=Math.asin(s)*180/Math.PI
 const lateral=bayWidth*.5-size.W*c-size.L*s,depth=bayLength*.5-size.L*c-size.W*s
 const clear=[lateral+offset,lateral-offset,depth+dz,depth-dz]
 // The current surface lots are flat. Never snap a car balanced on a ramp
 // or a different floor to the bay below it.
 const slope=Math.max(Math.abs(car.pitch||0),Math.abs(car.roll||0))
 return {...q,bay,offset,side,end,angle,clear,slope,code:slot(lot,bay),fits:side>=.04&&end>=.04&&angle<=12&&slope<.075,stopped:Math.abs(car.v)<.045}
}
export function observe(city,car,size,dt,active){
 const q=assess(city,car,size)
 if(!q||!q.fits||car.parked!==q.code)car.parked=null
 if(!q||!car.parkingAim?.startsWith(q.lot.id+'-')){
  const entering=city==='sg'&&car.parkingAim?.startsWith('JM16-')&&inJM16(car.x,car.z,7)
  if(!entering&&(!car.garage?.aim||car.parkingAim!==car.garage.aim))car.parkingAim=null
 }
 if(!active||!q?.stopped||!q.fits||car.parked||car.released){
  car.parkTime=0
  if(!q?.fits)car.released=false
  return false
 }
 car.parkTime=(car.parkTime||0)+dt
 if(car.parkTime<.72)return false
 car.parked=q.code;car.parkingAim=null;car.v=0;car.steer=0;car.throttle=0;car.parkTime=0
 return true
}
export function parkingPins(g,city,project,r=9){
 g.save();g.font='bold '+Math.round(1.37*r)+'px Arial';g.textAlign='center';g.textBaseline='middle'
 for(const t of parkingLots(city)){
  const [x,y]=project(t)
  if(x<-r||x>g.canvas.width+r||y<-r||y>g.canvas.height+r)continue
  g.fillStyle='#e7f9ff';g.fillRect(x-r,y-r,r*2,r*2)
  g.fillStyle='#1163b3';g.fillRect(x-r+1.4,y-r+1.4,r*2-2.8,r*2-2.8)
  g.fillStyle='white';g.fillText('P',x,y+.7)
 }
 g.restore()
}

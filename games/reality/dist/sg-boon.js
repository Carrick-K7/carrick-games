// Local metres. Origins fitted to the two surveyed service lanes at 22009.
// Berth assignments and public wayfinding sources / limitations in DATA.md.
// OSM-derived alignments are distributed under ODbL 1.0 with the other data.
import {turns} from './sg-stand-plan.js'
import {coachBends} from './sg-ntu-turns.js'
export const origin=[-12746.6,1182.5,-.34557]
const [X,Z,A]=origin,c=Math.cos(A),s=Math.sin(A)
export const world=(u,v)=>[X+c*u-s*v,Z+s*u+c*v]
export const uv=(x,z)=>[c*(x-X)+s*(z-Z),c*(z-Z)-s*(x-X)]
export const closeToBL=(x,z)=>Math.abs(x-X)<155&&Math.abs(z-Z)<161
export const gates=[
 ['179A','181','181A','181M','193'],['192','241','242'],['179','243G','252','405'],
 ['199','79','243W'],['178','187','251'],['172','180','180A','240'],
 ['157'],['194'],['198','198A'],['174e'],['154','154B'],['249','249A'],['30'],['174'],['246']
]
export const defaults=['181','192','179','199','178','172',...gates.slice(6).map(a=>a[0])]
// The loop 79 calls here mid-trip. Alighting-only termini have no departures.
export function outbound(lines,no){
 return lines.find(l=>l[0]===no&&l[3].slice(0,-1).includes('22009'))
}
export const gateX=i=>-72+i*19.6
export const paths=[-60,-22,2.5]
// The end-on bays are estimated inside the void of the OSM footprint.
// Closed B16 & B17 stay in the scene, outside the service registry.
export const eastV=i=>5.65-6.2*(i-6)
export const eastU=76.95
export const eastRow=(v)=>Math.round((eastV(6)+2.72-v)/6.2)+6
export const exits=[-55,-41,-27,-13]
export function eastRoad(u,v){
 return along(u,70.3,99.95)&&along(v,-61,24.78)||
        along(u,87.6,96.35)&&along(v,-85,-56)
}
export function eastDoor(i,offset=0){
 const [x,z]=world(68.05-offset,eastV(i)+2.72)
 return {x,z,h:A+Math.PI/2,eye:1.67,concourse:true}
}
export function eastHall(p){
 if(!closeToBL(p.x,p.z))return false
 const [u,v]=uv(p.x,p.z)
 return eastRoad(u,v)
}
// In the southern end bay a 14.6 m chase arm would extend beyond the
// building. Slide it around the rear corner inside the open courtyard.
export function apronView(car,h,reach,tilt,zoom,mode){
 if(!closeToBL(car.x,car.z))return
 const [u,v]=uv(car.x,car.z)
 if(!along(u,70.3,98.5)||!along(v,-59,22.5))return
 const a=h-A,arm=Math.max(10.8,reach)
 let x=u-Math.sin(a)*arm,z=v+Math.cos(a)*arm
 if(z<18&&x<98.15&&x>72.5&&z> -58.8&&reach===arm)return
 const swing=Math.min(1,Math.max(0,(z-18)/10))
 x=Math.max(72.5,Math.min(98.15,x+8.6*swing*swing*(3-2*swing)))
 z=Math.max(-58.8,Math.min(22.06,z))
 let gap=Math.hypot(x-u,z-v)
 if(gap<8.5){
  const dx=Math.sqrt(8.5**2-(z-v)**2)
  x=u+(u+dx>98.15?-dx:dx);gap=8.5
 }
 const [X,Z]=world(x,z),y=car.elev+Math.min(5.18,Math.max(4.6,4.91*zoom))
 return [X,y,Z,A+Math.atan2(u-x,z-v),Math.min(1.49,Math.max(-.8,Math.atan2(3.67,gap)+tilt)),mode,1.055,.58]
}
export const berthIndex=no=>gates.findIndex(g=>g.includes(no))
const along=(x,a,b)=>x>=a&&x<=b
// Recess the end glass beyond B1 to leave room for the rear overhang.
export const westEdge=u=>u< -73.54?3.27:1.57
export function inConcourse(u,v){
 return along(u,60.5,70.34)&&along(v,-58.65,21.99)
   ||along(u,43.5,49.9)&&along(v,19,66)
   ||along(u,-85,61)&&along(v,westEdge(u),22)
   ||along(u,48.15,61)&&along(v,-78,7)
   ||along(v,19,66)&&paths.some(x=>Math.abs(x-u)<=3.2)
   ||along(v,62.5,73)&&along(u,-64,52)
   ||along(v,69,80)&&(Math.abs(u-2.5)<3.25||Math.abs(u-46.7)<3.25)
}
// Pass only through the modelled openings of the mall / EW27. Never bypass
// collisions with the neighbouring buildings or the service islands.
export function boonPassage(passage){
 // The shop edge in sg-underpass.py was inferred from the former
 // approach. Give the new B4 turn a rounded inside corner. Rendering
 // and solid geometry both use this same ground-floor outline.
 const [name,rings,columns,lights]=passage
 const rooms=rings.map(([p,...holes])=>{
  const [u,v]=uv(p[0],p[1])
  if(Math.hypot(u-41.65,v+4.99)>.12)return [p,...holes]
  const arc=[]
  for(let i=0;i<=10;i++){
   const a=i*Math.PI/20
   arc.push(...world(32.1+9.66*Math.sin(a),-14.62+9.66*Math.cos(a)))
  }
  return [[...arc.slice(-2),...p.slice(2,-2),...arc],...holes]
 })
 return [name,rooms,columns,lights]
}
export function passage(x,z,b){
 if(!closeToBL(x,z))return null
 const [u,v]=uv(x,z)
 if(b.passage?.[0]==='Boon Lay Int'&&(inConcourse(u,v)||eastRoad(u,v)))return false
 if(b.sg?.type==='train_station'&&along(v,71,111)&&(Math.abs(u-2.5)<3||v<=79&&Math.abs(u-46.7)<3))return false
 return null
}
export function gateAt(p,r=4.1){
 if(!p||!closeToBL(p.x,p.z))return -1
 const [u,v]=uv(p.x,p.z)
 if(u>60){
  const i=eastRow(v)
  return i>=6&&i<gates.length&&u>69.7-r&&u<70.3&&Math.abs(v-eastV(i)-2.72)<1.14?i:-1
 }
 return v<1.46||v>r+1.85?-1:gates.findIndex((_,i)=>i<6&&Math.abs(u-gateX(i))<1.65)
}
export function footBlock(x,z){
 if(!closeToBL(x,z))return false
 const [u,v]=uv(x,z)
 if(along(u,60,100.5)&&along(v,-85,25)){
  if(v< -58.42||v>21.7||u>69.85)return true
  const i=eastRow(v),d=Math.abs(v-eastV(i)-2.72)
  if(u>62.45&&(i>=15||i<6||d>1.13&&d<1.76))return true
  if(u>66.95&&d>1.07)return true
  if(u>63.96&&u<66.96&&v<6&&v> -45&&Math.abs((v-eastV(6)+.42)/6.2-Math.round((v-eastV(6)+.42)/6.2))<.10)return true
  if(u>61&&u<63.25&&v>14.4&&v<20.65)return true
 }
 if(along(u,-85,60)&&along(v,-78,22)){
  if(v<Math.max(1.6,westEdge(u)+.23)&&u<48.2)return true
  if(v<1.6&&u>48.2&&u<48.7&&!exits.some(t=>Math.abs(t-v)<1.2))return true
  if(v<2.48&&v>=1.6&&u<43&&!gates.some((_,i)=>i<6&&Math.abs(u-gateX(i))<1.03))return true
  if(u<-85||v>21.7&&Math.abs(u-46.7)>2.93&&!paths.some(t=>Math.abs(t-u)<2.94))return true
  for(let i=0;i<6;i++){
   const a=u-gateX(i)
   if(along(v,3.22,9.4)&&Math.abs(Math.abs(a)-1.32)<.28)return true
   if(Math.abs(a-6)<.62&&Math.abs(v-7)<.62)return true
   if(Math.abs(a-5.75)<1.96&&Math.abs(v-4.3)<.65)return true
  }
 }
 return false
}
export const blSpots=[['boonlay','文礼地铁站','Boon Lay MRT · EW27',2.5,110.1,0],['jp','裕廊坊','Jurong Point',46.7,64,-Math.PI/2],['bl','文礼巴士转换站','Boon Lay Bus Interchange · B1–B15',2.5,77.2,0],
 ['bl3','文礼站 B3','Boon Lay · 179 → NTU',gateX(2),15,0],['bl4','文礼站 B4','Boon Lay · 199 → NTU',gateX(3),15,0],
 ['ble','文礼东厅','Boon Lay East · B7–B15',57.9,15.8,0],
 ['ew27e','文礼站 E 出口','Boon Lay · Exit E',46.7,77.2,0],
 ...gates.slice(6).map((lines,j)=>['bl'+(j+7),'文礼站 B'+(j+7),'Boon Lay East · '+lines.join(' / '),62.03,eastV(j+6)+2.72,Math.PI/2])]
 .map(([slug,zh,name,u,v,h])=>{const [x,z]=world(u,v);return {slug,zh,name,x,z,h:A+h,eye:1.67,tilt:0,concourse:true}})
export function boardingPoint(i){
 if(i>=6)return eastDoor(i)
 const [x,z]=world(gateX(i),4.3)
 return {x,z,h:A,eye:1.67,concourse:true}
}
// The public stop pin is the interchange centroid. New geometry applies to
// the two separate driveways, keeping the nominal stop id for connections.
export function boonLink(link,no,from,to){
 if(!link||from.id!=='22009'&&to.id!=='22009')return link
 const k=berthIndex(no)
 const q=[],add=(u,v)=>q.push(...world(u,v).map(n=>Math.round(n*10)))
 const coords=j=>uv(link[j]/10,link[j+1]/10)
 const after=(start,fn)=>{for(let j=start;j<link.length;j+=2)if(fn(...coords(j)))return j;return -1}
 if(k>=6){
  const v=eastV(k)
  if(from.id==='22009'){
   // Back east and arc south, stop, select forward and exit to the north.
   const tail=after(0,(u,v)=>u>106&&u<111&&v< -106&&v> -113)
   if(tail<0)throw Error('East exit alignment changed '+no)
   Object.assign(from,{berth:'B'+(k+1),gate:k,east:true})
   add(eastU,v);add(80.1,v)
   for(let i=1;i<=24;i++){
    const a=i*Math.PI/48
    add(80.1+9.9*Math.sin(a),v+9.9*(1-Math.cos(a)))
   }
   add(90,v+12)
   from.changeGear=q.length/2-1
   add(90,v+6);add(90,-58);add(89.52,-93.2);add(89.7,-96.6)
   add(90.43,-99.03);add(91.95,-101.35);add(94.21,-103.36);add(99.68,-106.8);add(103.7,-108.73)
   return q.concat(link.slice(tail))
  }
  if(to.id==='22009'){
   const start=after(0,(u,v)=>u>111&&u<116&&v> -102&&v< -96)
   if(start<0)throw Error('East entry alignment changed '+no)
   Object.assign(to,{berth:'B'+(k+1),gate:k,east:true,alight:true})
   q.push(...link.slice(0,start+2))
   add(106.6,-98.23);add(102.4,-97.6);add(98.95,-95.9);add(96.1,-93)
   add(94.8,-89.43);add(94.5,-85);add(94.5,v-11.4)
   for(let i=1;i<=24;i++){
    const a=i*Math.PI/48
    add(83.1+11.4*Math.cos(a),v-11.4+11.4*Math.sin(a))
   }
   add(eastU,v)
   return q
  }
 }
 if(from.id==='22009'&&k>=0){
  const tail=after(0,(u,v)=>u< -10&&v< -93&&u> -30)
  if(tail<0)return link
  from.berth='B'+(k+1);from.gate=k
  add(gateX(k)+4.95,0);add(gateX(k)-5,0)
  add(-82,0);add(-86,-.7);add(-89.8,-2.9);add(-92,-6.1)
  add(-92.9,-10);add(-92.9,-42);add(-92,-45.6);add(-89.7,-48.6)
  add(-86.6,-50.3);add(-82,-50.88);add(26,-51.4)
  add(30.3,-52.2);add(33.7,-54.5);add(36,-58);add(36.7,-62)
  add(36.7,-86.5);add(35.8,-91.2);add(33.1,-94.7);add(29,-96.8);add(24,-97.8)
  return q.concat(link.slice(tail))
 }
 if(to.id==='22009'){
  // Stop 79 is also a through stop. It continues from its own B4 door.
  const thru=no==='79'
  const j=after(0,(u,v)=>u>34&&u<40&&v< -104&&v> -110)
  const east=after(0,(u,v)=>u>53&&u<60&&v< -95&&v> -100)
  if(j===-1&&east===-1)return link
  // The coach reaches the alighting lane from either side of St 64.
  // Round the same mapped corners on every line sharing that approach.
  let approach=link.slice(0,(j===-1?east:j)+2)
  if(no==='179A')approach=coachBends(turns(approach,[[-139175,7212,13],[-135794,11091,12.4]]))
  if(no!=='179')approach=turns(approach,[[-129131,11296,11.6],[-129185,9846,12]])
  q.push(...approach)
  for(const [u,v]of j===-1?[[52,-97.1],[49,-95.3],[47,-92.5],[46.2,-88.3]]:[[40.3,-106.2],[43.5,-103.7],[45.6,-100.3],[46,-96.3]])add(u,v)
  if(thru){
   // 79 bypasses the drop-off doors. Keep both the tail on entry
   // and the front overhang on exit clear of the glass corner.
   add(44.95,-48)
   for(let i=0;i<=14;i++){
    const a=Math.PI*i/28
    add(34.15+10.8*Math.cos(a),-12.45+10.8*Math.sin(a))
   }
   add(22,-1.55);add(12,-.8);add(3,0)
   add(gateX(k)+4.95,0)
  }else{
   // No verified permanent per-line alighting assignments. Four open positions
   // for the simulation, identified only as the shared alighting zone.
   const v=exits[no==='179'?2:no==='199'?1:parseInt(no,10)%exits.length]
   to.berth='下客区';to.alight=true
   add(46.4,v-10);add(46.4,v)
  }
  return q
 }
 return link
}
export function westHall(p){
 if(!closeToBL(p.x,p.z))return false
 const [u,v]=uv(p.x,p.z)
 return along(u,-97,51)&&along(v,-85,2.7)
}

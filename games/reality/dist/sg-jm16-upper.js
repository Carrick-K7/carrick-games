// The mapped five-storey JM16 frontage. Only the ground aisle is
// traversable. Bays, stationary cars and services in the solid portions
// are original scenery. Driving and pedestrian data never read this module.
import {box,wall,plane,face,local,WHITE} from './geo.js'
import {LIT} from './render.js'
import {onWall} from './sg-frontage.js'
import {groundAt} from './sg-relief.js'
import {onGround} from './sg-hills.js'
import {drawLocal} from './sg-locals.js'
import {prepareDeck,fixtures as art,lamps} from './sg-jm16-light.js'

const {PI,sin,cos,round,abs,hypot,tan,max}=Math
const rail=0x829190,steel=0x45595b,dark=0x293c40,paint=0x23615c,depth=7.02
const still={travel:0,pitch:0,steer:0}
let rows

// At street level the columns restart either side of every vehicle or
// pedestrian passage. Fit the bays to those spans, leaving the end caps
// on the two short elevations for services. Depth stays inside the 5.7 m
// strip of solid structure in front of the existing internal aisle.
function streetBays(edge,face,cars){
 const cells=[]
 for(const [j,[l,r]]of edge.solid.entries()){
  const n=max(1,round((r-l)/7.5)),w=(r-l-.36)/n
  for(let i=0;i<n;i++){
   const x=l+.18+(i+.5)*w,a=x-w/2,b=x+w/2
   const service=w<5.6||face%2&&max(abs(a),abs(b))>edge.w/2-5.68
   const count=service?0:w>=7.3?3:2,slots=[]
   for(let k=0;k<count;k++){
    const u=x+((k+.5)/count-.5)*w
    const seed=50000+face*2801+j*641+i*53+k*11
    const occupied=(Math.imul(seed,2654435761)>>>12)%9<7
    slots.push({u,occupied})
    if(!occupied)continue
    const d=2.91+.04*sin(seed),p=onWall(edge,u,-d)
    const h=edge.a+(seed%3?PI:0)+sin(seed*.67)*.022
    cars.push({id:seed,x:p.x,y:.145,z:p.z,h,u,d,level:0})
   }
   cells.push({x,w,slots,start:i===0,end:i===n-1})
  }
 }
 return cells
}

// The grid coincides with the existing parapet joints. Two solid end bays
// per side separate the rows at the corners and close all grazing sightlines.
export function parkingRows(edges,rise){
 return edges.map((edge,face)=>{
  const n=round(edge.w/7.5),w=(edge.w-.36)/n
  const bays=[],cars=[]
  for(let j=1;j<=4;j++)for(let i=1;i<n-1;i++){
   const along=(i+.5-n/2)*w,y=j*rise,slots=[]
   for(let k=0;k<3;k++){
    const seed=(face+1)*7919+j*257+i*47+k*13
    const u=along+(k-1)*w/3
    const occupied=(Math.imul(seed,2654435761)>>>12)%7<5
    slots.push({u,occupied})
    if(!occupied)continue
    const d=2.946+.101*sin(seed)
    const p=onWall(edge,u,-d)
    const h=edge.a+(seed%4?0:PI)+sin(seed*.81)*.028
    cars.push({id:seed,x:p.x,y:y+.145,z:p.z,h,u,d,level:j})
   }
   bays.push({along,y,slots})
  }
  const street=streetBays(edge,face,cars)
  // A parked car has a fixed inclination for the life of this plot.
  for(const c of cars)c.place=onGround(c.x,c.y,c.z)
  return {edge,w,n,bays,street,cars}
 })
}

function serviceBay(x,y,w){
 const h=3.24
 wall(x,y+1.62,-.422,w,h,0,WHITE,art.concrete,.63)
 for(const side of [-1,1]){
  const at=x+side*w*.242
  wall(at,y+1.77,-.387,w*.384,1.622,0,dark)
  box(at,y+2.599,-.23,w*.412,.103,.438,rail,true)
  box(at,y+.935,-.23,w*.404,.097,.411,rail,true)
  for(let k=0;k<=12;k++){
   const t=y+1.05+.119*k,r=.18*w
   face([at-r,t+.038,-.223],[at+r,t+.038,-.223],[at+r,t-.032,-.103],[at-r,t-.032,-.103],
    k%3?0xa6b1ac:0x9eaaa6)
  }
 }
}
function lamp(x,y,z,w){
 box(x,y-.188,z,w,.104,.176,steel,true)
 plane(x,y-.244,z,w-.094,.117,0xfff2ce,LIT)
 wall(x,y-.22,z+.091,w-.118,.041,0,0xfff3d8,LIT)
 for(const s of [-1,1])box(x+s*w*.37,y-.125,z,.036,.063,.081,steel)
}
function bay(x,y,w,rise,slots,depth){
 const top=y+rise,span=w/slots.length
 wall(x,y+1.62,-depth,w,rise,0,WHITE,art.back)
 plane(x,y+.145,-depth/2,w,depth,WHITE,art.slab)
 plane(x,top-.092,-depth/2,w,depth,WHITE,art.ceiling)
 wall(x,y+.411,-.123,w,.603,0,WHITE,art.concrete,.55)
 plane(x,y+.71,-.066,w,.144,WHITE,art.concrete)
 // Roll the tubes to catch a narrow highlight above their centres.
 for(const height of [.918,1.107]){
  const point=(s,k)=>[x+s*w*.5,y+height+.027*sin(k*PI/4),-.158+.027*cos(k*PI/4)]
  for(const [k,light]of [1.16,1,.96,.79,.72,.52,.61,.88].entries()){
   face(point(-1,k),point(1,k),point(1,k+1),point(-1,k+1),rail,0,light)
  }
 }
 for(let i=0;i<6;i++){
  const u=x+w*((i+.5)/6-.5)
  box(u,y+.92,-.181,.043,.45,.066,steel)
  box(u,y+.741,-.181,.09,.052,.096,rail)
 }
 // Folded fascia, soffit, side returns and the beam above the lane.
 box(x,top-.15,-.26,w,.3,.541,0x919e9e,true)
 wall(x,top-.137,.026,w,.274,0,WHITE,art.concrete)
 wall(x,top-.29,.022,w,.061,0,steel)
 box(x,top-.214,-.788*depth,w,.243,.283,rail,true)
 for(const z of [-.255*depth,-.723*depth])for(const lampX of lamps)lamp(x+w*lampX,top,z,w*.292)
 for(const [z,colour] of [[-3.68,0x8a4534],[-3.95,0x53626a]]){
  box(x,top-.266,z,w,.083,.083,colour,true)
  for(const s of [-1,1])box(x+s*w*.35,top-.209,z,.044,.196,.118,steel,true)
 }
 for(const {u}of slots){
  plane(u,y+.151,-5.441,span-.004,.076,0xdacf9f,LIT)
  plane(u+span/2-.037,y+.151,-2.95,.074,4.93,0xdacf9f,LIT)
  for(const s of [-1,1]){
   box(u+s*.706,y+.21,-1.009,.574,.131,.177,0x444b49,true)
   plane(u+s*.706,y+.277,-1.009,.448,.145,0xdeae50)
  }
 }
}
function ground(street,rise){
 const limit=5.53
 for(const [i,{x,w,slots,start,end}]of street.entries()){
  if(slots.length)bay(x,0,w,rise,slots,limit)
  else if(w>2)serviceBay(x,0,w)
  else wall(x,rise/2,-.083,w,rise,0,WHITE,art.concrete)
  // Returns seal the back of every service core and doorway. Their front
  // edges stay behind the outside column and clear of angled driveway cuts.
  for(const s of [-1,1]){
   const u=x+s*w/2
   // At the four corners a deep return behind a louvre would cross
   // the neighbouring entrance, effectively hiding its first car.
   const reach=slots.length||s<0&&!start&&street[i-1].slots.length?limit:.426
   if(s<0||end)wall(u,rise/2,-reach/2,reach,rise,PI/2,WHITE,art.back,.78)
   if(s<0?start:end){
    wall(u+s*.075,rise/2,-.026,.15,rise,0,WHITE,art.concrete)
   }
   if(s<0||end)box(u,rise/2,-.201,.253,rise,.383,0x868f8c)
  }
 }
}
function upper({edge:e,n,w,bays,street},rise){
 const opening=(n-2)*w
 local(e.x,0,e.z,e.a,()=>{
  ground(street,rise)
  for(const b of bays)bay(b.along,b.y,w,rise,b.slots,depth)
  for(const s of [-1,1]){
   wall(s*opening/2,3*rise,-depth/2,depth,4*rise,PI/2,WHITE,art.back,.75,1,4)
   const side=(e.w-opening)/2
   for(let j=1;j<=4;j++)serviceBay(s*(opening+side)/2,j*rise,side)
   wall(s*(e.w/2-.003),3*rise,-.229,.461,4*rise,PI/2,WHITE,art.concrete,.66,.18,4)
   for(let j=1;j<=4;j++){
    const x=s*(opening+side)/2
    plane(x,j*rise+.12,-.205,side,.445,rail)
    plane(x,(j+1)*rise-.079,-.205,side,.445,rail)
   }
  }
  for(let i=1;i<n;i++){
   const u=(i-n/2)*w
   box(u,3*rise,-.234,.324,4*rise,.483,0x868f8c)
   box(u,3*rise,-5.535,.394,4*rise,.436,0x889290)
   for(let j=1;j<=4;j++){
    const y=j*rise
    box(u,y+1.24,-5.535,.41,.47,.454,paint)
    box(u,y+1.048,-5.535,.419,.067,.463,0xc6b374)
    box(u,y+2.92,-depth/2,.241,.376,depth,rail,true)
   }
  }
 })
}
export function upperFloors(edges,rise){
 prepareDeck()
 rows??=parkingRows(edges,rise)
 for(const r of rows)upper(r,rise)
}
export function deckRoof(plan,y){
 const corner=i=>[plan[i*2],y,plan[i*2+1]]
 face(corner(3),corner(0),corner(1),corner(2),WHITE,art.membrane,1,15,6)
}
export function parkedVehicles(cam,ratio,render=drawLocal){
 if(!rows)return
 const [x,y,z,h,p]=cam,s=sin(h),c=cos(h),a=sin(p),b=cos(p)
 const v=tan(cam[6]/2),u=v*ratio,eye=y+groundAt(x,z)
 const marginX=3.06*hypot(1,u),marginY=3.06*hypot(1,v)
 for(const {edge:e,cars} of rows){
  // The continuous rear and end walls isolate the four recesses.
  if((z-e.z)*e.u-(x-e.x)*e.v< -depth)continue
  for(const car of cars){
   const dx=car.x-x,dz=car.z-z,dy=car.y+.979-eye
   const ahead=dx*s-dz*c,d=ahead*b-dy*a
   if(d< -3.06||abs(dx*c+dz*s)>d*u+marginX||abs(dy*b+ahead*a)>d*v+marginY)continue
   render(car.id,car.x,car.y,car.z,car.h,0,hypot(dx,dy,dz),false,false,0,still,car.place)
  }
 }
}

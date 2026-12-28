import {buildYards} from './yards.js?v=2.22.15'
import {buildRoofs,roofAt,roofFloor} from './roofs.js?v=2.22.15'
import {elevation,raise,dispatchFloor} from './elevation.js?v=2.22.15'
import {expand} from './harbour.js?v=2.22.15'
import {makeGalleries,buildGalleries,galleryAt,indoorFloor,frontage,doorHead} from './gallery.js?v=2.22.15'
// Shared harbor architecture: collision, navigation, reverb and art read the same footprint.
export const halls=[
 {id:0,x:-20,z:44,w:16,d:22,h:8.2,gap:6,coat:0xa54229,code:'01',sign:'FERRY  /  REPAIR'},
 {id:1,x:9,z:-7,w:24,d:24,h:10.6,gap:8,coat:0x176271,code:'02',sign:'CARGO  /  HALL'},
 {id:2,x:-6,z:-64,w:24,d:14,h:9.2,gap:8,coat:0x384858,code:'03',sign:'PORT  /  CONTROL'},
 {id:3,x:15,z:-151,w:28,d:24,h:12,gap:10,coat:0x286470,code:'06',sign:'PUMP  /  HOUSE'}
]
makeGalleries(halls)
export function roomAt(x,z){
 for(const a of halls)if(Math.abs(x-a.x)<a.w*.5&&Math.abs(z-a.z)<a.d*.5)return a.id
 return -1
}
export function deckAt(x,z,feet=Infinity){
 const roof=roofAt(x,z)
 if(roof)return roofFloor(roof,x,z)
 const dock=dispatchFloor(x,z)
 if(dock!==undefined)return dock
 const room=galleryAt(x,z)
 return room?indoorFloor(room,x,z,feet):elevation(x,z,feet)
}
export function buildDistrict(boxes,put){
 // Remove old props only where a new building/raised lane replaces them.
 for(let i=boxes.length-1;i>=0;i--){
  const b=boxes[i]
  if(halls.some(h=>Math.abs(h.x-b.x)<(h.w+b.w)*.5+.6&&Math.abs(h.z-b.z)<(h.d+b.d)*.5+.6)||
    (b.maxX>13&&b.minX<22&&b.maxZ>25&&b.minZ<63)||
    (b.minX<9&&b.maxX>-9&&b.minZ<59&&b.maxZ>54))boxes.splice(i,1)
 }
 const wall=(kind,x,z,w,d,h,y=0,area=0)=>Object.assign(put(kind,x,z,w,d,h,area,y),{area})
 const panel=(x,z,w,d,h,area)=>wall('panel',x,z,w,d,h,0,area)
 for(const a of halls){
  const {x,z,w,d,h,id,gap}=a
  wall('ceiling',x,z,w,d,.28,h,id)
  for(let s of [-1,1]){
   let front=z+s*d/2,half=(w-gap)*.5
   frontage(a,s,(u,width,lo,hi)=>wall('lintel',x+u,front,width,.45,hi-lo,lo,id))
   const head=doorHead(a,false),sideHead=doorHead(a,true)
   if(head<4.6)wall('lintel',x,front,gap,.45,4.6-head,head,id)
   for(const k of [-1,1]){
    // Fixed cladding on either side of the doorway.
    const wide=Math.min(3,half-1.12)
    wall('pier',x+k*(w/2-(half-wide)/2),front,half-wide,.53,4.6,0,id)
    panel(x+k*(gap+wide)*.5,front,wide,.27,4.6,id)
   }
   const side=x+s*w*.5
   wall('lintel',side,z,.4,d,h-3.95,3.95,id)
   if(sideHead<3.95)wall('lintel',side,z,.4,5,3.95-sideHead,sideHead,id)
   const L=(d-5)*.5
   for(const k of [-1,1]){
    wall('pier',side,z+k*(d-L)*.5,.46,L,3.95,0,id)
   }
   const ix=x+s*(w/2-3.2)
   for(let k of [-1,1])wall('pillar',ix,z+k*(d*.5-3),.56,.56,h,0,id)
   for(const k of [-1,1]){
    // Preserve a full 1 m routing cell between the repair crates and each flight.
    const q=put('crate',x+s*(id===0?2.55:5.35),z+k*(id===2?2.95:5.2),1.65,1.65,k===s?2.96:1.48,k===s?2:1)
    q.area=id
   }
  }
 }
 for(const side of [-1,1]){
  wall('arch',side*6.85,56.8,1.43,2.75,7.55)
  wall('bridge',side*4.8,56.8,3.3,2.45,.42,5.89)
  // Fixed roadside screens. Keep clearance around existing cargo.
  for(const [x,z] of [[4.5,53.55],[6.7,39.8],[5,29.6],[5.8,-30],[6.1,-48]]){
   const xx=x*side+(z<0?-3:0)
   if(boxes.some(b=>!b.y&&Math.abs(b.x-xx)<b.w*.5+1.7&&Math.abs(b.z-z)<b.d*.5+.52))continue
   panel(xx,z,3.1,.24,2.36,z<0?2:0)
  }
 }
 wall('bridge',0,56.8,6.5,2.45,.42,5.89)
 // Staggered freight at the former pump crossing and the cargo wall.
 for(const [x,z] of [[9,-125],[27.5,-8.37],[13,-61]]){
  put('crate',x,z,1.65,1.65,1.48,1)
  put('crate',x+1.68,z,1.65,1.65,2.96,2)
 }
 put('crate',-2.5,46,1.65,1.65,1.48,1)
 put('crate',3.5,42,1.65,1.65,1.48,1)
 // The suspended load is a live solid. Its footprint is free until it falls.
 wall('freight',5.35,-6.65,2.92,5.82,2.62,3.68,1)
 put('crate',7,-11,1.65,1.65,1.48,1).area=1
 put('crate',12,-4,1.65,1.65,2.96,2).area=1
 put('crate',-9.35,-59.65,1.65,1.65,1.48,1).area=2
 put('crate',-3,-62,1.65,1.65,1.48,1).area=2
 expand(boxes,put)
 raise(boxes,put)
 buildYards(boxes,put)
 buildRoofs(put)
 buildGalleries(put)
 for(let i=0;i<boxes.length;i++)boxes[i].index=i
}

// Jurong West 621. The door is from the map. The internal fit-out is
// our own simulated relief behind the existing, non-traversable threshold.
import {wall,plane,box,face,patch,WHITE} from './geo.js'
import {LIT} from './render.js'
import {streetDetails} from './sg-street-plan.js'
import {db,floorOf} from './sg-net.js'
import {wallOpening} from './sg-aperture.js'
import {callPanel} from './sg-lift-panel.js'
import {finish,floor,back,entry,depth,lamps,prepareLift} from './sg-lift-art.js'

// Start well before the high-detail district enters view. A direct jump
// to the door finishes the same work synchronously in vestibule().
export function approachLift(x,z){
 if(finish.board)return
 const b=db.blocks[1912]
 if(b&&Math.abs(x-b[5])<1350&&Math.abs(z-b[6])<1350)prepareLift(2)
}

export function liftOpening(b){
 if(b.sg?.number!=='621'||b.sg.street!=='Jurong West Street 65'||b[2]||!floorOf(b))return
 const f=streetDetails(b),edge=f?.edges[0],centre=edge?.doors[0]?.along
 if(!f?.home||!f.finish||f.old||f.business.length||centre==null||Math.abs(centre)+1.66>edge.w/2)return
 return {edge,centre,half:1.42,head:2.35,threshold:entry}
}

function panel(x,y){
 const colors={plate:0xb5c3c4,seat:0x28353c,ring:0xb6bdb6,lamp:0xffbe60,button:0x52656a}
 for(const [key,[vertices,faces]] of Object.entries(callPanel)){
  const p=vertices.map(([u,v,d])=>[x+u*.001,y+v*.001,back+d*.001])
  for(const [a,b,c,shade] of faces)face(p[a],p[b],p[c],null,colors[key],LIT,shade)
 }
 const mark=(a,b)=>[x+a,y+b,back+.033]
 face(mark(-.011,-.006),mark(0,.008),mark(.011,-.006),null,0xf6f4d9,LIT)
 for(const offset of [-.124,.124])wall(x,y+offset,back+.027,.007,.007,0,0x3a4f53)
}
function lift(x){
 const y=floor+1.014
 // Steel reveal with an actual 11 cm return between the jamb and the leaves.
 wall(x,y,back-.124,1.49,2.028,0,0x18282c)
 for(const s of [-1,1]){
  box(x+s*.774,y,back-.029,.089,2.036,.186,0x304246)
  box(x+s*.789,y,back+.065,.031,2.036,.016,0xc4cfc8)
  box(x+s*.362,y,back-.105,.715,1.995,.03,0xaeb9b6)
  wall(x+s*.362,y,back-.087,.715,1.995,0,WHITE,finish.steel[s>0?1:0])
 }
 box(x,y+1.054,back-.027,1.636,.089,.182,0x34454a,true)
 box(x,floor+.01,back-.026,1.55,.02,.212,0x889591)
 for(const z of [.012,-.021,-.056])plane(x,floor+.022,back+z,1.47,.009,0x29373a)
 box(x,2.252,back+.017,.365,.102,.054,0x1b282d)
 wall(x+.026,2.252,back+.048,.012,.06,0,0xffb864,LIT)
 for(let i=0;i<4;i++)for(const s of i?[-1,1]:[1]){
  wall(x-.034+s*i*.009,2.274-i*.009,back+.048,.012,.012,0,0xffb864,LIT)
 }
 panel(x+1.024,1.132)
}
function mail(x){
 const z=-1.046
 box(x+.088,1.23,z,.192,1.274,1.386,0x223c3f,true)
 for(let i=0;i<4;i++)for(let j=0;j<7;j++){
  const u=z+(i-1.5)*.335,y=1.23+(j-3)*.171
  // Four folded edges around the recessed slot. Coordinates in the
  // face map also define the cut, so the rolled lip never floats.
  const at=(a,b,d=.207)=>[x+d,y+.162*(.5-b),u+.324*(.5-a),a,b]
  function panel(l,t,r,b,d,shade){
   patch(at(l,t,d),at(r,t,d),at(r,b,d),at(l,b,d),finish.mail,WHITE,shade)
  }
  const l=27/256,r=229/256,t=23/128,b=48/128,k=.89+.02*j
  panel(0,0,1,t,.207,k)
  panel(0,t,l,b,.207,k)
  panel(r,t,1,b,.207,k)
  panel(0,b,1,1,.207,k)
  panel(l,t,r,b,.187,.75)
  const corners=[[l,t],[r,t],[r,b],[l,b]],outer=[[0,0],[1,0],[1,1],[0,1]]
  for(let q=0;q<4;q++){
   const a=corners[q],b=corners[(q+1)%4]
   face(at(...a),at(...b),at(...b,.185),at(...a,.185),0x5e7879,LIT,[.29,.62,1,.77][q])
   const c=outer[q],e=outer[(q+1)%4]
   face(at(...c),at(...e),at(...e,.183),at(...c,.183),0x4c6667,LIT,[1,.51,.24,.57][q])
  }
  box(x+.215,y+.058,u,.022,.011,.256,0xa1b5ac,true)
 }
}
function board(x){
 const z=-1.138
 box(x-.031,1.421,z,.078,.689,1.213,0x435a57,true)
 wall(x-.074,1.421,z,1.148,.625,Math.PI/2,WHITE,finish.board)
 for(const s of [-1,1]){
  box(x-.074,1.421+s*.33,z,.034,.03,1.21,0xb3bbb2,true)
  box(x-.074,1.421,z+s*.59,.034,.634,.03,0xa2aca4,true)
 }
}
export function vestibule({centre:x,half,head}){
 prepareLift()
 const mid=(back+entry)/2,h=head-floor,y=floor+h/2,liftX=x-.132
 plane(x,floor,mid,half*2,depth,WHITE,finish.tile)
 box(x,floor+.003,entry,half*2,.012,.08,0x697879)
 for(const d of [-.022,0,.022])plane(x,floor+.011,entry+d,half*2,.007,0x39474a)
 plane(x,head,mid,half*2,depth,WHITE,finish.ceiling)
 for(const side of [-1,1]){
  const at=x+side*half
  wall(at,y,mid,depth,h,side*Math.PI/2,WHITE,finish.walls[side+1])
  box(at-side*.012,.145,mid,.029,.137,depth,0x334849)
  box(at-side*.012,y,.103,.043,h,.102,0x52666a)
  const r=liftX+side*.81
  box((at+r)/2,.145,back+.011,Math.abs(r-at),.137,.027,0x334849)
 }
 wallOpening({centre:liftX,half:.73,head:2.094},x-half,back,half*2,0,floor,head,finish.walls[1],1,1,1,true)
 for(const z of lamps){
  box(x,head-.023,z,1.146,.05,.16,0x405257)
  plane(x,head-.05,z,1.087,.112,0xfff1ca,LIT)
 }
 lift(liftX)
 mail(x-half)
 board(x+half)
}

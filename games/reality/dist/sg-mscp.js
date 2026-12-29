// HDB multi-storey car parks. Preserve the road cuts used by the player,
// including doorways in the middle of otherwise very long elevations.
import {box,face,local,patch,plane,wall,WHITE} from './geo.js'
import {LIT,materials,surface} from './render.js'
import {coachPath} from './sg-busway.js'
import {floorOf,inside,nearRoad,nearTraffic,inBlock} from './sg-net.js'
import {lowerWalls} from './sg-clearance.js'
import {doorsOnWall,estateFinish,onWall,wallCoords} from './sg-frontage.js'
import {rect} from './paint.js'
import {jmGates,jm16,jmDoors} from './sg-jm16.js'
import {upperFloors} from './sg-jm16-upper.js'
import {fixtures} from './sg-jm16-light.js'
import {walkSign} from './sg-entry.js'
import {concreteGrain} from './sg-slab.js'

const {min,max,round,abs,hypot}=Math
const concrete=0xdadbd0,edge=0xf4f1df,metal=0x495760
let sheet,lining,deck
export function parkingDeck(b){
 const floors=b.hdb?.floors
 if(b.jm16)return true
 if(!(floors>=2&&floors<=12&&(b.hdb.flags&9)===8)||b[7]||b[2]||b.tiers||b.passage||b.canopy)return false
 const rise=b[1]*.1/floors
 return (b.sg?.type==='parking'||b.sg?.type==='garage')&&rise>=2.7&&rise<=3.65
}
function shade(g,x,y,w,h,a,b){
 const c=g.createLinearGradient(x,y,x,y+h)
 c.addColorStop(0,a);c.addColorStop(1,b)
 rect(g,c,x,y,w,h)
}
function car(g,x,id,night){
 const col=['#ac4943','#b7babc','#6b8494','#44434c','#d6cfbf','#28485e','#53625c'][id%7]
 const high=id%4===2?7:0
 g.save();g.translate(x,0)
 rect(g,'#111b24',-41,99,82,9)
 g.beginPath()
 for(const [x,y] of [[-40,100],[-38,78],[-33,76],[-26,61-high],[-20,59-high],[22,59-high],[26,61-high],[33,76],[38,79],[40,100]])g.lineTo(x,y)
 g.fillStyle=col;g.fill()
 rect(g,'#ffffff70',-22,59-high,44,1.65)
 shade(g,-25,62-high,50,13+high,'#526976','#1a2631')
 for(const s of [-1,1]){
  rect(g,col,s*39-4,72,8,4)
  rect(g,'#542931',s*30-8,82,16,6)
  rect(g,'#d85d48',s*30-7,83,14,2)
 }
 rect(g,'#d8cba1',-9,86,18,5)
 rect(g,'#20263069',-38,94,76,3)
 if(night)rect(g,'#0f203e80',-40,59-high,80,45+high)
 g.restore()
}
function parkingSheet(g,night){
 // Nine bays by four levels. The software and GPU paths use the same UVs.
 if(night)g.scale(.5,.5)
 g.scale(1024/1080,1)
 for(let j=0;j<4;j++){
  g.save();g.translate(0,j*128)
  shade(g,0,0,1080,108,night?'#121e30':'#1c2930',night?'#3a5053':'#607579')
  for(let k=0;k<9;k++){
   const x=k*120,i=(j*29+k*17)%37
   if(!night)shade(g,x,37,120,40,'#778d94','#566763')
   if(k%3===1){
    rect(g,night?'#374453':'#576767',x+20,12,19,84)
    rect(g,night?'#6b786e':'#87908c',x+20,12,6,84)
   }
   if(i%5!==1)car(g,x+60,i,night)
   if(k%3!==2){
    const light=night&&i%4?'#fff7d8':'#c6d5d3'
    rect(g,'#22353c',x+19,26,79,6)
    rect(g,light,x+22,28,73,3)
    if(night&&i%4)shade(g,x+7,31,104,59,'#fbefbe45','#f6f4c300')
   }
  }
  for(const y of [44,50])rect(g,night?'#192c3c':'#475861',0,y,1080,2)
  shade(g,0,0,1080,33,'#071723c4','#09203700')
  for(let x=0;x<1080;x+=360){
   rect(g,night?'#415159':'#b4bcb9',x+4,0,15,106)
   rect(g,'#131e3055',x+19,0,8,106)
  }
  for(const y of [81,88]){
   rect(g,'#172733b0',0,y+2,1080,3)
   rect(g,night?'#63727a':'#acb8b3',0,y,1080,2)
  }
  for(let x=30;x<1080;x+=60)rect(g,night?'#5c6d70':'#889499',x,79,3,19)
  shade(g,0,96,1080,32,night?'#4f5a62':'#b2b6ae',night?'#253647':'#dde0d5')
  rect(g,night?'#727d80':'#f2f1de',0,95,1080,3)
  rect(g,night?'#253444':'#c2c7c0',0,0,1080,10)
  g.restore()
 }
}
function floorLight(g,night){
 // One tile per pair of cross-beams. The ceiling lamps align with the
 // centre of the same patch in both renderers and both lighting modes.
 const grain=atob(concreteGrain),n=256,im=g.createImageData(n,n)
 const sample=i=>(grain.charCodeAt(i>>1)>>(i%2*4)&15)-8
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const du=(i+.5)/n-.5,dv=(j+.5)/n-.5
  const wash=1/(1+du*19*du+dv*12*dv)
  const texture=sample((i>>1)+(j>>1)*128)*1.45+sample(i%128+(j%128)*128)*.71
  const spill=wash*(night?56:43),value=(night?37:74)+texture+spill
  const k=(i+n*j)*4
  im.data[k]=value-4+wash*7
  im.data[k+1]=value+3
  im.data[k+2]=value+(night?16:8)-wash*14
  im.data[k+3]=255
 }
 g.putImageData(im,0,0)
 for(const i of [0,128]){
  rect(g,'#11222c3b',i,0,1,256)
  rect(g,'#e0edec20',i+1,0,1,256)
  rect(g,'#11222c39',0,i,256,1)
 }
}
export function prepareParking(){
 if(sheet)return
 deck=surface(256,256,g=>floorLight(g,false),2)
 materials[deck].night=surface(256,256,g=>floorLight(g,true),2)
 sheet=surface(1024,512,g=>parkingSheet(g,false))
 materials[sheet].night=surface(512,256,g=>parkingSheet(g,true),2)
 lining=surface(512,256,g=>{
  shade(g,0,0,512,256,'#677370','#bcbfb8')
  for(let i=0;i<512;i+=128){
   rect(g,'#28363345',i,0,2,256)
   for(let y of [39,81,195,232])for(let x of [i+8,i+119])rect(g,'#202d2d59',x,y,2,3)
  }
  rect(g,'#266361',0,102,512,38)
  rect(g,'#ddd096',0,139,512,4)
  rect(g,'#445557',0,204,512,52)
  shade(g,0,209,512,47,'#23292500','#14262ba5')
  for(let y of [8,28]){
   rect(g,'#293539',0,y+1,512,5)
   rect(g,y===8?'#884c43':'#485357',0,y,512,3)
   for(let x=0;x<512;x+=64)rect(g,'#969b90',x,y-1,4,6)
  }
  for(let x of [0,472]){
   rect(g,'#192c2f50',x+2,0,38,256)
   rect(g,'#828780',x,0,26,256)
   rect(g,'#32403b',x,145,26,111)
   for(let y=154;y<220;y+=29)rect(g,'#cfab51',x,y,26,13)
  }
 })
 materials[lining].night=surface(256,128,g=>{
  g.drawImage(materials[lining].c,0,0,256,128)
  shade(g,0,0,256,128,'#11243348','#0c233ea9')
 },2)
}
// Both pieces of a cut wall have the same vertical origin, even when
// the clearance ceiling falls part way through a storey.
export function parkingWall(b,x,z,dx,dz,bottom,top){
 const h=b[1]*.1,rise=h/(b.hdb?.floors||b.sg.levels)
 const y=(h-top)/rise/4,v=(h-bottom)/rise/4
 const n=max(1,round(hypot(dx,dz)/7.5))/3
 patch([x,top,z,0,y],[x+dx,top,z+dz,n,y],[x+dx,bottom,z+dz,n,v],[x,bottom,z,0,v],sheet)
}

// Decorate only the complement of the actual clipped openings. Restrict
// directional signs to a single mapped one-way aisle crossing the wall.
function driveway(e,a,b){
 if(b-a<4||b-a>7)return
 const x=(a+b)/2,p=onWall(e,x,0),road=nearRoad(p.x,p.z,1,false,0)
 if(!road||road.w[0]!==6||!(road.w[3]&1)||road.w[3]&20||road.w[2]!==1||road.d>.35||abs(road.elev)>.2)return
 const cross=road.v*e.u-road.u*e.v
 if(abs(cross)<.96)return
 return {x,width:b-a,id:road.s[0],inbound:cross<0}
}
export function deckLayout(b){
 const a=b[3],cut=floorOf(b),cap=cut?.ceiling||0,h=b[1]*.1
 const walls=cut&&lowerWalls(a,cut,inside).filter(q=>!q[4]),edges=[]
 for(let i=0,j=a.length-2;i<a.length;j=i,i+=2){
  const x=(a[i]+a[j])/2,z=(a[i+1]+a[j+1])/2
  let u=a[i]-a[j],v=a[i+1]-a[j+1]
  const w=hypot(u,v)
  if(w<3.4)continue
  u/=w;v/=w
  if(inside(a,x-v*.12,z+u*.12)){u=-u;v=-v}
  const e={x,z,u,v,w,a:Math.atan2(v,u),gates:[],solid:[]}
  e.doors=doorsOnWall(e,b)
  if(!walls)e.solid.push([-w/2,w/2])
  else{
   for(const [X,Z,dx,dz]of walls){
    const [l,d]=wallCoords(e,X,Z),[r,t]=wallCoords(e,X+dx,Z+dz)
    if(abs(d)>.01||abs(t)>.01||min(l,r)<-w/2-.01||max(l,r)>w/2+.01)continue
    e.solid.push([min(l,r),max(l,r)])
   }
   e.solid.sort((a,b)=>a[0]-b[0])
   let end=-w/2
   for(const [l,r]of e.solid){
    const gate=b.jm16&&driveway(e,end,l)
    if(gate&&h-cap>1.4&&jmGates.some(g=>g.id===gate.id&&g.inbound===gate.inbound&&abs(g.u-gate.x)<.1))e.gates.push(gate)
    end=r
   }
  }
  edges.push(e)
 }
 return {edges,cap,h,rise:h/(b.hdb?.floors||b.sg.levels)}
}
function courses(x,w,lo,hi,rise,col,render=0){
 if(w<.6||hi-lo<.35)return
 // Precast parapets with a folded cap and vertical return faces. The
 // repeated shadow and parked cars share one sheet for all blocks.
 const n=max(1,round(w/7.5))
 for(let y=Math.ceil(lo/rise)*rise;y<hi-.23;y+=rise){
  const h=min(hi-y,.71)
  wall(x,y+h/2,.118,w,h,0,concrete,render,1,render?n:1)
  wall(x,y+.124,.13,w,.22,0,col)
  plane(x,y+h,.083,w,.17,edge)
  if(render){
   // Folded flashing conceals the slab/guard interface.
   wall(x,y+h-.024,.168,w,.048,0,edge)
   plane(x,y+h-.048,.142,w,.052,metal)
   wall(x,y+.248,.121,w,.023,0,edge)
   wall(x,y+.017,.133,w,.024,0,metal)
  }
 }
 for(let i=0;i<=n;i++){
  const at=x+(i/n-.5)*(w-.36),y=(lo+hi)/2,height=hi-lo
  box(at,y,.107,.342,height,.238,concrete)
  if(render)for(const s of [-1,1]){
   wall(at+s*.161,y,.229,.018,height,0,s===-1?edge:0x9da79e)
  }
  if(!i||i===n)wall(at,y,.234,.213,height,0,col)
 }
}
function address(text,number,x,y,w){
 box(x,y,.257,w,1.72,.16,metal,true)
 wall(x,y,.353,w-.08,1.63,0,0xf1efdf,LIT)
 wall(x-w/2+.84,y,.361,1.58,1.576,0,0x145f9d)
 text('P',x-w/2+.84,y,.389,1.14,1.23)
 text(number,x+.779,y,.389,w-2,1.12,0x253749)
}
function laneSign(text,{x,inbound},cap){
 const y=cap+.623,w=4.28
 box(x,y,.23,w,1.095,.233,metal,true)
 wall(x,y,.356,w-.085,1.01,0,inbound?0x156657:0x993826)
 text(inbound?'IN':'OUT',x+.411,y,.375,2.12,.782)
 const at=x-1.31
 if(!inbound){
  wall(at,y,.384,.966,.212,0,WHITE,LIT)
 }else{
  wall(at,y+.129,.384,.224,.464,0,WHITE,LIT)
  face([at-.404,y-.024,.384],[at+.404,y-.024,.384],[at,y-.423,.384],null,WHITE,LIT)
 }
}
function stairDoor(x,col,b,text,e){
 box(x,1.297,.178,2.16,2.58,.148,metal)
 for(const side of [-1,1]){
  wall(x+side*.469,1.209,.264,.922,2.38,0,0x819896)
  wall(x+side*.47,1.744,.28,.573,.741,0,0x233646)
  wall(x+side*.13,1.03,.293,.046,.47,0,0xd6dacf,LIT)
 }
 box(x,2.685,.294,2.42,.186,.588,col,true)
 plane(x,2.58,.44,1.358,.115,0xffedc8,LIT)
 const p=onWall(e,x,1.18)
 walkSign(text,b.sg,x,!nearTraffic(p.x,p.z,.25)&&!coachPath(p.x,p.z,.49)&&!inBlock(p.x,p.z,3.1))
}
export function dressParking(b,text){
 const {edges,cap,h,rise}=deckLayout(b),number=b.sg.number
 // Match the first visible course to JM16's surveyed ground floor.
 // 3.24 / (16.2 / 5) rounds above 1 and otherwise skips a whole row.
 const pitch=b.jm16&&abs(cap-rise)<1e-9?cap:rise
 const render=b.jm16?fixtures.render:0
 const col=/^#[a-f0-9]{6}$/i.test(b.sg.colour)?parseInt(b.sg.colour.slice(1),16):estateFinish(b.sg,b.hdb)?.band||0x317b73
 const main=edges.reduce((m,e)=>!m||e.w>m.w?e:m,null)
 for(const e of edges){
  local(e.x,0,e.z,e.a,()=>{
   if(cap)courses(0,e.w,cap,h,pitch,col,render)
   for(const [l,r]of e.solid){
    // The driveway is slightly oblique. An 8 mm reveal at either end
    // keeps the projecting trim behind the actual cut, not just its axis.
    courses((l+r)/2,r-l-(b.jm16?.016:0),0,cap||h,rise,col,render)
    if((cap||h)>2.9)for(const {along} of e.doors){
     if(along>l+1.24&&along<r-1.24)stairDoor(along,col,b,text,e)
    }
   }
   box(0,h-.124,.14,e.w,.244,.289,col,true)
   if(number&&e.w>8&&(e===main||e.gates.length||e.doors.length)&&h>cap+3.44){
    address(text,number,0,h-1.78,min(e.w-.42,5.1))
   }
  })
 }
}

export function parkingLining(x,z,w,a,bottom,cap){
 wall(x,(bottom+cap)/2,z,w,cap-bottom,a,WHITE,lining,.86,max(1,round(w/6.48)),max(1,round((cap-bottom)/3.24)))
}
function arrow(x,v,a){
 // Arrows are paint. Do not run a collision plane across the threshold.
 const dx=Math.sin(a),dz=-Math.cos(a)
 const p=(u,d)=>[x-dz*u+d*dx,.086,-v+dx*u+d*dz]
 face(p(-.09,-1.27),p(.09,-1.27),p(.09,.36),p(-.09,.36),edge)
 face(p(-.58,.23),p(.58,.23),p(0,1.26),null,edge)
}
function lintel(text,gate){
 const {x,inbound}=gate,y=.073+jm16.clearance
 for(let side of [-1,1]){
  const u=x+side*2.68
  box(u,1.62,.01,.28,3.24,.28,concrete)
  box(u,.716,.01,.29,1.314,.298,0x283837)
  for(let h of [.35,.69,1.03])wall(u,h,.169,.294,.167,0,0xfbc149)
  plane(x+2.31*side,.087,-2.77,.096,5.6,0xf1cc73,LIT)
 }
 box(x,(y+jm16.soffit)/2,-.083,5.48,jm16.soffit-y,.31,metal,true)
 wall(x,y+.343,.099,5.19,.572,0,0xf4ba41,LIT)
 text(jm16.clearance+' m',x,y+.352,.118,1.66,.399,0x202729)
 wall(x,y+.808,.097,2.72,.364,0,inbound?0x22685d:0x8d3024,LIT)
 text(inbound?'JM16 IN':'JM16 OUT',x,y+.808,.122,2.63,.347)
 for(const side of [-1,1])for(let i=0;i<5;i++){
  const u=x+(1.1+.29*i)*side
  face([u-.125,y+.62,.122],[u+.013,y+.62,.122],[u+.152,y+.06,.122],[u+.017,y+.06,.122],0x172426)
 }
 for(let side of [-1,1])plane(x+side*1.496,2.903,-2.94,1.68,.134,0xfff9d9,LIT)
 arrow(x,2.73,inbound?0:Math.PI)
}
function walkway(x,v,length,across){
 const w=2.12
 plane(x,.071,-v,across?length:w,across?w:length,0x308777)
 for(const side of [-1,1]){
  plane(x+(across?0:side),.076,-v+(across?side:0),across?length:.073,across?.073:length,edge)
 }
 const count=Math.floor(length/1.25)
 for(let i=0;i<count;i++){
  const d=(i+.5-count/2)*1.25
  plane(x+(across?d:0),.079,-v+(across?0:d),across?.43:1.34,across?1.34:.43,0xaac2a5)
 }
}
export function jurongDeck(b,text){
 const {edges,cap,rise}=deckLayout(b)
 upperFloors(edges,rise)
 local(jm16.x,0,jm16.z,jm16.h,()=>{
  for(const g of edges[0].gates){
   laneSign(text,g,cap)
   lintel(text,g)
  }
  plane(0,.026,-16.6,62.81,21.76,WHITE,deck,7,3)
  for(let u=-27;u<=27;u+=9){
   box(u,3.128,-16.6,.42,.22,21.75,0x959d97,true)
   for(const v of [9.35,16.6,23.85]){
    box(u,2.971,-v,.41,.092,2.28,metal)
    plane(u,2.911,-v,.25,2.19,0xfff6d8,LIT)
   }
  }
  for(let v of [9.36,16.61,23.86])box(0,3.04,-v,62.49,.098,.144,0x904139)
  for(let u of [-29,-19,-11,11,19,29]){
   for(let v of [10,18.45])plane(u,.04,-v,2.33,.093,edge)
  }
  arrow(13,14.61,-Math.PI/2)
  arrow(-15,14.61,-Math.PI/2)
  for(const g of jmGates)if(!g.inbound){
   arrow(g.u,9.1,Math.PI)
   local(jm16.x,0,jm16.z,jm16.h+Math.PI,()=>{
    wall(-g.u,2.719,.258,4.41,.848,0,0x126852)
    text('OUT',-g.u,2.703,.282,2.57,.746)
   })
  }
  const [west,south]=jmDoors
  walkway(35.05,west.v,11,true)
  walkway(south.u,29.18,8.51,false)
  box(0,1.974,-27.345,9.5,1.69,.175,metal)
  wall(0,1.974,-27.233,9.32,1.54,0,0x166159,LIT)
  text('JM16   L1',0,1.995,-27.184,7.6,1.126)
  for(const u of [-19,19]){
   const dir=Math.sign(u)
   box(u,1.731,-27.3,7.16,1.42,.126,metal)
   wall(u,1.731,-27.21,7.04,1.32,0,0x135388,LIT)
   text('P  01 - 03',u+dir*.72,1.756,-27.19,5.02,.946)
   const x=u-dir*2.6
   wall(x,1.72,-27.18,1.14,.143,0,WHITE,LIT)
   face([x,2.134,-27.168],[x,1.306,-27.168],[x-dir*.716,1.72,-27.168],null,WHITE,LIT)
  }
  for(const u of [-12,12]){
   wall(u,1.27,-27.432,3.72,2.512,0,0x213435)
   for(let j=0;j<13;j++)wall(u,.297+j*.165,-27.424,3.518,.094,0,0x8a9994)
   wall(u,1.27,-27.41,.062,2.51,0,metal)
  }
 })
}

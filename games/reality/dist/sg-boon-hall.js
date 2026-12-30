import {face,bakedTriangle,local,box,pole,wall,plane,WHITE,PI} from './geo.js'
import {surface,LIT} from './render.js'
import {rect,txt} from './paint.js'
import {origin,gates,eastV,gateX,exits,paths,uv} from './sg-boon.js'
import {hallSurfaces,publishHall,carriageway,ceiling as roof,stripe,pavement,queue,waitingChair,columnFoot,cladding,partitions,retail,service} from './sg-boon-fixtures.js'
const cream=0xe4e1d9,teal=0x16565b,al=0xa7b5b5,yellow=0xf5c433,navy=0x163843
const paint=[0xd7484c,0xf5c639,0x81579f],color=['#d7484c','#f5c639','#81579f']
let east,closed,shop,guide,toEast,find,exitE,westArrow,works,stone,parts,exit,back,nt,link,door,west,alight,entry,ward
const board=(a,b,tag='',bg='#132d37')=>surface(1024,256,g=>{
 g.scale(2,256/96)
 rect(g,bg,0,0,512,96);rect(g,'#79bfc0',0,92,512,4)
 if(tag){rect(g,'#f2c638',7,8,74,75);txt(g,tag,44,44,43,'#192731',67,900)}
 const x=tag?294:256,w=tag?400:475
 txt(g,a,x,31,37,'#f7f8f3',w)
 txt(g,b,x,71,25,'#c5d8d9',w)
},2|16,9)
// Start well outside the near-detail radius. One step is at most 8,192
// texels or the completion of a single texture. Rear views never advance it.
// Don't keep publishing surfaces for a hidden district when the viewer
// is parked or standing still. The first near geometry request always
// completes the same iterator, including after a turn or a teleport.
let priorX,priorZ,signs
export function approachBL(x,z){
 if(x===priorX&&z===priorZ)return
 priorX=x;priorZ=z
 const u=x-origin[0],v=z-origin[1]
 if(u*u+v*v<2250*2250){
  if(hallSurfaces(0))loadSigns(1)
  else hallSurfaces(1)
 }
}
// Putting the hall on the city map must not allocate its 35 canvases.
// Keep the job local even if other districts register textures between
// two signs. A direct arrival consumes the remaining work before drawing.
export function prepareBL(){
 if(signs===undefined)signs=makeSigns()
}
function loadSigns(steps=Infinity){
 if(signs===undefined)prepareBL()
 while(signs&&steps-- >0){
  const {done,value}=signs.next()
  if(done)signs=null
  else publishHall(value)
 }
}
function* makeSigns(){
 stone=surface(128,128,g=>{
  rect(g,'#55595a',0,0,128,128)
  for(let i=0;i<1024;i++)rect(g,i%2?'#606264':'#4e5456',(i*53)%128,(i*97+i*i)%128,1.2,.9)
 })
 yield stone
 const heads=['Tengah  •  Tuas  •  NTU','Tuas  •  Jurong West','Nanyang Drive  •  NTU','Nanyang Crescent  •  NTU','Woodlands  •  Jurong East','Choa Chu Kang  •  Bukit Panjang']
 parts=[]
 for(let i=0;i<6;i++){
  const lines=gates[i]
  parts[i]=surface(1024,256,g=>{
   g.scale(2,2)
   rect(g,'#112e3a',0,0,512,128);rect(g,color[i>>1],0,0,109,128)
   txt(g,'B'+(i+1),54,60,72,i>>1===1?'#332d16':'#fff8ef',96,900)
   txt(g,lines.join('  '),310,40,48,'#f8f9f5',375,800)
   rect(g,'#6e9399',126,74,364,2);txt(g,heads[i],310,97,23,'#c6dbd9',373)
  },2|16,9)
  yield parts[i]
 }
 // A single line fits the clear band between the top of the coach
 // envelope (5.72 m) and the soffit (6.16 m).
 exit=surface(1024,128,g=>{
  rect(g,'#132d37',0,0,1024,128)
  rect(g,'#f2c638',5,5,237,118)
  txt(g,'EXIT',124,60,101,'#122735',218,900)
  txt(g,'Jurong West Central 3    →',634,61,81,'#f7f9f5',742)
 },18,8)
 yield exit
 back=board('Jurong Point  •  MRT','EW27   Boon Lay    ↑','↑','#16523d')
 yield back
 entry=board('Boon Lay Bus Interchange','文礼巴士转换站    •    B1 – B15    ↑','↑')
 yield entry
 link=board('B1 – B4    ←     →    B5 – B6','179   Nanyang Dr    /    199   Nanyang Cres')
 yield link
 nt=board('←    B3   179      B4   199','Nanyang Technological University','←')
 yield nt
 door=board('BOARDING','Please queue here')
 yield door
 alight=board('Alighting Only','Jurong Point    •    MRT    →')
 yield alight
 west=board('←    B1 – B2      B5 – B6    →','B3    179    •    B4    199')
 yield west
 const head=['Toa Payoh','Jalan Ahmad Ibrahim','Bukit Merah  /  Jurong East','Kampong Bahru','Eunos  /  Clementi Rd','Jalan Samulun  /  Tg Kling','Bedok','Kampong Bahru','Boon Lay Drive']
 east=[]
 for(const [j,dest]of head.entries()){
  east[j]=surface(1024,256,g=>{
   g.scale(2,2)
   const tone=j<6?'#459255':'#e78220'
   rect(g,'#111c27',0,0,512,128);rect(g,tone,0,0,121,128);rect(g,'#d8e1df',129,77,371,2)
   txt(g,'B'+(j+7),61,62,61,'#fff8ef',111,900)
   txt(g,gates[j+6].join('    '),316,37,56,'#f7f9f5',358,800)
   txt(g,dest,316,100,26,'#def1e9',352)
  },2|16,9)
  yield east[j]
 }
 closed=board('UPGRADING WORKS','B16   •   B17     /     Please use B7 – B15','!','#613421')
 yield closed
 works=board('A1  •  UPGRADING','Alighting   A2 – A5','!','#613421')
 yield works
 toEast=board('B7 – B15     →','157     194     198     174e     154     249     30     174     246','→','#265543')
 yield toEast
 guide=board('B7 – B12      •      B13 – B15','Durian Zone      /      Orange Zone','↑','#1c4a38')
 yield guide
 find=board('Passenger Service','Information    /    Enquiries','i','#175488')
 yield find
 shop=board('Buzz','Convenience Store','','#b72a25')
 yield shop
 exitE=board('Boon Lay  •  EW27','Jurong Point    /    Bus Interchange','E','#086847')
 yield exitE
 westArrow=board('←  B1 – B6      B7 – B15  →','179  •  199    NTU  ←     /     East Concourse  →')
 yield westArrow
 // Die-cut vinyl, not a square of paving. The floor is lit by the
 // hall fittings at night so the same ink must remain legible.
 ward=[]
 for(const [i,h]of color.entries()){
  ward[i]=surface(256,256,g=>{
   const fruit=(r,tone)=>{
    g.fillStyle=tone;g.beginPath();g.arc(128,142,r,0,2*PI);g.fill()
   }
   fruit(101,'#38505a');fruit(99,'#f1ede1');fruit(95,h)
   for(const j of [-1,1,0]){
    g.beginPath();g.ellipse(128+18*j,47,14,35,j*.82,0,PI*2)
    g.fillStyle=j?'#427953':'#285d46';g.fill()
    g.lineWidth=2;g.strokeStyle='#d5dfbe';g.stroke()
   }
   txt(g,['B1–2','B3–4','B5–6'][i],128,148,70,i===1?'#32332b':'#fff9ed',164)
   const pic=g.getImageData(0,0,256,256),p=pic.data
   for(let j=0;j<256;j++)for(let u=0;u<256;u++){
    const k=(u+256*j)*4
    if(!p[k+3])continue
    const l=(((u*2911^j*3917^u*j*1531)>>>4)&15)*.58-6
    for(let c=0;c<3;c++)p[k+c]+=l
   }
   g.putImageData(pic,0,0)
  },18,9)
  yield ward[i]
 }
}
// These perimeter segments are replaced by actual doors and corridors.
export function replaceBLWall(x,z){
 const [u,v]=uv(x,z)
 return (u>79&&u<87&&v>=-61&&v<25)||(u<45&&u> -85&&v>3&&v<8)||(u>48&&u<53&&v<5&&v> -85)||
  (v>=54&&v<78&&u> -65&&u<52)
}
// Replace only the generic fixtures in the two overhead service runs.
// In particular the lamp at (-92.24,-5.04) used to intersect the second
// exit housing. Nothing here changes the original wall or support rings.
export function exitLights(x,z){
 const [u,v]=uv(x,z)
 return u> -98&&u< -75&&v> -7&&v<3||u>86&&u<98&&v> -84.5&&v< -62
}
export function boonSoffit(a,triangles){
 // Same footprint, winding and height as the underside of the upper floor.
 // Project into the survey basis before dividing by the pour spacing.
 const {slab}=hallSurfaces()
 const pt=i=>{
  const x=a[i*2],z=a[i*2+1],[u,v]=uv(x,z)
  return [x,6.16,z,(u+88)/6.4,(v+1)/3.2]
 }
 for(let i=0;i<triangles.length;i+=3){
  const [p,q,r]=[pt(triangles[i]),pt(triangles[i+1]),pt(triangles[i+2])]
  bakedTriangle(p,q,r,slab,WHITE,1,1,1)
 }
 local(origin[0],0,origin[1],origin[2],()=>{
  carriageway(-85.6,-1,false)
  carriageway(92,-73.2,true)
 })
}
// Keep the crash sill on the collision boundary at the western bend.
// Recess the two glazed panels into the utility room. A single mullion
// closes their joint. Neither the route nor the foot polygon moves.
export function bendScreen(ax,az,bx,bz){
 const a=uv(ax,az),b=uv(bx,bz)
 const elbow=p=>Math.hypot(p[0]+85.282,p[1]+5.195)<.02
 const first=elbow(a)
 if(!first&&!elbow(b))return false
 const x=first?ax:bx,z=first?az:bz
 const X=x+Math.sin(origin[2])*.81,Z=z-Math.cos(origin[2])*.81
 const from=first?[X,Z]:[ax,az],to=first?[bx,bz]:[X,Z]
 const u=(from[0]+to[0])*.5,v=(from[1]+to[1])*.5
 const h=Math.atan2(to[1]-from[1],to[0]-from[0])
 const width=Math.hypot(from[0]-to[0],from[1]-to[1])
 const yaw=Math.atan2(bz-az,bx-ax),span=Math.hypot(bx-ax,bz-az)
 wall((ax+bx)*.5,.67,(az+bz)*.5,span,1.34,yaw,0x809091)
 face([ax,1.34,az],[bx,1.34,bz],[X,1.34,Z],null,0xb8c1bc)
 wall(u,2.58,v,width,2.48,h,WHITE,hallSurfaces().screen,1,Math.max(1,Math.round(width/1.46)),1)
 wall(u,4.25,v,width,.93,h,teal)
 ventBand(u,v,width,h)
 local(u,0,v,h,()=>{
  for(const y of [1.391,3.772,4.72,6.121])box(0,y,0,width,.068,.084,al,true)
  for(let i=1;i<3;i++)box(width*(i/3-.5),2.571,0,.047,2.43,.087,navy,true)
 })
 if(first)box(X,3.738,Z,.151,4.829,.151,al,true)
 return true
}
export function ventBand(x,z,w,a){
 wall(x,5.431,z,w,1.458,a,WHITE,hallSurfaces().louvre,1,Math.max(1,Math.round(w/2.72)),1)
}
function suspended(x,z,t,w=6.2,y=3.22,a=0){
 const d=w*(parts.includes(t)?.25:.1875)
 for(const k of [-1,1])box(x+k*w*.38*Math.cos(a),y/2+2.17,z+k*w*.38*Math.sin(a),.045,4.34-y,.045,navy)
 box(x,y,z,a?.1:w,d,a?w:.1,navy)
 wall(x+.074*Math.sin(-a),y,z+.074*Math.cos(a),w,d,a,WHITE,t)
 wall(x-.074*Math.sin(-a),y,z-.074*Math.cos(a),w,d,a+PI,WHITE,back)
}
function route(x,z,w,d,col=yellow){
 stripe(x,z,w,d,col)
}
function side(x,z,w,a=0,pane=hallSurfaces().screen){
 partitions(x,z,w,a)
 wall(x,2.26,z,w,4.36,a,WHITE,pane,1,Math.round(w/1.66),1)
 wall(x,3.95,z+.025,w,.7,a,teal)
}
function gate(i){
 const x=gateX(i),col=paint[i>>1]
 // The lane trim reaches 2.41 m at the west end and used to erase
 // all six headers. Keep the screen inside the 2.48 m pedestrian
 // barrier and mount the double-sided case above the clear opening.
 const edge=2.45,pane=hallSurfaces().glazing
 side(x+5.5875,edge,8.425,0,pane)
 if(i)side(x-5.5875,edge,8.425,0,pane)
 else{
  // Return both screens to the same mullion. The first upright at
  // -73.34 needs its full 104 mm shoe and a clear sightline down the rail.
  side(-79.25,3.51,11.5,0,pane);side(-73.5,2.98,1.06,PI/2,pane)
  box(-79.25,3.5,3.51,11.5,1.41,.43,teal,true)
 }
 for(const a of [-1,1]){
  const u=x+1.34*a
  box(u,1.75,edge,.135,3.51,.06,al)
  box(u,1.18,2.497,.17,.28,.04,col)
  queue(u,3.36,false,col)
  plane(x+a*1.52,.12,6.25,.08,6.66,col)
 }
 if(i)box(x,3.5,2.524,19.6,1.41,.18,teal,true)
 else box(-67.84,3.5,2.524,11.32,1.41,.18,teal,true)
 box(x,2.76,2.59,3.2,.23,.314,al,true)
 // Warm diffusers, with their own end stops and divider, leave headroom
 // above the route lettering even in an oblique view under the door.
 for(const k of [-1,1]){
  plane(x+k*.634,2.639,2.61,1.248,.184,0xf6efdb,LIT)
  box(x+k*1.277,2.644,2.61,.038,.043,.248,navy,true)
 }
 // B1 traces the dogleg behind the rear of the first coach.
 const mid=i?x:x+.533,w=i?4.62:3.8
 box(mid,3.51,2.541,w+.134,1.244,.238,navy,true)
 wall(mid,3.51,2.667,w,1.16,0,WHITE,parts[i])
 wall(mid,3.51,2.416,w,1.16,PI,WHITE,parts[i])
 // A thin through-glass case masks the passenger lettering from the
 // driver's side. Both prints sit in front of the glazing and mullions.
 const postZ=i?edge:3.51
 box(x-2.77,1.62,postZ,2.453,.637,.055,navy,true)
 wall(x-2.77,1.62,postZ+.03,2.4,.45,0,WHITE,door)
 wall(x-2.77,1.62,postZ-.03,2.37,.59,PI,WHITE,parts[i])
 suspended(x,9.8,parts[i],5.1,3.21)

 plane(x,.13,10.95,1.45,1.45,WHITE,ward[i>>1])
 route(x,6.32,.35,7.52,col)
 box(x+6,2.23,7,.77,4.27,.77,cream)
 box(x+6,.84,7,.81,1.49,.81,col)
 columnFoot(x+6,7)
 cladding(x+6,7,.77,.77,.04,1.585,col)
 // Both blades project beyond the column. An opaque housing on each
 // side prevents the far face showing through with reversed lettering.
 for(const w of [-1,1]){
  box(x+6+w*.404,2.5,7,.042,.438,1.608,navy,true)
  wall(x+6+w*.429,2.5,7,1.56,.39,-w*PI/2,WHITE,parts[i])
 }
 for(let j=0;j<5;j++){
  const u=x+4.29+j*.73
  waitingChair(u,4.3,.69,col)
 }
}
export function boonHall(){
 const glass=hallSurfaces().screen
 loadSigns()
 local(origin[0],0,origin[1],origin[2],()=>{
  pavement(2.5,.109,93,6.45,36)
  route(2.5,93,.35,34.5)
  plane(-21,.065,-.13,136,9.48,WHITE,stone,46,4)
  plane(46.47,.066,-42,9,81,WHITE,stone,3,27)
  plane(-15.24,.075,1.52,116.48,.135,yellow)
  plane(-79.24,.075,3.16,11.51,.135,yellow)
  plane(-73.46,.076,2.34,.135,1.73,yellow)
  plane(-21,.076,-3.6,125,.1,WHITE)
  plane(48,.076,-38,.13,75,yellow)
  pavement(-6.24,.102,12.1,134.48,20.6,-73.48,2.08)
  pavement(-79.24,.102,12.84,11.52,19.12)
  // Match the canopy setback to the dogleg at the west end of the hall.
  roof(-79.24,12.84,11.52,19.12)
  roof(-6.24,12.08,134.48,20)
  route(-15,13.1,132,.36)
  side(-74.28,22,21.4);side(-41,22,31.6);side(-9.75,22,17.9);side(24.66,22,37.67);side(59.95,22,20.1)
  side(-85,12.76,18.5,PI/2);side(61,-68.4,19.2,PI/2)
  for(let i=0;i<6;i++)gate(i)
  for(let i=0;i<3;i++)plane(-63+i*39.2,.135,13.1,1.9,1.9,WHITE,ward[i])
  suspended(2.5,18,nt,6.2);suspended(-22,18,west,6.2);suspended(-60,18,link)
  exitBoard(-88,-1,-PI/2)
  exitBoard(-91.6,-4,-PI/2)
 // Meet the east and west ceiling runs on x=61 and z=2.08. Overlap
 // previously doubled the lamp grid along the transfer corridor.
 pavement(54.575,.101,-38.35,12.85,80.3,48.15,-78)
 roof(54.575,-37.96,12.85,80.08)
  route(54.2,-32.5,.35,91)
  for(let v of exits){
   // Suspend the case on the passenger side of the tilted lane edge.
   // Keep the boarding plane and foot route unchanged.
   box(49.33,3.17,v,.16,1.18,6.03,navy,true)
   for(const a of [-2.26,2.26])box(49.33,4.05,v+a,.052,.62,.052,al)
   wall(49.241,3.17,v,5.9,1.11,PI/2,WHITE,alight)
   wall(49.419,3.17,v,5.9,1.11,-PI/2,WHITE,back)
   for(let j of [-1,1]){
    side(48.4,v+j*4.18,5.6,-PI/2)
    box(48.35,1.68,v+j*1.34,.17,3.35,.14,al)
   }
   route(51,v,6,.31)
  }
  for(let u of [...paths,46.7]){
   pavement(u,.104,42.2,6.4,40.8,u-3.21,21.85)
   roof(u,42.2,6.42,40.7)
   for(let j of [-1,1]){
    side(u+j*3.17,42.2,40.6,-j*PI/2)
    for(let v=22.25;v<62;v+=5)box(u+3.02*j,2.29,v,.31,4.5,.42,cream)
   }
   route(u,38.55,.36,50.9)
   suspended(u,54.2,entry,5.2);suspended(u,32.5,u===2.5?nt:u===46.7?westArrow:link,5.28)
  }
  pavement(-6,.105,67.8,116,10.7)
  roof(-6,67.8,116,10.7)
  route(-7.15,64,106.6,.36)
  side(-41,62.5,31.6);side(-9.75,62.5,17.9);side(24.66,62.5,37.67)
  for(let u of [2.5,46.7]){
   pavement(u,.107,75.1,6.42,5.8)
   route(u,71,.36,14.46)
   suspended(u,69.1,entry,5.34,3.48)
  }
  suspended(35,65.7,nt,5.2,3.22,-PI/2)
  eastConcourse(glass)
 })
}
// East concourse. Eleven nose-in bays and the separate two-way throat.
// Keep the turning space clear of the indoor queues and canopy supports.
function eastConcourse(glass){
 const green=0x438656,orange=0xea8321
 const light=0xdee8e7,steel=0x637984
 pavement(65.5875,.102,-18.35,9.175,80.55,61,-58.6)
 roof(65.425,-18.3,8.85,80.6)
 route(58,13.1,.36,19.6,green)
 route(58,-22.34,.36,51.4,green)
 route(47,13.1,19.82,.36)
 route(46.7,38.7,.36,51.5)
 suspended(46.7,18.3,westArrow,6.8)
 suspended(46.7,67.25,exitE,5.75,3.29)
 suspended(35,13.1,toEast,6.2,3.28,PI/2)
 suspended(57.8,10.88,guide,6.5)
 suspended(57.8,-15.1,guide,6.5)
 suspended(57.8,-36.4,guide,6.5)
 plane(85.23,.063,-18.1,29.53,84.7,WHITE,stone,11,28)
 plane(91.85,.062,-72.8,8.48,23.98,WHITE,stone,3,8)
 for(let v=-79;v<17;v+=4.7)plane(92.04,.081,v,.11,2.37,whiteLane)
 for(let v of [-74,-58,-39,-20,1,14])for(const i of [-1,1]){
  const x=i<0?89.89:94.37
  plane(x,.086,v,.124,1.82,whiteLane)
  for(let j of [-1,1])plane(x+.238*j,.087,v+i*.653,.102,.757,whiteLane,0,1,1,i*j*.673)
 }
 // Silver ceiling baffles, fluorescent strips and dark wayfinding boxes.
 for(let v=-56;v<=11;v+=3.1){
  box(60.3,4.04,v,18.5,.13,.1,steel,true)
  for(let x of [56.18,59.65,63.26,67.09]){
   box(x,4.185,v+1.52,.162,.062,2.35,steel,true)
   plane(x,4.15,v+1.52,.122,2.31,0xf2efe1,LIT)
   for(const k of [-1,1])box(x,4.279,v+1.52+k*.975,.041,.182,.052,steel,true)
  }
 }
 for(let i=6;i<=16;i++){
  const y=eastV(i),v=y+2.72,clr=i<12?green:orange
  plane(76.76,.081,y,12.83,.1,0xffbd44)
  plane(76.82,.086,y+1.48,12.77,.14,0xeb9b21)
  plane(70.98,.084,y,.12,2.88,0xeb9b21)
  plane(70.13,.114,y,.24,6.2,0xf4ba26)
  // Recessed glass fronts beside the passenger gates.
  side(69.96,y-.37,3.75,PI/2,i<15?hallSurfaces().glazing:glass)
  // The lane-side fascia must finish behind the double-sided number
  // case. A proud lintel covered the last 455 mm of every outward sign.
  box(69.9,3.89,v,.232,.942,2.56,teal,true)
  for(let sign of [-1,1]){
   box(69.93,1.76,v+1.195*sign,.154,3.48,.148,al)
   box(69.93,1.13,v+1.195*sign,.185,.42,.177,clr)
  }
  if(i>=15)continue
  const tex=east[i-6]
  stripe(65.67,v,8.73,.32,clr)
  for(let side of [-1,1]){
   const z=v+side*1.29
   queue(62.74,z,true,clr)
  }
  const u=64.6
  for(let j=0;j<3;j++){
   const x=u+j*.86
   waitingChair(x,y-.42,.79,clr)
  }
  box(67.75,2.26,y-.71,.69,4.39,.65,0xbbc4c3)
  box(67.75,.77,y-.71,.73,1.33,.69,clr)
  cladding(67.75,y-.71,.69,.65,.04,1.435,clr)
  box(69.81,3.23,y,.46,1.01,3.79,0x18232c)
  for(let k of [-1,1]){
   wall(69.81+k*.241,3.23,y,3.66,.934,-k*PI/2,WHITE,tex)
   wall(67.75+k*.368,2.43,y-.71,.61,.154,-k*PI/2,WHITE,tex)
  }
  // Two-sided signs perpendicular to the direction of pedestrian flow.
  for(const k of [-1,1]){
   box(61.56+k*1.51,4.013,v,.035,.721,.043,al)
   box(66.49,3.943,v+k*1.045,.046,.857,.046,al)
   box(66.49,4.345,v+k*1.045,.164,.055,.127,steel,true)
  }
  box(61.56,3.13,v,4.1,1.13,.19,navy,true)
  for(let k of [-1,1])wall(61.56,3.13,v+.101*k,3.99,1.017,k>0?0:PI,WHITE,tex)
  box(66.49,3.13,v,.224,.785,2.84,navy,true)
  wall(66.369,3.13,v,2.81,.714,PI/2,WHITE,tex)
  wall(66.61,3.13,v,2.81,.714,-PI/2,WHITE,tex)
  for(let k=0;k<6;k++)plane(68.96+k*.203,.148,v,.102,1.78,0xf1bd40)
  // Covered island between neighbouring coach noses, with buffer bollards.
  box(74.46,.124,v+.22,8.2,.14,2.48,0xcacbc3)
  plane(74.4,.2,v-.82,8,.11,yellow)
  for(let end of [70.77,78.2]){
   pole(end,.645,v+.6,.083,1.03,0x242c2c,8,1)
   for(let a of [.516,.913])pole(end,a,v+.6,.086,.164,yellow,8,1)
  }
 }
 // Set the A1 hoarding behind the widening at the entry. Otherwise
 // the road cut removes its front face and exposes a mirrored sign.
 for(const [x,z]of [[62.67,-52.33],[48.89,-69]]){
  box(x,1.95,z,.19,3.89,12.54,0xd0dbda)
  for(let i=-6;i<=6;i++)box(x,1.97,z+i,.24,3.91,.04,0xa2b3b4)
  for(let y of [.83,1.22])box(x,y,z,.25,.17,12.39,0xef773b)
  for(let k of [-1,1])wall(x+.14*k,2.42,z,5.86,1.12,-k*PI/2,WHITE,x<50?works:closed)
 }
 side(67,-58.6,7.4);side(55,-77.7,12.5)
 // A staffed service window and the convenience shop by the east link.
 retail()
 wall(61.073,3.53,17.57,5.92,1.12,PI/2,WHITE,shop)
 service()
 wall(65.45,3.17,20.93,5.03,.934,PI,WHITE,find)
 for(let z of [-78,-64])for(let x of [87.96,96.13]){
  for(let i=0;i<6;i++)box(x,.273+i*.27,z,.18,.27,.28,i%2?0x283336:yellow)
 }
 exitBoard(92,-82.08,0)
}
function exitBoard(x,z,a){
 const u=a?-.174:0,v=a?0:-.174
 // The 393 mm case has just 21.5 mm of headroom under the slab.
 // A continuous back rail with two anchored cleats carries the load.
 box(x+u,5.997,z+v,a?.267:5.27,.211,a?5.27:.267,0x64777b,true)
 for(const k of [-1,1]){
  const px=x+(a?0:k*1.81),pz=z+(a?k*1.81:0)
  box(px+u,6.13,pz+v,.357,.063,.357,al,true)
  box(px+u,6.002,pz+v,.294,.257,.294,navy,true)
  const bx=x+(a?0:k*2.442),bz=z+(a?k*2.442:0)
  box(bx,5.954,bz,a?.162:.069,.401,a?.069:.162,al,true)
  box(bx,6.146,bz,.221,.035,.221,navy,true)
 }
 box(x,5.942,z,a?.104:4.82,.393,a?4.82:.104,navy,true)
 wall(x-.059*Math.sin(a),5.942,z+.059*Math.cos(a),4.75,.363,a,WHITE,exit)
}
const whiteLane=0xe8e9da

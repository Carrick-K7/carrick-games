// Woodlands ITH. The road grid uses the © OSM contributors survey. The
// concourse, painted bays and ceiling adapt SMRT's schematic, not a floor survey.
import {db,woodZone,woodWays,hubDepth} from './sg-net.js'
import {woodBerths} from './sg-wood-data.js'
import {model,box,pole,wall,plane,face,local,C,S,WHITE,PI} from './geo.js'
import {surface,draw,LIT} from './render.js'
import {mats,rect,txt} from './paint.js'
const turn=Math.atan2(-.352,.936),origin=[-3777.8,-9579.5]
const steel=0x68767a,lit=0xfefbe4,amber=0xffcb29,rim=0x383d43,white=0xe5e3d7
const toPlan=(x,z)=>[(x-origin[0])*C(turn)+(z-origin[1])*S(turn),(z-origin[1])*C(turn)-(x-origin[0])*S(turn)]
const bays=Object.entries(woodBerths).map(([id,[[x,z],services]])=>[+id,...toPlan(x*.1,z*.1),services.split(' ')])
let interior,portals
function baySign(id,routes){
 return surface(512,128,g=>{
  rect(g,'#17252c',0,0,512,128)
  rect(g,'#fcd828',3,3,130,122)
  txt(g,'B'+id,68,64,66,'#152026',120,900)
  txt(g,'Woodlands   •   兀兰',323,27,27,'#ffffff',344,700)
  routes.forEach((r,i)=>{
   const w=365/routes.length,x=140+i*w
   rect(g,r.startsWith('9')&&Number.parseInt(r)<950?'#d62d23':'#075caa',x,54,w-3,68)
   txt(g,r,x+w*.5-1,88,45,'white',w-7,800)
  })
 },2)
}
function overhead(a,b){
 return surface(512,128,g=>{
  rect(g,'#14252a',0,0,512,128)
  rect(g,'#026e64',0,0,82,128)
  txt(g,'↑',41,60,74,'white',63)
  txt(g,a,294,40,43,'#fffffe',396,700)
  txt(g,b,294,91,30,'#eddc8c',395,600)
 },2)
}
function glazing(){
 return surface(512,256,g=>{
  const col=g.createLinearGradient(0,0,0,256)
  col.addColorStop(0,'#2d4047');col.addColorStop(.3,'#73898f');col.addColorStop(.7,'#acc0c3');col.addColorStop(1,'#4e6269')
  rect(g,col,0,0,512,256)
  for(let i=0;i<8;i++){
   const x=i*64
   rect(g,'#233842',x,0,4,256)
   rect(g,'#c8d2d5',x+4,0,2,256)
   rect(g,'#faffff',x+14,17,43,4)
   rect(g,'#dce1df',x,155,64,5)
   rect(g,'#fafafa',x,170,64,2)
   if(i%4===0){
    rect(g,'#243946',x+17,64,37,68)
    for(let j=0;j<7;j++)rect(g,j%3===1?'#55c792':'#ddf2fe',x+21,70+j*8,28,3)
   }
   rect(g,'#27374144',x+6,0,7,256)
  }
  rect(g,'#445156',0,242,512,14)
 })
}
function stationHall(t){
 local(origin[0],hubDepth,origin[1],turn,()=>{
  plane(0,.006,-15,430,210,0xd6d2c9,mats.road,58,29)
  // The two main ramps and both return lanes have independent roofs.
  // Leave their exact openings in the western end of the flat slab.
  plane(26.75,6.79,-16,329.5,168,0x464950)
  for(const [a,b]of [[-100,-43],[-32,-6.5],[4,6.5],[17.7,44.5],[55.3,68]])plane(-164.75,6.79,(a+b)/2,53.5,b-a,0x464950)
  for(const [a,b]of [[-60.5,-43],[-32,-6.5],[4,6.5]])wall(-169,3.34,(a+b)/2,b-a,6.88,PI/2,0xb3b7af)
  wall(189.4,3.34,8,69,6.88,PI/2,0xb3b7af)
  for(const [x,z,w]of [[-196,4.7,95],[-193,25,86],[-172,39,50],[-168,60,60],[220,-48,80],[220,-23,80],[220,-61,80],[211,-86,88]]){
   wall(x,3.31,z,w,6.92,0,0xb3b7af)
   wall(x,1.78,z-.04,w,.42,0,0x146256)
  }
  for(const [x,z,w] of [[-151,-65.25,44.5],[-151,-27.25,9.5],[-151,34,26],[185,8,72],[184,-54,17]]){
   wall(x,3.29,z,w,7.08,PI/2,0xb7b6ae)
   wall(x+Math.sign(x)*-.06,1.78,z,w,.53,PI/2,0x137467)
  }
  for(const [x,z,w]of [[0,-84,396],[15,61,354],[189,27,11]]){
   wall(x,3.25,z,w,7.26,0,0xb3b7af)
   wall(x,1.61,z-Math.sign(z)*.05,w,.54,0,0x295a52)
  }
  for(const side of [-1,1]){
   const z=side<0?-61:38,mid=side<0?-12:36,w=side<0?334:300
   wall(mid,3.3,z,w,6.9,0,0xb3b7af)
   wall(mid,1.6,z-side*.03,w,.51,0x295a52)
   for(let x=-159;x<=156;x+=10){
    box(x,6.51,side<0?-39:4,.43,.45,51,0x727477,true)
    for(let d of [-1,1]){
     const zz=(side<0?-38.6:x>80?15:0)+d*4.75
     box(x+2,6.17,zz,4.12,.13,.42,steel,true)
     plane(x+2,6.09,zz,3.93,.31,lit,LIT)
    }
    const zz=side<0?-47.3:x>75?24.4:8.53
    if(x>-121&&x<153){
     box(x,3.27,zz,.85,6.54,.91,0xd7d7ce)
     box(x,.73,zz,.88,1.46,.94,0x315650)
     for(const y of [.32,1.16])box(x,y,zz,.89,.118,.95,amber)
    }
   }
  }
  for(let x=-99;x<156;x+=4.2){
   for(let j=0;j<2;j++){
    const side=j?-1:1,z=j?-38.25-.01*x:x>99?15:x>61?.7+(x-61)*.388:.01*x
    if(x<146||j)plane(x,.106,z+side*2.78,2.36,.137,0xf5f4db)
   }
  }
  for(let x=-94;x<=150;x+=24){
   for(let d of [-1,1]){
    const z=d>0?(x>103?15:.01*x):-38.25-.01*x
    if(x>55&&x<104&&d>0)continue
    plane(x,.097,z+.1,3.41,.18,white)
    for(let k of [-1,1])plane(x+d*1.24,.099,z+k*.32,1.31,.17,white,0,1,1,-k*d*.56)
   }
  }
  box(13,2.84,-19.6,243,5.8,26.5,0x64787f)
  box(121,2.84,1.3,57,5.8,17.8,0x64787f)
  // Screen walls, bright boarding numbers, bollards and pedestrian rails.
  for(const [id,x,z]of bays){
   const side=id<8?1:-1,angle=side>0?0:PI
   const dir=x>100?-.007:side>0?.011:-.011
   const edge=z-side*2.16,glass=edge-side*1.73
   const len=id===7||id===6?26:id===3||id===2||id===10||id===9||id===11?25.45:27.9
   box(x,.137,edge-side*2.3,len,.26,4.58,0xd0cec2)
   plane(x,.279,edge-side*2.26,len,4.44,0xece7df,mats.pave,len/2,2)
   plane(x,.29,edge-side*.28,len,.26,amber)
   wall(x,2.03,glass,len,3.56,angle,WHITE,t.glass,1,len/10,1)
   box(x,4.75,glass-side*.34,len,1.95,.7,0x444d50)
   box(x,5.78,glass,len,.24,4.22,0xd5d4c9,true)
   for(let j=-10;j<=10;j+=5){
    box(x+j,2.12,glass+side*.05,.095,3.79,.17,0xb5bdc1)
    plane(x+j,5.645,glass+side*.88,3.89,.15,lit,LIT)
    if(j===5||j===0)continue
    for(let k of [-2,0,2])pole(x+j+k,.86,edge-side*.82,.056,1.19,steel,7,1)
    for(let y of [.77,1.36])box(x+j,y,edge-side*.82,4.06,.073,.063,0xc5cac9)
   }
   for(let d of [-1,1]){
    const u=x+side*3.6+d*.82
    box(u,1.76,glass+side*.15,1.61,2.99,.092,0x284044)
    box(u,1.78,glass+side*.21,1.48,2.71,.065,0x8ba7ad)
    box(u,1.45,glass+side*.25,1.48,.099,.04,0xf7f6ec)
    box(x+d*7.62,.68,edge-side*.6,.165,.84,.165,amber)
    plane(x+d*7.62,.086,z, .167,4.22,amber)
   }
   wall(x+side*3.31,4.22,glass+side*.053,6.43,1.61,angle,WHITE,t.bay[id])
   wall(x-side*5.9,5.09,edge+side*.16,4.13,1.13,angle+1.06,WHITE,t.bay[id])
   for(const dx of [-1,1])pole(x-side*5.9+dx*.76,6.02,edge+side*.16+1.34*dx,.038,.95,steel)
   for(let j=0;j<6;j++)plane(x-6.1+j*2.42,.114,edge+side*4.07,1.58,.11,amber,0,1,1,dir)
  }
  for(const [x,z,d,tex] of [[127,-39,-1,t.west],[17,-39,-1,t.west],[-80,-38,-1,t.west],[-74,0,1,t.east],[43,.25,1,t.east],[136,15,1,t.east]]){
   wall(x,5.38,z,5.42,1.35,d*PI/2,WHITE,tex)
   for(let q of [-2,2])pole(x,6.25,z+q,.036,1.3,steel)
  }
 })
}
function ramps(t,external){
 for(const [id,[from,to]] of woodWays){
  const w=db.roads[id],a=w[5],west=id===143627
  let run=0
  for(let j=2;j<a.length;j+=2){
   const x=a[j-2],z=a[j-1],u=a[j]-x,v=a[j+1]-z,len=Math.hypot(u,v)
   const rot=Math.atan2(u,-v)
   const steps=Math.ceil(len/(west?4:from!==to?2:5))
   for(let k=0;!external&&k<steps;k++){
    const at=(k+.5)/steps,d=run+at*len,level=w.b1Level(d)
    const px=x+u*at,pz=z+v*at
    const toPos=(s,r,y)=>[x+u*s+v/len*r,y+w.b1Level(run+s*len),z+v*s-u/len*r]
    const strip=(l,r,y,h,col,tex=0)=>face(toPos(k/steps,l,y),toPos(k/steps,r,h),toPos((k+1)/steps,r,h),toPos((k+1)/steps,l,y),col,tex)
    {
     strip(-4.87,4.87,.049,.049,0xe6e1d7,mats.road)
     if(id===143709||id===143617)continue
     for(let s of [-1,1])strip(s*2.72,s*2.85,.076,.076,amber)
     if(from===to&&(!west||!level))continue
     for(let s of [-1,1]){
      strip(s*4.21,s*4.21,-.25,6.48,0xd0cfc4)
      strip(s*4.16,s*4.16,.54,.84,0x16736a)
      strip(s*3.81,s*4.17,.16,.16,white)
     }
     strip(-4.2,4.2,6.42,6.42,0x656765)
     if(k%2===0)local(px,level,pz,rot,()=>{
      box(0,6.22,0,5.1,.25,.45,steel,true)
      plane(0,6.067,0,4.72,.25,lit,LIT)
     })
    }
   }
   run+=len
  }
  if(west){
   // The open return curve connects at the far end of each straight.
   // Its pavement is already visible in the exterior world.
   if(external){portal(a,2,0,true,t,true);portal(a,a.length-4,a.length-2,false,t,true)}
  }else if(from!==to){
   const end=from?a.length-2:0
   portal(a,end,end?end-2:2,from,t)
  }
 }
 function portal(a,end,next,exit,t,open=false){
  const x=a[end],z=a[end+1],rot=Math.atan2(a[next]-x,z-a[next+1])
  local(x,0,z,rot,()=>{
   if(external){
    box(0,6.77,0,10.2,.97,6.9,0x686d70,true)
    for(let s of [-1,1])box(s*4.76,3.3,0,.97,6.65,6.87,0x9a9d97)
    if(!open){
     // Cast a short shadow under the lintel. A full-height black panel
     // across the exit used to bisect a coach before the camera changed.
     plane(0,.058,-1.6,8.38,3.28,0x625f5a)
     box(0,6.31,-3.33,8.61,.38,.08,0x2b3033)
    }
    wall(0,5.59,3.49,7.38,1.44,0,WHITE,exit?t.out:t.entry)
   }else{
    plane(0,.023,19.5,15,39,0xf3f2eb,mats.road,3,6)
    for(const s of [-1,1])box(s*5.11,.57,13,1.1,1.38,29,0xa0a19c)
   }
  })
 }
}
export function prepareWoodlands(){
 const t={glass:glazing(),bay:{},west:overhead('West Exit','Woodlands Ave 3 / 5'),east:overhead('East Exit','Woodlands Ave 2 / 7'),out:overhead('Bus Exit','No entry'),entry:overhead('Woodlands ITH','Buses only')}
 for(const [id,,,routes] of bays)t.bay[id]=baySign(id,routes)
 interior=model(()=>{stationHall(t);ramps(t,false)})
 portals=model(()=>ramps(t,true))
}
// The overhang and front axle reach the ramp before the coach centre.
// Switch to its dedicated road mesh before the tyres meet the flat
// exterior tile, retaining the ordinary pedestrian and car threshold.
export function woodInterior(centre){
 const y=centre.elev??(centre.y-1.67)
 return woodZone(centre.x,centre.z)&&y<(centre.spec==='bus'?.045:-.13)
}
export function drawWoodlands(cam,centre){
 const [x,y,z]=cam
 const inside=centre?woodInterior(centre):y<-.1&&woodZone(x,z)
 if(inside){draw(interior);return true}
 if(Math.hypot(x-origin[0],z-origin[1])<840)draw(portals)
 return false
}

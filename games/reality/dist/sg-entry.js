// Small street-level cues, all in the outward wall's coordinate frame.
// Interior views and door finishes are original illustrations. Never use
// them to generate a directory entry, an open door or a parking route.
import {wall,plane,box,WHITE} from './geo.js'
import {surface,materials,LIT} from './render.js'
import {rect} from './paint.js'
import {vestibule as liftLobby} from './sg-vestibule.js'
const {min,abs}=Math
let lobby,shop,walker
function polygon(g,c,...p){
 g.fillStyle=c;g.beginPath();g.moveTo(p[0],p[1])
 for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1])
 g.closePath();g.fill()
}
function wash(g,x,y,w,h,a,b,horizontal=false){
 const c=g.createLinearGradient(x,y,x+(horizontal?w:0),y+(horizontal?0:h))
 c.addColorStop(0,a);c.addColorStop(1,b);rect(g,c,x,y,w,h)
}
function vestibule(g,night,home){
 if(night)g.scale(.5,.5)
 // Recessed threshold, looking back into the corridor.
 wash(g,0,0,256,256,'#28323a',home?'#aeb8ae':'#bc975d')
 polygon(g,home?'#78887f':'#968660',0,0,256,0,191,63,65,63)
 polygon(g,'#263941',0,0,65,63,65,182,0,256)
 polygon(g,'#49544e',256,0,191,63,191,182,256,256)
 polygon(g,home?'#a5a38e':'#85664d',65,182,191,182,256,256,0,256)
 for(const d of [0,11,28,54])rect(g,'#34434272',0,182+d,256,1.2)
 for(const x of [14,67,128,189,242]){
  const u=(x-128)*.486+128
  polygon(g,'#414a497a',u,182,x,256,x+1.5,256,u+1,182)
 }
 rect(g,'#ebe5d9',65,63,126,119)
 if(home){
  rect(g,'#1b2831',78,74,84,108)
  for(const x of [81,121])wash(g,x,77,38,104,'#8b9b9b','#d0cec4',true)
  rect(g,'#202d31',109,65,24,8)
  rect(g,'#ffbb67',118,67,3,4)
  rect(g,'#364848',166,121,8,19)
  rect(g,'#e6e6d3',169,125,2,3)
  for(let x=9;x<48;x+=12)for(let j=0;j<7;j++){
   const y=85+j*(17-x*.103)
   rect(g,'#789490',x,y,10,15-x*.104)
   rect(g,'#24383a',x+3,y+2,6,2)
  }
  rect(g,'#43716a',201,86,38,24)
  for(const x of [207,219,231])rect(g,'#d8dfca',x,89,9,16)
 }else{
  wash(g,65,63,126,119,'#594533','#cd9864')
  rect(g,'#452f28',79,88,56,94)
  rect(g,'#d89f62',145,91,38,44)
  for(const dx of [0,199]){
   for(let y=92;y<191;y+=24){
    for(let j=0;j<6;j++)rect(g,['#cb9450','#916059','#c3bb84'][j%3],dx+j*10,y-12,8,22)
    rect(g,'#4e392c',dx,y+10,57,4)
   }
  }
 }
 if(night)rect(g,'#0c1b395c',0,0,256,256)
 for(let i=0;i<3;i++){
  const w=97-i*24,y=16+i*17
  rect(g,'#fff2cc',128-w/2,y,w,4)
  wash(g,128-w/2,y+4,w,24,'#fff4bc67','#fff4bc00')
 }
 if(!home){
  wash(g,0,0,256,256,'#94c6d544','#24465971')
  polygon(g,'#d6feff1c',134,0,172,0,54,256,13,256)
  polygon(g,'#d6feff19',182,0,193,0,75,256,64,256)
  for(const x of [1,126,250])rect(g,'#142325',x,0,5,256)
  for(const y of [0,236,246])rect(g,'#1b2828',0,y,256,10)
  for(const x of [8,137])rect(g,'#ccd4c57d',x,151,111,8)
  for(const x of [110,139]){
   rect(g,'#1c2626',x,116,8,62)
   rect(g,'#e3d9bf',x+2,115,4,60)
  }
 }
}
function painted(home){
 const id=surface(256,256,g=>vestibule(g,false,home))
 materials[id].night=surface(128,128,g=>vestibule(g,true,home),2)
 return id
}
export function prepareEntries(){
 if(lobby)return
 lobby=painted(true)
 shop=painted(false)
 walker=surface(64,64,g=>{
  rect(g,'#184b57',0,0,64,64)
  g.fillStyle=g.strokeStyle='#ffffed';g.beginPath();g.arc(38,11,5.8,0,2*Math.PI);g.fill()
  g.lineWidth=5;g.lineJoin=g.lineCap='round'
  for(const a of [[18,35,22,22,34,19,41,30,49,33],[34,20,29,36,40,43,45,56],[29,36,24,48,14,54]]){
   g.beginPath();g.moveTo(a[0],a[1])
   for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
   g.stroke()
  }
 },2)
}
function plaque(text,sg,x,y,z,w,colour){
 const two=sg.street&&w>=1.53,span=two?min(.86,w*.34):w
 wall(x,y,z,w,.417,0,colour)
 const dx=x-w*.5
 text(sg.number,dx+span/2,y,z+.012,span-.083,.296)
 if(two){
  const rest=w-span
  wall(dx+span+rest/2,y,z+.006,rest-.03,.376,0,0xecebd9,LIT)
  text(sg.street,dx+span+rest/2,y,z+.018,rest-.106,.167,0x183137)
 }
}
export function shopDoor(text,sg,x,w,depth,ground=.078,display){
 const width=min(1.694,w-.21)
 if(width<1.08)return
 if(display)display(width)
 else{
  wall(x,1.33,.114,width+.128,2.54,0,0x1b282b)
  wall(x,1.25,.129,width,2.32,0,WHITE,shop)
 }
 const out=min(.191,depth)
 if(!display)for(let sign of [-1,1])wall(x+sign*(width/2+.03),1.31,out,.065,2.46,0,0xa08865)
 wall(x,2.69,out,min(w,2.19),.506,0,0x26353a)
 if(sg.number)plaque(text,sg,x,2.69,out+.004,min(w-.04,2.12),0x164353)
 plane(x,2.437,(out+.1)/2,width*.66,.063,0xffefc5,LIT)
 if(display)return
 plane(x,ground+.003,depth*.54,width*.87,depth*.62,0x394140)
 for(const side of [-1,1])plane(x+side*width*.421,ground+.006,depth*.54,.03,depth*.62,0xc8a967)
}
export function entryLobby(text,sg,e,w,roof,col,hall){
 if(!sg.number||!e.doors.length||roof<.68)return
 const x=e.doors[0].along,half=min(1.54,e.w/2-abs(x)-.1,(w-.21)*.5)
 if(half<.83)return
 if(hall)liftLobby(hall)
 else wall(x,1.25,.128,half*2,2.46,0,WHITE,lobby)
 for(const side of [-1,1]){
  const at=x+side*(half-.047)
  box(at,1.34,.173,.152,2.68,.208,0xe3e1d5)
  wall(at,.473,.28,.155,.81,0,col)
 }
 box(x,2.535,.21,half*2+.08,.45,.26,col,true)
 plaque(text,sg,x,2.54,.349,half*2-.08,0x234356)
 const start=hall?.threshold||0
 plane(x,.082,(start+roof)/2,half*1.85,roof-start,0xa3a59e)
 for(let j=-1;j<=1;j++)plane(x+j*.07,.086,roof*.54,.043,roof*.86,0xe7b959)
}
export function walkSign(text,sg,x,blade){
 wall(x,2.422,.331,2.188,.468,0,0x23323a)
 wall(x-.87,2.422,.346,.406,.406,0,WHITE,walker)
 plaque(text,sg,x+.211,2.422,.346,1.722,0x184b57)
 if(blade){
  // The small door plate is edge-on to pedestrians following the wall.
  // Show a pedestrian on both faces, never a direction for motorists.
  box(x,3.137,.59,.106,.897,1.13,0x234859,true)
  for(const side of [-1,1]){
   wall(x+side*.059,3.135,.704,.855,.855,side*Math.PI/2,0xf2f0cc,LIT)
   wall(x+side*.067,3.135,.704,.784,.784,side*Math.PI/2,WHITE,walker)
  }
 }
}

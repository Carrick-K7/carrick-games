// Public 3B gallery. One set of dimensions drives the foot solver, treads and map.
import {box,plane,wall,zone,PI,WHITE,face,pole} from './geo.js'
import {LIT,surface} from './render.js'
import {label,rect,txt} from './paint.js'
const low=7.56,top=16.2,x=-100.1,z=-3636.6,w=4.32,run=.36
const treads=Array.from({length:48},(_,i)=>[z+i*run+Math.floor(i/12)*1.36,low+.18*(i+1)])
const end=treads.at(-1)[0]+run, guard=.34
const ink=0x1c3644,ivory=0xe2ded1,bronze=0xc49962
export function galleryFloor(u,v,h){
 if(u<-155||u>-95||v<z-.5||v>-3600)return h>8?null:undefined
 const dx=Math.abs(u-x)
 if(v>=z&&v<end&&dx<=w/2+guard){
  if(h<7)return
  const n=treads.findLastIndex(([d])=>v>=d),level=treads[n][1]
  if(h<8&&level>10.25&&Math.abs(v-end)>0)return
  if(dx>w/2-guard)return null
  return Math.abs(h-level)<.39?level:null
 }
 if(h>8){
  if(Math.abs(h-top)>.39||u<-153+guard||u>-96-guard||v<end+guard&&!(v>=end&&dx<w/2-guard)||v>-3601.6-guard)return null
  if(u<-105.25&&v<-3611.26)return null
  return top
 }
 if(h>7&&h<8&&Math.abs(u+96.81)<.57&&Math.abs(v+3636.33)<.62)return null
}
export function galleryPlan(g,upper){
 g.fillStyle=upper?'#4b989f':'#4b989f44'
 g.fillRect(-153,end,57,-3601.6-end)
 g.fillStyle='#ffc069';g.fillRect(x-w/2,z,w,end-z)
 g.fillStyle='#635135'
 for(let i=1;i<14;i++)g.fillRect(x-w/2,z+i*(end-z)/14,w,.34)
}
export function gallery(art){
 zone(-128,-3611,412)
 const d=-3601.6-end,v=end+d/2
 box(-124.5,top-.31,v,57,.59,d,0x92a1a2,true)
 plane(-124.5,top,v,57,d,WHITE,art.floor,7.9,d/7.2)
 const rail=(a,b,c,d)=>{
  const n=Math.ceil(Math.hypot(c-a,d-b)/2.4),dx=(c-a)/n,dz=(d-b)/n,len=Math.hypot(dx,dz),angle=Math.atan2(dz,dx)
  for(let i=0;i<n;i++){
   const u=a+i*dx,v=b+i*dz
   box(u,top+.56,v,.069,1.12,.069,ink)
   wall(u+dx/2,top+.58,v+dz/2,len,1.03,angle,WHITE,art.glassRail)
   wall(u+dx/2,top+1.12,v+dz/2,len+.04,.073,angle,ink)
   wall(u+dx/2,top-.211,v+dz/2,len+.04,.35,angle,ink)
   wall(u+dx/2,top-.16,v+dz/2,len+.04,.038,angle,0xffd899,LIT)
  }
 }
 rail(-153,end,-153,-3601.6);rail(-153,-3601.6,-96,-3601.6);rail(-96,-3601.6,-96,end)
 rail(-96,end,x+w/2,end);rail(x-w/2,end,-105,end)
 for(const [b,y] of treads){
  const n=treads.find(t=>t[0]>b)?.[0]??end
  box(x,y-.14,(b+n)/2,w,.28,n-b+.005,0x9ba5a4,true)
  plane(x,y+.006,(b+n)/2,w-.14,n-b,ivory)
  wall(x,y-.04,b-.006,w-.29,.055,PI,0xffde9e,LIT)
  for(const s of [-1,1]){
   const u=x+s*w/2
   box(u,y+.44,b,.068,1.39,.066,ink)
   const ny=y<top-.001?y+.18:y
   face([u,y+1.12,b],[u,ny+1.12,n],[u,ny+1.04,n],[u,y+1.04,b],bronze)
   face([u,y+1.04,b],[u,ny+1.04,n],[u,ny,n],[u,y,b],WHITE,art.glassRail)
   face([u,y,b],[u,ny,n],[u,ny-.43,n],[u,y-.43,b],ink)
  }
 }
 for(let j=0;j<4;j++)for(let i=0;i<4;i++)
  plane(-147.5+j*13.8,top-.613,-3613+i*3.37,5.2,.135,0xffe8bf,LIT)
 const sign=surface(1024,128,g=>{
  rect(g,'#102e48',0,0,1024,128);txt(g,'79号渔船海鲜饭店',387,62,86,'#ffedc0',720)
  rect(g,'#c7a564',793,0,231,128);txt(g,'4 F',908,64,89,'#11243c',174)
 },2)
 box(-130,top-.82,-3601.6,16,1.49,.33,ink,true)
 wall(-130,top-.82,-3601.419,15.8,1.34,0,WHITE,sign)
 box(-96.81,9.02,-3636.33,.5,2.92,.5,ink)
 for(const s of [-1,1])wall(-96.81,9.53,-3636.33+s*.27,1.48,1.04,s===1?0:PI,WHITE,label('79号渔船','#103b59','#ffefc2',2,'4F  /  3B',2))
 const blade=label('79号渔船  4F','#153247','#fff3d9',4,'3B  /  SEAFOOD',2)
 for(const s of [-1,1])wall(x,10.45,z+s*.06,4.5,1.02,s===1?0:PI,WHITE,blade)
 for(const s of [-1,1])pole(x+s*2.18,9,z,.065,2.8,ink,8,1)
 // Directions visible as soon as the visitor walks past the second-floor arcades.
 const board=surface(1024,128,g=>{
  rect(g,'#152d37',0,0,1024,128);txt(g,'3B',79,65,70,'#a6e1d5')
  txt(g,'79号渔船   4F',385,65,67,'#fff2d7',425)
  txt(g,'木屋烧烤   2F',758,65,55,'#f4d095',304)
  g.strokeStyle='#ffebbe';g.lineWidth=8;g.beginPath();g.moveTo(929,64);g.lineTo(992,64);g.moveTo(963,36);g.lineTo(993,64);g.lineTo(963,92);g.stroke()
 },2)
 wall(-115.73,top-.91,-3601.567,10.55,1.24,0,WHITE,board)
 for(let i=-1;i<=1;i++)box(-115.73+5*i,top-.76,-3601.78,.05,1.5,.05,ink)
}

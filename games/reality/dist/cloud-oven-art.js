// Original day/night surface recipes for the Yungu bakery. Lighting
// on the tile field is in window metres, independent of the camera.
import {grain} from './cloud-oak.js'
import {materials,surface} from './render.js'
import {txt,rect} from './paint.js'

const {sin,cos,min,max,abs,exp,floor}=Math
export const kitchen={}
export const bay=[-4.274,-2.266,2.266,4.274]
export const span=5.34,back=-3.76,deck=.209,head=2.788
export const breads=['crescent','country','melon','twist']
// One placement table for the physical loaves and the pools of light
// and contact on the sheets of baking paper below them.
export const trays=Array.from({length:16},(_,i)=>{
 const col=i>>2,row=i>>1&1,kind=(col*3+(i&1)+row*2)%4
 const n=[4,3,5,3][kind],pitch=.744/n
 const items=Array.from({length:n},(_,j)=>{
  const t=col*81+row*13+j*7+kind*2
  const k=.97+.052*sin(t),a=.166*cos(2.43*t),c=cos(a),s=sin(a)
  const centre=kind===0?.017*k:0
  return {x:pitch*(j-(n-1)*.5)-s*centre,z:.007*sin(t*3.4)+c*centre,
   c:c/k,s:s/k,k,a,light:.976+.095*cos(t*3.97)}
 })
 return {kind,items}
})
const captions=[
 ['黄油可颂','CROISSANT'],['乡村短棍','CAMPAGNE'],
 ['菠萝包','PINEAPPLE BUN'],['可可卷','COCOA TWIST']
]
const square=x=>x*x
const dist=(x,y,s,t)=>exp(-(square(x/s)+square(y/t)))
function grainAt(x,y){
 let a=Math.imul((x+17)^Math.imul(y+151,7577),1597334677)
 a=Math.imul(a^(a>>>15),0x45d9f3b)
 return ((a^(a>>>16))&1023)/1024-.5
}
function raster(g,w,h,paint){
 const buf=g.createImageData(w,h),data=buf.data
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++){
  const [r,v,b]=paint((x+.5)/w,(y+.5)/h,x,y)
  data[i++]=r;data[i++]=v;data[i++]=b;data[i++]=255
 }
 g.putImageData(buf,0,0)
}
function ceramics(g,w,h,night){
 raster(g,w,h,(u,v,i,j)=>{
  const x=(u-.5)*2*span,y=head+(deck-head)*v
  const row=v*19,p=u*46+(floor(row)%2)*.5
  const a=p%1,b=row%1
  const d=min(a,1-a,(1-b)*.557,b*.557)
  const fired=grainAt(floor(p),floor(row))*15+grainAt(i,j)*7
  const lamp=[-3.742,-1.871,0,1.871,3.742].reduce((s,t)=>s+dist(x-t,y-2.273,.55+v*.81,.611),0)
  const rim=d<.019?-51:d<.046?(b<.05||a<.044?9:-16):0
  const k=(night?.48:.59)+lamp*.445-.21*exp(-v*44)-.18*exp(-30*min(u,1-u))-.19*dist(x,.893,3.9,.251)
  const tone=(221+fired+rim)*k
  return [tone*1.06,tone*.925,tone*(night?.69:.775)]
 })
}
function floorTiles(g,w,h,night){
 raster(g,w,h,(u,v,i,j)=>{
  const x=(u-.5)*2*span,z=back*(1-v)
  const t=grainAt(i,j),a=(u*17)%1,b=(v*6)%1
  const d=min(a,1-a,b,1-b)
  const sun=dist(x,z,1.64,1.813)
  const occlusion=dist(x,z+2.89,4.5,.62)+dist(abs(x)-3.32,z+.55,2.03,.5)
  const tone=(night?119:149)+(night?28:63)*sun-42*occlusion+grainAt(floor(u*17),floor(v*6))*10
   +(d<.008?-45:d<.013?20:0)+t*(abs(t)>.46?39:7)+17*dist(x,z+.52,.11,.44)
  return [tone*1.09,tone*.958,tone*.82]
 })
}
function panelling(g,w,h,night){
 const rings=atob(grain)
 raster(g,w,h,(u,v,i,j)=>{
  const board=floor(u*4),seam=abs((u*4)%1-.5)
  const grain=rings.charCodeAt(i+(j<<9))-128
  const n=grain*.554+8*grainAt(i,j)
  const shade=1-.29*exp(-v*13)-.27*exp((v-1)*16)
  const value=shade*(night?.816:1)*(1+.058*cos(4*board))*(seam>.488?.54:seam>.477?1.12:1)
  return [(175+n)*value,(103+n*.84)*value,(56+n*.53)*value]
 })
}
function shadeGlass(g,w,h,night){
 const shade=g.createLinearGradient(0,0,0,h)
 shade.addColorStop(0,night?'#19213528':'#5d92b042')
 shade.addColorStop(.42,night?'#2229390a':'#84b4ca1d')
 shade.addColorStop(1,night?'#181f3c34':'#29394c35')
 rect(g,shade,0,0,w,h)
 for(const [x,b]of [[.09,.014],[.142,.004],[.518,.096],[.631,.018],[.911,.008]]){
  g.fillStyle=night?'#c5deff09':'#e7fcff15'
  g.beginPath()
  g.moveTo(w*x,0);g.lineTo(w*(x+b),0);g.lineTo(w*(x+b-.273),h);g.lineTo(w*(x-.273),h);g.fill()
 }
}
function brass(g,w,h,night){
 raster(g,w,h,(u,v,i,j)=>{
  const n=(night?.782:1)*(.61+.37*dist(0,v-.27,1,.13)+.14*dist(0,v-.87,1,.08)+.046*sin(u*6.283)+grainAt(62,j)*.052+grainAt(i,j)*.051)
  return [255*n,192*n,112*n]
 })
}
function cards(g,w,h,night){
 const ink=night?'#462111':'#352016'
 for(const [i,[zh,en]] of captions.entries()){
  const x=(i%2)*w/2,y=floor(i/2)*h/2
  rect(g,ink,x,y,w/2,h/2)
  const paper=g.createLinearGradient(x,y,x+52,y+251)
  paper.addColorStop(0,night?'#fcdca2':'#ffefce')
  paper.addColorStop(1,night?'#dbb47b':'#efd6a9')
  rect(g,paper,x+10,y+10,w/2-20,h/2-20)
  txt(g,zh,x+256,y+98,75,ink,420)
  txt(g,en,x+256,y+182,38,ink,425)
 }
}
function rosette(g,w,h){
 const v=g.createRadialGradient(256,128,5,256,128,281)
 v.addColorStop(0,'#ffc96c');v.addColorStop(.47,'#e8a840');v.addColorStop(1,'#bb6533')
 rect(g,'#24302e',0,0,w,h)
 for(let i=0;i<3;i++){
  g.save();g.translate(256+(i-1)*43,140)
  g.rotate((i-1)*.35)
  g.fillStyle=v
  g.fillRect(-1,-56,3,61)
  for(let j=0;j<4;j++){
   const sign=j%2?1:-1
   g.beginPath();g.ellipse(6*sign,-12-j*12,6,13,sign*.63,0,6.29);g.fill()
  }
  g.beginPath();g.ellipse(0,-66,5,13,0,0,6.29);g.fill()
  g.restore()
 }
 txt(g,'手 作 烘 焙',256,185,52,'#ffdfa4',403)
 g.fillStyle='#edbf82';g.fillRect(62,128,95,2);g.fillRect(355,128,95,2)
}
function woodcut(g,w,h){
 rect(g,'#352722',0,0,w,h)
 txt(g,'出 炉 记',256,60,45,'#ffe2aa')
 rect(g,'#deb185',57,103,398,2)
 for(const [i,[zh,en]]of captions.entries()){
  const y=157+i*86
  txt(g,zh,132,y,32,'#fcdcb5',173)
  txt(g,en,350,y,24,'#dfbe9d',192)
 }
}
function contact(g,w,h){
 // Follow the same centre curves as oven.py. In particular the folded
 // pastry has its feet in front and its heaviest section at the rear.
 const half=[.078,.111,.051,.077],radius=[.026,.039,.049,.034]
 raster(g,w,h,(u,v,i,j)=>{
  const {kind,items}=trays[(i>>9)+2*(j>>7)]
  const a=(u*2)%1,b=(v*8)%1
  const {x,z,c,s}=items[floor(a*items.length)]
  const dx=(a-.5)*.744-x,dz=(b-.5)*.217-z
  const t=(c*dx+s*dz)/half[kind]
  const curve=kind===0?.035*t*t-.017:0
  const r=(c*dz-s*dx-curve)/radius[kind]
  const width=kind===0?.24+.76*max(0,1-t*t):1
  const shadow=exp(-1.72*(r/width)**2-1.19*t**6)
  const under=exp(-.56*square((r+.14)/width)-.69*t**4)
  const lip=exp(-min(a,1-a)*41)+exp(-min(b,1-b)*12)
  const tone=1-.425*shadow-.282*under-.091*lip
  const crumb=grainAt(i,j),n=crumb<-.497?-95:crumb*10
  return [242*tone+n,218*tone+n,179*tone+n]
 })
}
function quartz(g,w,h,night){
 raster(g,w,h,(u,v,i,j)=>{
  const x=(u-.5)*1.957,z=-.681+(v-.5)*1.038
  const edge=max(abs(abs(x)-.4475)-.389,abs(z+.392)-.136,0)
  const arch=.22*exp(-square((abs(x)-.916)/.161))
  const glow=dist(x,z+.644,.781,.257)
  const shade=1-.31*exp(-edge*22)-.29*exp(-square(v/.233))-arch
  const noise=grainAt(i,j)
  const vein=.017*sin(9.52*v+13*u)+.012*sin(21*u+v*17)
  const value=shade*((night?.793:.905)+glow*(night?.25:.12))
   +noise*(abs(noise)>.46?.132:.046)-.063*exp(-square((u+v*.247-.628+vein)/.006))
  return [237*value,214*value,177*value]
 })
}
export function prepareKitchen(){
 if(kitchen.oak)return kitchen
 const pair=(w,h,fn,flags=2)=>{
  const day=surface(w,h,(g,w,h)=>fn(g,w,h,false),flags,8)
  materials[day].night=surface(w,h,(g,w,h)=>fn(g,w,h,true),flags,8)
  return day
 }
 kitchen.oak=pair(512,256,panelling)
 kitchen.rear=pair(1024,256,ceramics)
 kitchen.floor=pair(1024,512,floorTiles)
 kitchen.glass=pair(512,512,shadeGlass,12)
 kitchen.brass=pair(256,128,brass)
 kitchen.labels=pair(1024,512,cards)
 kitchen.emblem=surface(512,256,rosette,2)
 kitchen.list=surface(512,512,woodcut,2)
 kitchen.liner=surface(1024,1024,contact,2)
 kitchen.quartz=pair(512,256,quartz)
 return kitchen
}

// Ground-floor office address, below the 3B gallery. All shading is
// local to the room, in metres. Keep granite joints and contact shadows
// fixed to the furniture when the visitor turns or walks around the door.
import {surface,materials} from './render.js'
import {txt,rect} from './paint.js'
import {grain} from './cloud-oak.js'
import {vein} from './cloud-travertine.js'

export const foyer={}
export const floorY=.089,ceilingY=4.645,rear=-5.78,half=5.024
export const host=[-.935,-3.421],pot=[3.66,-3.856]
export const halos=[[-1.49,-2.799,1.213,3.486],[.731,-3.144,.779,3.142]]
const {floor,abs,exp,sin,min,max,PI}=Math
const square=x=>x*x
function grainAt(i,j){
 let v=(Math.imul(i,5165959)^Math.imul(j,113291))>>>0
 v=Math.imul(v^(v>>>13),1475775917)
 return ((v^(v>>>11))&1023)/1024-.5
}
function pixels(g,w,h,sample){
 const img=g.createImageData(w,h),p=img.data
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
  const rgb=sample((x+.5)/w,(y+.5)/h,x,y)
  p[i]=rgb[0];p[i+1]=rgb[1];p[i+2]=rgb[2];p[i+3]=255
 }
 g.putImageData(img,0,0)
}
function stone(g,w,h,night){
 const raw=atob(vein)
 pixels(g,w,h,(u,v,i,j)=>{
  const p=raw.charCodeAt(i+j*512),tone=134+.405*p
  return [tone*1.054,tone*(night?.886:.949),tone*(night?.692:.816)]
 })
}
function bookmatch(g,w,h,night){
 const raw=atob(vein)
 pixels(g,w,h,(u,v,i,j)=>{
  const col=floor(u*4),row=floor(v*3)
  const s=col%2?511-(i%256)*2:(i%256)*2
  const t=(j+row*137+(col>1?72:0))&511
  const x=(u-.5)*6.52,y=(1-v)*4.36
  const m=raw.charCodeAt((s+512*t)%raw.length)-152
  const cove=exp(-abs(abs(x)-3.26)*2.36)
  const wash=exp(-square((abs(x)-1.37)*1.18)-square((y-3.72)*.66))
  const cornice=exp(-square((y-4.37)*4.33))
  const foot=exp(-y*3.85)
  const gain=night?.87:1
  const ribbon=exp(-square((x+.83)/1.09)-square((y-2.43)/.722))
  const k=gain*(174+.403*m)+74*cove+46*wash+37*cornice-85*foot+24*ribbon
  return [k*1.062,k*(night?.849:.947),k*(night?.649:.806)]
 })
}
function limestone(g,w,h,night){
 const raw=atob(vein),depth=-rear
 pixels(g,w,h,(u,v,i,j)=>{
  const x=(u-.5)*2*half,z=(v-1)*depth
  const tx=abs((u*10)%1-.5),tz=abs((v*6)%1-.5)
  const edge=max(tx,tz),groove=edge>.493?-39:edge>.482?8:0
  const speck=grainAt(i,j)
  const block=grainAt(floor(u*10),floor(v*6))
  const grain=raw.charCodeAt(((i+floor(v*6)*113)&511)+512*((j+floor(u*10)*73)&511))
  const lead=exp(-square(x*.33)-square(z*.492))
  const shadow=exp(-square(max(0,abs(x-host[0])-1.429)/.59)-square((z-host[1])/.642))
  const jar=exp(-square((x-pot[0])/.57)-square((z-pot[1])/.603))
  const sofa=exp(-square((x-4.035)/.555)-square(max(0,abs(z+1.985)-.81)/.541))
  const wall=exp(-min(half-abs(x),z-rear)*2.22)
  const trace=exp(-square((z+2.423)*1.56)-square((x+.88)/2.79))
  const sheen=exp(-square((z+1.23)/1.51)-square((abs(x)-2.35)*1.93))
  const k=114+groove+16*block+speck*12+(grain-152)*.262+(night?-31:30)*lead+35*trace+24*sheen
   -63*shadow-48*jar-49*sofa-32*wall
  return [k*1.066,k*(night?.9:.995),k*(night?.77:.93)]
 })
}
function bronze(g,w,h,night){
 pixels(g,w,h,(u,v,i,j)=>{
  const lam=grainAt(i,j)*6+grainAt(i>>3,j)*6
  const gloss=exp(-square((v-.26)*6.19))+exp(-square((v-.921)*13.18))
  const k=(night?.697:1)*(136+lam+gloss*74+13*sin(2*PI*u))
  return [k*1.067,k*.894,k*.643]
 })
}
function walnut(g,w,h,night){
 const data=atob(grain)
 pixels(g,w,h,(u,v,i,j)=>{
  const p=data.charCodeAt(i+(j<<9))-128
  const k=(night?.756:1)*(121+p*.61-16*exp(-v*11)-36*exp((v-1)*6))
  return [k*1.074,k*.682,k*.428]
 })
}
function glass(g,w,h,night){
 const fade=g.createLinearGradient(0,0,0,h)
 fade.addColorStop(0,night?'#627d9523':'#6192b840')
 fade.addColorStop(.37,night?'#7dabc70c':'#7db2cb21')
 fade.addColorStop(1,night?'#55729123':'#536e853b')
 rect(g,fade,0,0,w,h)
 // Narrow reflections of the overhead gallery on the outward face.
 for(const [x,d]of [[.07,.074],[.158,.011],[.625,.021],[.776,.11]]){
  g.beginPath()
  g.moveTo(x*w,0);g.lineTo((x+d)*w,0);g.lineTo((x+d-.176)*w,h);g.lineTo((x-.176)*w,h)
  g.fillStyle=night?'#d3ebff08':'#e8fcff16';g.fill()
 }
}
function address(g,w,h,night){
 rect(g,night?'#242b30':'#393e43',0,0,w,h)
 for(let i=0;i<h;i++)rect(g,'rgba(207,179,139,'+(.034*(grainAt(i,15)+.5))+')',0,i,w,1)
 const ink=night?'#ffe7bd':'#f5e6cd'
 txt(g,'3B',192,119,162,ink,265,600)
 rect(g,'#ba9c62',352,40,4,176)
 txt(g,'天 安 云 谷',689,91,85,ink,533,600)
 txt(g,'T I A N   A N    C L O U D    P A R K',688,180,32,ink,548,500)
}
function register(g,w,h,night){
 // Brushed bronze nameplate. The narrow top return takes the spill
 // from the two suspended rings and shades down to the recessed edge.
 pixels(g,w,h,(u,v,i,j)=>{
  const sheen=17*exp(-square((u-.16+.083*v)*6.1))+12*exp(-v*3.6)
  const scrape=grainAt(i>>4,j)*7.1+grainAt(i,j)*3.8
  const glow=(night?34:44)+sheen+scrape
  return [1.15*glow,glow,.84*glow]
 })
 rect(g,night?'#bf9964':'#cba979',0,0,w,3)
 rect(g,'#211c19',0,h-4,w,4)
 const c=night?'#ffdb9c':'#edd3a3'
 rect(g,c,15,15,5,98)
 txt(g,'访 客 登 记',w*.51,43,54,c,446,600)
 txt(g,'R E C E P T I O N',w*.51,97,28,c,428,400)
}
function mat(g,w,h,night){
 pixels(g,w,h,(u,v,i,j)=>{
  const rib=abs((u*80)%1-.5)
  const emboss=min(u,1-u,v*.5,(1-v)*.5)<.02
  const k=(night?47:59)+15*grainAt(i,j)+(emboss?-22:rib>.34?-8:2)
  return [k*1.02,k,k*.96]
 })
}
function forecourt(g,w,h,night){
 const rock=atob(vein)
 pixels(g,w,h,(u,v,i,j)=>{
  const x=(u-.5)*7.82,d=.25+3.38*v
  const tx=abs((10*u)%1-.5),tz=abs((5*v)%1-.5)
  const rim=max(tx,tz),cut=rim>.488?-28:rim>.468?9:0
  const q=rock.charCodeAt((i&511)+((j+103)&511)*512)-146
  const shade=1-.451*exp(-v*17)-.45*exp((v-1)*25)
  const spill=exp(-square(x*.301)-square((d-.72)*.423))
  const beam=exp(-square((d-2.907)*4.08))
  const edge=exp(-square((abs(x)-3.767)*3.98)-square((d-.411)*1.14))
  const returnLight=exp(-square((d-1.348)*1.22)-square(abs(x)-2.281))
  const k=shade*(night?39:101)+grainAt(i,j)*11+q*.104+grainAt(floor(u*10),floor(v*5))*12+cut
  const a=(night?96:17)*spill+(night?32:14)*beam+42*edge+(night?24:6)*returnLight
  return [k*.89+a*1.09,k*.965+a*.839,k*1.045+a*.553]
 })
}
export function prepareFoyer(){
 if(foyer.stone)return foyer
 function pair(w,h,fn,flags=2){
  const day=surface(w,h,(g,w,h)=>fn(g,w,h,false),flags,10)
  materials[day].night=surface(w,h,(g,w,h)=>fn(g,w,h,true),flags,10)
  return day
 }
 foyer.stone=pair(512,512,stone)
 foyer.slab=pair(1024,512,bookmatch)
 foyer.floor=pair(1024,512,limestone)
 foyer.walnut=pair(512,256,walnut)
 foyer.bronze=pair(256,128,bronze)
 foyer.glass=pair(512,512,glass,12)
 foyer.number=pair(1024,256,address)
 foyer.register=pair(512,128,register)
 foyer.mat=pair(512,256,mat)
 foyer.apron=pair(512,256,forecourt)
 return foyer
}

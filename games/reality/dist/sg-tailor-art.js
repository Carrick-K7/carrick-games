// 78 Tanjong Pagar Road. All finishes are original and baked into the
// existing day/night pairs. The glass itself stays translucent at all times.
import {shade,lightMap} from './sg-interior.js'
import {concreteGrain} from './sg-slab.js'
import {hairline} from './sg-brushed.js'
export const room={half:1.25,head:2.436,floor:.164,back:-2.46,front:.138}
export const jackets=[[-.443,1.056,-1.834,-.235],[.431,.962,-1.553,.119]]
export const stock={}
const {sin,cos,abs,exp,min,floor}=Math
const grain=atob(concreteGrain)
function noise(i,j){
 const k=(i&127)+(j&127)*128
 return (grain.charCodeAt(k>>1)>>(4*(k&1))&15)-7.5
}
function shadeAt(x,y){
 return exp(-x*x-y*y)
}
function* panels(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  const x=room.half*(2*u-1),height=room.head-v*(room.head-room.floor)
  const bands=sin((u+.0019*sin(6*v+12*u))*556)+.49*cos(1037*u-8*v)
  const panel=floor(u*19),join=abs(u*19-panel-.5)
  const spot=jackets.reduce((k,[a])=>k+shadeAt((x-a)/.43,(height-1.846)/.63),0)
  let value=97+63*spot-41*shadeAt(0,(height-.33)/.53)
  for(const [a,y]of jackets)value-=53*shadeAt((x-a-.071)/.318,(height-y-.251)/.476)
  value+=bands*5.3+noise(i,j)*.85+7*sin(4*panel)-44*exp(-min(u,1-u,v,1-v)*20)
  value+=join>.479?-42:join>.45?16:0
  return [value*1.29+24,value*.85+13,value*.58+7+(night?0:7)]
 })
}
function* floorboards(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  const x=2*u-1,grain=.006*cos(v*6+u*23)
  const q=u*14,k=floor(q),a=q-k,b=(2*v+.375*k)%1
  const edge=min(a,1-a,b*6,6*(1-b))
  const y=62+48*v+22*shadeAt(x*1.4,0)-54*exp(-min(1-abs(x),v)*7)
   -48*exp(-edge*40)+noise(i,j)+6*sin(k*7.5)+4*sin(472*(u+grain))
   -37*exp(-abs(v-.467)*16)-37*exp(-abs(abs(x)-.754)*13)
   +19*shadeAt((x-.38)*5,(v-.54)*3)+18*shadeAt((x+.36)*5,(v-.51)*4)
  return [y+19,y*.7+13,y*.45+(night?6:16)]
 })
}
function* wallwash(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  const value=129+noise(i,j)-55*exp(-min(u,1-u,v,1-v)*18)
   +47*shadeAt((u-.5)/.37,(v-.24)/.25)-59*exp(-abs(v-.81)*5)
  return [value+11,value*.847+6,value*.695+(night?5:11)]
 })
}
function* wood(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  const band=5*sin(218*v+sin(u*6+v*16)*2)+4*cos(485*v+u*11)+noise(i,j)
  const r=94+band+23*exp(-abs(v-.1)*4)-23*exp(-abs(v-1)*6)
  return [r+5,r*.61+1,r*.36+(night?0:4)]
 })
}
function* herringbone(g,night,w,h){
 // Each 0.32 m repeat uses 16 changes in the direction of the twill.
 yield* shade(g,w,h,(u,v,i,j)=>{
  const thread=sin((v+abs((u*8)%1-.5)/8)*128*Math.PI)
  const value=222+thread*12+noise(i,j)*1.45+7*cos(16*Math.PI*u)
  return [value+4,value,value-(night?7:1)]
 })
}
function* folded(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  const selvage=.7+.014*sin(u*13)
  const y=192+48*sin((v+.13)*3.14)+noise(i,j)
   +3*sin((u-v*.25)*130)-66*exp(-44*abs(v-selvage))
   -34*exp(-min(u,1-u)*26)-17*exp(-v*14)
  return [y+5,y,y-(night?9:1)]
 })
}
function* plinth(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  let y=116+sin(112*v+.9*cos(u*7))*6+noise(i,j)
  for(const [x,,z] of jackets){
   const a=(u-.5)*1.876-x,b=(v-.5)*1.219-1.81-z
   y-=58*shadeAt(a/.366,b/.313)+25*exp(-18*Math.max(0,abs(a)-.262,abs(b)-.197))
  }
  return [y+19,y*.68+7,y*.39+(night?0:5)]
 })
}
function* bronze(g,night,w,h){
 const brush=atob(hairline)
 yield* shade(g,w,h,(u,v,i,j)=>{
  const k=(i&255)+(j&127)*256
  const n=(brush.charCodeAt(k>>1)>>(4*(k&1))&15)-7.5
  const y=226+2*n+7*cos(6.283*u)+11*sin(6.283*v)
  return [y+13,y,y-(night?14:3)]
 })
}
function* mat(g,night,w,h){
 yield* shade(g,w,h,(u,v,i,j)=>{
  const edge=min(u,1-u,v*.5,(1-v)*.5),bright=abs(u-.033)<.008||abs(u-.967)<.008
  const y=(edge<.012?26:51)+cos(v*Math.PI*56)*6+noise(i,j)*1.91
  if(bright&&edge>.011)return [198,163,102]
  return [y-3,y+7,y+(night?11:7)]
 })
}
function glaze(g,night,w,h){
 const t=g.createLinearGradient(0,0,w*.93,h*.4)
 t.addColorStop(0,night?'#4d769340':'#879faf4e')
 t.addColorStop(.32,night?'#63829a15':'#9dbace20')
 t.addColorStop(.85,night?'#24354f0f':'#577b9519')
 t.addColorStop(1,night?'#6e93ad38':'#afc5d544')
 g.fillStyle=t;g.fillRect(0,0,w,h)
 g.transform(1,0,-.331,1,w*.23,0)
 for(const [x,width,alpha]of [[.19,.111,.055],[.31,.016,.085],[.712,.142,.046],[.871,.025,.032]]){
  g.fillStyle='rgba(213,232,239,'+alpha*(night?.43:1)+')'
  g.fillRect(w*x,0,w*width,h)
 }
}
function* make(){
 stock.panels=yield* lightMap(512,512,panels)
 stock.floor=yield* lightMap(256,256,floorboards)
 stock.lining=yield* lightMap(256,256,wallwash)
 stock.walnut=yield* lightMap(256,64,wood)
 stock.twill=yield* lightMap(256,256,herringbone)
 stock.bolt=yield* lightMap(128,32,folded)
 stock.top=yield* lightMap(256,256,plinth)
 stock.metal=yield* lightMap(256,128,bronze)
 stock.mat=yield* lightMap(256,128,mat,0)
 stock.glass=yield* lightMap(512,256,glaze,4|8)
}
let baking
export function makeWindow(slices=Infinity){
 if(stock.glass)return
 baking??=make()
 while(slices-- > 0)if(baking.next().done){baking=null;return}
}

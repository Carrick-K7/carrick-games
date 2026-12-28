// A small bank of local lamps lights the inside of the recess. Bake the
// indirect wash into the same surfaces on both renderers. Coordinates here
// are in the wall frame, not in the camera frame.
import {LIT,materials,surface,uploadMaterials,meshCollector} from './render.js'
import {rect} from './paint.js'
import {concreteGrain} from './sg-slab.js'
import {hairline} from './sg-brushed.js'

export const finish={}
export const floor=.082,back=-2.44,entry=.136,depth=entry-back
export const lamps=[-.357,-1.179,-2.001]
const {min,max,abs,exp}=Math

function* shade(g,w,h,paint){
 const im=g.createImageData(w,h),p=im.data
 for(let y=0;y<h;y++){
  if(y&&(y*w)%4096===0)yield
  for(let x=0;x<w;x++){
   const [r,s,b]=paint((x+.5)/w,(y+.5)/h,x,y),i=4*(y*w+x)
   p[i]=r;p[i+1]=s;p[i+2]=b;p[i+3]=255
  }
 }
 g.putImageData(im,0,0)
}
function* lightMap(w,h,paint){
 // Keep the unfinished canvas private. Other dynamic textures can be
 // added between slices, so append and upload each complete map atomically.
 let day
 for(const night of [false,true]){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const stage=paint(c.getContext('2d',{willReadFrequently:true}),night,w,h)
  if(stage)yield* stage
  const id=surface(w,h,g=>g.drawImage(c,0,0),2)
  if(!meshCollector&&(materials[LIT].ptr||materials[LIT].handle))uploadMaterials(id)
  if(night)materials[day].night=id
  else day=id
  yield
 }
 return day
}
function field(encoded,w){
 const data=atob(encoded)
 return (i,j)=>{
  const p=(i&(w-1))+(j&127)*w
  return (data.charCodeAt(p>>1)>>(4*(p&1))&15)-7.5
 }
}
function tiled(grit){
 return function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const x=(u-.5)*2.84,z=back+v*depth
   const clearance=min(1.42-abs(x),z-back)
   const corner=36*exp(-clearance*13)+15*exp(-clearance*3)
   const speck=grit(i,j)*1.21+grit(i>>2,j>>2)*.63
   let shine=0
   for(const pos of lamps){
    const dx=max(0,abs(x)-.36),dz=z-pos
    shine+=1/(1+dx*dx*17+dz*dz*29)
   }
   const spill=shine*(night?40:28),light=(night?79:123)+speck-corner+spill
   return [light+spill*.19,light+4,light+(night?18:7)-spill*.52]
  })
  // Five full-width tiles across. A clipped course meets the entrance.
  for(let j=0;j<5;j++)for(let i=0;i<5;i++){
   const x=i*w/5,y=j*.568*h/depth
   rect(g,(i*3+j*2)%5<2?'#aab8b90d':'#313d4c0c',x,y,w/5,.568*h/depth)
   rect(g,'#2430318a',x,y,1.55,.568*h/depth)
   rect(g,'#faf5df3d',x+1.6,y,1,.568*h/depth)
   rect(g,'#27393791',x,y,w/5,1.55)
   rect(g,'#f1ead639',x,y+1.5,w/5,1)
  }
 }
}
function plaster(side,grit){
 return (g,night,w,h)=>shade(g,w,h,(u,v,i,j)=>{
  const y=2.35-2.268*v,z=back+depth*(side<0?1-u:u)
  const x=side?1.42:(u-.5)*2.84
  const dx=side?0:max(abs(x)-.9,0)
  const edge=side?z-back:1.42-abs(x)
  const seam=min(edge,y-floor,2.35-y)
  let light=0
  for(const pos of lamps){
   const along=side?pos-z:back-pos,above=2.04-y
   light+=1/(1+above*above*.96+along*along*3+dx*dx*5)
  }
  // Occlusion under the frame and where the baseboard meets the render.
  const distance=side<0?max(abs(y-1.23)-.64,abs(z+1.046)-.695):
   side>0?max(abs(y-1.421)-.345,abs(z+1.138)-.607):max(abs(x+.132)-.818,y-2.19)
  const dark=42*exp(-max(0,distance)*17)+34*exp(-seam*18)
  const strip=y<.752||y>.794&&y<.818
  const ambient=(side?(night?78:118):(night?129:175))+(side<0?-13:0)
  const wash=light*(side?32:44)
  const b=ambient+grit(i,j)*.72+wash-dark
  if(strip)return [b*.38,b*.62+6,b*.66+13]
  return [b+wash*.27,b+4,b+(night?14:-3)-wash*.22]
 })
}
function* ceiling(g,night,w,h){
 yield* shade(g,w,h,(u,v)=>{
  const z=back+depth*v,x=abs((u-.5)*2.84)
  let spill=0
  for(const pos of lamps)spill+=1/(1+max(0,x-.49)**2*22+(pos-z)**2*37)
  const join=min(abs(x-.71),abs(v*3-Math.round(v*3)))
  const light=(night?84:125)+spill*53-24*exp((x-1.42)*8)-(join<.009?21:0)
  return [light+spill*12,light+6,light+(night?12:4)-spill*9]
 })
}
function leaf(grain,side){
 // Filter along the tool direction only. Keep each vertical scratch
 // continuous across the six bands of the anisotropic noise source.
 const smooth=new Float32Array(256*128)
 for(let i=0;i<256;i++){
  let sum=0
  const col=side>0?255-i:i
  for(let r=-10;r<=10;r++)sum+=grain(col,r)
  for(let j=0;j<128;j++){
   smooth[i+(j<<8)]=sum/21
   sum+=grain(col,j+11)-grain(col,j-10)
  }
 }
 return (g,night,w,h)=>shade(g,w,h,(u,v,i,j)=>{
  const x=u+.084*side-v*.085
  // Wide highlights from the room, fine vertical abrasion from the two
  // independent halves of the brushed plate. No screen-space highlights.
  const edge=min(u,1-u,v*3,(1-v)*3)
  const band=44*exp(-((x-.73)**2)*29)-25*exp(-((x-.28)**2)*18)
  const k=i+((j>>2)<<8),t=(j&3)*.25
  const grainValue=smooth[k]*(1-t)+smooth[(k+256)&32767]*t
  const light=band+19*exp(-((v-.21)**2)*19)+grainValue*2.65
  const base=(night?98:142)+light-44*exp(-edge*46)-27*v**3
  return [base+7-v*18,base+9,base+(night?19:8)+v*8]
 })
}
function letterbox(grain){
 return function*(g,night,w,h){
  yield* shade(g,w,h,(u,v,i,j)=>{
   const m=grain(j,i>>1)*1.6+u*18+v*6-23*exp(-v*21)
   const b=(night?82:122)+m
   return [b-28,b+18,b+19]
  })
  rect(g,'#20343a',27,23,202,25)
  rect(g,'#385358',27,24,202,5)
  rect(g,night?'#90a6a1':'#c8d9cb',28,48,201,3)
  rect(g,'#617a7979',0,113,256,15)
  rect(g,'#dff2df61',0,2,256,3)
  // Blank label pocket. No personal names or invented unit directory.
  rect(g,'#3e5759',23,77,77,26)
  rect(g,night?'#8f9c92':'#d0d2ba',26,79,71,21)
  rect(g,'#d5e7dc7b',27,80,68,4)
  for(const [radius,c]of [[12,'#243941'],[10,'#bbc4bc'],[7,'#5c7273'],[5,'#afbab1']]){
   g.fillStyle=c;g.beginPath();g.arc(215,91,radius,0,Math.PI*2);g.fill()
  }
  rect(g,'#172828',214,85,2.8,11)
 }
}
function news(g,night){
 rect(g,night?'#244a49':'#365f58',0,0,512,256)
 for(let i=0;i<3;i++){
  g.save()
  g.translate(98+158*i,129)
  g.rotate([-.044,.023,-.014][i])
  rect(g,'#18313299',-58,-82,127,179)
  rect(g,night?'#9aa79f':'#e7e5cd',-62,-86,125,177)
  rect(g,['#285665','#955b3a','#508890'][i],-51,-69,104,18)
  for(let j=0;j<10;j++){
   if(j===4)continue
   rect(g,'#28454591',-50,-35+j*11,101-(13*j+i*17)%29,3)
  }
  rect(g,'#9e5c38',-4,-82,8,7)
  g.restore()
 }
}
function* maps(){
 const grit=field(concreteGrain,128),steel=field(hairline,256)
 finish.tile=yield* lightMap(512,512,tiled(grit))
 finish.ceiling=yield* lightMap(256,256,ceiling)
 finish.walls=[]
 for(const side of [-1,0,1])finish.walls.push(yield* lightMap(256,256,plaster(side,grit)))
 finish.steel=[]
 for(const side of [-1,1])finish.steel.push(yield* lightMap(256,512,leaf(steel,side)))
 finish.mail=yield* lightMap(256,128,letterbox(steel))
 finish.board=yield* lightMap(512,256,news)
}
let baking
export function prepareLift(slices=Infinity){
 if(finish.board)return
 baking??=maps()
 while(slices-- > 0)if(baking.next().done){baking=null;return}
}

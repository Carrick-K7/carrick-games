// Boon Lay, local metres. The west and east bays retain their original
// queue centre-lines, widths and kerb locations. Finish sheets are shared.
import {box,face,patch,plane,wall,WHITE} from './geo.js'
import {surface,materials,LIT,meshCollector,uploadMaterials} from './render.js'
import {concreteGrain} from './sg-slab.js'
import {hairline} from './sg-brushed.js'
import {occlusion} from './sg-occlusion.js'

const {abs,round,min,max,exp,sin,cos,PI,hypot}=Math
const silver=0xa5babf,navy=0x1f3a45,stone=0x8ca09e
function pigment(code,w){
 const raw=atob(code)
 return (i,j)=>{
  const k=(i&(w-1))+(j&127)*w
  return (raw.charCodeAt(k>>1)>>((k&1)*4)&15)-7.5
 }
}
let stock,pending
// Generate the day/night finishes before the departure boards. Both
// queues publish complete surfaces and never sample a partial texture.
// A cold spawn inside the interchange drains the same iterator.
export function hallSurfaces(steps=Infinity){
 if(stock)return stock
 pending??=makeSurfaces()
 while(steps-- >0)if(pending.next().done){pending=null;return stock}
}
export function publishHall(id){
 if(!meshCollector&&(materials[LIT].handle||materials[LIT].ptr))uploadMaterials(id)
}
function* makeSurfaces(){
 const dot=pigment(concreteGrain,128),hair=pigment(hairline,256)
 function* tile(w,h,fn,flags=2){
  let base
  for(const night of [false,true]){
   if(night&&(flags&4)&&!(flags&2))break
   const p=new Uint8ClampedArray(4*w*h)
   for(let j=0;j<h;j++){
    if(j&&j*w%8192===0)yield
    for(let i=0;i<w;i++){
     const rgba=fn((i+.5)/w,(j+.5)/h,i,j,night)
     const k=4*(j*w+i)
     p[k]=rgba[0];p[k+1]=rgba[1];p[k+2]=rgba[2];p[k+3]=rgba[3]??255
    }
   }
   // Texture IDs need not be consecutive. Another building or a coach
   // may register its own textures while we fill the private pixel array.
   const id=surface(w,h,g=>{
    const img=g.createImageData(w,h)
    img.data.set(p)
    g.putImageData(img,0,0)
   },flags,12)
   publishHall(id)
   if(night)materials[base].night=id
   else base=id
   yield
  }
  return base
 }
 const seam=x=>abs(x-round(x))
 // The same fixture grid as the room. Seam position, lamp centre and
 // exposed aggregate never slide when the hour or viewing angle changes.
 const floor=yield* tile(1024,1024,(u,v,i,j,night)=>{
  const x=abs(u-.5)*3.2,d=seam(v-2.1/5.4)*5.4
  const edge=min(.8*seam(4*u),.9*seam(6*v))
  const grout=edge<.0038?-54:edge<.008?8:0
  const stone=dot(i,j)+.65*dot(i>>1,j>>1)+.48*dot(i>>3,j>>3)
  const chip=dot(i>>1,j>>2)+dot(i>>2,j>>1)
  const coloured=chip>9||chip< -9?chip:0
  const variation=4*sin(3.05*Math.floor(u*4)+11*Math.floor(v*6))
  const rough=abs(hair(i>>2,j))
  const broad=exp(-(x*x*.7+d*d*.231))
  const tube=exp(-x*x*19-max(0,d-1.24)**2*31)
  const value=grout+stone+variation+coloured+(night?109:159)+broad*(night?46:28)+tube*(31-rough)
  return [value+7+coloured*.42,value+6,value-3+coloured*.33]
 },18)
 const ceiling=yield* tile(512,1024,(u,v,i,j,night)=>{
  const x=abs(u-.5)*3.2,d=seam(v-2.1/5.4)*5.4
  const slot=min(.4*seam(8*u),.6*seam(9*v))
  const streak=hair(i,j)*.69+hair(i>>2,j>>1)*.46
  const l=(night?86:134)+streak-(slot<.007?46:slot<.014?-12:0)
   +60*exp(-x*x*2.5-max(0,d-1.23)**2*2.9)
  const holes=seam(i/6)<.17&&seam(j/4)<.24?14:0
  return [l-holes-3,l-holes+8,l-holes+5]
 },18)
 // Vehicle deck, 6.40 x 3.20 m per pour. The pedestrian liner below
 // uses a different module and ends at the edge of the boarding screen.
 const slab=yield* tile(1024,512,(u,v,i,j,night)=>{
  const x=seam(u)*6.4,z=seam(v)*3.2
  const key=min(1.6*seam(4*u),.8*seam(4*v))
  const joint=min(x,z)
  const board=Math.floor(u*4)+7*Math.floor(v*4)
  const pore=hypot(.8*seam(8*u-.5),.8*seam(4*v-.5))
  const sand=dot(i,j)*1.09+dot(i>>1,j>>1)*.51+dot(i>>2,j>>1)*.34
  const shade=sin(PI*2*u)+cos(PI*2*(u+v))*.37+sin(PI*6*v)*.64
  const base=(night?61:104)+sand+shade*9.4+4.6*sin(board*2.7)
  const cold=joint<.014?-31:joint<.029?13:-14*exp(-joint*18)
  const value=base+cold-(key<.006?19:0)-(pore<.023?27:pore<.031?-7:0)
  // Diffuse bounce at deep form ties, including where a joint crosses.
  const b=value>=30?value:900/(60-value)
  return [b-4,b+3,b+4+(night?7:0)]
 },18)
 // Air return above the traffic-side screen. The slats stay inside
 // a folded metal cassette, with the dark reveal between adjacent bays.
 const louvre=yield* tile(512,256,(u,v,i,j,night)=>{
  const x=min(u,1-u)*2.72,y=min(v,1-v)*1.46
  const wear=hair(i>>1,j)*.45+hair(i,j>>1)*.24
  const rim=min(x,y)
  const t=12*v-Math.floor(12*v)
  const blade=t<.18?-21:t<.78?34*t-1:t<.895?35:-17
  const a=rim<.014?-30:rim<.024?34:rim<.061?16:rim<.076?-14:
   abs(u-.5)<.009?23:abs(u-.5)<.014?-19:blade
  const c=(night?48:82)+wear+a-9*exp(-v*9)
  return [.89*c,c+3,c+6]
 },18)
 const tactile=yield* tile(128,256,(u,v,i,j,night)=>{
  const x=(u-.5)*5
  const z=min(v,1-v)
  const side=x-round(x)
  const ridge=abs(side)<.236&&abs(side)*.156<z-.043
  const light=ridge?12-144*side:abs(side-.298)<.06&&z>.094?-51:0
  const p=223+light+dot(i,j)+dot(i>>1,j>>1)*.75-(z<.01||min(u,1-u)<.023?54:0)
  const a=min(252,p)*(night?.79:1)
  return [a,a+1,a+2]
 },18)
 const back=yield* tile(512,256,(u,v,i,j,night)=>{
  const x=32*u,z=14*v+.5*(Math.floor(x)%2),r=hypot(seam(x-.5),seam(z-.5))
  const rim=min(u,1-u,v,1-v)
  const hole=r<.262&&rim>.063
  const t=hole?36:146-42*v+hair(i,j)*1.34+((r<.32&&rim>.063)?32:0)
  const a=t*(night?.743:1)
  return [a*.75,a*.961,a*1.027]
 },18)
 const metal=yield* tile(512,128,(u,v,i,j,night)=>{
  const t=cos((v-.072)*2*PI),strip=exp(-((v-.185)**2)*1240)
  const val=112+46*t+82*strip+hair(i,j)*1.83+hair(i>>2,j>>1)
  const l=val*(night?.81:1)
  return [l-4,l+7,l+11]
 },18)
 const screen=yield* tile(256,512,(u,v,i,j,night)=>{
  const t=sin(3.8*v+2*u)
  const bead=min(u,1-u)*1.64
  const gold=v>.647&&v<.672
  const v0=66+t*13+8*cos(13*v)+dot(i,j)*.43
  const beam=max(0,1-34*abs(v-.28-.052*u))*38
  const l=(v0+beam-(bead<.035?34:0))*(night?.78:1)
  return gold?[228,177,56]:[l*.74,l+13,l+17]
 })
 // Passenger screens transmit the people, rails and waiting hall behind
 // them. The opaque stock stays on service rooms and perimeter walls.
 // UVs cover a single 4.36 m pane from the top down. A laminated band
 // and two fine registration lines sit above the frosted kick plate.
 const glazing=yield* tile(512,1024,(u,v,i,j,night)=>{
  const rim=min(u,1-u)*1.64,above=(1-v)*4.36
  const bead=abs(above-1.481)
  const fuzz=dot(i,j)*.34
  if(rim<.017)return [35,48,49,248]
  if(bead<.044)return night?[215,158,43,241]:[240,186,54,241]
  if(abs(bead-.072)<.006)return [206,227,223,198]
  if(above<.158)return [84+fuzz,104+fuzz,106+fuzz,246]
  const frost=max(0,min(1,(.73-above)*4))
  const taper=1-min(1,rim*26)
  const strip=exp(-((v-.345-.068*u)**2)*1608)
  const slope=cos(u*3.55+v*5.71)
  const light=night?(.69+.15*strip):1
  const l=(126+12*slope+44*strip+31*taper+fuzz)*light
  const alpha=(night?31:43)+frost*119+58*taper+33*strip+4*slope
  return [l-29,l+14,l+17,alpha]
 },6)
 function* footprint(rx,rz,w,d,height,weight){
  return yield* tile(128,128,(u,v)=>{
   const x=(2*u-1)*rx,z=(2*v-1)*rz
   const fade=min(1,14*min(u,v,1-u,1-v))
   return [21,32,36,weight*occlusion(x,z,w,d,height)*fade]
  },4)
 }
 const foot=yield* footprint(.335,.335,.115,.115,.064,188)
 const bench=yield* footprint(1.01,.91,.363,.288,.371,163)
 const post=yield* footprint(1.1,1.1,.438,.438,.183,205)
 const pier=yield* tile(256,1024,(u,v,i,j,night)=>{
  const rim=min(u,1-u)
  const reveal=rim<.013?-29:rim<.021?18:0
  const d=abs(v-.912),joint=d<.002?-45:d<.006?10:0
  const mottling=dot(i>>3,j>>3)*.4+dot(i,j)*.55
  const value=218-47*v-46*exp(-v*22)-28*exp((v-1)*13)
  const k=(value+reveal+joint+mottling)*(night?.78:1)
  return [k+3,k+5,k]
 },18)
 // Four original paper wraps and four drink labels, each with its own
 // gutter. A common printed sheet, not a photograph of stocked shelves.
 const wraps=surface(512,256,g=>{
  for(let j=0;j<8;j++){
   g.save()
   g.translate((j%4)*128,(j>>2)*128)
   const color=['#9c3b2e','#c79832','#237d68','#41477e','#28728c','#d56d32','#3e7867','#864859'][j]
   const stripe=(t,x,y,w,h)=>{g.fillStyle=t;g.fillRect(x,y,w,h)}
   stripe(color,0,0,128,128)
   for(let y of [8,114])for(let i=0;i<128;i+=3)stripe('#10293555',i,y,1,6)
   g.save();g.translate(64,61);g.rotate((j%3-1)*.22)
   if(j%4===0){
    stripe('#dca64b',-64,-24,128,46)
    for(let i=-1;i<=1;i++){
     g.fillStyle='#fff0c8';g.beginPath();g.ellipse(19*i,6*i,12,16,i*.6,0,2*PI);g.fill()
    }
   }else if(j%4===1){
    g.fillStyle='#fff0c8';g.beginPath();g.ellipse(0,0,41,31,-.22,0,2*PI);g.fill()
    g.fillStyle=color;g.beginPath();g.arc(-5,0,20,0,2*PI);g.fill()
   }else if(j%4===2){
    for(let i=-1;i<=1;i++){
     g.fillStyle=i?'#c4d971':'#fff0c8'
     g.beginPath();g.ellipse(i*17,4-abs(i)*9,9,25,i*.65,0,PI*2);g.fill()
    }
   }else{
    stripe('#f5efdc',-64,-15,128,32)
    for(let i=0;i<12;i++)stripe(color,-40+i*7,-6,4,i%2?11:15)
   }
   g.restore()
   for(let i=0;i<3;i++)stripe('#fff1ce',24+6*i,94+5*i,80-12*i,2)
   for(let i=0;i<4;i++)stripe('#f8eaba',16,17+3*i,17+(17*i)%29,1)
   for(let i=0;i<22;i++)stripe('#fffeed',88+i,16,1,i%3?10:13)
   g.restore()
  }
 },18,6)
 publishHall(wraps)
 yield
 const reflection=yield* tile(256,512,(u,v,i,j)=>{
  const edge=min(u,1-u,v,1-v),glint=abs(v+.08*u-.21)
  const mask=max(0,1-135*glint)
  return [151+70*mask,215+22*mask,232,12+11*(1-v)+75*mask+(edge<.017?33:0)]
 },4)
 return stock={floor,ceiling,tactile,back,metal,screen,glazing,foot,bench,post,wraps,reflection,pier,slab,louvre}
}

// The two roof offsets also serve the non-rectangular end of the hall.
function litPanel(x,y,z,w,d,tex,ox,oz){
 const point=(i,j)=>{
  const u=x+i*w/2,v=z+j*d/2
  return [u,y,v,(u-ox)/3.2,(v-oz)/5.4]
 }
 patch(point(-1,-1),point(1,-1),point(1,1),point(-1,1),tex)
}
export function pavement(x,y,z,w,d,ox=x-w/2,oz=z-d/2){
 litPanel(x,y,z,w,d,stock.floor,ox,oz)
}
// Overhead services are in local metres. Turn the same module through
// 90 degrees for the eastern throat. The lowest batten is above the
// existing 5.72 m vehicle envelope even after the casing end plates.
export function carriageway(x,z,north){
 const point=(u,v)=>north?[x+v,z+u]:[x+u,z+v]
 const part=(u,y,v,w,h,d,c)=>{
  const [a,b]=point(u,v)
  box(a,y,b,north?d:w,h,north?w:d,c,true)
 }
 const beams=north?[-9.48,-4.16,.24,4.64,9.04]:[-10.6,-6.69,-.2,4.47,9.4]
 const steel=0x607278
 // Cast downstands, with a narrow saddle below each cable path.
 for(const u of beams){
  part(u,6.09,0,.28,.148,9.1,0xa5a7a3)
  for(const k of [-1,1]){
   part(u+k*.151,6.099,0,.026,.108,9.12,stone)
   if(!north&&u<beams[2]&&k<0)continue
   part(u,5.991,k*3.13,.14,.104,.59,steel)
   part(u,5.846,k*3.13,.197,.039,.586,silver)
  }
 }
 for(const k of [-1,1]){
  const lo=beams[!north&&k<0?2:0]-.11,hi=beams[4]+.11
  const run=hi-lo,offset=(lo+hi)*.5
  part(offset,5.952,k*3.13,run,.044,.46,navy)
  for(const f of [-1,1]){
   part(offset,5.899,k*3.13+f*.207,run,.092,.042,stone)
   part(offset,5.904,k*3.13+f*.069,run,.068,.082,f===k?0x945143:0x364950)
  }
 }
 // Each strip has its own tray, two recessed tubes and a folded end at
 // each side. No single glowing sheet across the circulating lane.
 const strips=north?[-6.1,-1.94,2.46,6.7]:[-8.59,-4.02,2.21,6.83]
 for(const u of strips)for(const k of [-1,1]){
  const v=k*1.87
  part(u,6.087,v,.152,.149,.36,steel)
  part(u,6.011,v,2.58,.10,.346,navy)
  part(u,5.95,v,2.524,.064,.329,silver)
  for(const f of [-1,1]){
   const [a,b]=point(u,v+f*.079)
   plane(a,5.916,b,north?.106:2.37,north?2.37:.106,0xfff3d1,LIT)
   part(u+f*1.239,5.944,v,.052,.089,.372,steel)
  }
 }
}
export function ceiling(x,z,w,d){
 const a=x-w/2,b=z-d/2
 box(x,4.47,z,w,.21,d,0xc7c8bf)
 litPanel(x,4.361,z,w,d,stock.ceiling,a,b)
 for(let i=1.6;i<w;i+=3.2){
  const u=a+i
  box(u,4.338,z,.043,.046,d,stone,true)
  for(let j=2.1;j<d-.3;j+=5.4){
   const p=b+j,span=min(2.76,(d-j)*2-.02)
   box(u,4.302,p,.4,.074,span+.02,navy,true)
   box(u,4.271,p,.372,.039,span,silver,true)
   for(const sign of [-1,1]){
    const X=u+sign*.088
    plane(X,4.249,p,.123,span-.14,0xfff4dd,LIT)
    box(u,4.249,p+sign*(span/2-.032),.39,.048,.063,0x788e91,true)
   }
  }
 }
}
export function stripe(x,z,w,d,color){
 const across=w>d
 const point=(i,j)=>[x+i*w/2,across?.128:.123,z+j*d/2,((across?j:i)+1)*.5,((across?i:j)+1)*.5*round(max(w,d)/.31)]
 patch(point(-1,-1),point(1,-1),point(1,1),point(-1,1),stock.tactile,color)
}


// One axis convention for the round uprights, bolts and long rails.
// X is positive along the end-on queue, Z along the sawtooth queue.
function tube(axis,x,y,z,length,r,finish,segments=12,cap=true){
 const at=(i,t)=>{
  const a=i*2*PI/segments,p=r*cos(a),q=r*sin(a)
  const v=axis===0?[x+t,y+p,z+q]:axis===1?[x+p,y+t,z+q]:[x+p,y+q,z+t]
  return [...v,t/.72,i/segments]
 }
 const end=t=>axis===0?[x+t,y,z]:axis===1?[x,y+t,z]:[x,y,z+t]
 for(let i=0;i<segments;i++){
  const a=at(i,0),b=at(i,length),c=at(i+1,length),d=at(i+1,0)
  if(finish===silver)patch(a,b,c,d,stock.metal)
  else face(a,b,c,d,finish,LIT,.833+.18*cos(2*PI*(i+.5)/segments))
  if(cap){
   face(a,d,end(0),null,finish,LIT,.69)
   face(b,c,end(length),null,finish,LIT,.93)
  }
 }
}
export function queue(x,z,east,tone){
 const n=east?6:5,stride=east?1.36:1.46
 const len=(n-1)*stride,h=east?1.085:1.07
 for(let i=0;i<n;i++){
  const u=x+(east?i*stride:0),d=z+(east?0:i*stride)
  plane(u,.111,d,.67,.67,WHITE,stock.foot)
  tube(1,u,.102,d,.017,.104,navy)
  tube(1,u,.119,d,.022,.1,silver)
  tube(1,u,.141,d,.061,.056,0x60787a)
  tube(1,u,.194,d,h-.205,.036,silver,16,false)
  tube(1,u,.876,d,.105,.0387,tone,16,false)
  for(const y of [.871,.979])tube(1,u,y,d,.006,.039,navy,16,false)
  for(const side of [1,-1]){
   const dx=east?0:.078,dz=east?.078:0
   tube(1,u+side*dx,.14,d+side*dz,.011,.011,0xbccecb,6)
  }
 }
 for(const y of [east?.484:.47,h]){
  const r=y===h?.035:.025,a=east?0:2
  tube(a,x,y,z,len,r,silver,16)
  for(let i=0;i<n;i++){
   const t=i*stride-.052
   tube(a,x+(east?t:0),y,z+(east?0:t),.104,r+.006,0x768c8e,12)
  }
 }
}
export function waitingChair(x,z,w,accent){
 const r=w*.5
 // The rolled lip, saddle, lumbar curve and folded rim are one continuous
 // seat pressing. Retain a separate underframe and bolted shoe.
 const spine=[[.278,.473],[.278,.52],[.27,.54],[.256,.554],[.218,.563],[.112,.547],
  [-.062,.532],[-.151,.536],[-.188,.553],[-.208,.578],[-.218,.614],[-.226,.682],
  [-.26,.882],[-.274,.983],[-.276,1.017],[-.285,1.035],[-.301,1.041],[-.322,1.041]]
 const at=(side,i,back)=>{
  const [u,h]=spine[i],prev=spine[max(i-1,0)],next=spine[min(i+1,spine.length-1)]
  const dx=next[0]-prev[0],dy=next[1]-prev[1],l=hypot(dx,dy)
  return [x+side*r,h+.018*dx/l*back,z+u-.018*dy/l*back,
   .5+.5*side,i<10?(u+.22)*2:1+(h-.614)*2.33]
 }
 for(let i=1;i<spine.length;i++){
  const a=at(-1,i-1,0),b=at(1,i-1,0),c=at(1,i,0),d=at(-1,i,0)
  if(i>=3&&i<=14)patch(a,b,c,d,stock.back)
  else face(a,b,c,d,silver,LIT,.85+.17*cos(i))
  face(at(-1,i-1,1),at(1,i-1,1),at(1,i,1),at(-1,i,1),navy,LIT,.98)
  for(const s of [-1,1])face(at(s,i-1,0),at(s,i,0),at(s,i,1),at(s,i-1,1),silver,LIT,.81)
 }
 for(const i of [0,spine.length-1])face(at(-1,i,0),at(1,i,0),at(1,i,1),at(-1,i,1),navy)
 plane(x,.114,z,2.02,1.82,WHITE,stock.bench)
 box(x,.119,z,.22,.034,.438,navy,true)
 box(x,.299,z,.081,.333,.221,stone,true)
 box(x,.479,z,w-.112,.079,.168,navy,true)
 for(const d of [-1,1]){
  box(x+d*.19,.492,z,.058,.076,.418,stone,true)
  tube(1,x,.13,z+d*.181,.019,.021,silver,6)
 }
 box(x,.989,z-.272,w-.095,.023,.023,accent,true)
}
export function columnFoot(x,z){
 plane(x,.112,z,2.2,2.2,WHITE,stock.post)
 for(const y of [.139,1.524])box(x,y,z,.824,.066,.824,navy,true)
 for(const d of [-1,1])for(const k of [-1,1]){
  const u=x+d*.376,v=z+k*.376
  box(u,.71,v,.072,1.075,.071,silver,true)
  for(const h of [.33,.67,1.013])box(u,h,v,.076,.034,.075,navy,true)
 }
}
export function cladding(x,z,w,d,sock,h,color){
 for(const side of [-1,1]){
  const a=side>0?0:PI,b=-side*PI/2
  const v=z+side*(d*.5+.004),u=x+side*(w*.5+.004)
  wall(x,(4.36+h)/2,v,w,4.36-h,a,WHITE,stock.pier,.97)
  wall(u,(4.36+h)/2,z,d,4.36-h,b,WHITE,stock.pier,.84)
  wall(x,(h+.15)/2,v+.02*side,w+sock,h-.15,a,color,stock.pier,.95)
  wall(u+.02*side,(h+.15)/2,z,d+sock,h-.15,b,color,stock.pier,.86)
  wall(x,h-.012,v+.021*side,w+sock,.044,a,WHITE,stock.metal)
  wall(u+.021*side,h-.012,z,d+sock,.044,b,WHITE,stock.metal)
 }
}
export function partitions(x,z,w,angle){
 const n=Math.round(w/1.66),c=cos(angle),s=sin(angle)
 for(let i=0;i<=n;i++){
  const d=w*(i/n-.5)
  box(x+c*d,2.265,z+s*d,.043,4.337,.043,silver,true)
 }
}

// Shop equipment and stock are an interpretation within the old envelope.
// Do not use the city's random sequence for packaging or shelf gaps.
function pack(x,y,z,j,width,h,cold){
 const vertex=(dx,dz,v,u)=>[x+dx,y+h*(1-v),z+dz,((j%4)*128+6+116*u)/512,((j>>2)*128+6+116*v)/256]
 const r=width/2
 if(!cold){
  // Heat seals, folded shoulders, convex fronts and a flat base.
  const fold=(i,v)=>{
   const d=v<.08||v>.93?.011:.055
   return vertex(i===1?-d:-d*.69,(i-1)*r,v,i*.5)
  }
  for(let i=0;i<2;i++){
   let v=0
   for(const end of [.055,.165,.887,.952,1]){
    patch(fold(i,v),fold(i+1,v),fold(i+1,end),fold(i,end),stock.wraps,WHITE,(i?.88:1)*(end===1?.76:1))
    v=end
   }
  }
  for(const k of [0,2])face(fold(k,.055),fold(k,.952),[x+.025,y+.016,z+(k-1)*r],[x+.025,y+h*.83,z+(k-1)*r],0x6d5543,LIT)
  return
 }
 const side=(a,v)=>vertex(-r*cos(a),r*sin(a),v,a/PI+.5)
 for(let k=0;k<8;k++){
  const a=(k-4)*PI/8,b=a+PI/8
  patch(side(a,0),side(b,0),side(b,1),side(a,1),stock.wraps,WHITE,.74+.23*cos(a+.42))
 }
 tube(1,x,y,z,h+.013,r*.97,silver,12)
 tube(1,x,y+h+.013,z,.028,r*.55,0xe6ebdf,10)
 tube(1,x,y+h+.041,z,.017,r*.63,j%2?0xe99946:0x2f7789,10)
}
export function retail(){
 const z0=17.54
 box(62.537,2.11,z0,1.396,4.21,5.98,0x9daaa9)
 box(61.452,3.562,z0,.74,1.222,5.98,navy,true)
 box(61.454,.259,z0,.737,.317,5.95,navy,true)
 for(const k of [-1,1])box(61.476,1.677,z0+k*2.899,.76,2.536,.177,silver,true)
 for(let j=0;j<6;j++){
  const z=z0+(j-2.5)*.934,cold=j>=3
  wall(61.833,1.64,z,.926,2.54,PI/2,cold?0xb5d4cd:0xe4cfa8,LIT,.69)
  box(61.513,1.681,z-.45,.684,2.568,.033,navy,true)
  wall(61.166,1.682,z-.45,.026,2.528,PI/2,WHITE,stock.metal)
  for(let i=0;i<6;i++){
   const y=.456+i*.403
   box(61.53,y,z,.554,.035,.852,navy,true)
   wall(61.246,y,z,.856,.047,PI/2,0xbac4bf,LIT)
   plane(61.348,y-.019,z,.091,.774,0xf4eac8,LIT)
   const n=cold?7:5,step=.816/n
   for(let a=0;a<n;a++){
    const u=z+step*(a-(n-1)/2),flavor=(j*5+i*3+(a>=n/2?1:0))%4
    if(a%2===0){
     wall(61.241,y,u,.089,.038,PI/2,0xffd377,LIT)
     wall(61.237,y,u,.053,.009,PI/2,navy,LIT)
    }
    if((j*89+i*37+a*17)%19===0)continue
    const h=cold?.205+.018*(flavor%3):.268+.023*(flavor%3)
    pack(61.389+((i*3+a*j)%5)*.016,y+.018,u,flavor+(cold?4:0),cold?.09:.146,h,cold)
   }
  }
  box(61.462,2.938,z,.709,.064,.928,navy,true)
  plane(61.298,2.9,z,.254,.844,cold?0xe9f5f5:0xffe6b7,LIT)
  if(cold){
   wall(61.163,1.644,z,.877,2.422,PI/2,WHITE,stock.reflection)
   for(const y of [1.09,1.825])box(61.131,y,z+.367,.09,.036,.039,navy,true)
   tube(1,61.101,1.065,z+.367,.79,.016,silver)
  }
 }
}
export function service(){
 const x=65.45
 box(x,1.98,21.777,5.18,3.96,.106,0x275367)
 box(x,.582,21.379,5.18,.929,.81,0x275367)
 box(x,3.315,21.39,5.18,1.29,.847,navy,true)
 box(x,1.05,20.79,5.24,.17,.62,0xcbd7d5,true)
 wall(x,1.054,20.475,5.24,.147,PI,WHITE,stock.metal)
 for(const h of [-1,1]){
  box(x+h*2.544,1.875,21.342,.093,1.694,.723,silver,true)
  const u=x+h*1.245
  wall(u,1.89,21.708,2.47,1.571,PI,0xe4e2cd,LIT,.82)
  plane(u,2.664,21.365,2.245,.17,0xeaf4eb,LIT)
  box(u,1.115,21.4,2.47,.063,.617,navy,true)
  box(u-.247,1.271,21.497,.063,.265,.065,navy,true)
  box(u-.247,1.46,21.51,.581,.348,.067,navy,true)
  wall(u-.247,1.464,21.47,.214,.056,PI,0x909c99,LIT)
  for(let k=0;k<4;k++){
   const y=1.95+.144*k
   wall(u+.677,y,21.693,.739,.117,PI,k?0xc4d0cc:0x437896,LIT)
   wall(u+.677,y,21.69,.529,.016,PI,k?0x365663:0xcde4df,LIT)
  }
  for(const a of [-1,1])box(u+a*.4155,1.924,21.054,.032,1.543,.057,navy,true)
  for(let a=-1;a<=1;a++){
   const y=a===0?1.317:1.145
   box(u+a*.831,y,21.054,.831,.035,.069,silver,true)
   wall(u+a*.831,(2.67+y)*.5,21.057,.807,2.67-y,PI,WHITE,stock.reflection)
  }
  // Window speaker on the public side and a tray through the lower gap.
  tube(2,u,1.756,20.981,.086,.126,silver,24)
  tube(2,u,1.756,20.974,.007,.101,navy,24)
  wall(u,1.756,20.97,.143,.143,PI,WHITE,stock.back)
  box(u,1.143,20.909,.521,.016,.611,navy,true)
  for(const a of [-1,1])box(u+a*.252,1.164,20.91,.018,.032,.611,silver,true)
  wall(u,2.49,21.038,.309,.066,PI,0x7edea9,LIT)
 }
 box(x,1.864,21.052,.074,1.683,.11,navy,true)
}

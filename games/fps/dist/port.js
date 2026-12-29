import {groundContact,groundSun} from './relight.js?v=2.22.30'
import {skyBelt} from './daylight.js?v=2.22.30'
import {tide,yardField} from './harbor-water.js?v=2.22.30'
import {markPort} from './registry.js?v=2.22.30'
import {fitStation,instrumentSheet} from './plant.js?v=2.22.30'
import {onFullSize} from './preparation.js?v=2.22.30'
import {galleryArt} from './gallery-art.js?v=2.22.30'
import {roofArt} from './roof-art.js?v=2.22.30'
import {roofs,roofAt} from './roofs.js?v=2.22.30'
import {galleries,landingAt,upperLevel} from './gallery.js?v=2.22.30'
import {control} from './control.js?v=2.22.30'
import {viaducts} from './viaduct.js?v=2.22.30'
import {spanAt} from './elevation.js?v=2.22.30'
import {coast} from './harbour.js?v=2.22.30'
import {quays} from './quays.js?v=2.22.30'
import {district,screenPanel,hoist} from './district.js?v=2.22.30'
import {halls,roomAt,deckAt} from './layout.js?v=2.22.30'
import {marker} from './fabric.js?v=2.22.30'
import {parked} from './fleet.js?v=2.22.30'
import * as T from './vendor/three.module.js';
import {Pack,V,PI,lighter as lit,texture,texImage} from './geo.js?v=2.22.30';
import {zones} from './world.js?v=2.22.30';

const steel=0x434b4a,dark=0x1e292b,yellow=0xe69836,rust=0xc14e2a,light=0xffdb8f;
// Faded marine paint. Reserve the stronger cyan and vermilion for combatants.
const cans=[0x69858d,0x9b7f70,0xb2b9b4,0x607780,0xb29b79,0x798888];
const word=(m,key,txt,bg='#131f28',fg='#f1e9d6',s=72)=>{
 m[key]=new T.MeshLambertMaterial({vertexColors:true,map:texture(512,128,(c)=>{
  if(bg){c.fillStyle=bg;c.fillRect(0,0,512,128)}
  c.fillStyle=fg;c.font='900 '+s+'px Barlow, Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(txt,256,62);
 }),transparent:!bg,depthWrite:!!bg,alphaTest:.1});
};
function surfaces(mats,sheet){
 const rects={bayWall:[0,0,1,.25],bayEnd:[0,.5,.25,.25],traffic:[0,.25,1,.25],pallet:[.25,.5,.25,.25],shutter:[.5,.5,.25,.25],drumPaint:[.75,.5,.25,.25],hangar:[0,.75,1,.25]}
 for(const [key,[u,v,w,h]] of Object.entries(rects)){
  const long=w===1
  const draw=(source,ctx,a,b)=>{
   const {width:W,height:H}=source
   ctx.drawImage(source,u*W+2,v*H+2,w*W-4,h*H-4,0,0,a,b)
   if(key==='bayWall'||key==='bayEnd'||key==='hangar'||key==='drumPaint'){
    const data=ctx.getImageData(0,0,a,b),p=data.data
    for(let i=0;i<p.length;i+=4){
     const value=p[i]*.32+p[i+1]*.52+p[i+2]*.16
     const l=key==='hangar'?value*.82+47:key==='drumPaint'?value*.8+26:value*(key==='bayEnd'?1.23:1.1)
     const rust=key==='drumPaint'?.39:key==='bayWall'&&p[i]>p[i+1]+15?.21:.08
     p[i]=l+rust*(p[i]-l);p[i+1]=l+rust*(p[i+1]-l);p[i+2]=l+rust*(p[i+2]-l)
    }
    ctx.putImageData(data,0,0)
   }
  }
  const map=texture(long?1280:384,384,(ctx,a,b)=>draw(sheet,ctx,a,b))
  onFullSize(sheet,full=>{
   // The CPU renderer caches sampled pixels by image identity.
   const canvas=map.image.cloneNode(false)
   draw(full,canvas.getContext('2d'),canvas.width,canvas.height)
   map.image=canvas;map.needsUpdate=true
  })
  map.wrapS=T.RepeatWrapping;map.anisotropy=4;
  const paint=key==='bayWall'||key==='bayEnd'||key==='drumPaint';
  const mat=mats[key]=new T.MeshStandardMaterial({map,vertexColors:true,bumpMap:map,bumpScale:.05,roughness:paint?.59:.84,metalness:paint?.17:.03});
  mat.userData.long=long
 }
}
function container(g,b){
 const col=cans[b.c],color=lit(col,b.c===2?1.78:2.61)
 g.at(b.x,b.y,b.z,b.w>b.d?0:PI/2);
 g.box(0,1.515,0,11.89,2.91,2.87,lit(col,2.32),'plate',0,0,0,3,1);
 for(const s of [-1,1]){
  const h=1.524;
  g.add('plane',0,h,s*1.455,11.97,3.01,1,color,'bayWall',0,s===1?0:PI)
  for(const y of [.058,2.993])g.box(0,y,s*1.464,12,.103,.115,lit(col,1.53),'plate',0,0,0,4,.06)
  g.add('plane',5.987*s,1.525,0,2.98,3.04,1,color,'bayEnd',0,s*PI/2)
  if(b.c!==2)g.add('plane',s*2.35,1.6,s*1.485,4.12,1,1,0xbbbcb5,b.c%2?'brand1':'brand2',0,s<0?PI:0)
 }
 g.reset()
}
// The two corner assemblies and dent patterns occupy the same twelve-metre
// span. Only these repeating parts are instanced, keeping paint and IDs unique.
function fittings(g,variant){
 const trim=variant?0x848681:0x767e7b,wear=variant?0x72594a:0x526063
 for(const s of [-1,1]){
  for(let j=0;j<26;j++){
   const x=-5.58+.445*j
   if(j===(variant?17:5)){
    // A folded rib with bare primer under the damaged paint.
    g.box(x,.33,s*1.465,.029,.47,.032,wear)
    g.box(x+.033,.838,s*1.465,.045,.551,.031,wear,'flat',0,0,-.114)
    g.box(x+.031,1.399,s*1.464,.035,.58,.032,trim,'flat',0,0,.114)
    g.box(x,2.29,s*1.465,.025,1.204,.032,trim)
   }else g.box(x,1.52,s*1.464,.031,2.77,.031,trim)
  }
  for(const k of [-5.94,5.94])g.box(k,1.525,s*1.455,.11,3.05,.127,wear)
  for(const k of [-.96,-.46,.46,.96]){
   g.cyl(s*6.01,1.52,k,.042,2.76,.042,variant?0x85796a:0x807f76)
   for(const y of [.26,1.21,2.81])g.box(s*6.018,y,k,.066,.092,.132,steel)
   g.box(s*6.037,1.09,k-Math.sign(k)*.122,.032,.042,.29,wear)
  }
  for(let i=0;i<4;i++)g.box(s*6.006,.089+2.87*(i%2),i<2?-1.41:1.41,.096,.172,.164,steel)
 }
}
function barrier(g,b){
 const len=Math.max(b.w,b.d);
 g.at(b.x,0,b.z,b.w>b.d?0:PI/2);
 const profile=[[0,.485],[.21,.485],[.27,.441],[.53,.284],[1.064,.235],[1.125,.183]];
 const base=lit(0xb8b4a7,1.59);
 for(let j=0;j<profile.length-1;j++){
  const [a,x]=profile[j],[b,y]=profile[j+1],h=b-a;
  g.box(0,(a+b)*.5,0,len,h,y*2,base,'cement',0,0,0,2,.22)
  for(const side of [-1,1]){
   const rot=Math.atan2(y-x,h);
   g.add('plane',0,(a+b)*.5,side*((x+y)/2+.003),len,Math.hypot(h,y-x),1,0xf8f8f2,'traffic',
    rot,side===1?0:PI,0,len>6.1?2:1,1.125,a,h)
   // Sloped end returns sit flush with the textured side planes.
   if(x-y>.035)g.box(0,(a+b)*.5,side*((x+y)/2-.029),len-.006,Math.hypot(h,y-x),.038,base,'cement',rot*side)
  }
 }
 for(const x of [-len*.28,len*.28]){
  for(const s of [-1,1])g.cyl(x+s*.067,1.153,0,.023,.101,.023,0x493a2c)
  g.cyl(x,1.2,0,.022,.149,.022,0x665345,'flat',0,0,PI/2)
 }
 g.reset()
}
function depot(g,b){
 const {x,z,w,d,h,c}=b
 const north=z<-90,rail=z>90,fascia=north?0x806858:rail?0x46606c:0x65726f
 g.at(x,0,z);g.box(0,h/2,0,w,h,d,lit(c===3?0x7b898b:0xb8b7a9,1.9),'cement',0,0,0,3,1.5);
 if(!b.roof){
  g.box(0,h+.1,0,w+.6,.24,d+.56,steel)
  g.box(0,h-.099,0,w+.4,.19,d+.39,fascia)
 }
 for(const s of [-1,1]){
  const front=s*(d*.5+.04);
  g.add('plane',0,h*.5,front,w,h,1,north?0xe3d5c9:rail?0xd5dee2:0xe5e6e3,'hangar',0,s>0?0:PI)
  g.add('plane',0,1.95,front+.066*s,w*.49,3.89,1,0xffffff,'shutter',0,s>0?0:PI)
  g.box(0,1.92,front+.019*s,w*.49,3.81,.065,steel)
  g.box(0,4,front+.14*s,w*.5,.16,.36,steel)
  g.box(0,4.115,front+.167*s,w*.554,.092,.402,fascia)
  if(h>5.23){
   const width=w*.62
   g.box(0,h-.773,front+.064*s,width,.84,.108,steel)
   g.box(0,h-.773,front+.128*s,width-.164,.639,.039,north?0x35484a:0x405768,'enamel')
   if(north)for(let j=-1;j<=1;j++)g.box(0,h-.773+j*.186,front+.165*s,width,.078,.095,0x867f71)
   else for(let j=-3;j<=3;j++)g.box(j*width/8,h-.773,front+.169*s,.064,.722,.061,0x829395)
  }
  // A striped locking bar distinguishes closed shutters from open passages.
  g.box(0,1.23,front+.16*s,w*.54,.31,.14,dark)
  g.add('plane',0,1.91,front+.095*s,1.16,.38,1,0xffffff,'shutterLock',0,s>0?0:PI)
  for(let j=-3;j<=3;j++)g.box(j*w*.069,1.23,front+.24*s,w*.039,.19,.03,yellow)
  for(const k of [-1,1]){
   g.box((w/2-.13)*k,h/2,front,.3,h,.32,steel);
   g.box(w*.293*k,1.7,front,.24,3.4,.24,steel);
  }
  g.box(w*.372*s,2.92,front+.156*s,Math.min(w*.214,2.8)+.074,.748,.171,steel)
  g.add('plane',s*(w/2+.04),h/2,0,d,h,1,0xd4dada,'hangar',0,s*PI/2)
  g.box(s*(w/2+.078),h-2.144,0,.071,.395,d-.14,fascia)
  for(let k=-d/2+1;k<d/2;k+=3.3){
   g.box(s*(w/2+.08),h/2,k,.18,h,.19,steel)
   if(k+2.86>=d/2)continue
   const pane=rail&&k<0?0x776f60:north?0x435252:0x4d636c
   g.box(s*(w/2+.084),h-1.23,k+1.64,.074,1.18,3.03,dark)
   g.box(s*(w/2+.146),h-1.23,k+1.64,.052,1.021,2.868,pane,'enamel')
   g.box(s*(w/2+.18),h-1.23,k+1.64,.032,1.057,.065,0x87918a)
  }
  if(b.roof)continue
  g.box(s*w*.32,h+.54,-2,2.4,1.1,2.3,0x798382);
  g.cyl(s*w*.32,h+1.13,-2,1.52,.18,1.52,dark)
 }
 if(c===3&&!b.roof){
  const xx=w*.22;
  g.cyl(xx,h+3.3,1,.1,6.6,.1,steel);g.cyl(xx,h+6.7,1,.19,.28,.19,0xff3519,'light');
  for(let j=0;j<6;j++)g.box(xx,h+3.5+j*.44,1,1.62-j*.18,.07,.06,steel);
  for(const sign of [-1,1])g.beam([xx+sign*2,h,1],[xx,h+4,1],.05,.05,steel)
 }
 g.reset()
}
function cargo(g,b,variant){
 if(b.type==='drum'){
  g.add('round',0,.61,0,.827,1.202,.827,lit(0xfff6e0,1.35),'drumPaint',0,0,0,2,1);
  for(const y of [.024,.43,.797,1.202])g.add('round',0,y,0,.85,.035,.85,0x63362a);
  g.add('round',0,1.222,0,.79,.013,.79,lit(0x983f2c,1.9),'plate')
  g.cyl(.18,1.237,0,.115,.038,.115,dark)
 }else for(let j=0;j<b.c;j++){
  let y=.741+j*1.48;
  g.box(0,y,0,1.587,1.466,1.586,variant?0xddd1ba:0xfff6ed,'pallet');
  for(const s of [-1,1]){
   for(const i of [-.68,.68]){
    g.box(0,y+i,s*.791,1.584,.114,.051,lit(0xad8a65,1.9),'plate',0,0,0,1,.105)
    g.box(s*.79,y+i,0,.047,.1,1.584,lit(0xac8d72,1.94),'plate')
    g.box(i,y,s*.815,.044,1.48,.02,0x645846)
   }
   if(variant){
    g.box(s*.581,y,s*.802,.078,1.471,.035,steel)
    g.box(-s*.581,y,s*.802,.078,1.471,.035,steel)
    g.box(s*.581,y+.733,0,.078,.011,1.618,steel)
    g.box(s*.581,y+.14,s*.812,.113,.162,.025,0x8c8d81)
    g.box(s*.804,y+.28,0,.024,.061,1.611,steel)
   }else{
    g.box(0,y,s*.801,1.861,.12,.035,lit(0xc6aa85,2.1),'plate',0,0,s*.707,1,.08)
    g.box(.804*s,y,0,.024,.12,1.854,lit(0xb18d64,2.1),'plate',s*.707,0,0,1,.08)
   }
  }
 }
}
function gantry(g,x,z,sgn){
 g.at(x,0,z,sgn===1?0:PI)
 // Rail shoes bear on a pier tied back into the existing quay.
 const shore=Math.abs(x)-coast.groundX
 g.box((shore-9)/2,-.298,0,shore+9.45,.598,20.2,0x979589,'cement',0,0,0,5,4)
 for(const s of [-1,1]){
  g.box(s*7,.025,0,.55,.148,20.11,steel)
  for(const j of [-1,1]){
   g.box(s*7,-.956,6*j,3.1,1.46,5.144,0x858476,'cement')
   g.box(s*7,1.2,6*j,2.8,2.4,5,steel)
   g.beam([s*7,1,6*j],[s*4.8,23,4*j],1.58,1.38,lit(rust,2.4),'plate');
   g.beam([s*7,3,6*j],[s*5.4,12,0],.55,.55,rust);
   g.beam([s*6.2,11,5*j],[0,19,4*j],.39,.39,rust);
   g.beam([s*4.8,23,4*j],[0,36,4*j],.75,.81,rust);
   g.beam([0,35,4*j],[s<0?-22:35,22,4*j],.105,.105,dark);
   g.beam([0,34,4*j],[s<0?-15:28,22,4*j],.08,.08,steel)
  }
  g.box(s*6,11,0,1,1.1,12,rust);
  g.box(6.4,20.72,4*s,63,1.62,1.3,lit(rust,2.6),'plate',0,0,0,12,1);
  g.box(6.4,22,4*s,63,.14,.14,steel);
  for(let k=-24;k<38;k+=2.5){
   g.beam([k,20,4*s],[k+1.3,22,4*s],.14,.15,0x753b2e);
   g.box(k,20,0,.21,.26,8.5,rust);
  }
  g.box(0,35.9,4*s,.34,.38,.34,0xff421a,'light');
  g.box(23,19.73,s*3,1.3,.2,.59,0xffdb8d,'light')
 }
 g.box(0,35.8,0,.8,.7,9,rust);g.box(-15,23.3,0,9,3.2,8.4,0x9e4430);
 g.box(12,19.5,0,5,1.5,8,yellow);g.box(10,18,4,2.4,2.4,2.1,0x9a9e92);g.box(10,18.3,4,2.52,1.14,2.22,0x324557);
 for(const i of [17,22])for(const k of [-1,1])g.cyl(i,15,k,.055,11,.055,steel);
 g.box(19.5,9.5,0,7,.66,2.48,yellow);g.reset()
}
function street(g,x,z,s){
 if(spanAt(x,z)||roofAt(x,z))return
 g.at(x,0,z);
 g.cyl(0,5.25,0,.17,10.5,.17,steel);g.cyl(0,.7,0,.5,1.4,.5,yellow);
 g.beam([0,10,0],[s*2,11,0],.12,.13,dark);g.box(2.3*s,11,0,1.1,.18,.45,dark);g.box(2.3*s,10.895,0,1,.05,.39,light,'light');
 g.reset()
}
// Authored scenery is independent of UUID allocation, material count and
// combat effects. The small clusters and wear flecks use separate streams.
function scenery(seed){
 return (a=0,b=1)=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return a+(b-a)*(seed/4294967296)
 }
}
// Mark the paved yard only. Cut the painted segments at the whole extent
// of each structure, including the stairs, and keep drain frames intact.
export function yardLines(boxes){
 const solid=boxes.filter(b=>!b.y&&['customs','depot','tank'].includes(b.type))
 const exclusions=[...halls,...solid,...roofs.map(({x,z})=>({x,z,w:16,d:16}))]
 const stripes=[],drains=[]
 const sections=(x,z,w,d,along)=>{
  let spans=[along?[z-d/2,z+d/2]:[x-w/2,x+w/2]]
  for(const b of exclusions){
   if(Math.abs(x-b.x)>(w+b.w)*.5+.32||Math.abs(z-b.z)>(d+b.d)*.5+.32)continue
   const mid=along?b.z:b.x,half=.32+(along?b.d:b.w)/2
   const keep=[]
   for(const [a,e] of spans){
    if(a<mid-half)keep.push([a,Math.min(e,mid-half)])
    if(e>mid+half)keep.push([Math.max(a,mid+half),e])
   }
   spans=keep
  }
  return spans
 }
 const paint=(x,z,w,d,color)=>{
  const along=w<d
  for(const [a,b] of sections(x,z,w,d,along)){
   if(b-a<.62)continue
   const c=(a+b)/2
   stripes.push({x:along?x:c,z:along?c:z,w:along?w:b-a,d:along?b-a:d,color})
  }
 }
 // The service roads used to draw each transverse dash twice.
 for(const z of [-85,94])for(let x=-103;x<103;x+=8)paint(x,z,3.64,.15,0xb8a376)
 for(const x of [-82,-49,49,82])for(let z=-coast.z+5;z<coast.z-4;z+=8)paint(x,z,.13,3.91,0xbba777)
 for(let i=-95;i<coast.z-2;i+=7)paint(0,i,.115,3.3,0xa7a496)
 for(const s of [-1,1]){
  for(const x of [4.5,4.78,23,34,40])paint(x*s,0,.105,195,x===4.5?0xbca364:x>24?0x818783:0x9b895d)
  for(let z=-95;z<95;z+=12){
   paint(s*27,z,24,.105,0x939182)
   const x=4.64*s
   if(sections(x,z,.62,1.56,true).some(([a,b])=>b-a>=1.55999))drains.push({x,z})
  }
 }
 return {stripes,drains}
}
// Eight strips of broken chalk paint. Keep a strong continuous centre at
// long range. The edges are feathered by alpha testing the same samples
// on CPU and GPU, without a second opaque layer or a shadow caster.
export function linePaint(){
 const rand=scenery(0x1f737517)
 const map=texture(512,512,(ctx,w,h)=>{
  const pixels=ctx.createImageData(w,h),p=pixels.data
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
   const i=4*(z*w+x),u=x&63
   const bevel=Math.min(u,63-u)
   const flakes=1.7*Math.sin((z-x)*.075)+2.3*Math.sin((z+x)*.042)
   const scuff=rand()>.91?rand(15,58):0
   const c=rand(192,242)+flakes*2.5-scuff
   p[i]=c;p[i+1]=c;p[i+2]=c-5
   p[i+3]=bevel<rand(-3,4)+flakes*.55||rand()<.009?0:255
  }
  for(let i=0;i<1320;i++){
   const x=rand(0,w)|0,z=rand(0,h)|0,size=rand(.33,2.78)
   const width=Math.round(size*rand(.61,3.2))
   for(let j=0;j<Math.round(size);j++)for(let k=x;k<x+width;k++)
    p[4*((k%w)+((z+j)%h)*w)+3]=0
  }
  ctx.putImageData(pixels,0,0)
 })
 map.wrapT=T.RepeatWrapping
 map.anisotropy=4
 return new T.MeshStandardMaterial({map,alphaTest:.39,vertexColors:true,roughness:.79})
}
export function apronTrim(t,lines,boxes){
 const {stripes,drains}=yardLines(boxes)
 // Small differences in elevation keep cross markings from z-fighting.
 for(const [i,{x,z,w,d,color}] of stripes.entries()){
  const length=Math.max(w,d)
  lines.add('plane',x,w>d?.007:.009,z,Math.min(w,d),length,1,color,
   'yardPaint',-PI/2,w>d?PI/2:0,0,.125,length/2.32,0,0,(i%8)/8)
 }
 for(const {x,z} of drains){
  t.box(x,.012,z,.601,.007,1.54,0x413f39)
  t.box(x,.016,z,.532,.005,1.452,0x141a1b)
  for(const s of [-1,1]){
   t.box(x+.242*s,.023,z,.048,.023,1.436,0x454840)
   t.box(x,.023,z+.698*s,.44,.022,.04,0x525751)
  }
  t.box(x,.022,z,.023,.019,1.39,0x464a44)
  for(let i=-8;i<=8;i++){
   const v=z+i*.079
   t.box(x,.024,v,.44,.017,.029,0x575b55)
  }
 }
}
export function scatterApron(g){
 const rand=scenery(0x5eabad)
 for(let i=0;i<238;i++){
  const x=rand(-105,105),z=rand(6-coast.z,coast.z-6)
  const width=rand(.046,.244)
  for(let j=0;j<3;j++){
   const u=x+rand(-.72,.72)*j,v=z+rand(-.24,.24)*j
   const w=j?width*rand(.28,.76):width
   const yaw=rand(0,Math.PI*2),color=rand()>.5?0x55574f:0x777871
   if(roomAt(u,v)>=0||roofAt(u,v))continue
   // Rotate about the street normal. Tilting the compressed vertical
   // axis used to produce upright slabs higher than a step.
   g.add('rock',u,w*.027,v,w,w*.236,w*.72,color,'flat',0,yaw)
  }
 }
}
// Repaired areas are tied to the street, never to the repeating texture.
// Work only in the contact map. The road is still a single flat surface.
export function roadRepairs(ctx){
 const rand=scenery(0xae932)
 ctx.save()
 ctx.beginPath()
 ctx.rect(-coast.groundX,-coast.groundZ,2*coast.groundX,2*coast.groundZ)
 for(const {x,z,w,d} of halls)ctx.rect(x-w*.5-.29,z-d*.5-.29,w+.58,d+.58)
 for(const r of roofs)ctx.rect(r.x-8.31,r.z-8.31,16.62,16.62)
 ctx.clip('evenodd')
 ctx.globalCompositeOperation='multiply'
 for(const [x,z,w,d,a] of [[2.4,16.36,2.31,5.94,-.083],[-.7,52,3.8,1.6,.1],
   [-4.66,25,.98,2.4,0],[4.59,-47,1.22,2.62,0],[1.4,117,5.78,1.54,-.023],
   [-31,137,3.71,4.12,.121],[11,-103,4.3,3.31,-.2],[68,4,2.5,10,.039],
   [-82,46,9.4,2.63,-.062],[3.3,-126,2.02,8.11,.09]]){
  ctx.save()
  ctx.translate(x,z);ctx.rotate(a)
  ctx.fillStyle='rgba(19,23,24,.131)'
  ctx.strokeStyle='rgba(13,11,8,.346)';ctx.lineWidth=.094
  ctx.beginPath()
  for(let k=0;k<4;k++){
   const n=Math.ceil((k%2?d:w)/.24)
   for(let j=0;j<n;j++){
    const t=(j/n-.5)*(k<2?1:-1),e=rand(-.029,.028)
    const u=k%2?(k===1?.5:-.5):t
    const v=k%2?t:(k===0?-.5:.5)
    ctx.lineTo(u*w+e,v*d-e)
   }
  }
  ctx.closePath();ctx.fill();ctx.stroke();ctx.clip()
  for(let j=0;j<55;j++){
   ctx.fillStyle='rgba(0,0,0,'+rand(.03,.12)+')'
   ctx.fillRect(rand(-w/2,w/2),rand(-d/2,d/2),rand(.06,.38),rand(.07,.3))
  }
  ctx.restore()
 }
 ctx.lineCap='round'
 for(const [x,z,sign,bend] of [[.5,11,1,8],[-6.4,67,-1,-3],[.37,151,1,9.2],
   [-31,52,-1,-2.2],[1.1,-38,1,-3.4],[55,-102,1,-2.7],[71,141,-1,-9]]){
  for(const s of [-1,1])for(let j=0;j<3;j++){
   const u=x+.98*s+(j-1)*.108
   ctx.lineWidth=.088;ctx.strokeStyle='rgba(12,12,12,.126)'
   ctx.beginPath()
   ctx.moveTo(u,z)
   ctx.bezierCurveTo(u,z+sign*7,u,z+sign*9,u+bend,z+sign*(16-.42*s))
   ctx.stroke()
  }
 }
 ctx.restore()
}
export function wearFlecks(ctx,w,d){
 const rand=scenery(0x9c1093)
 for(let i=0;i<9000;i++){
  ctx.fillStyle='rgba(0,6,9,'+rand(0,.23)+')'
  ctx.fillRect(rand(-w/2,w/2),rand(-d/2,d/2),rand(.02,.23),rand(.03,.42))
 }
}
// Screen the secondary metalwork as a single material per building.
// A higher pixel count or a narrower field of view increases the distance.
// The parent façade, silhouettes and walkable edges always stay visible.
export function detailAreas(){
 const areas=[]
 return {
  add({x,z,w,d},edge){
   const parts=new Pack()
   areas.push({x,z,rx:w*.5,rz:d*.5,edge,parts})
   return parts
  },
  build(world,mats){
   for(const a of areas){
    a.mesh=a.parts.build(mats,true)
    a.parts=null
    world.add(a.mesh)
   }
  },
  update(camera,height){
   const focal=height*.5*camera.projectionMatrix.elements[5]
   const {x,z}=camera.position
   let changed=false
   for(const a of areas){
    const dx=Math.max(0,Math.abs(x-a.x)-a.rx)
    const dz=Math.max(0,Math.abs(z-a.z)-a.rz)
    const limit=focal*a.edge/(a.mesh.visible?.38:.49)
    const show=dx*dx+dz*dz<=limit*limit
    if(show!==a.mesh.visible){
     changed=true
     a.mesh.visible=show
    }
   }
   return changed
  }
 }
}
export function terrain(world,r,images,mats,software,maxSize=4096){
 surfaces(mats,images.pier);instrumentSheet(mats)
 if(!software){
  const map=mats.plate.map
  mats.plate=new T.MeshStandardMaterial({map,vertexColors:true,metalness:.24,roughness:.63,bumpMap:map,bumpScale:.038})
  const cast=mats.cement.map
  mats.cement=new T.MeshStandardMaterial({map:cast,vertexColors:true,metalness:0,roughness:.94,bumpMap:cast,bumpScale:.09})
 }
 const equipment=new Pack('enamel'),t=new Pack(),edge=new Pack(),props=[],fires=[],trucks=[];
 word(mats,'brand1','⟋⟋  SEABRIDGE',null,'#efe3c9',62);word(mats,'brand2','NORTHLINE',null,'#e9edf1',73);
 word(mats,'serial','DHPU   286149','#c8b596','#1b2730',67);
 markPort(t,mats,r.boxes)
 const details=detailAreas()
 district(world,mats,details)
 galleryArt(t,mats,word,details)
 roofArt(t,mats,word,details)
 viaducts(t,mats,word)
 for(const b of r.boxes){
  if(fitStation(equipment,b))continue
  if(b.type==='container')container(t,b);
  if(b.type==='block')barrier(t,b);
  if(b.type==='depot')depot(t,b);
  if(b.type==='car'){
   const car=parked(mats,b,software)
   if(b.c)fires.push([b.x-Math.sign(b.x)*.6,b.z+1.23,true])
   trucks.push(car);world.add(car)
  }
  if(['crate','drum','panel','container'].includes(b.type)){
   const variant=b.type==='drum'?0:((b.index*37+Math.round(b.z*7))>>>2)&1
   const key=b.type+'-'+b.h+'-'+variant
   let group=props.find(p=>p.key===key)
   if(!group){
    const g=new Pack()
    if(b.type==='panel')screenPanel(g,b,variant)
    else if(b.type==='container')fittings(g,variant)
    else cargo(g,b,variant)
    group={key,obj:g.build(mats,true),list:[]}
    props.push(group)
   }
   group.list.push(b)
  }
 }
 // Fixed cover uses one immutable instance layout for every round.
 const placement=new T.Matrix4()
 for(const {obj,list} of props)for(const child of obj.children){
  const inst=new T.InstancedMesh(child.geometry,child.material,list.length);inst.castShadow=true;inst.receiveShadow=true;
  list.forEach((b,i)=>{
   const yaw=b.type==='container'&&b.d>b.w?PI/2:0
   inst.setMatrixAt(i,placement.makeRotationY(yaw).setPosition(b.x,b.y,b.z))
  })
  inst.instanceMatrix.needsUpdate=true
  inst.frustumCulled=false;world.add(inst)
 }
 quays(t,edge,r,mats,word)
 for(const [x,z,s] of [[-122,42,1],[123,-9,-1],[-122,-66,1],[-119,135,1],[121,150,-1],[119,-165,-1]])gantry(edge,x,z,s);
 for(let j=-coast.z+13;j<coast.z;j+=27)for(const sign of [-1,1])street(t,sign*103.7,j,-sign)
 for(let j=-92;j<100;j+=22){
  for(const sign of [-1,1]){
   street(t,sign*43.7,j,-sign)
   if(j%3===0&&roomAt(sign*11.6,j+1)<0)street(t,sign*11.6,j+1,-sign)
  }
 }
 for(const side of [-1,1])for(const z of [104,120,149,174,-109,-141,-178])street(t,side*18.6,z,-side)
 const lines=new Pack()
 apronTrim(t,lines,r.boxes)
 mats.yardPaint=linePaint()
 const guides=lines.build(mats)
 guides.children[0].receiveShadow=true
 world.add(guides)
 // Keep the two sets of flags and painted boundaries independent. The same
 // cached world is used when the player swaps modes or loads a replay.
 const objectives=(list,indoor)=>{
  const group=new T.Group(),posts=new Pack()
  const flags=list.map((q,i)=>{
   const ring=new Pack(),baseY=deckAt(q.x,q.z,0),height=indoor?6.48:7.9
   for(let j=0;j<52;j++){
    const a=j*PI/26,rx=q.x+q.r*Math.sin(a),rz=q.z+q.r*Math.cos(a)
    ring.box(rx,.05+deckAt(rx,rz,0),rz,.83,.018,.139,0xffffff,'flat',0,a)
    if(indoor&&landingAt(galleries[i],rx,rz))ring.box(rx,upperLevel+.028,rz,.79,.017,.12,0xffffff,'flat',0,a)
   }
   const stripe=ring.build({flat:new T.MeshBasicMaterial({color:0xeabb77})})
   group.add(stripe)
   // The breakthrough office point is one metre behind the door. Move
   // its flag stand against the western pier, clear of the open threshold.
   const x=q.x+(!indoor&&q.site==='office'?-4.4:.8),z=q.z
   posts.cyl(x,baseY+height/2,z,.086,height,.086,0x545d5f)
   posts.cyl(x,baseY+.26,z,.43,.52,.43,steel)
   posts.cyl(x,baseY+height+.08,z,.15,.21,.15,light,'light')
   const mesh=marker(i*.82)
   const size=indoor?.68:1
   mesh.scale.setScalar(size)
   mesh.position.set(x+1.275*size,baseY+height-.83,z)
   mesh.userData.line=stripe.children[0].material
   group.add(mesh);return mesh
  })
  group.add(posts.build(mats,true));world.add(group)
  return {group,flags}
 }
 const sectors=objectives(zones,false),points=objectives(control.zones,true)
 scatterApron(t)
 for(const [x,z] of [[-37,68],[33,31],[-40,-5],[43,-45],[-34,-81],[-72,146],[53,-133],[-80,-82],[95,19],[-26,145]])fires.push([x,z]);
 world.add(t.build(mats,true),edge.build(mats,true),equipment.build(mats,true));
 details.build(world,mats)
 const W=coast.groundX*2,D=coast.groundZ*2
 const size=software||maxSize<4096?1024:2048
 const pad=texture(size,2*size,(ctx,w,h)=>{
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.scale(w/W,h/D);ctx.translate(W/2,D/2);
  for(const a of halls){
   ctx.shadowBlur=2.8*w/W;ctx.shadowColor='#16273be8';ctx.fillStyle='#5a6575'
   ctx.fillRect(a.x-a.w/2,a.z-a.d/2,a.w,a.d);ctx.shadowBlur=0
   for(const s of [-1,1])for(const [x,z,l] of [[a.x,a.z+s*a.d/2,8],[a.x+s*a.w/2,a.z,6],[a.x+s*3,a.z,4]]){
    const glow=ctx.createRadialGradient(x,z,0,x,z,l)
    glow.addColorStop(0,'#ffedd8bb');glow.addColorStop(1,'#ffffd900')
    ctx.fillStyle=glow;ctx.fillRect(x-l,z-l,l*2,l*2)
   }
  }
  groundContact(ctx,r.boxes,w/W)
  roadRepairs(ctx)
  wearFlecks(ctx,W,D)
  for(const [x,z] of fires){const grad=ctx.createRadialGradient(x,z,0,x,z,5);grad.addColorStop(0,'#100a06');grad.addColorStop(1,'#20150800');ctx.fillStyle=grad;ctx.fillRect(x-5,z-5,10,10)}
  // Preserve the red occlusion channel. Multiplying green by zero
  // flags a dry indoor slab in the existing map, including on the CPU.
  ctx.globalCompositeOperation='multiply';ctx.fillStyle='#ff00ff'
  for(const a of halls)ctx.fillRect(a.x-a.w*.5,a.z-a.d*.5,a.w,a.d)
  groundSun(ctx,r.boxes)
 });pad.colorSpace=T.NoColorSpace;
 const skytex=texImage(images.sky,skyBelt);skytex.wrapS=T.RepeatWrapping;skytex.wrapT=T.ClampToEdgeWrapping;
 const yard=yardField()
 const ground=new T.Mesh(new T.PlaneGeometry(W,D),new T.ShaderMaterial({lights:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),tex:{value:mats.ground.map},yard:{value:yard},stain:{value:mats.plate.map},slab:{value:mats.cement.map},ao:{value:pad},sky:{value:skytex}},
 vertexShader:`varying vec3 pos;
 #include <shadowmap_pars_vertex>
 void main(){
   pos=(modelMatrix*vec4(position,1.)).xyz;
   #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(pos+vec3(0.,directionalLightShadows[0].shadowNormalBias,0.),1.);
   #endif
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,
 fragmentShader:`varying vec3 pos;uniform sampler2D tex,yard,stain,slab,ao,sky,motionMap;uniform vec2 localBase;
 #include <common>
 #include <packing>
 #include <shadowmap_pars_fragment>
 void main(){
 vec2 p=pos.xz;vec3 v=cameraPosition-pos;float d=length(v);v=normalize(v);
 vec3 a=texture2D(tex,p/3.39).rgb;
 float noise=texture2D(stain,p/17.).r;
 // The same tile supplies two uncorrelated wavelengths. Unlike the
 // light vector these samples stay fixed in dock coordinates.
 vec3 grit=texture2D(yard,p/1.22).rgb;
 vec4 basin=texture2D(yard,p/vec2(13.5,18.7)).rgba;
 float dust=texture2D(yard,vec2(.88*p.y-.47*p.x,.47*p.y+.88*p.x)/5.73).a;
 vec3 floorMap=texture2D(ao,vec2(p.x/${W}.+.5,.5-p.y/${D}.)).rgb;
 float f=floorMap.r;
 float inside=1.-smoothstep(.015,.51,floorMap.g/max(f,.02));
 vec2 coord=(p-localBase)/32.;
 vec3 local=texture2D(motionMap,clamp(coord,0.,1.)).rgb;
 local*=1.-smoothstep(.459,.5,max(abs(coord.x-.5),abs(coord.y-.5)));
 float openSun=floorMap.b;
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  if(d<63.){
   DirectionalLightShadow lamp=directionalLightShadows[0];
   float nearSun=getShadow(directionalShadowMap[0],lamp.shadowMapSize,lamp.shadowIntensity,lamp.shadowBias,lamp.shadowRadius,vDirectionalShadowCoord[0]);
   openSun=mix(nearSun,floorMap.b,smoothstep(39.,63.,d));
  }
 #endif
 float blocked=max((1.-openSun)*mix(.42,.21,inside),local.r*.99);
 // The dark binder between stones takes on water first. A few shallow
 // pools reach a clear reflection, with a much wider satin margin.
 float fill=.68*basin.a+.32*dust-.035*(grit.b-.5);
 float rim=smoothstep(.47,.62,fill);
 float pool=smoothstep(.626,.653,fill);
 float wet=.052+rim*.25+.62*pool;
 vec3 road=vec3(.075,.083,.086);
 float peak=dot(a,vec3(.23,.66,.11));
 float gravel=clamp(.149*(peak-.103)/(.08+peak),-.056,.066);
 vec3 tint=clamp(a-peak,vec3(-.018),vec3(.018));
 vec3 c=road+tint*.38+gravel*.61;
 // Reconstruct the short stone bevel from the same filtered image,
 // so the opening texture and the later replacement never disagree.
 vec2 pitch=vec2(.0039,0.);
 vec2 grain=vec2(texture2D(tex,(p+pitch)/3.39).g,texture2D(tex,(p+pitch.yx)/3.39).g)-a.g;
 grain=clamp(grain*3.3,-.21,.21);
 float rake=dot(normalize(vec2(.43,.82)),grain);
 c*=.933+clamp(noise,.0,.17)*.76+.176*(grit.b-.5)+.28*(dust-.5);
 c*=f*(1.-.213*rim-.165*pool)*(1.+openSun*rake*1.18*(1.-.85*pool));
 vec2 slope=((grit.rg-.5)*.197+(basin.rg-.5)*.054-grain*.53)*(1.-pool*.946);
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec3 reflected=reflect(-v,n);
 float shallow=1.-max(.0,dot(n,v));
 float sheen=shallow*shallow;
 vec2 skyUV=vec2(.5+atan(reflected.z,reflected.x+1e-7)*.15915494,.067+asin(clamp(reflected.y,0.,1.))*.87217);
 vec3 cloud=texture2D(sky,skyUV).rgb;
 float s=pow(max(0.,dot(reflected,normalize(vec3(-.43,.58,-.82)))),mix(21.,99.,pool));
 c=mix(c,cloud*f*.68,wet*(.048+.78*sheen*shallow));
 c+=vec3(1.,.79,.58)*s*(.038+.32*wet)*f*openSun;
 if(inside>.001){
  vec2 uv=p/3.5;
  vec2 cuts=abs(fract(uv+.5)-.5);
  float joint=1.-smoothstep(.0005,.0035+min(.018,d*.00047),min(cuts.x,cuts.y));
  vec3 epoxy=mix(vec3(.185,.204,.205),texture2D(slab,uv).rgb,.26);
  epoxy*=.927+noise*.454;
  epoxy*=1.-joint*.384*(1.-smoothstep(8.,27.,d));
  c=mix(c,epoxy*(.93*f+.041)+vec3(.022,.026,.028)*pow(1.-v.y,2.),inside);
  wet*=1.-inside*.88;
 }
 c*=1.-blocked;
 c+=vec3(1.,.29,.048)*(local.g*.81+local.b*wet*(.62+a.r*7.))*max(.24,f);

 gl_FragColor=vec4(mix(c,vec3(.39,.48,.55),1.-exp(-d*d*.000045)),1.);
 #include <colorspace_fragment>
 }`}));
 ground.receiveShadow=true;ground.rotation.x=-PI/2;world.add(ground);
 const water=tide(skytex,yard)
 world.add(water)
 const sky=new T.Mesh(new T.SphereGeometry(370,64,40),new T.ShaderMaterial({uniforms:{tex:{value:skytex}},side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 v;uniform sampler2D tex;void main(){
 vec3 a=texture2D(tex,vec2(1.-v.x,(v.y-.5)*2.74+.067)).rgb;
 gl_FragColor=vec4(mix(a,vec3(.075,.155,.25),smoothstep(.78,.96,v.y)),1.);
 #include <colorspace_fragment>
 }`}));sky.renderOrder=-10;world.add(sky);
 return {sky,water,fires,sectors,points,trucks,ground,details,...hoist(world,mats)}
}

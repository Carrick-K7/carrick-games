import {ramps} from './harbour.js?v=2.10.5'
import * as T from './vendor/three.module.js'
import {Pack,texture,PI} from './geo.js?v=2.10.5'
import {frontage} from './gallery.js?v=2.10.5'
import {halls} from './layout.js?v=2.10.5'
const ink=0x1b282e,beam=0x475153,safety=0xd08b27,rust=0x8c3920,ivory=0xc6c6b4,glass=0x324657,white=0xffffff
function plaques(m){
 for(const a of [...halls,{id:4,coat:0x1f3236,code:'B',sign:'EAST  QUAY'}]){
  const map=texture(1024,224,ctx=>{
   ctx.fillStyle='#14232c';ctx.fillRect(0,0,1024,224)
   ctx.fillStyle=a.id===4?'#c84b22':'#'+a.coat.toString(16);ctx.fillRect(0,0,242,224)
   ctx.fillStyle='#eae6ce';ctx.font='bold 170px Barlow, sans-serif';ctx.textAlign='center'
   ctx.fillText(a.code,120,171,210);ctx.textAlign='left';ctx.font='bold 93px Barlow, sans-serif'
   ctx.fillText(a.sign,273,117,720)
   ctx.font='bold 30px monospace';ctx.fillStyle='#94adad'
   ctx.fillText(a.id===4?'B W P   /   P I E R   0 1':'B R E A K W A T E R    /    D O C K S',276,177,602)
   for(let i=0;i<6;i++){ctx.fillStyle='#e9b656';ctx.fillRect(840+26*i,154,16,24)}
   ctx.strokeStyle='#d7dec195';ctx.lineWidth=4;ctx.strokeRect(7,7,1010,210)
   let n=329
   const rng=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296)
   for(let i=0;i<3400;i++){ctx.fillStyle=rng()>.5?'#0000003a':'#8760434a';ctx.fillRect(rng()*1024,rng()*224,1+rng()*6,1+rng()*3)}
   for(let i=0;i<26;i++){ctx.fillStyle='#110a051a';ctx.fillRect(rng()*1024,0,1+rng()*10,rng()*175)}
  })
  m['tag'+a.id]=new T.MeshBasicMaterial({map,vertexColors:true})
  m['tag'+a.id].userData.long=true
 }
}
function arch(g){
 g.at(0,0,56.8)
 for(const s of [-1,1]){
  let x=s*6.85
  g.box(x,1,0,1.48,2,2.84,0xada597,'cement')
  for(const k of [-1,1]){
   g.box(x,4.75,k,1.17,6.72,.57,0xbd502c,'plate',0,0,0,1,4)
   g.box(x,2,k*1.34,1.41,1.19,.12,white,'traffic')
   g.box(x,4.47,k*1.28,.51,3.82,.11,0x732814)
   g.box(x,3.8,k*1.36,.114,1.38,.04,0xffcb7c,'light')
   g.beam([x,4.08,k],[3.9*s,5.94,k],.33,.41,rust,'plate')
  }
  for(let j=0;j<5;j++)g.box(x,2.42+j*1.18,0,.78,.21,2.31,0x85321b)
  for(const k of [-1,1])g.cyl(x+k*.35,5.65,1.51,.057,7.45,.057,ink)
  for(let i=0;i<19;i++)g.box(x,2.38+.37*i,1.51,.76,.052,.057,0x747b75)
  for(const k of [-1,1])g.box(x+k*.45,7.69,0,.082,2.48,2.35,ink)
  g.box(s*4.9,7.6,1.23,2.82,1.2,.12,0x85351f,'plate')
  g.add('plane',s*4.9,7.6,1.308,2.66,.91,1,0xeab487,'traffic')
  g.box(x,8.47,0,1.48,.28,2.84,ink)
  g.cyl(x,9.15,0,.089,1.42,.089,beam)
  g.cyl(x,9.89,0,.23,.21,.23,0xff3810,'light')
  for(let j=0;j<3;j++)g.box(x+(.4*j-.4),8.24,1.33,.27,.18,.09,0xfff3c0,'light')
 }
 g.box(0,6.11,0,14.6,.51,2.6,0x8c3720,'plate',0,0,0,7,1)
 for(const s of [-1,1]){
  for(let i=0;i<=10;i++){
   const x=-6.2+1.24*i
   g.box(x,7.58,s*1.14,.095,2.46,.115,ink)
   if(i<10)g.beam([x,6.33,s*1.15],[x+1.24,7.95,s*1.15],.11,.1,beam)
  }
  for(const y of [6,6.37,8.02,8.77])g.box(0,y,s*1.16,13.36,.111,.113,y>8?safety:ink)
  g.box(0,7.19,s*1.28,7.68,1.98,.17,ink)
  g.add('plane',0,7.19,s*1.39,7.53,1.82,1,white,'tag4',0,s<0?PI:0)
  for(const k of [-1,1]){
   g.box(k*2.1,5.864,.52*s,1.93,.097,.34,ink)
   g.box(k*2.1,5.794,.52*s,1.81,.056,.22,0xffebc3,'light')
  }
 }
 // Suspended utility loops follow the bend in the line.
 for(const side of [-1,1])for(const j of [0,1]){
  let last
  for(let i=0;i<=12;i++){
   let u=i/12,pt=[side*(6.9+19*u),8.19+u*2.88-2.14*(1+j*.18)*Math.sin(PI*u),1.1+u*(2.3+.4*j)]
   if(last)g.beam(last,pt,.036,.036,ink);last=pt
  }
 }
 for(const s of [-1,1])g.cyl(s*25.9,5.59,3.6,.17,11.18,.17,0x444846)
 g.reset()
}
function shed(g,a){
 const {x,z,w,d,h,id,coat,gap}=a
 g.at(x,0,z)
 const W=w/2,D=d/2
 for(const s of [-1,1]){
  const F=D*s
  frontage(a,s,(u,width,lo,hi)=>{
   g.box(u,(hi+lo)/2,F,width,hi-lo,.45,id===2?0x687783:0xa5a69d,'hangar',0,0,0,Math.max(.5,2*width/w),1)
   if(lo<5){
    g.box(u,4.85,F+.26*s,width,.51,.37,coat)
    g.box(u,5.07,F-.36*s,width,.15,.18,ink)
   }
  })
  g.box(0,5.29,F+s*.37,gap+2,.18,1.42,ink)
  g.box(0,5.13,F+s*.83,3,.075,.25,id===1?0xb3ffff:0xffd69b,'light')
  g.add('plane',0,6.42,F+s*.28,7.66,1.77,1,white,'tag'+id,0,s<0?PI:0)
  for(const k of [-1,1]){
   let l=(w-gap)*.5-Math.min(3,(w-gap)*.5-1.12)
   let p=k*(W-l/2)
   g.box(p,2.3,F,l,4.6,.53,0x8d9696,'cement')
   g.box(p,1.28,F+s*.279,l,.37,.054,coat)
   g.box(k*(W-.16),h*.5,F,.43,h,.72,coat,'plate',0,0,0,1,4)
   const ix=k*(W-3.2),iz=s*(D-3)
   g.box(ix,h*.5,iz,.56,h,.56,beam,'plate',0,0,0,1,4)
   g.box(ix,.69,iz,.62,1.38,.62,safety)
   g.box(ix,.84,iz,.63,.159,.63,ink)
   g.beam([ix,h-2.48,iz],[ix-k*2.5,h-.34,iz],.22,.27,beam)
   const len=(d-5)*.5
   g.box(s*W,1.975,k*(D-len*.5),.46,3.95,len,0x839098,'cement')
   g.box(s*W,1.16,k*(D-len*.5),.51,.41,len,coat)
  }
  g.box(s*W,(h+3.95)*.5,0,.42,h-3.95,d,0x99a4a6,'hangar',0,0,0,2,1)
  g.box(s*W,4.1,0,.74,.39,d,coat)
  g.box(s*W,3.91,0,.72,.11,2.36,0xffe2ae,'light')
  // Clerestories, deep mullions and mechanical roof trim.
  for(let i=-D+1.5;i<D-.42;i+=2.6){
   for(const k of [-1,1])g.box(s*W+.228*k,h-1.47,i,.06,1.44,2.42,(Math.floor(i*2)+id)%4===0?0xa39273:glass)
   g.box(s*W,h-1.47,i,.57,.069,2.51,ink)
  }
  for(let j=0;j<3;j++)g.box(0,h-.9+j*.19,(D+.33)*s,w,.095,.12,ink)
  g.box(0,h+.1,s*D,w+.85,.24,.57,coat)
  if(id===2){
   for(let i=-4;i<=4;i++){
    g.box(i*2.6,h+1.63,s*(D-1),2.53,2.72,.16,i%3===1?0x8e827a:0x243342)
    g.box(i*2.6,h+1.73,s*(D-1),2.55,.08,.26,beam)
   }
   g.box(s*(W-.3),h+1.61,0,.41,3.12,d-2,glass)
   g.box(0,h+3.08,s*(D-1),w+.4,.28,2.3,ivory)
   g.cyl(s*7,h+5.34,1,.12,6.44,.12,ink)
   g.cyl(s*7,h+8.56,1,.22,.21,.22,0xff591e,'light')
  }
 }
 g.box(0,h+.14,0,w+.51,.28,d+.67,0x40494a,'plate',0,0,0,5,6)
 // Overhead steel bays, lamps and an enclosed overhead hoist.
 for(let i=-D+3;i<D;i+=5){
  g.box(0,h-.54,i,w,.64,.34,beam)
  g.box(0,h-.84,i,w,.11,.59,ink)
  for(const k of [-1,1]){
   g.box(k*W*.46,h-.99,i,2.6,.21,.6,ink)
   g.box(k*W*.46,h-1.12,i,2.43,.08,.44,id===1?0x92edfa:0xffdbab,'light')
  }
 }
 if(id===1){
  for(const s of [-1,1]){
   g.box(-3.65,h-1.67,.35+2.42*s,.54,1.13,.52,ink)
   g.box(-3.65,h-2.14,.35+2.42*s,2.97,.48,.43,safety)
   for(const k of [-1,1])g.cyl(-3.65+1.25*k,7.18,.35+2.42*s,.051,2.16,.051,ink)
  }
 }
 if(id!==2){
  g.box(0,h-2.21,-2,w-.48,.63,1.25,safety,'plate',0,0,0,6,1)
  for(let s of [-1,1])g.box(0,h-2.17,-2+s*.65,w-.28,.072,.09,ink)
  g.box(-1,h-2.6,-2,2.49,1.45,1.53,coat)
  for(let i=0;i<3;i++)g.cyl(-1.33+.3*i,h-3.31,-2,.078,1.21,.078,ink)
  g.box(-1,h-4.04,-2,.83,.39,.42,safety)
 }else g.box(0,h+3.05,0,w,.16,d,0x393f45)
 for(let i=-1;i<=1;i+=2)g.box(i*2.2,.031,0,.105,.012,d,0xcca249)
 g.reset()
}
export function district(world,m){
 plaques(m)
 const g=new Pack()
 arch(g)
 for(const a of halls)shed(g,a)
 // Raised ferry ramp with worn kerbs and expansion joints.
 for(const ramp of ramps){
 g.at(ramp.x,0,ramp.z)
 g.box(0,1.2,0,6.2,2.4,14,0x8f9391,'cement',0,0,0,3,3)
 for(const s of [-1,1]){
  g.box(0,1.092,s*12,6.2,.22,10.29,0x9b9a90,'cement',s*Math.atan(.24),0,0,2,4)
  for(let i=0;i<10;i++){
   const h=(9.6-i)*.24
   g.box(0,h*.5-.1,s*(7.5+i),6.17,h,1,0x697376,'cement')
  }
  g.box(s*2.95,2.49,0,.26,.18,14.2,safety)
  g.box(s*2.95,1.28,12,.21,.18,10.25,safety,'flat',Math.atan(.24))
  g.box(s*2.95,1.28,-12,.21,.18,10.25,safety,'flat',-Math.atan(.24))
  for(let j=-3;j<=3;j++)g.box(s*3.025,1.22,j*2,.23,2.43,.14,beam)
 }
 g.reset()
 }
 world.add(g.build(m,true))
}
export function screenPanel(g,b){
 const w=b.w,h=b.h
 g.box(0,h/2,0,w,h,b.d,0x869392,'hangar')
 for(let s of [-1,1]){
  g.box(0,1.2,s*(b.d*.5+.012),w,.165,.025,0xe7aa49)
  g.box(0,.26,s*(b.d*.5+.012),w,.45,.038,0x374143,'plate')
  g.box(s*(w*.5-.054),h*.5,0,.094,h,.32,0x434a49)
  g.add('plane',.42*s,1.58,s*(b.d*.5+.035),.42,.199,1,white,'serial',0,s<0?PI:0)
 }
}

export function hoist(world,m){
 const g=new Pack()
 g.box(0,1.31,0,2.8,2.5,5.72,0xc4712b,'plate',0,0,0,2,1)
 for(const s of [-1,1]){
  g.add('plane',s*1.411,1.31,0,5.72,2.51,1,0xf9a83e,'bayWall',0,s*PI/2)
  g.add('plane',0,1.31,s*2.876,2.85,2.57,1,0xe29539,'bayEnd',0,s>0?0:PI)
  for(let i=-2.65;i<2.75;i+=.289)g.box(s*1.428,1.31,i,.044,2.58,.031,0x713319)
  for(const y of [.07,2.55]){
   g.box(s*1.43,y,0,.087,.14,5.85,0x683b24)
   g.box(0,y,2.892*s,2.94,.14,.065,0x904224)
  }
  for(const k of [-1,1]){
   g.box(1.39*k,1.31,s*2.86,.12,2.61,.13,0x462713)
   g.cyl(.51*k,1.31,2.904*s,.064,2.41,.064,beam)
   g.box(k*.5,.76,s*2.944,.31,.07,.045,ivory)
  }
  g.add('plane',0,1.31,s*2.969,2.89,.37,1,white,'traffic',0,s>0?0:PI)
  g.add('plane',.91*s,2.12,2.925*s,.67,.17,1,white,'serial',0,s>0?0:PI)
  g.add('plane',1.45*s,1.54,0,3.42,.73,1,ivory,'brand1',0,s*PI/2)
 }
 const cargo=g.build(m,true)
 const beacon=new T.Mesh(new T.SphereGeometry(.127,8,6),new T.MeshBasicMaterial({color:0xff5120}))
 beacon.position.set(5.35,8.12,-3.95)
 world.add(cargo,beacon)
 return {cargo,beacon}
}

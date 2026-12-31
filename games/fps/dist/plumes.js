import {roomAt} from './layout.js?v=2.22.50'
import {sheets,vapor,frame} from './volume.js?v=2.22.50'
const {hypot,sin,cos,min,max,PI}=Math
const sat=x=>max(0,min(1,x))
const cycle=x=>x-Math.floor(x)
const pattern=(k,n)=>Array.from({length:n},(_,i)=>k(i))

// Each hot pocket and each shell of ash has an independent origin,
// depth, drift and expansion time, even for simultaneous explosions.
function detonation(e,age,cloud,seed){
 for(let i=0;i<cloud.length;i++){
  const o=cloud[i],primary=i===0,gas=i<7,haze=i>=12
  const delay=primary?0:gas?.014+i*.017:haze?.052:.148+.034*(i-7)
  const life=primary?.484:gas?.463+.066*cos(i*8):haze?1.41:2.331+.37*sin(i*4)
  const u=(age-delay)/life
  if(!(u>=0&&u<1)){o.visible=false;continue}
  const a=i*2.39996+seed
  const s=sat(u*5),reach=1-(1-u)**3
  const r=(gas?primary?0:1.311+.54*sin(i*3):haze?3.36:1.42)*reach
  const x=e.x+r*cos(a)+(gas?.22:haze?.3:2.31)*u*u
  const z=e.z+r*sin(a)+.62*u*u
  if(gas){
   const y=e.y+(primary?1.486:.918+.531*sin(4.81*i))*reach+.56*u*u
   const span=(primary?4.57:2.43+.66*cos(i*11))*(.31+reach*.85)
   const t=(primary?0:.33)+u*(primary?15:14.67),k=Math.floor(t)
   const opacity=min(1,(1-u)*2.81)*(primary?1:s)
   frame(o,16+k,16+min(k+1,15),t-k,x,y,z,span,span,.73*sin(a)+u*.68,opacity)
   o.material.color.set(0xffffff)
  }else{
   const y=haze?.19+.42*reach:e.y+.57+reach*1.85+u*(3.27+cos(i*3))
   const w=haze?1.17+4.44*reach:2.23+3.54*reach+u*u*3.29
   const k=haze?48+i%8:32+(i*7)%16
   const flash=max(0,1-age*1.84)**2
   frame(o,k,k,0,x,y,z,w,haze?w*.48:w,cos(a)+u*.94,.85*s*sat((1-u)*1.86))
   if(haze)o.material.color.setRGB(.64+1.67*flash,.515+.44*flash,.38+.088*flash)
   else o.material.color.setRGB(.17+u*.56+1.34*flash,.19+u*.53+.41*flash,.215+u*.57+.023*flash)
  }
 }
}
function jet(o,i,p,t,fade){
 const step=t*(16+2.3*cos(i+p.z))+4.73*i+2.1*p.x
 const f=cycle(step/16)*16,k=Math.floor(f)
 const wave=sin(i*7+t*3.6+p.x),j=sin(i*9.51+1.73*p.z)
 const offset=i===0?0:i===1?.54:i===2?-.52:j*.35
 const size=(i?1.38:1.73)+.19*wave+(p.wreck?.13:0)
 const h=size*(1.51+.27*sin(i+t*4.68+p.z))
 const x=p.x+offset*.76+.16*wave,z=p.z+offset*j+.29*cos(i*3.8+t+p.x)
 const y=p.y+(p.wreck?1.21+.18*cos(2*i+p.x):.087)+h*.466+.18*j
 frame(o,k,(k+1)%16,f-k,x,y,z,size,h,-.058-.174*wave,fade*(i?.788:.964),p.box)
}
function column(o,i,p,t,fade){
 // Keep equal launch windows. Independent rise speeds can leave the
 // first metre bare when the smoke layers happen to overtake each other.
 const u=cycle(i/12+t*(.063+.0051*sin(p.x))+p.z*.238+.009*sin(6.6*i+p.z))
 const hot=max(0,1-u*8.4)**2
 const x=p.x+u*u*21+sin(18*u+p.x)*(.28+u*1.77)
 const y=p.y+(p.wreck?1.96:.73)+u*(17+u*9+sin(p.z)*3)
 const z=p.z+u*8+.38*sin(p.x+u*12)
 const w=(p.wreck?2.61:2.42)+u*(17+3*sin(i*317))
 const alpha=fade*sat((1-u)*2.3)*sat(u*23)*(.91-.56*u)
 const k=32+(i*5%16)
 frame(o,k,32+((i*5+3)%16),u,x,y,z,w,w*.98,sin(u*6.7+i)*.62,alpha,p.box)
 o.material.color.setRGB(.043+u*u*.91+.58*hot,.049+u*u*.99+.169*hot,.06+u*u*1.11+.021*hot)
}
function drift(o,i,p,t,low){
 const u=cycle(t*(.036+.012*sin(i*1.81))+i*.618033989)
 const x=(i%3-1)*18+u*27-14,z=64-Math.floor(i/3)*25+(i%3)*5+2.18*sin(i*1.83+u*4)
 const depth=hypot(x-p.x,z-p.z)
 const fade=sat((depth-9)/11)*sat(((low?46:82)-depth)/12)
 if(!fade||roomAt(x,z)>=0){o.visible=false;return}
 const a=(.174+.07*sin(i*8.91+u*PI))*sin(u*PI)*fade
 const k=56+(i*5)%8
 frame(o,k,56+((i*5+3)%8),u,x,.42+u*.84,z,19+u*11,3.2+u*2.4,.048*sin(t*.18+i),a)
 o.material.color.set(i%3?0xc3d3dc:0xffddac)
}
function particles(scene,spark,i){
 const o=spark(i%3===0?0xffcb77:0xff702d,1)
 o.visible=false
 scene.add(o)
 return o
}
function ember(o,i,p,t,fade){
 const u=cycle(t*(.35+(i%7)*.061)+i*.6180339+p.z*2.397)
 const wind=.5*sin(t*2.1+i*5.8+u*2.5),life=.23+sin(PI*u)
 o.visible=fade>.03
 if(!o.visible)return
 o.position.set(p.x+.64*sin(i*1.735)+u*u*2.48+wind,p.y+1.12+u*(2.82+2.61*cos(i*3.57)**2),p.z+.64*cos(i*6.49)+.52*u)
 o.scale.set(.083*life,.154*life,1);o.material.opacity=(1-u)*2.18*fade
 o.material.rotation=-u*.68
}
export class Plumes{
 constructor(scene,locations,boxes,spark){
  const bank=this.sheet=sheets()
  const make=()=>vapor(scene,bank),batch=n=>pattern(make,n)
  this.haze=batch(18)
  this.clouds=pattern(()=>({v:batch(18)}),5)
  this.pillars=[]
  const add=(x,z,wreck,index)=>{
   const cloud=batch(12),flame=batch(4),sparks=pattern(i=>particles(scene,spark,i),wreck?12:0)
   const all=[...cloud,...flame,...sparks]
   this.pillars.push({x,y:0,z,wreck,index,cloud,flame,sparks,all,active:false,shown:false})
  }
  for(const [x,z,wreck] of locations)if(!wreck)add(x,z,false)
  for(const b of boxes)if(b.type==='car')add(b.x,b.z,true,b.index)
  add(0,0,true,-1)
  this.reset()
 }
 reset(){
  this.index=0
  for(const q of this.clouds){
   q.event=null
   for(const o of q.v)o.visible=false
  }
  for(const p of this.pillars){
   p.active=p.shown=false
   for(const o of p.all)o.visible=false
  }
  for(const o of this.haze)o.visible=false
 }
 explode(e,t){
  const q=this.clouds[this.index++%this.clouds.length]
  q.event={x:e.x,y:e.y,z:e.z}
  q.time=t;q.phase=e.x*37.13+e.z*14.78
 }
 atmosphere(r,dt,low){
  const {time:t,p:a}=r
  this.sheet.warm(dt)
  let close=false
  for(const q of this.clouds)if(q.event){
   const age=t-q.time
   if(age>=3.1){
    for(const o of q.v)o.visible=false
    q.event=null
   }else detonation(q.event,age,q.v,q.phase)
  }
  for(const p of this.pillars){
   if(p.index===-1){
    const b=r.vehicle
    p.active=!r.format&&b.hp<=0
    p.x=b.x-.93*cos(b.yaw)-.87*sin(b.yaw)
    p.z=b.z-.93*sin(b.yaw)+.87*cos(b.yaw);p.y=b.y
   }else if(p.wreck){
    const b=p.box=r.boxes[p.index]
    p.active=!!b.c||b.armor===0
    p.x=b.x+(b.w>b.d?1.23:-Math.sign(b.x)*.62)
    p.z=b.z+(b.w>b.d?-.62:1.23)
   }else p.active=true
   const d=hypot(a.x-p.x,a.z-p.z),fade=p.active?sat(((low?72:119)-d)/13):0
   if(!fade){
    if(p.shown)for(const o of p.all)o.visible=false
    p.shown=false;continue
   }
   if(d<74)close=true
   p.shown=true
   const {cloud,flame,sparks}=p
   for(let i=0;i<cloud.length;i++){
    if(low&&i%2){cloud[i].visible=false;continue}
    column(cloud[i],i,p,t,fade)
   }
   for(let i=0;i<flame.length;i++)jet(flame[i],i,p,t,fade)
   const visibility=sat(((low?21:52)-d)/9)
   for(let i=0;i<sparks.length;i++)ember(sparks[i],i,p,t,visibility)
  }
  for(let i=0;i<this.haze.length;i++)drift(this.haze[i],i,a,t,low)
  return close
 }
}

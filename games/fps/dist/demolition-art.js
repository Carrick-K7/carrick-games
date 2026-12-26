import {caseHeight} from './motion.js?v=2.16.3'
import {Pack,PI} from './geo.js?v=2.16.3'
import {smooth} from './handling.js?v=2.16.3'
import {clamp} from './world.js?v=2.16.3'

// Local +Z faces the operator. The case and its lights share geometry
// between the close-up in the player's hands and the one world prop.
function caseBody(m){
 const b=new Pack(),edge=0x1a242a,alloy=0x535d60,amber=0xefab3d
 b.box(0,0,0,.302,.174,.068,edge,'gear')
 b.box(0,0,-.036,.26,.145,.006,0x273237,'plate')
 for(const x of [-.085,.085])b.box(x,0,-.041,.018,.148,.006,edge,'gear')
 for(let i=0;i<3;i++)b.box(-.018+i*.018,0,-.04,.009,.037,.003,amber,'gear',0,0,-.42)
 b.box(0,0,.031,.298,.162,.012,alloy,'gear')
 b.box(0,0,.038,.27,.149,.005,0x354043,'plate')
 for(const s of [-1,1]){
  b.box(0,s*.084,0,.281,.008,.074,0x75807c,'shiny')
  b.box(s*.145,0,0,.017,.147,.081,edge,'gear')
  for(const k of [-1,1]){
   b.box(s*.139,k*.071,0,.034,.034,.091,edge,'gear')
   b.cyl(s*.136,k*.069,.046,.008,.002,.008,0x88969b,'shiny',PI/2)
   b.box(s*.136,k*.069,.0473,.005,.001,.0007,edge,'gear',0,0,k*.5)
   b.box(s*.103,k*.079,.044,.026,.006,.004,amber,'gear')
  }
 }
 b.box(-.041,.009,.043,.172,.105,.011,edge,'gear')
 b.box(-.041,.009,.049,.159,.093,.003,0x0a1c20,'mark')
 for(let i=0;i<31;i++)b.box(-.112+i*.0047,.01,.051,.0007,i%5?.004:.008,.0006,0x789396,'mark')
 for(let i=0;i<8;i++)b.box(-.104+i*.018,-.013,.051,.014,.021,.001,0x23383c,'mark')
 for(let i=0;i<3;i++)b.box(-.103+.012*i,.034,.051,.006,.018,.001,amber,'mark',0,0,-.42)
 for(let i=0;i<4;i++)b.box(-.056,.039-i*.004,.051,.018+i*.006,.001,.001,0x6e999d,'mark')
 for(let i=0;i<9;i++)b.box(-.112+i*.009,-.059,.042,.004,.013,.004,edge,'gear',0,0,.39)
 for(let i=0;i<3;i++)b.box(.087,.052-i*.006,.042,.04,.003,.003,edge,'gear')
 for(const [w,d,c] of [[.074,.005,edge],[.065,.008,0x767e7e],[.058,.01,edge]])b.add('round',.087,-.012,.04+d/2,w,d,w,c,'gear',PI/2)
 return b.build(m)
}

function gloves(m){
 const b=new Pack(),palm=0x55584a,pad=0x363b36
 for(const s of [-1,1]){
  const near=[s*.186,-.068,.019],far=[s*.297,-.25,.289]
  b.beam(near,far,.112,.116,0x687058,'plate','cyl')
  b.beam([s*.179,-.056,0],[s*.207,-.096,.06],.106,.11,pad,'gear','cyl')
  b.beam([s*.199,-.085,.045],[s*.203,-.091,.054],.107,.111,0x6b7061,'plate','cyl')
  b.ball(s*.171,-.016,.005,.078,.116,.104,palm,'gear',-.3,0,s*.25)
  for(let i=0;i<4;i++){
   const y=.036-i*.022
   b.ball(s*.152,y,-.044,.079,.027,.041,pad,'gear',0,.3*s,s*.13)
   b.ball(s*.18,y,-.022,.039,.025,.055,palm,'plate',0,.68*s,s*.13)
  }
  b.ball(s*.169,-.026,.039,.063,.084,.044,pad,'gear',0,0,-.37*s)
 }
 const grip=b.build(m),t=new Pack()
 t.ball(-.017,.003,.002,.069,.043,.04,palm,'gear',0,.2,-.18)
 t.ball(-.045,.008,.003,.051,.035,.037,pad,'gear',0,-.12,-.04)
 for(let k=0;k<3;k++)t.box(-.027-k*.004,.007,.021,.002,.02,.002,0x50574e,'gear',0,0,.34)
 const thumb=t.build(m),left=thumb.clone()
 left.position.set(-.171,-.02,.055);left.rotation.z=-2.28
 thumb.position.set(.157,-.019,.061);grip.add(left,thumb)
 return {grip,thumb}
}
function meter(m,color){
 const b=new Pack()
 b.box(0,0,0,.014,.021,.001,color,'mark')
 const unit=b.build(m)
 return Array.from({length:8},(_,i)=>{
  const part=unit.clone()
  part.position.set(-.104+i*.018,-.013,.052)
  return part
 })
}
export function demolitionArt({s,vm,materials:m,lens}){
 const held=caseBody(m),world=held.clone(),{grip,thumb}=gloves(m)
 const lights=[meter(m,0xffba45),meter(m,0x64e6ff)]
 const b=new Pack()
 b.add('round',0,0,0,.052,.008,.052,0xd4882f,'gear',PI/2)
 b.add('round',0,0,.004,.036,.001,.036,0x522f20,'gear',PI/2)
 b.box(0,0,.005,.012,.012,.001,0xffdc82,'mark',0,0,PI/4)
 const key=b.build(m);key.position.set(.087,-.012,.056)
 const led=new Pack()
 led.box(.013,.034,.052,.026,.009,.001,0xff5434,'mark')
 led.box(-.041,-.013,.052,.139,.014,.001,0xed4c27,'mark')
 const blink=led.build(m)
 world.add(key.clone(),blink)
 held.add(grip,key,...lights.flat())
 vm.add(held);s.add(world)
 return r=>{
  const live=r.format===2&&!r.over&&!r.pauseLeft
  const a=r.operator||r.carrier,point=!a&&(r.planted||r.dropped)
  const local=live&&r.operator===r.p&&r.p.hp>0&&!r.contest
  held.visible=local
  world.visible=!!(live&&!local&&(point||a&&a.hp>0&&a!==r.p&&a!==r.watchingAlly))
  if(world.visible){
   blink.visible=!!r.planted&&Math.sin(r.time*(r.left<10?18:7))>0
   world.scale.setScalar(1.32)
   if(point){
    world.position.set(point.x,point.y+.071,point.z)
    world.rotation.set(-PI/2,0,.24)
   }else{
    const reach=r.operator===a?.396:-.29
    const lift=r.operator===a?caseHeight(a.duck,r.channel/(r.sent?7:4)):1.22-.43*a.duck
    world.position.set(a.x+Math.sin(a.yaw)*reach,a.y+lift,a.z-Math.cos(a.yaw)*reach)
    world.rotation.set(r.operator===a?-.8:0,-a.yaw,0,'YXZ')
   }
  }
  if(!local)return false
  const u=clamp(r.channel/(r.sent?7:4)),up=smooth(u,0,.16),down=smooth(u,.84,1)
  const work=clamp((u-.16)/.68)*8,press=Math.sin(PI*work)**2
  const pulse=Math.sin(PI*u),sway=Math.sin(r.time*3)
  const fit=clamp(lens.aspect*1.45,.58,1)
  held.scale.setScalar(fit)
  held.position.set(.053*(up-1)+sway*.003,-.132-.297*(1-up)-.23*down+.019*pulse-.002*press,-.463-.134*down+.014*pulse)
  held.rotation.set(-.34-.46*(1-up)-.72*down+.021*sway,.28*(1-up)-.05*pulse,-.19*(1-up)+.04*sway+.08*down)
  thumb.rotation.y=.38-.35*press
  thumb.rotation.z=.46*(1-up)+.28*down+.08*Math.cos(work*PI)
  key.position.z=.058-.005*press
  lights.forEach((row,index)=>row.forEach((part,i)=>{part.visible=index===Number(r.sent)&&i<Math.floor(work+.5)}))
  return true
 }
}

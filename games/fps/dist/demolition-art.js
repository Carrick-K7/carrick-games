import {caseHeight} from './motion.js?v=2.22.16'
import {propHands} from './models.js?v=2.22.16'
import {handShadows,Pack,PI,V} from './geo.js?v=2.22.16'
import {smooth} from './handling.js?v=2.22.16'
import {clamp} from './world.js?v=2.22.16'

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
 // A recessed handle and a hinged shroud travel with the case.
 for(const side of [-1,1]){
  b.box(side*.061,.097,-.009,.014,.038,.019,edge,'gear')
  b.cyl(side*.061,.085,.003,.006,.006,.006,0xb4b6ad,'shiny',PI/2)
  b.box(.087+side*.031,.025,.052,.009,.014,.014,alloy,'shiny')
 }
 b.box(0,.114,-.009,.132,.016,.021,edge,'gear')
 for(let j=-4;j<=4;j++)b.box(j*.009,.114,-.009,.004,.017,.022,0x354043,'gear')
 b.cyl(.087,.025,.052,.009,.078,.009,0x9daba3,'shiny',0,0,PI/2)
 const body=b.build(m),lid=new Pack()
 lid.box(0,-.037,.014,.061,.067,.005,0x744031,'gear')
 for(const side of [-1,1])lid.box(.029*side,-.036,.005,.004,.069,.018,0x52372d,'gear')
 lid.box(0,-.067,.017,.052,.006,.004,0xe3b268,'gear')
 for(let i=-1;i<=1;i++)lid.box(i*.009,-.034,.017,.004,.02,.002,0xf0b552,'gear',0,0,-.39)
 for(const x of [-.017,.017]){
  lid.cyl(x,-.017,.009,.005,.014,.005,0x949790,'shiny',PI/2)
  lid.box(x,-.017,.001,.004,.001,.001,edge,'gear',0,0,.5)
 }
 for(let i=0;i<4;i++)lid.box(0,-.032-i*.007,.011,.044,.003,.003,0x58372c,'gear')
 const shroud=lid.build(m)
 shroud.position.set(.087,.025,.052);shroud.name='Key guard'
 body.add(shroud)
 return body
}

// Place the tip on the button without bending the whole wrist. Work in
// the authored grip frame so the contact survives sway and narrow displays.
function tipControl(arm,thumb,pivot,tip){
 const rest=tip.sub(pivot),distance=rest.length()
 rest.normalize()
 const aim=V()
 return (x,y,z)=>{
  aim.set(x,y,z).sub(arm.position).sub(pivot)
  thumb.scale.setScalar(aim.length()/distance)
  thumb.quaternion.setFromUnitVectors(rest,aim.normalize())
  thumb.position.copy(pivot).applyQuaternion(thumb.quaternion)
   .multiplyScalar(-thumb.scale.x).add(pivot)
 }
}
function caseHands(m,quality){
 const gloves=propHands(m,true,quality)
 const {left,right,thumb,press}=gloves
 left.position.set(-.131,.091,.001)
 right.position.set(.14,.073,-.009)
 gloves.release(.55)
 const support=tipControl(left,thumb,V(-.057,-.102,.02),V(-.04,-.054,-.044))
 const operate=tipControl(right,press,V(.041,-.089,.034),V(-.036,-.051,-.031))
 support(-.119,.001,.062)
 return {gloves,operate}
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
export function demolitionArt({s,vm,materials:m,lens,soft,cfg}){
 const held=caseBody(m),world=held.clone(),{gloves,operate}=caseHands(m,!soft&&cfg?.quality!==0)
 held.name='Demolition case'
 const guard=held.getObjectByName('Key guard'),worldGuard=world.getObjectByName('Key guard')
 const lights=[meter(m,0xffba45),meter(m,0x64e6ff)]
 const b=new Pack()
 b.add('round',0,0,0,.052,.008,.052,0xd4882f,'gear',PI/2)
 b.add('round',0,0,.004,.036,.001,.036,0x522f20,'gear',PI/2)
 b.box(0,0,.005,.012,.012,.001,0xffdc82,'mark',0,0,PI/4)
 const key=b.build(m);key.name='Actuator';key.position.set(.087,-.012,.056)
 const led=new Pack()
 led.box(.013,.034,.052,.026,.009,.001,0xff5434,'mark')
 led.box(-.041,-.013,.052,.139,.014,.001,0xed4c27,'mark')
 const blink=led.build(m)
 world.add(key.clone(),blink)
 held.add(gloves.root,key,...lights.flat())
 if(!soft)handShadows(held)
 vm.add(held);s.add(world)
 return r=>{
  const live=r.format===2&&!r.over&&!r.pauseLeft
  const a=r.operator||r.carrier,point=!a&&(r.planted||r.dropped)
  const local=live&&r.operator===r.p&&r.p.hp>0&&!r.contest
  held.visible=local
  world.visible=!!(live&&!local&&(point||a&&a.hp>0&&a!==r.p&&a!==r.watchingAlly))
  if(world.visible){
   worldGuard.rotation.x=r.planted||r.sent?-2.87:r.operator?-2.87*smooth(r.channel/4,.04,.153):0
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
  const ready=smooth(u,.114,.16)*(1-smooth(u,.84,.924))
  guard.rotation.x=r.sent?-2.87*(1-smooth(u,.924,1)):-2.87*smooth(u,.027,.113)
  key.position.z=.058-.005*press
  operate(.087+.024*(1-ready),-.012+.002*Math.cos(work*PI),key.position.z+.014+.033*(1-ready)+.004*(1-press))
  gloves.flex(held,.38*(1-up+down)+.12*press)
  lights.forEach((row,index)=>row.forEach((part,i)=>{part.visible=index===Number(r.sent)&&i<Math.floor(work+.5)}))
  return true
 }
}

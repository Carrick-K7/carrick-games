import {caseHeight} from './motion.js?v=2.22.28'
import {propHands} from './models.js?v=2.22.28'
import {handShadows,PropPack,PI,V} from './geo.js?v=2.22.28'
import {smooth} from './handling.js?v=2.22.28'
import {clamp} from './world.js?v=2.22.28'

// Local +Z faces the operator. The case and its lights share geometry
// between the close-up in the player's hands and the one world prop.
function caseBody(m){
 const b=new PropPack(),edge=0x292e30,alloy=0x646963,amber=0xdda95a
 // Three shaped layers retain a dark gasket between the outer shell
 // and the front plate. The world prop shares this geometry.
 b.pad(0,0,0,.302,.174,.068,0x424848,'shellac',.018,.006)
 b.pad(0,0,-.036,.26,.145,.006,0x3e4441,'blued',.013)
 for(const x of [-.085,.085])b.pad(x,0,-.041,.018,.148,.006,edge,'rubber',.007)
 for(let i=0;i<3;i++)b.box(-.018+i*.018,0,-.04,.009,.037,.003,amber,'shellac',0,0,-.42)
 b.pad(0,0,.029,.298,.163,.017,alloy,'blued',.014,.0031)
 b.pad(0,0,.036,.275,.152,.005,0x181d1c,'rubber',.012)
 b.pad(0,0,.038,.27,.148,.005,0x555e5b,'shellac',.011)
 for(const s of [-1,1]){
  b.pad(0,s*.084,0,.28,.008,.074,0x535b58,'blued',.003,.001)
  b.pad(s*.145,0,0,.017,.147,.081,edge,'rubber',.008,.003)
  for(const k of [-1,1]){
   b.pad(s*.136,k*.07,0,.035,.036,.09,0x282c2d,'rubber',.011,.005)
   b.add('round',s*.136,k*.069,.0451,.019,.0012,.019,0x181d1e,'blued',PI/2)
   b.add('round',s*.136,k*.069,.046,.013,.002,.013,0x888b82,'blued',PI/2)
   b.add('cyl',s*.136,k*.069,.047,.006,.001,.006,0x252a29,'blued',PI/2)
   for(let j=-1;j<=1;j++)
    b.box(s*(.103+j*.006),k*.078,.038,.0032,.006,.004,amber,'shellac',0,0,-.41)
  }
  for(let j=-2;j<=2;j++)b.pad(s*.144,j*.014,.0402,.011,.006,.004,0x434842,'rubber',.0022,.00084)
 }
 // Recess the aqua panel. A stepped border separates the markings from
 // the glass at small scales without any transparent draw-order change.
 b.pad(-.041,.009,.043,.173,.107,.011,0x24282a,'rubber',.012,.0023)
 b.pad(-.041,.009,.0481,.166,.098,.003,0x63716d,'blued',.01,.001)
 b.pad(-.041,.009,.0492,.162,.095,.002,0x0b191d,'mark',.008,.0006)
 b.pad(-.041,.009,.0497,.157,.09,.0017,0x12262a,'mark',.006,.0005)
 for(let i=0;i<31;i++)b.box(-.112+i*.0047,.01,.051,.0009,i%5?.0035:.007,.00062,0x739296,'mark')
 for(let i=0;i<8;i++)b.pad(-.104+i*.018,-.013,.051,.014,.021,.00085,0x284246,'mark',.002)
 for(let i=0;i<3;i++)b.box(-.103+.012*i,.034,.051,.006,.018,.00071,amber,'mark',0,0,-.42)
 for(let i=0;i<4;i++)b.box(-.056,.039-i*.004,.051,.018+i*.006,.001,.00066,0x6e999d,'mark')
 for(let i=0;i<5;i++)b.box(-.003+.006*i,.031+i*.0018,.051,.003,.004+i*.0036,.00072,0x74a29f,'mark')
 for(let i=0;i<9;i++)b.pad(-.112+i*.009,-.059,.041,.004,.013,.004,edge,'rubber',.0017,.0007,0,0,.39)
 for(let i=0;i<3;i++)b.pad(.087,.052-i*.006,.041,.04,.003,.003,edge,'rubber',.0014)
 for(const [w,d,c] of [[.074,.005,edge],[.065,.008,0x767e7e],[.058,.01,edge]])
  b.add('round',.087,-.012,.04+d/2,w,d,w,c,'blued',PI/2)
 for(const s of [-1,1])for(let i=0;i<4;i++)
  b.box(.087+s*(.036-i*.006),-.059,.041,.003,.007,.002,i===0?amber:0x292f30,'shellac')
 // The existing hinged cover and handle retain their original pivots.
 for(const side of [-1,1]){
  b.pad(side*.061,.097,-.009,.014,.038,.019,edge,'rubber',.005)
  b.add('round',side*.061,.085,.003,.012,.006,.012,0x858983,'blued',PI/2)
  b.pad(.087+side*.031,.025,.052,.009,.014,.014,alloy,'blued',.003)
 }
 b.pad(0,.114,-.009,.132,.016,.021,edge,'rubber',.007,.004)
 for(let j=-4;j<=4;j++)b.pad(j*.009,.114,-.009,.004,.017,.022,0x424843,'rubber',.0017,.0016)
 b.add('round',.087,.025,.052,.014,.078,.014,0x8b8c7e,'blued',0,0,PI/2)
 const body=b.build(m),lid=new PropPack()
 lid.pad(0,-.037,.014,.061,.067,.005,0x964f35,'shellac',.008)
 for(const side of [-1,1])lid.pad(.029*side,-.036,.005,.004,.067,.018,0x623e2e,'shellac',.0019)
 lid.pad(0,-.067,.017,.05,.006,.004,0xe3b268,'shellac',.0025)
 lid.pad(0,-.033,.016,.05,.041,.0034,0x6b3928,'shellac',.006,.0009)
 for(let i=-1;i<=1;i++)lid.box(i*.009,-.034,.018,.004,.02,.002,0xf0b552,'shellac',0,0,-.39)
 for(const x of [-.017,.017]){
  lid.add('round',x,-.017,.008,.008,.012,.008,0x949790,'blued',PI/2)
  lid.box(x,-.017,.002,.004,.001,.001,edge,'blued',0,0,.5)
 }
 for(let i=0;i<4;i++)lid.pad(0,-.032-i*.007,.011,.044,.003,.003,0x78442d,'shellac',.0014)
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
 const b=new PropPack()
 // Split the status light into a lit cell and a short pale cap.
 b.pad(0,-.001,0,.0128,.017,.00086,color,'mark',.0014)
 b.box(0,.0089,0,.0108,.0011,.00086,0xedf4d5,'mark')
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
 const lights=[meter(m,0xeca746),meter(m,0x66d4e2)]
 const b=new PropPack()
 b.add('round',0,0,0,.052,.008,.052,0xc68039,'shellac',PI/2)
 b.add('round',0,0,.003,.046,.004,.046,0x3a231b,'rubber',PI/2)
 b.add('round',0,0,.005,.038,.0018,.038,0x693520,'shellac',PI/2)
 for(let i=0;i<16;i++){
  const a=PI*i/8
  b.box(.021*Math.cos(a),.021*Math.sin(a),.005,.0021,.0011,.001,0x805337,'shellac',0,0,a)
 }
 b.pad(0,0,.006,.014,.014,.001,0xfce1a3,'mark',.002,.00024,0,0,PI/4)
 b.pad(0,0,.0066,.009,.009,.0007,0x8a452a,'mark',.0015,.00022,0,0,PI/4)
 const key=b.build(m);key.name='Actuator';key.position.set(.087,-.012,.056)
 const led=new PropPack()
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

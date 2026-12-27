import {Pack,V,PI} from './geo.js?v=2.19.0'
import {clamp} from './world.js?v=2.19.0'

// Instanced scene props share their buffers. In local space forward is -Z.
function tube(pack,z,r,length,color,material='gear',shape='round'){
 pack.add(shape,0,0,z,r,length,r,color,material,-PI/2)
}
function buildRound(m){
 const b=new Pack()
 tube(b,-.058,.043,.14,0x393e36)
 tube(b,-.147,.075,.072,0x4f563e)
 tube(b,-.196,.101,.05,0x7c804c)
 for(let j=0;j<12;j++)tube(b,-.231-.012*j,.1-j*.007,.013,0x757a49,'gear','cone')
 tube(b,-.228,.102,.008,0xbbad67)
 tube(b,-.165,.084,.009,0x272c23)
 tube(b,-.382,.019,.036,0x9b8b62,'shiny')
 return b.build(m)
}
function buildMount(m,round){
 const b=new Pack(),steel=0x424b49
 tube(b,-.154,.085,.647,steel)
 tube(b,.033,.104,.328,0x70432a,'plate')
 for(let j=0;j<11;j++)tube(b,-.122+j*.03,.107,.004,0x473427)
 for(const z of [-.468,-.434,-.278,-.19,-.127,.18])tube(b,z,.1,.018,0x222623,'shiny')
 for(let i=0;i<7;i++)tube(b,.201+.018*i,.099+i*.022,.022,steel,'gear','cone')
 tube(b,.325,.224,.012,0x222725)
 b.box(0,-.096,-.358,.041,.155,.047,0x352c20,'plate',-.13)
 b.box(0,-.089,-.182,.041,.136,.055,steel,'gear',.17)
 b.box(-.043,.033,-.31,.016,.096,.09,0x212622,'shiny')
 for(const z of [-.47,-.223]){
  for(const side of [-1,1])b.box(-.057+side*.014,.077,z,.004,.054,.008,0x191d19,'shiny')
  b.box(-.057,.053,z,.033,.006,.014,steel)
  b.box(-.057,.075,z,.0025,.028,.004,0x10191c)
 }
 b.box(-.057,.091,-.47,.003,.005,.004,0xe5cf94,'mark')
 const mount=b.build(m)
 mount.add(round);round.position.z=-.469
 return mount
}
const axis=V(0,0,-1),dir=V()
export function rocketArt(view){
 const {materials:m,vm,s}=view,round=buildRound(m),mount=buildMount(m,round)
 const gloves=new Pack()
 gloves.beam([-.173,-.31,.11],[-.04,-.104,-.35],.105,.114,0x414a3c,'plate','cyl')
 gloves.ball(-.029,-.083,-.368,.081,.091,.112,0x373735,'gear')
 for(let i=0;i<4;i++)gloves.ball(.009,-.076-.016*i,-.379,.07,.023,.047,0x2b2c28,'plate')
 const held=mount.clone();held.add(gloves.build(m));held.visible=false;vm.add(held)
 const projectiles=[],soldiers=[]
 function acquire(pool,i,source){
  if(!pool[i]){pool[i]=source.clone();s.add(pool[i])}
  const o=pool[i];o.visible=true;return o
 }
 return (r,carrier)=>{
  for(const o of projectiles)o.visible=false
  for(const o of soldiers)o.visible=false
  let index=0
  for(const a of r.units)if(a.tracking&&a.hp>0){
   const b=acquire(soldiers,index++,mount)
   b.position.set(a.x+.21*Math.cos(a.yaw),a.y+1.43-.41*a.duck,a.z+.21*Math.sin(a.yaw))
   b.rotation.set(a.pitch,-a.yaw,0,'YXZ')
  }
  for(const [i,a] of r.rockets.entries()){
   const b=acquire(projectiles,i,round)
   b.position.set(a.x,a.y,a.z)
   b.quaternion.setFromUnitVectors(axis,dir.copy(a.dir))
   const glow=b.userData.glow??=view.spark(0xff9941,.94)
   if(!glow.parent)b.add(glow)
   glow.position.z=.072;glow.scale.set(.6,.48,1)
  }
  const show=r.launcher&&r.p.hp>0&&!r.p.climb
  held.visible=show
  if(!show)return
  const hip=1-r.ads,wait=Math.max(0,r.rpgReady-r.time)
  const drop=Math.max(clamp(r.swap/.4),Math.sin(PI*clamp(wait/2.35)))
  held.position.set(.057+.126*hip,-.091-.063*hip-.35*drop,-.21+.04*r.recoil)
  held.rotation.set(.086*hip-.46*drop+.1*r.recoil,.156*hip,-.068*hip-.21*drop,'YXZ')
  held.children.at(-2).visible=r.rounds>0&&wait<1.24
  carrier.transform(held,r)
 }
}

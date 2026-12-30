import {propHands} from './models.js?v=2.22.45'
import {handShadows,PropPack,V,PI} from './geo.js?v=2.22.45'
import {clamp} from './world.js?v=2.22.45'

// Instanced scene props share their buffers. In local space forward is -Z.
function buildRound(m){
 const b=new PropPack()
 // One continuous enamel silhouette and rolled colour bands. Preserve
 // the original endpoints so all existing in-flight poses line up.
 b.turn(0,0,[[-.400,.014],[-.398,.018],[-.392,.0195],[-.365,.0195]],0xbda77d,'blued',24)
 b.turn(0,0,[[-.374,.017],[-.369,.021],[-.353,.03],[-.336,.038],
  [-.296,.063],[-.25,.089],[-.236,.097],[-.221,.102],[-.191,.1015],
  [-.182,.097],[-.173,.08],[-.165,.073],[-.12,.072],[-.112,.044],
  [-.103,.043],[.01,.043]],0x767c52,'shellac',48)
 for(const [z,width,h,c] of [[-.365,.026,.004,0x41473b],[-.226,.1035,.006,0xc6a05b],
  [-.216,.104,.002,0x474f3f],[-.167,.084,.01,0x373d32],[-.122,.076,.004,0x56604d]]){
  b.turn(0,0,[[z-h*.5,width-.003],[z-h*.29,width],[z+h*.29,width],[z+h*.5,width-.003]],c,'blued')
 }
 for(let j=-1;j<=1;j++)b.box(-.051,.001,-.2+j*.004,.0006,.01,.0019,0xc6ba89,'shellac',-.33)
 return b.build(m)
}
function buildMount(m,round){
 const b=new PropPack(),steel=0x495252,black=0x262b2c
 b.turn(0,0,[[-.478,.079],[-.475,.085],[.165,.085],[.171,.081]],steel,'blued')
 // Warm, grooved furniture. Use a single curved surface through all
 // the valleys rather than overlapping a stack of unrelated discs.
 const wrap=[[-.131,.093],[-.128,.102]]
 for(let j=0;j<=10;j++){
  const z=-.122+j*.03
  wrap.push([z-.004,.105],[z-.002,.101],[z+.002,.101],[z+.004,.105])
  b.turn(0,0,[[z-.0019,.101],[z,.1025],[z+.0019,.101]],0x432d23,'shellac')
 }
 wrap.push([.191,.105],[.198,.094])
 b.turn(0,0,wrap,0x865034,'walnut',48)
 for(const z of [-.468,-.434,-.278,-.19,-.127,.18]){
  const d=z>=-.127?.11:.099
  b.turn(0,0,[[z-.009,d-.01],[z-.008,d-.005],[z-.006,d],[z+.006,d],[z+.008,d-.005],[z+.009,d-.01]],black,'blued')
 }
 b.turn(0,0,[[.186,.095],[.197,.106],[.222,.119],[.25,.141],[.289,.183],[.314,.218],[.322,.22]],0x353b3c,'rubber',48)
 b.turn(0,0,[[.31,.213],[.315,.222],[.32,.228],[.327,.228],[.332,.219]],black,'blued',48)
 b.turn(0,0,[[.331,.195],[.333,.2],[.334,.195]],0x171c1c,'rubber',48)
 for(const z of [-.358,-.182]){
  const front=z<-.3,tilt=front?-.13:.17,y=front?-.096:-.089
  b.at(0,y,z,0,tilt)
  b.pad(0,0,0,.042,front?.155:.136,.05,front?0x694430:steel,front?'walnut':'blued',.011,.005)
  b.pad(0,-.011,0,.043,.100,.052,0x303330,'rubber',.009,.003)
  for(let j=-2;j<=2;j++)b.pad(0,-.01+j*.017,0,.045,.005,.053,0x222524,'rubber',.002)
  b.pad(0,-.058,0,.046,.011,.055,black,'blued',.005)
  b.add('round',0,.039,0,.013,.046,.013,0x979485,'blued',0,0,PI/2)
  b.cyl(0,.039,0,.006,.047,.006,black,'blued',0,0,PI/2)
  b.reset()
 }
 b.pad(-.043,.033,-.31,.091,.094,.017,0x323837,'blued',.009,.003,0,-PI/2)
 b.pad(-.052,.024,-.31,.068,.035,.003,0x242928,'rubber',.005,.001,0,-PI/2)
 for(let j=-2;j<=2;j++)b.pad(-.053,.024,-.31+j*.009,.004,.019,.003,0x424946,'rubber',.0018,.0007,0,-PI/2,.25)
 for(const s of [-1,1])b.cyl(-.052,.065,-.31+s*.029,.008,.003,.008,0x989686,'blued',0,0,PI/2)
 for(const z of [-.47,-.223]){
  b.pad(-.039,.027,z,.040,.022,.025,steel,'blued',.006)
  b.pad(-.056,.041,z,.025,.027,.015,black,'blued',.005)
  for(const side of [-1,1])b.pad(-.057+side*.014,.077,z,.004,.054,.008,0x191d19,'blued',.0018)
  b.pad(-.057,.053,z,.033,.006,.014,steel,'blued',.0025)
  b.pad(-.057,.075,z,.0025,.028,.004,0x10191c,'blued',.0012)
 }
 b.box(-.057,.091,-.47,.003,.005,.004,0xe5cf94,'mark')
 const mount=b.build(m)
 mount.add(round);round.position.z=-.469
 return mount
}
const axis=V(0,0,-1),dir=V()
export function rocketArt(view){
 const {materials:m,vm,s}=view,round=buildRound(m),mount=buildMount(m,round)
 mount.name='Shouldered launcher'
 const held=mount.clone(),payload=held.children.at(-1)
 // Borrow a separate pair only while the player actually needs this prop.
 let hands
 held.name='Launcher'
 held.visible=false;vm.add(held)
 const projectiles=[]
 function acquire(pool,i,source){
  if(!pool[i]){pool[i]=source.clone();s.add(pool[i])}
  const o=pool[i];o.visible=true;return o
 }
 function animate(r,carrier){
  for(const o of projectiles)o.visible=false
  for(const [i,a] of r.rockets.entries()){
   const b=acquire(projectiles,i,round)
   b.position.set(a.x,a.y,a.z)
   b.quaternion.setFromUnitVectors(axis,dir.copy(a.dir))
   const glow=b.userData.glow??=view.spark(0xff9941,.94)
   if(!glow.parent)b.add(glow)
   glow.position.z=.072;glow.scale.set(.6,.48,1)
  }
  const show=r.launcher&&r.p.hp>0&&!r.p.climb&&!r.p.ride
  held.visible=show
  if(!show)return
  const hip=1-r.ads,wait=Math.max(0,r.rpgReady-r.time)
  const drop=Math.max(clamp(r.swap/.4),Math.sin(PI*clamp(wait/2.35)))
  held.position.set(.057+.126*hip,-.091-.063*hip-.35*drop,-.21+.04*r.recoil)
  held.rotation.set(.086*hip-.46*drop+.1*r.recoil,.156*hip,-.068*hip-.21*drop,'YXZ')
  payload.visible=r.rounds>0&&wait<1.24
  carrier.transform(held,r)
  if(!hands){
   hands=propHands(m,false,!view.soft&&view.cfg.quality!==0)
   hands.right.position.set(0,-.015,-.182)
   hands.right.rotation.x=.17
   hands.left.position.set(.008,-.062,-.358)
   hands.left.rotation.x=-.13
   hands.release(.03)
   held.add(hands.root)
   if(!view.soft)handShadows(held)
  }
  hands.flex(held,drop*.6+r.recoil*.45)
 }
 animate.mount=mount
 return animate
}

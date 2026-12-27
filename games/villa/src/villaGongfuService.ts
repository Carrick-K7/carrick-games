import * as THREE from 'three';
import { serviceHands } from './villaServiceHands.js';
import { holdBackTea, LARGE_CUP_RATIO, TEA_TABLE as table, VILLA_TEA_ROOM_HOTSPOTS, type TeaRoomState } from './villaTeaRoom.js';
import { teaLeaf } from './villaTeaCollection.js';
import { TEA_CADDY } from './villaTeaCaddy.js';
import { makeTeaDose } from './villaTeaDryLeaves.js';
import { createGongfuSurface } from './villaPocketTea.js';
import { teaLiquorFinish } from './villaTeaLiquorSurface.js';
import { arch, cupOffsets, ease, gongfuStrokes, cupRatio, potDish } from './villaGongfu.js';
import { createGongfuWare, createGongfuLargePot, GONGFU_LARGE, GONGFU_WARE as W } from './villaGongfuWare.js';
import type { TEA_BEARINGS } from './villaTeaService.js';

type Eye = {x:number; y:number; z:number; eyeHeight?:number};
type Contact = {vessels:THREE.Vector4; guests:THREE.Vector4; scoop:{value:number}};
const mix = THREE.MathUtils.lerp;
const point = (p:readonly number[])=>new THREE.Vector3(p[0],p[1],p[2]);
const up = new THREE.Vector3(0,1,0);

export function createGongfuService(parent:THREE.Object3D, b:typeof TEA_BEARINGS, contact:Contact,
  scoopSource:THREE.Mesh, steam:THREE.Mesh) {
  const root=new THREE.Group();
  root.name='gongfu/tea-boat'; root.position.set(table.x,0,table.z); parent.add(root);
  const small=createGongfuWare(root), large=createGongfuLargePot(root);
  const {stove,kettle,cups}=small;
  const hands=serviceHands(root);
  const spare=new THREE.Vector3(potDish.x,table.trayTop+potDish.height*.413,potDish.z);
  const base=point(b.kettleRest), resting=point(b.bowlRest), jar=point(b.chaheRest);
  const stand=base.clone(); stand.y+=W.stoveHeight;
  const lidDish=point(b.lidRest); lidDish.y=table.trayTop+.041*.413;
  const places=cupOffsets.map(([x,z])=>point(b.cupRest).add(new THREE.Vector3(x,0,z)));
  stove.position.copy(base); stove.rotation.y=-Math.PI/6;
  const scoop=scoopSource.clone(); scoop.name='gongfu/scoop'; root.add(scoop);
  const dose=makeTeaDose(); dose.mesh.name='gongfu/leaves'; root.add(dose.mesh);
  const glaze=teaLiquorFinish('gongfu/infusion',false,true);
  const surfaces=cups.map(c=>{
    const liquid=createGongfuSurface(glaze); liquid.mesh.name='gongfu/liquor'; c.add(liquid.mesh); return liquid;
  });
  const wet=teaLiquorFinish('gongfu/jet',true);
  const stream=new THREE.Mesh(new THREE.CylinderGeometry(.78,1,1,9,1,true),wet);
  const bead=new THREE.Mesh(new THREE.SphereGeometry(.00195,10,8),wet);
  const pool=new THREE.Mesh(new THREE.CircleGeometry(W.potRadius*.97,24),glaze);
  for (const {geometry:g} of [pool,stream,bead]) {
    const depths=new Float32Array(g.getAttribute('position').count).fill(g===pool.geometry ? .012 : .007);
    g.setAttribute('teaDepth',new THREE.BufferAttribute(depths,1));
  }
  pool.rotation.x=-Math.PI/2;
  pool.position.y=W.potMouth-.003;
  small.pot.add(pool);
  const largePool=pool.clone();
  largePool.position.y=GONGFU_LARGE.potMouth-.003;
  largePool.scale.setScalar(GONGFU_LARGE.potRadius/W.potRadius);
  large.pot.add(largePool);
  stream.name='gongfu/stream'; bead.name='gongfu/last-drop'; steam.name='gongfu/steam';
  root.add(stream,bead,steam);
  const a=new THREE.Vector3(),d=new THREE.Vector3(),tip=new THREE.Vector3(),aim=new THREE.Vector3();
  const hand=new THREE.Vector3(), lip=new THREE.Vector3();
  const lightWater=new THREE.Color(0xd1e1db), tint=new THREE.Color();
  let previous='', lastPhase:TeaRoomState['phase']|undefined;
  const stroke=(from:THREE.Vector3, to:THREE.Vector3, radius:number)=>{
    if(radius<=0 || from.y<=to.y) return;
    const height=d.subVectors(from,to).length();
    stream.visible=true; stream.scale.set(radius,height,radius);
    stream.position.lerpVectors(from,to,.5); stream.quaternion.setFromUnitVectors(up,d.normalize());
  };
  // The mouth is the pivot during a pour. Raising the heel leaves the
  // measured centre of the spout directly over the moving target.
  function movePourer(body:THREE.Object3D, outlet:readonly number[], origin:THREE.Vector3,
    lift:number, pitch:number, height:number) {
    const travel=ease(lift,.23,1);
    body.rotation.set(0,0,-pitch*travel);
    a.fromArray(outlet).applyQuaternion(body.quaternion);
    body.position.set(mix(origin.x,aim.x-a.x,travel),
      mix(origin.y+.094*ease(lift,0,.29),height-a.y,travel),
      mix(origin.z,aim.z-a.z,travel));
    tip.copy(a).add(body.position);
  }
  function update(s:TeaRoomState,eye?:Eye) {
    const t=s.elapsed, brew=s.phase==='steeping', pour=s.phase==='pouring', drink=s.phase==='drinking';
    const key=s.phase+'/'+t+'/'+s.leaf+'/'+s.gongfu+'/'+!!s.carried+'/'+!!s.largePot+'/'+!!s.secondRound;
    if(key===previous) return;
    previous=key;
    const tea=teaLeaf(s.leaf);
    const {pot,lid}=s.largePot?large:small, dims=s.largePot?GONGFU_LARGE:W;
    const parked=s.largePot?small:large, idle=s.largePot?W:GONGFU_LARGE;
    parked.pot.position.copy(spare);
    parked.lid.position.copy(spare);parked.lid.position.y+=idle.lidHeight;
    parked.pot.rotation.set(0,.44,0);parked.lid.rotation.set(0,.44,0);
    const reserve=holdBackTea(s), portion=s.largePot?LARGE_CUP_RATIO:1;
    const warm=brew && t<3.33, charge=brew && t>4, ready=s.phase==='served'||drink;
    const cup=s.gongfu??0;
    stream.visible=bead.visible=steam.visible=false;
    tint.setHex(tea?.colour??0xc08d47);
    glaze.color.copy(lightWater).lerp(tint,brew?ease(t,4.83,6.6):1);
    wet.color.copy(pour?tint:lightWater);
    const pooling=brew&&(t>.96&&t<1.32||t>5.4&&t<5.89);
    pool.visible=pooling&&!s.largePot;
    largePool.visible=pooling&&!!s.largePot;
    if(drink&&lastPhase!=='drinking'){
      const host=VILLA_TEA_ROOM_HOTSPOTS[1];
      const p=eye&&Math.abs(eye.y)<.55&&Math.hypot(eye.x-table.x,eye.z-table.z)<2.7?eye:host;
      hand.set(p.x-table.x-places[cup].x,0,p.z-table.z-places[cup].z);
      const reach=Math.max(0,hand.length()-.225); hand.normalize();
      lip.copy(places[cup]).addScaledVector(hand,reach);
      lip.y=p.y+(p===eye?eye.eyeHeight??1.65:1.65)-.102;
    }
    lastPhase=s.phase;

    for(let i=0;i<3;i++) {
      const c=cups[i], rest=places[i], holding=drink&&cup===i;
      const raise=holding?arch(t,0,.70,2.03,2.72):0;
      const tipCup=holding?arch(t,.88,1.68,1.81,2.26):0;
      const drain=warm?arch(t,2.65+i*.085,2.87+i*.085,2.96+i*.085,3.16+i*.085):0;
      const angle=tipCup*1.17+drain*1.83;
      c.visible=!(s.carried&&cup===i);
      contact.guests.setComponent(i,c.visible?1-Math.max(raise,drain):0);
      c.rotation.set(angle,holding?Math.atan2(hand.x,hand.z):[Math.PI,-1.05,1.05][i],0,'YXZ');
      c.position.copy(rest);
      if(drain)c.position.y+=.049*ease(drain,0,.46);
      if(holding){
        a.set(0,W.cupHeight,W.cupRadius).applyQuaternion(c.quaternion);
        c.position.y+=.079*ease(raise,0,.37);
        c.position.lerp(d.subVectors(lip,a),ease(raise,.22,1));
      }
      const rinse=warm?.44*arch(t,1.57+i*.34,1.79+i*.34,2.71+i*.085,2.89+i*.085):0;
      const filled=ready&&i>=cup?1-(holding?ease(t,1.03,1.72):0):0;
      surfaces[i].update(pour?cupRatio(t,i,reserve)*portion:warm?rinse:filled*portion,angle);
    }

    // First warm the pot. Return to the stove while the pot warms the
    // cups. After the leaves go in, pour just inside the wall from high up.
    const lift=brew?arch(t,.24,.61,1.06,1.45)+arch(t,4.09,4.57,5.58,6.05):0;
    aim.copy(resting); aim.x-=dims.potRadius*.65; aim.y+=dims.potMouth-.003;
    movePourer(kettle,W.kettleTip,stand,lift,.64,aim.y+(charge?.216:.115));
    if(lift){
      const jet=charge?arch(t,4.58,4.68,5.46,5.57):arch(t,.62,.69,.97,1.035);
      stroke(tip,aim,(charge&&s.largePot?.00455:.0035)*jet);
    }

    // Low circuit, then three discrete drops. Travel between cups with
    // the flow cut off so no liquor is drawn through the porcelain rims.
    const clock=warm?t-1.52:t;
    let target=0, blend=0, progress=-1, drop=false;
    if(pour||warm){
      for(let i=0;i<(warm?3:reserve?6:gongfuStrokes.length);i++){
        const item=gongfuStrokes[i], start=warm?i*.34:item.start, span=warm?.185:item.duration;
        if(clock<start) break;
        target=item.cup; progress=(clock-start)/span; drop=!warm&&item.drop;
        const next=warm?start+.34:gongfuStrokes[i+1]?.start;
        blend=next===undefined||warm&&i===2||reserve&&i===5?0:ease(clock,start+span,next);
      }
    }
    const rise=warm?arch(t,1.13,1.51,2.44,2.95):pour?arch(t,.05,.53,reserve?3.46:4.99,reserve?4.12:5.53):0;
    aim.lerpVectors(places[target],places[(target+1)%3],blend);
    aim.y+=surfaces[target].height();
    const shake=drop?Math.sin(Math.PI*ease(progress,0,1)):0;
    const tilt=warm?.77+.47*ease(t,1.51,2.41):reserve?.43+.32*ease(t,.53,3.46):
      mix(s.secondRound?.75:.56,1.26,ease(t,.53,3.65))+.15*shake;
    movePourer(pot,dims.potTip,resting,rise,tilt,places[0].y+W.cupHeight+.038-.008*shake);
    if(progress>=0&&progress<1){
      if(drop){
        bead.visible=true;
        bead.position.lerpVectors(tip,aim,progress*progress);
        bead.scale.y=1.30;
      }else stroke(tip,aim,.00245*arch(progress,0,.13,.83,1));
    }
    const cover=brew?arch(t,1.05,1.39,2.95,3.31)+ease(t,5.58,5.99):1;
    // The lid rests on its separate saucer for the open pot. Its short
    // skirt clears the mouth vertically before translating towards the dish.
    const close=brew?cover:s.phase==='idle'?(s.leaf?0:1):1;
    a.set(0,dims.lidHeight,0).applyQuaternion(pot.quaternion).add(pot.position);
    lid.position.lerpVectors(lidDish,a,ease(close,.22,.78));
    lid.position.y+=.096*arch(close,0,.24,.76,1);
    // Clear the parked yaw when this lid returns to the brewing position.
    lid.rotation.set(0,0,pot.rotation.z*close);
    const take=brew?arch(t,3.3,3.67,4.07,4.45):0, slide=brew?ease(t,3.65,3.97):0;
    scoop.position.copy(jar); scoop.position.y+=.226*ease(take,0,.75);
    a.copy(resting); a.y+=.212; a.x-=.123;
    scoop.position.lerp(a,ease(take,.45,1)); scoop.rotation.z=brew?-.68*arch(t,3.6,3.93,4.06,4.35):0;
    dose.select(s.leaf);
    dose.mesh.visible=!!tea&&(s.phase==='idle'||brew&&t<4.22);
    if(dose.mesh.visible){
      a.set(.145*slide,.011+slide*.028,0).applyQuaternion(scoop.quaternion).add(scoop.position);
      const transfer=brew?ease(t,3.29,3.59):0;
      const leaves=dose.mesh;
      leaves.position.copy(TEA_CADDY.dose); leaves.position.y+=.17*arch(transfer,0,.4,.48,1);
      leaves.position.lerp(a,ease(transfer,.35,1));
      d.copy(resting); d.y+=.026; leaves.position.lerp(d,brew?ease(t,3.96,4.19):0);
      leaves.scale.setScalar(.75-.49*slide);
    }
    steam.visible=brew&&t>.79&&t<2.64||charge&&t>4.78&&t<6.07;
    if(steam.visible) {
      steam.position.copy(warm&&t>1.53?places[target]:resting);
      steam.position.y+=warm&&t>1.53?W.cupHeight:dims.potMouth;
      steam.scale.setScalar(.64); steam.rotation.y=t*.75;
    }
    hands(t,brew,pour,reserve,!!s.largePot,drink,kettle,pot,scoop,cups[cup]??cups[0]);
    contact.vessels.set(1,1-rise,1-close,1);
    contact.guests.w=1;
    contact.scoop.value=1-take;
  }
  return { root,update,release:()=>{previous='';lastPhase=undefined;} };
}

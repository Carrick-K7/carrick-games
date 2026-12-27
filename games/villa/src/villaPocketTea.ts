import { teaGrip } from './villaTeaGrip.js';
import * as THREE from 'three';
import { teaLeaf } from './villaTeaCollection.js';
import { teaCupShell, teaFreeSurface } from './villaTeaWare.js';
import { kilnFinish } from './villaKilnFinish.js';
import type { VillaTeaState } from './villaTea.js';
import type { TeaRoomState } from './villaTeaRoom.js';

export type TeaSource = 'bar' | 'room';
export interface CarriedTea {
  source: TeaSource | null;
  colour: number;
  cupsLeft: number;
  lift: number;
  sip: number;
  fill: number;
}
const duration = 1.85;
const smooth = (x:number) => THREE.MathUtils.smoothstep(x,0,1);
export function createCarriedTea():CarriedTea {
  return { source:null, colour:0x905023, cupsLeft:0, lift:0, sip:0, fill:0 };
}

export function takeTea(c:CarriedTea, bar:VillaTeaState, room:TeaRoomState, source:TeaSource) {
  if (c.source || (source==='bar' ? bar.phase!=='ready' : room.phase!=='served')) return false;
  c.source=source;
  c.colour=source==='room' ? teaLeaf(room.leaf)?.colour ?? 0xb86424 : 0x92542b;
  c.fill=1;
  c.cupsLeft=3;
  c.lift=c.sip=0;
  if (source==='bar') bar.carried=true;
  else room.carried=true;
  return true;
}

export function sipTea(c:CarriedTea) {
  if (!c.source || c.sip>0 || c.lift<1 || c.cupsLeft===0) return false;
  c.sip=duration;
  return true;
}

export function putAwayTea(c:CarriedTea,bar:VillaTeaState,room:TeaRoomState) {
  if (c.source==='bar') {
    delete bar.carried;
    bar.phase='empty'; bar.elapsed=bar.fill=0;
  } else if(c.source==='room'){
    delete room.carried;
    room.phase='idle'; room.elapsed=0; room.leaf=null;
  }
  Object.assign(c,createCarriedTea());
}

export function advanceCarriedTea(c:CarriedTea,dt:number) {
  if (!c.source || !Number.isFinite(dt) || dt<=0) return false;
  c.lift=Math.min(1,c.lift+dt/.55);
  if(c.sip<=0) return false;
  c.sip=Math.max(0,c.sip-dt);
  c.fill=(c.cupsLeft-smooth((1-c.sip/duration-.36)/.31))/3;
  if(c.sip===0) return --c.cupsLeft===0;
  return false;
}

export function buildCarriedTea(parent:THREE.Object3D) {
  const cup=new THREE.Group();
  cup.name='visitor/tea';
  cup.visible=false;
  parent.add(cup);
  const celadon=new THREE.MeshStandardMaterial({color:0xbed0b9,roughness:.29,emissive:0x191712});
  const ceramic=new THREE.Mesh(kilnFinish(teaCupShell(),'ash'),celadon);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.0453,.00072,6,64),
    new THREE.MeshStandardMaterial({color:0xc49b56,roughness:.31,metalness:.57}));
  rim.rotation.x=Math.PI/2;
  rim.position.y=.057;
  const liquor=new THREE.MeshStandardMaterial({roughness:.19});
  const surface=teaFreeSurface(liquor);
  surface.mesh.name='visitor/infusion';
  cup.add(ceramic,surface.mesh,rim);
  cup.add(teaGrip());
  const local=new THREE.Vector3(), face=new THREE.Euler(0,0,0,'YXZ');
  return (c:CarriedTea|undefined,camera:THREE.PerspectiveCamera,time:number) => {
    if (!c?.source) { cup.visible=false;return; }
    cup.visible=true;
    const f=1-c.sip/duration;
    const drink=c.sip>0?smooth(f/.34)*(1-smooth((f-.68)/.32)):0;
    const tip=drink*(.34+.145*(3-c.cupsLeft));
    const fall=1-smooth(c.lift)+(c.cupsLeft===1 && c.sip>0?smooth((f-.76)/.24):0);
    const depth=.392-.192*drink;
    const right=Math.min(.176,depth*camera.aspect*.324)*(1-.94*drink);
    local.set(right,-.21+.079*drink-.2*fall+Math.sin(time*2.7)*.002,-depth);
    cup.position.copy(local.applyQuaternion(camera.quaternion)).add(camera.position);
    // Looking around does not tip the liquid. Only the actual sip pitches the rim.
    face.set(tip,camera.rotation.y,0);
    cup.rotation.copy(face);
    celadon.color.setHex(c.source==='room'?0xede0c7:0xbed0b9);
    liquor.color.setHex(c.colour);
    surface.update(c.fill,face.x);
  };
}

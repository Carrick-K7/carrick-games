import * as THREE from 'three';
import { indoorTable } from './villaCabinetmaker.js';
import { formedTube, vessel } from './villaFittingGeometry.js';
import { turn, type FurnitureKit } from './villaFurnitureForms.js';
import { barMaterial, drainingBoat, kilnFinish, TeaBench } from './villaKilnFinish.js';
import { coupe, teaCloth } from './villaKilnTable.js';
import { createGongfuService } from './villaGongfuService.js';
import { potDish } from './villaGongfu.js';
import { teaLeaf, teaSteepSeconds } from './villaTeaCollection.js';
import { makeTeaDose } from './villaTeaDryLeaves.js';
import { createTeaRoom, TEA_TABLE as T, VILLA_TEA_ROOM_HOTSPOTS, type TeaRoomState } from './villaTeaRoom.js';
import { TEA_CADDY } from './villaTeaCaddy.js';
import { TEA_SPOUT_TIP, teaCupShell, teaPotBody, teaPotLid } from './villaTeaWare.js';
import { createTeaRoomLiquor, sampleTeaDecant, sampleTeaSip, TEA_GAIWAN_OUTLET, TEA_TASTING_SCALE } from './villaTeaLiquor.js';

type Visitor = { x:number; y:number; z:number; eyeHeight?:number };
// The foot rings of both vessels bear on the flat .413h wells of their saucers.
// The wide lid, by contrast, sits on the .041m CREST of its own dish, not in its well.
const cupRest=[.405,T.trayTop+.0242*.413,.168] as const, bowlRest=[-.010,T.trayTop+.0315*.413,-.035] as const;
const chaheRest=[-.246,T.top,.418] as const, lidRest=[.235,T.trayTop+.041,-.228] as const;
const rugBearing=.008;
const kettleRest=[-.552,T.top+.037,-.129] as const, BOWL=2.18, CUP=TEA_TASTING_SCALE;
export const TEA_BEARINGS = { cupRest, bowlRest, chaheRest, lidRest, kettleRest, BOWL, CUP } as const;
const smooth=(x:number,lo:number,hi:number)=>THREE.MathUtils.smoothstep(x,lo,hi);
const envelope=(x:number,a:number,b:number,c:number,d:number)=>smooth(x,a,b)*(1-smooth(x,c,d));
const mix=THREE.MathUtils.lerp;

/** Retain the ceremonial low table, clear working area, and all three guest
 * places. Only *fixed* timber, saucers and fitted items enter the room bake. */
export function fitTeaTable(k: FurnitureKit) {
  const { at,put,m }=k;
  at(T.x,0,T.z,0,()=>{
    at(0,rugBearing,0,0,()=>indoorTable(k,T.width,T.depth,T.top-rugBearing,m.walnut));
    at(.205,T.top,0,0,()=>drainingBoat((g,mat,x=0,y=0,z=0)=>put(g,mat,x,y,z),1.12,.68,13,m.oak,m.dark));
    // The pot, lid and three small guest cups share these same dishes.
    put(turn([[0,0],[.129,0],[.148,.004],[.153,.015],[.146,.027],[.127,.037],[.045,.037],[0,.029]],18),m.black,kettleRest[0],T.top,kettleRest[2]);
    coupe(k,bowlRest[0],T.trayTop,bowlRest[2],.125,.0315,'celadon',40);
    coupe(k,cupRest[0],T.trayTop,cupRest[2],.079,.0242,'tenmoku',36);
    coupe(k,lidRest[0],T.trayTop,lidRest[2],.092,.041,'tenmoku',32);
    coupe(k,potDish.x,T.trayTop,potDish.z,potDish.radius,potDish.height,'celadon',36);
    at(-.649,T.top,.370,.10,()=>teaCloth(k,.295,.217,.037));
    // A rectangular handle is pinned into a V-cut bamboo lid tool.
    at(-.670,T.top+.032,.376,.22,()=>put(formedTube([[-.098,0,0,.005],[-.070,.002,.002,.007],
      [.045,.004,0,.005],[.080,.005,0,.007],[.099,.006,.002,.003]],6),m.oak,0,0,0));
    k.hit(0,rugBearing,0,T.width,T.top-rugBearing,T.depth);
  });
}
function steamRibbon() {
  const p:number[]=[],c:number[]=[],ix:number[]=[];
  for(let w=0;w<2;w++)for(let j=0;j<9;j++) {
    const t=j/8, a=t*5.1+w*2.7,width=.005+.008*Math.sin(t*Math.PI),o=p.length/3;
    const x=(.007+.016*t)*Math.sin(a),y=t*.15,z=.015*Math.cos(a+w*.93);
    for(const side of [-1,1]){p.push(x+side*width,y,z+side*width*.43);c.push(1,.98,.91,.20*Math.sin(t*Math.PI));}
    if(j)ix.push(o-2,o,o-1,o-1,o,o+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,4));g.setIndex(ix);
  const m=new THREE.MeshBasicMaterial({name:'tea-room/steam',transparent:true,vertexColors:true,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(g,m);mesh.name='tea-room/steam';return mesh;
}
/** The pouring bodies, lids, aliquot and liquid are never decoratively baked
 * into the house. Both streams originate at the moving outlet; a tipped cup's
 * free surface stays horizontal rather than rotating a disc through the rim. */
export function createTeaService(parent: THREE.Object3D) {
  const root=new THREE.Group(); root.name='tea-room/working-service';root.position.set(T.x,0,T.z);parent.add(root);
  const porcelain=barMaterial(0xe8ddbf,.30,'ash'),celadon=barMaterial(0xb2c6ad,.36,'ash'),iron=barMaterial(0x514a3e,.53,'charcoal',.34),
    bamboo=barMaterial(0xb09060,.72,'elm'),brass=barMaterial(0xb79962,.41,'brass',.58);
  const makeMesh=(name:string,g:THREE.BufferGeometry,material:THREE.Material,parent:THREE.Object3D=root)=>{
    const mesh=new THREE.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  };
  const kettle=new TeaBench(root,'tea-room/water-kettle');
  kettle.geometry(teaPotBody(undefined,true).scale(1.12,1.22,1.12),iron);
  kettle.geometry(teaPotLid().scale(1.12,1.22,1.12),iron);
  // Copper bail rises from real cheek sockets on opposite sides, with a
  // laminated insulated sleeve. The tip is the same open bore as the stream.
  kettle.geometry(formedTube([[0,.127,-.112,.012],[0,.177,-.128,.009],[0,.271,-.113,.009],
    [0,.337,-.083,.010],[0,.359,-.037,.010],[0,.359,.040,.010],[0,.334,.085,.010],
    [0,.269,.115,.009],[0,.178,.128,.009],[0,.128,.112,.012]],9,0,[1,0,0]),brass);
  kettle.geometry(formedTube([[0,.351,-.054,.012],[0,.36,-.036,.016],[0,.362,.032,.016],[0,.351,.054,.012]],10,0,[1,0,0]),bamboo);
  for(const s of [-1,1]) kettle.cylinder(0,.129,s*.114,.017,.017,.013,iron,[Math.PI/2,0,0],12);
  kettle.finish();for(const child of kettle.root.children)child.castShadow=false;
  const bowl=makeMesh('tea-room/gaiwan',kilnFinish(teaCupShell(),'ash'),celadon);
  const cup=makeMesh('tea-room/tasting-cup',kilnFinish(teaCupShell(),'ash'),porcelain);
  bowl.scale.setScalar(BOWL);cup.scale.setScalar(CUP);
  // A recessed underside fits inside the mouth. The thumb button is a
  // turned button well, not a solid ball glued on an inverted bowl.
  const lid=makeMesh('tea-room/gaiwan-lid',kilnFinish(turn([[0,.004],[.052,.002],[.071,-.003],[.073,-.005],
    [.078,-.005],[.081,-.0025],[.084,.001],[.086,0],[.0978,0],[.099,.0025],[.098,.006],[.093,.010],
    [.085,.013],[.072,.016],[.047,.025],[.026,.029],[.018,.033],[.020,.044],[.029,.048],
    [.031,.052],[.028,.055],[.023,.052],[.017,.044],[.010,.040],[0,.039]],28),'ash'),celadon);
  const scoop=makeMesh('tea-room/presentation-scoop',kilnFinish(vessel([[0,.001],[.066,0,.022],[.103,.005,.036],[.120,.014,.046],
    [.130,.026,.051],[.131,.030,.051],[.126,.031,.049],[.105,.015,.039],[.077,.008,.029],[.05,.005,.018],[0,.005]],20),'ash'),porcelain);
  const sp=scoop.geometry.getAttribute('position');for(let i=0;i<sp.count;i++) {const u=Math.max(0,sp.getX(i)/.131);sp.setX(i,sp.getX(i)+.031*u**3);sp.setY(i,sp.getY(i)+.013*u**4);}
  scoop.geometry.computeVertexNormals();
  const leaves=makeTeaDose();root.add(leaves.mesh);
  const liquid=createTeaRoomLiquor(root,bowl,cup),steam=steamRibbon();root.add(steam);
  const rest=createTeaRoom(),kTip=new THREE.Vector3(),bTip=new THREE.Vector3(),offset=new THREE.Vector3();
  const drinkLip=new THREE.Vector3(),hand=new THREE.Vector2();
  const kyaw=-Math.atan2(bowlRest[2]-kettleRest[2],bowlRest[0]-kettleRest[0]);
  const yaw=Math.atan2(cupRest[0]-bowlRest[0],cupRest[2]-bowlRest[2]),fx=Math.sin(yaw),fz=Math.cos(yaw);
  const stroke=sampleTeaDecant(0),sip=sampleTeaSip(0);
  // Only the horizontal receivers are in the fixed batch. Lift the contact
  // with the foot of each vessel before it travels across the tray.
  const contact = { vessels: new THREE.Vector4(1,1,1,1), guests:new THREE.Vector4(), scoop: { value: 1 } };
  const gongfu = createGongfuService(parent,TEA_BEARINGS,contact,scoop,steamRibbon());
  const bearing = (y:number, restY:number) => 1-smooth(y-restY,0,.039);
  let lastPhase:TeaRoomState['phase']|undefined,lastLeaf:string|null|undefined,lastElapsed=-1;
  let lastX=NaN,lastY=NaN,lastZ=NaN,lastEye=NaN;
  const update=(state:TeaRoomState=rest,visitor?:Visitor)=>{
    const traditional=state.gongfu!==undefined||!state.leaf;
    root.visible=!traditional;
    gongfu.root.visible=traditional;
    if(traditional) {
      lastPhase=undefined;
      cup.position.set(...cupRest);
      cup.rotation.set(0,0,0);
      leaves.mesh.visible=false;
      liquid.update(rest,0,0,kTip,bTip);
      gongfu.update(state,visitor);
      return;
    }
    gongfu.release();
    contact.guests.w=0;
    cup.visible = !state.carried;
    // Picking up a ready cup can leave phase and elapsed unchanged.
    contact.vessels.x = cup.visible ? bearing(cup.position.y,cupRest[1]) : 0;
    const e=state.elapsed,same=lastPhase===state.phase && lastLeaf===state.leaf;
    // The primary eye can change height/position without ticking the infusion
    // (crouch, resize/view handoff). Recheck only the lifted drinking cup.
    const eye=visitor?.eyeHeight??1.65,x=visitor?.x??0,y=visitor?.y??0,z=visitor?.z??0;
    if(same && e===lastElapsed && (state.phase!=='drinking'||(x===lastX&&y===lastY&&z===lastZ&&eye===lastEye)))return;
    lastX=x;lastY=y;lastZ=z;lastEye=eye;
    const steep=state.phase==='steeping',pour=state.phase==='pouring',drink=state.phase==='drinking',recipe=teaLeaf(state.leaf);
    if(drink&&!same){
      // Capture the visitor, not an eye left over from CCTV or a vehicle. Nor
      // does the cup chase the visitor across the house after they start a sip.
      const host=VILLA_TEA_ROOM_HOTSPOTS[1],valid=visitor && Math.abs(visitor.y)<.5 && Math.hypot(visitor.x-host.x,visitor.z-host.z)<1.45;
      const v=valid?visitor:host,eye=valid?THREE.MathUtils.clamp(visitor.eyeHeight??1.65,.78,1.8):1.65;
      hand.set(v.x-T.x-cupRest[0],v.z-T.z-cupRest[2]);const reach=Math.max(0,Math.min(1.32,hand.length()-.215));hand.normalize();
      drinkLip.set(cupRest[0]+reach*hand.x,v.y+eye-.125,cupRest[2]+reach*hand.y);
    }
    lastPhase=state.phase;lastLeaf=state.leaf;lastElapsed=e;
    const progress=recipe&&steep?Math.min(1,e/teaSteepSeconds(recipe)):state.phase==='idle'?0:1;

    // Pick the scoop UP before crossing the raised black tray rim. Slide the
    // shrinking measure up the curved scoop and drop through the open mouth.
    const lift=steep?envelope(e,0,.32,.76,1.08):0,carry=smooth(lift,.40,1),tipDose=steep?envelope(e,.24,.48,.70,.93):0;
    scoop.position.set(mix(chaheRest[0],bowlRest[0]-.139,carry),chaheRest[1]+.265*smooth(lift,0,.80),mix(chaheRest[2],bowlRest[2],carry));
    scoop.rotation.z=-.54*tipDose;leaves.select(state.leaf);leaves.mesh.visible=!!recipe&&(state.phase==='idle'||steep&&e<1.28);
    if(leaves.mesh.visible){
      const slide=steep?smooth(e,.27,.50):0,drop=steep?smooth(e,.49,.79):0;
      offset.set(.137*slide,.008+.046*slide*slide,0).applyQuaternion(scoop.quaternion).add(scoop.position);
      // The measured dose waits in the caddy until the scoop lifts it out, so
      // the leaves cross the short distance instead of appearing on the scoop.
      const transfer=steep?smooth(e,0,.26):0;
      const bx=mix(TEA_CADDY.dose.x,offset.x,transfer),by=mix(TEA_CADDY.dose.y,offset.y,transfer),bz=mix(TEA_CADDY.dose.z,offset.z,transfer);
      leaves.mesh.position.set(mix(bx,bowlRest[0],drop),mix(by,bowlRest[1]+.027,drop),mix(bz,bowlRest[2],drop));
      leaves.mesh.rotation.z=scoop.rotation.z*(1-drop);leaves.mesh.scale.setScalar(1-.49*slide);
    }

    // Hold the spout in one place while each parcel falls. Return vertically
    // onto the trivet instead of dragging its heel sideways through the pads.
    const kl=steep?envelope(e,.72,1.015,1.91,2.23):0,kp=.54*smooth(kl,.31,1),kc=smooth(kl,.25,1);
    kettle.root.rotation.set(0,kyaw,-kp,'YXZ');
    offset.set(TEA_SPOUT_TIP.x*1.12,TEA_SPOUT_TIP.y*1.22,0).applyQuaternion(kettle.root.quaternion);
    kettle.root.position.set(mix(kettleRest[0],bowlRest[0]-.051*Math.cos(kyaw)-offset.x,kc),
      mix(kettleRest[1]+.072*smooth(kl,0,.34),bowlRest[1]+.195-offset.y,kc),
      mix(kettleRest[2],bowlRest[2]+.051*Math.sin(kyaw)-offset.z,kc));kTip.copy(offset).add(kettle.root.position);

    // Position the rolled OUTLET, not the bowl centre. Rotating about a fixed
    // centre would sweep the jet sideways as the last measure reaches the lip.
    sampleTeaDecant(pour?e:0,stroke);const bc=smooth(stroke.lift,.23,1);
    bowl.rotation.set(stroke.pitch,yaw,0,'YXZ');
    offset.set(0,TEA_GAIWAN_OUTLET.y*BOWL,TEA_GAIWAN_OUTLET.z*BOWL).applyQuaternion(bowl.quaternion);
    bowl.position.set(mix(bowlRest[0],cupRest[0]-.047*fx-offset.x,bc),mix(bowlRest[1]+.077*smooth(stroke.lift,0,.35),cupRest[1]+.164-offset.y,bc),
      mix(bowlRest[2],cupRest[2]-.047*fz-offset.z,bc));bTip.copy(offset).add(bowl.position);

    // A lid rides on its flange, not its thumb button or its inner skirt. Lift
    // straight out of the saucer; the last descent is vertical into the mouth.
    // During decanting it hinges on the high side, leaving a real crescent at +Z.
    const cover=steep?smooth(e,2.19,2.91):state.phase==='idle'?0:drink?1-smooth(e,2.10,2.78):1;
    const hinge=pour?envelope(e,.18,.52,1.98,2.22):0,angle=.103*hinge,travel=smooth(cover,.22,.78);
    offset.set(0,.0575*BOWL+.098*Math.sin(angle),-.0057*hinge).applyQuaternion(bowl.quaternion).add(bowl.position);
    lid.position.set(mix(lidRest[0],offset.x,travel),mix(lidRest[1],offset.y,travel)+.127*envelope(cover,0,.24,.76,1),mix(lidRest[2],offset.z,travel));
    lid.rotation.set((stroke.pitch-angle)*travel,yaw,0,'YXZ');

    sampleTeaSip(drink?e:0,sip);const cc=smooth(sip.lift,.16,1),cyaw=drink?Math.atan2(hand.x,hand.y):0;
    cup.rotation.set(sip.pitch,cyaw,0,'YXZ');
    offset.set(0,TEA_GAIWAN_OUTLET.y*CUP,TEA_GAIWAN_OUTLET.z*CUP).applyQuaternion(cup.quaternion);
    cup.position.set(mix(cupRest[0],drinkLip.x-offset.x,cc),mix(cupRest[1]+.10*smooth(sip.lift,0,.28),drinkLip.y-offset.y,cc),mix(cupRest[2],drinkLip.z-offset.z,cc));
    if(drink&&visitor&&sip.lift>.15){
      // If the player steps into the raised cup, yield locally at mouth height;
      // don't clip the camera, lock their feet, or create a permanent collider.
      const dx=cup.position.x-(visitor.x-T.x),dz=cup.position.z-(visitor.z-T.z),eye=visitor.y+(visitor.eyeHeight??1.65);
      const dy=cup.position.y+.044-eye,d=Math.hypot(dx,dz),need=Math.sqrt(Math.max(0,.235**2-dy*dy));
      if(d<need){cup.position.x+=(need-d)*(d>.0001?dx/d:-hand.x);cup.position.z+=(need-d)*(d>.0001?dz/d:-hand.y);}
    }
    contact.vessels.set(cup.visible ? bearing(cup.position.y,cupRest[1]) : 0,
      bearing(bowl.position.y,bowlRest[1]), bearing(lid.position.y,lidRest[1]),
      bearing(kettle.root.position.y,kettleRest[1]));
    contact.scoop.value=bearing(scoop.position.y,chaheRest[1]);
    liquid.update(state,recipe?.colour??0xc7bd84,progress,kTip,bTip);
    steam.visible=steep&&e>1.28&&cover<.23;
    if(steam.visible){steam.position.set(bowl.position.x+.032,bowl.position.y+.124,bowl.position.z+.012);steam.rotation.y=e*.65;}
  };
  update();return {root,update,contact};
}

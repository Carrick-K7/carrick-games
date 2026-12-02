import * as THREE from 'three';
import { indoorTable } from './villaCabinetmaker.js';
import { formedTube, vessel } from './villaFittingGeometry.js';
import { turn, type FurnitureKit } from './villaFurnitureForms.js';
import { barMaterial, drainingBoat, kilnFinish, TeaBench } from './villaKilnFinish.js';
import { coupe, teaCloth, thrownCup } from './villaKilnTable.js';
import { teaLeaf, teaSteepSeconds } from './villaTeaCollection.js';
import { makeTeaDose } from './villaTeaDryLeaves.js';
import { createTeaRoom, TEA_TABLE as T, TEA_POUR_SECONDS, TEA_DRINK_SECONDS, VILLA_TEA_ROOM_HOTSPOTS, type TeaRoomState } from './villaTeaRoom.js';
import { TEA_SPOUT_TIP, teaCupShell, teaFreeSurface, teaPotBody, teaPotLid, teaPourStream } from './villaTeaWare.js';

type Visitor = { x:number; y:number; z:number; eyeHeight?:number };
const cupRest = [.405,T.trayTop+.010,.168] as const, bowlRest=[-.010,T.trayTop+.013,-.035] as const;
const chaheRest=[-.246,T.top,.418] as const, lidRest=[.235,T.trayTop+.017,-.228] as const;
const kettleRest=[-.552,T.top+.037,-.129] as const, BOWL=2.18, CUP=1.41;
const smooth=(x:number,lo:number,hi:number)=>THREE.MathUtils.smoothstep(x,lo,hi);
const envelope=(x:number,a:number,b:number,c:number,d:number)=>smooth(x,a,b)*(1-smooth(x,c,d));
const mix=THREE.MathUtils.lerp;

/** Retain the ceremonial low table, clear working area, and all three guest
 * places. Only *fixed* timber, saucers and fitted items enter the room bake. */
export function fitTeaTable(k: FurnitureKit) {
  const { at,put,m }=k;
  at(T.x,0,T.z,0,()=>{
    indoorTable(k,T.width,T.depth,T.top,m.walnut);
    at(.205,T.top,0,0,()=>drainingBoat((g,mat,x=0,y=0,z=0)=>put(g,mat,x,y,z),1.12,.68,13,m.oak,m.dark));
    // Matching bases under the kettle, lidded bowl, cup and far guest places.
    put(turn([[0,0],[.129,0],[.148,.004],[.153,.015],[.146,.027],[.127,.037],[.082,.037],[0,.029]],18),m.black,kettleRest[0],T.top,kettleRest[2]);
    coupe(k,bowlRest[0],T.trayTop,bowlRest[2],.125,.0315,'celadon');
    coupe(k,cupRest[0],T.trayTop,cupRest[2],.093,.0242,'oatmeal');
    coupe(k,lidRest[0],T.trayTop,lidRest[2],.092,.041,'tenmoku');
    for (const [x,z] of [[.623,-.143],[.633,.045]]) thrownCup(k,x,T.trayTop,z,.052,.061,'oatmeal',12);
    at(-.649,T.top,.370,.10,()=>teaCloth(k,.295,.217,.037));
    // A rectangular handle is pinned into a V-cut bamboo lid tool.
    at(-.670,T.top+.032,.376,.22,()=>put(formedTube([[-.098,0,0,.005],[-.070,.002,.002,.007],
      [.045,.004,0,.005],[.080,.005,0,.007],[.099,.006,.002,.003]],6),m.oak,0,0,0));
    k.hit(0,0,0,T.width,.62,T.depth);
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
  const lid=makeMesh('tea-room/gaiwan-lid',kilnFinish(turn([[0,.006],[.050,.003],[.071,0],[.080,0],[.082,.003],[.091,.005],
    [.094,.008],[.093,.011],[.086,.013],[.072,.016],[.047,.025],[.026,.029],[.018,.033],[.020,.044],[.029,.048],
    [.031,.052],[.028,.055],[.023,.052],[.017,.044],[.010,.040],[0,.039]],24),'ash'),celadon);
  const scoop=makeMesh('tea-room/presentation-scoop',kilnFinish(vessel([[0,.001],[.066,0,.022],[.103,.005,.036],[.120,.014,.046],
    [.130,.026,.051],[.131,.030,.051],[.126,.031,.049],[.105,.015,.039],[.077,.008,.029],[.05,.005,.018],[0,.005]],20),'ash'),porcelain);
  const sp=scoop.geometry.getAttribute('position');for(let i=0;i<sp.count;i++) {const u=Math.max(0,sp.getX(i)/.131);sp.setX(i,sp.getX(i)+.031*u**3);sp.setY(i,sp.getY(i)+.013*u**4);}
  scoop.geometry.computeVertexNormals();
  const leaves=makeTeaDose();root.add(leaves.mesh);
  const waterTint=new THREE.Color(0xd0d8bc),streamFinish=new THREE.MeshStandardMaterial({name:'tea-room/pouring-water-or-infusion',color:waterTint,roughness:.24});
  const liquor=new THREE.MeshStandardMaterial({name:'tea-room/infusion',roughness:.25});
  const bowlLiquid=teaFreeSurface(liquor),cupLiquid=teaFreeSurface(liquor),stream=teaPourStream(streamFinish);
  bowlLiquid.mesh.name='tea-room/bowl-liquor';cupLiquid.mesh.name='tea-room/cup-liquor';stream.mesh.name='tea-room/stream';
  root.add(stream.mesh);bowl.add(bowlLiquid.mesh);cup.add(cupLiquid.mesh);
  const steam=steamRibbon();root.add(steam);
  const colour=new THREE.Color(), tip=new THREE.Vector3(), transfer=new THREE.Vector3(), rest=createTeaRoom();
  const drinkTarget=new THREE.Vector3();let lastPhase:TeaRoomState['phase']|undefined,lastLeaf:string|null|undefined,lastElapsed=-1;
  const update=(state:TeaRoomState=rest,visitor?:Visitor)=>{
    const e=state.elapsed,same=lastPhase===state.phase&&lastLeaf===state.leaf;
    if(same && e===lastElapsed)return; // No allocations or buffer writes on paused/idle frames.
    if(state.phase==='drinking' && !same){
      const host=VILLA_TEA_ROOM_HOTSPOTS[1],v=visitor && Math.abs(visitor.y)<.5 && Math.hypot(visitor.x-host.x,visitor.z-host.z)<1.45?visitor:host;
      const dx=v.x-T.x-cupRest[0],dz=v.z-T.z-cupRest[2],d=Math.max(.01,Math.hypot(dx,dz));
      // Stop a hand's breadth *in front* of the mouth; never chase a visitor
      // through the house if they turn or walk away after starting the sip.
      drinkTarget.set(v.x-T.x-.24*dx/d,(visitor?.eyeHeight??1.65)-.16,v.z-T.z-.24*dz/d);
    }
    lastPhase=state.phase;lastLeaf=state.leaf;lastElapsed=e;
    const recipe=teaLeaf(state.leaf),steep=state.phase==='steeping',pour=state.phase==='pouring',drink=state.phase==='drinking';
    const teaProgress=recipe&&steep?Math.min(1,e/teaSteepSeconds(recipe)):state.phase==='idle'?0:1;
    const pourT=pour?e/TEA_POUR_SECONDS:0,drinkT=drink?e/TEA_DRINK_SECONDS:0;
    const doseLift=steep?envelope(e,0,.34,.67,.97):0,doseTip=steep?envelope(e,.20,.46,.64,.85):0;
    scoop.position.set(mix(chaheRest[0],-.138,doseLift),chaheRest[1]+.233*doseLift,mix(chaheRest[2],bowlRest[2],doseLift));
    scoop.rotation.z=-.56*doseTip;
    leaves.select(state.leaf);leaves.mesh.visible=!!recipe&&(state.phase==='idle'||(steep&&e<1.28));
    if(leaves.mesh.visible) {
      const drop=steep?smooth(e,.40,.70):0;
      transfer.set(.102*(steep?smooth(e,.22,.47):0),.006,0).applyQuaternion(scoop.quaternion).add(scoop.position);
      leaves.mesh.position.set(mix(transfer.x,bowlRest[0],drop),mix(transfer.y,bowlRest[1]+.029,drop),mix(transfer.z,bowlRest[2],drop));
      leaves.mesh.rotation.z=scoop.rotation.z*(1-drop);leaves.mesh.scale.setScalar(1-.40*drop);
    }
    const kLift=steep?envelope(e,.76,1.08,1.72,2.02):0,kTilt=steep?envelope(e,.92,1.13,1.65,1.91):0;
    const kYaw=-Math.atan2(bowlRest[2]-kettleRest[2],bowlRest[0]-kettleRest[0]);
    kettle.root.position.set(kettleRest[0]+.175*kLift,kettleRest[1]+.20*kLift,kettleRest[2]+.018*kLift);
    kettle.root.rotation.set(0,kYaw,-.56*kTilt,'YXZ');
    let cover=state.phase==='idle'?0:steep?smooth(e,1.75,2.14):1;
    if(drink)cover=1-smooth(drinkT,.76,1);
    const bLift=pour?envelope(pourT,0,.29,.74,1):0,bTip=pour?envelope(pourT,.13,.36,.71,.90):0;
    const yaw=Math.atan2(cupRest[0]-bowlRest[0],cupRest[2]-bowlRest[2]), bPitch=.97*bTip;
    bowl.position.set(bowlRest[0]+.185*bLift*Math.sin(yaw),bowlRest[1]+.249*bLift,bowlRest[2]+.185*bLift*Math.cos(yaw));
    bowl.rotation.set(bPitch,yaw,0,'YXZ');
    tip.set(0,.120,-.003-.012*bTip).applyQuaternion(bowl.quaternion).add(bowl.position);
    lid.position.set(mix(lidRest[0],tip.x,cover),mix(lidRest[1],tip.y,cover)+Math.sin(cover*Math.PI)*.088,mix(lidRest[2],tip.z,cover));
    lid.rotation.set(bPitch*cover-.093*bTip,yaw,0,'YXZ');
    const sip=drink?envelope(drinkT,0,.26,.75,1):0, tilt=drink?.87*envelope(drinkT,.22,.42,.67,.83):0;
    const cyaw=drink?Math.atan2(drinkTarget.x-cupRest[0],drinkTarget.z-cupRest[2]):0;
    cup.position.set(mix(cupRest[0],drinkTarget.x,sip),mix(cupRest[1],drinkTarget.y,sip),mix(cupRest[2],drinkTarget.z,sip));cup.rotation.set(tilt,cyaw,0,'YXZ');
    const filled=state.phase==='infused'?1:steep?smooth(e,1.05,1.72):pour?1-smooth(pourT,.27,.77):0;
    const inCup=state.phase==='served'?1:pour?smooth(pourT,.27,.77):drink?1-smooth(drinkT,.35,.70):0;
    liquor.color.copy(waterTint).lerp(colour.setHex(recipe?.colour??0xc7bd84),smooth(teaProgress,0,.90));
    bowlLiquid.update(filled,bPitch);cupLiquid.update(inCup,tilt);
    const wet=steep&&e>=1.05&&e<=1.72,decant=pour&&pourT>=.27&&pourT<=.77;stream.mesh.visible=wet||decant;
    if(wet){tip.set(TEA_SPOUT_TIP.x*1.12,TEA_SPOUT_TIP.y*1.22,0).applyQuaternion(kettle.root.quaternion).add(kettle.root.position);
      streamFinish.color.copy(waterTint);stream.update(tip,bowl.position.x,bowl.position.y+BOWL*bowlLiquid.uprightLevel(),bowl.position.z,.56*kTilt);
    }else if(decant){tip.set(0,.0565*BOWL,.044*BOWL).applyQuaternion(bowl.quaternion).add(bowl.position);
      streamFinish.color.copy(liquor.color);stream.update(tip,cup.position.x,cup.position.y+CUP*cupLiquid.uprightLevel(),cup.position.z,bPitch);
    }
    steam.visible=steep&&e>1.28;if(steam.visible){steam.position.set(bowl.position.x+.04,bowl.position.y+.125,bowl.position.z+.018);steam.rotation.y=e*.65;}
  };
  update();return {root,update};
}

import * as THREE from 'three';
import type { TeaRoomState } from './villaTeaRoom.js';
import { TEA_TASTING_DOSE as dose, TEA_INFUSION_PULSE, TEA_WATER_PULSE, teaIssued, teaFlightTime, teaLevelForVolume, teaEase } from './villaTeaLiquorPhysics.js';
import { teaLiquorFinish, teaLiquorSurface, teaImpactOffset } from './villaTeaLiquorSurface.js';
import { teaLiquorJet } from './villaTeaLiquorJet.js';
export { sampleTeaDecant, sampleTeaSip, TEA_GAIWAN_OUTLET, TEA_TASTING_SCALE, type TeaDecantSample } from './villaTeaLiquorPhysics.js';

/** The service has a single owner/game clock. Both shells are direct children
 * of the table root, uniformly scaled, with +X pitch after their heading. The
 * caller supplies the two measured outlet positions in root-local metres. */
export function createTeaRoomLiquor(root: THREE.Object3D, bowl: THREE.Object3D, cup: THREE.Object3D) {
  const fill=teaLiquorFinish('tea-room/infusion'), pour=teaLiquorFinish('tea-room/pouring-water-or-infusion',true);
  const source=teaLiquorSurface(bowl,'tea-room/bowl-liquor',fill), receiver=teaLiquorSurface(cup,'tea-room/cup-liquor',fill), jet=teaLiquorJet(root,bowl,pour);
  const water=new THREE.Color(0xd8e4dd), dye=new THREE.Color();
  let phase: TeaRoomState['phase']|undefined, elapsed=-1, hex=-1, progress=-1;
  function update(state: Readonly<TeaRoomState>, colour: number, steepProgress: number, kettleTip: THREE.Vector3, bowlTip: THREE.Vector3) {
    const t=state.elapsed;
    if(phase===state.phase && elapsed===t && hex===colour && progress===steepProgress)return;
    phase=state.phase;elapsed=t;hex=colour;progress=steepProgress;
    const wet=phase==='steeping',decant=phase==='pouring', pulse=wet?TEA_WATER_PULSE:decant?TEA_INFUSION_PULSE:undefined;
    fill.color.copy(water).lerp(dye.setHex(colour),wet?teaEase(steepProgress,.04,.88):1);
    pour.color.copy(wet?water:fill.color);
    const pot=wet?bowl:cup, tip=wet?kettleTip:bowlTip;
    let bv=phase==='infused'?dose:0, cv=phase==='served'?dose:phase==='drinking'?dose*(1-teaEase(t,.99,1.84)):0;
    if(decant)bv=dose-teaIssued(TEA_INFUSION_PULSE,t);
    let flight=0, impact=-Infinity, lx=0,lz=0,tx=pot.position.x,tz=pot.position.z;
    const down=wet?.68:1.19;
    if(pulse && t>pulse.last+.55+teaFlightTime(tip.y-pot.position.y-.009*pot.scale.x,down)){
      // The settled infusion continues to take up colour; nothing moves.
      if(wet)bv=dose;else cv=dose;
    }else if(pulse && t>pulse.bead){
      const scale=pot.scale.x, dx=tip.x-tx,dz=tip.z-tz, reach=Math.hypot(dx,dz), offset=Math.min(reach,wet?.0055:.0038);
      const x=reach?offset*dx/reach:0,z=reach?offset*dz/reach:0,yaw=pot.rotation.y;
      lx=(x*Math.cos(yaw)-z*Math.sin(yaw))/scale;lz=(x*Math.sin(yaw)+z*Math.cos(yaw))/scale;tx+=x;tz+=z;
      // Solve the retarded time against the rising, locally depressed receiving
      // surface. The first bead has to fall before any volume can be in the cup.
      let arrived=teaIssued(pulse,t,true);
      for(let i=0;i<4;i++){
        const h=teaLevelForVolume(arrived,scale,0)*scale, y=pot.position.y+h+teaImpactOffset(pulse,impact,0,0,h-.009*scale);
        flight=teaFlightTime(tip.y-y,down);impact=t-flight;arrived=teaIssued(pulse,impact,true);
      }
      if(wet)bv=arrived;else cv=arrived;
    }
    const bl=teaLevelForVolume(bv,bowl.scale.x,bowl.rotation.x), cl=teaLevelForVolume(cv,cup.scale.x,cup.rotation.x);
    source.update(bv,bl,bowl.rotation.x,wet?pulse:undefined,impact,lx,lz);
    receiver.update(cv,cl,cup.rotation.x,decant?pulse:undefined,impact,lx,lz);
    jet.update(pulse,t,tip,tx,tz,flight,down,decant);
  }
  return {update};
}

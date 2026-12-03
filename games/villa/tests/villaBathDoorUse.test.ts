import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { createVillaBathDoors, createVillaBathDoorModel, advanceVillaBathDoors, type VillaBathDoorId } from '../src/villaBathDoors.js';
import { BATH_DOOR_IDS, VILLA_BATH_OPENINGS, bathHallPlate } from '../src/villaBathDoorLayout.js';
import { resolveBathDoorUse } from '../src/villaBathDoorUse.js';
import { VillaScene } from '../src/villaScene.js';
import { VillaModelBuilder } from '../src/villaModel.js';
import { fitRoomLining, roomFinishes } from '../src/villaRoomLining.js';
import { VILLA_WALL_COLLIDERS, nearestVillaHotspot, type VillaPosition } from '../src/villaWorld.js';

const root=new THREE.Group(), doors=createVillaBathDoorModel(root), builder=new VillaModelBuilder(root,'mounted controls');
fitRoomLining(builder,roomFinishes());builder.finish();root.updateMatrixWorld(true);
afterAll(()=>{const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>(),ts=new Set<THREE.Texture>();root.traverse(n=>{if(n instanceof THREE.Mesh){gs.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])ms.add(m);}});gs.forEach(g=>g.dispose());ms.forEach(m=>{for(const x of Object.values(m))if(x instanceof THREE.Texture)ts.add(x);m.dispose();});ts.forEach(t=>t.dispose());});
const feet=(x:number,z:number,y=3.6):VillaPosition=>({x,y,z});
const from=(p:VillaPosition,to:VillaPosition,eye:number)=>{
  const dx=to.x-p.x,dz=to.z-p.z,dy=to.y-p.y-eye;return {yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))};
};
const hitAt=(a:VillaPosition,b:VillaPosition)=>{const start=new THREE.Vector3(a.x,a.y,a.z),dir=new THREE.Vector3(b.x,b.y,b.z).sub(start);return new THREE.Raycaster(start,dir.clone().normalize(),0,dir.length()+.04).intersectObject(root,true)[0];};

describe('both sides of the telescoping privacy doors',()=>{
  for(const which of BATH_DOOR_IDS)it(`${which}: E/Use can reach actual hardware instead of an empty doorway`,()=>{
    const s=createVillaBathDoors(),o=VILLA_BATH_OPENINGS[which],h=bathHallPlate(which);
    for(const open of [false,true]){
      s[which]=open;advanceVillaBathDoors(s,2);doors.update(s);root.updateMatrixWorld(true);
      for(const inside of [false,true])for(const eye of [.90,1.65]){
        const side=inside?o.swing:-o.swing,z=open?o.z0-.54:(o.z0+o.z1)/2;
        const p=feet(o.x+side*(open&&!inside&&which==='east' ? .65 : 1.02),z),look=from(p,{x:o.x,y:h.y,z},eye);
        const old=nearestVillaHotspot(p),t=resolveBathDoorUse(p,s,old,look.yaw,look.pitch,eye);
        if(open)expect(old?.id).not.toBe(`bath-door-${which}`);
        expect(t?.id).toBe(`bath-door-${which}`);expect(t!.zh).toBe(`${open?'关闭':'打开'}浴室${which==='west'?'西':'东'}门`);
        const a=t!.anchor!,origin={...p,y:p.y+eye};expect(a.y).toBeCloseTo(4.71,10);
        const camera=new THREE.PerspectiveCamera(64,390/844,.065,100);camera.position.set(origin.x,origin.y,origin.z);camera.lookAt(a.x,a.y,a.z);camera.updateMatrixWorld();
        const badge=VillaScene.prototype.projectInteraction.call({camera,colliders:[...VILLA_WALL_COLLIDERS,...doors.colliders]},a,390,844);
        expect(badge?.x).toBeCloseTo(195,4);expect(badge?.y).toBeCloseTo(422,4);
        const hit=hitAt(origin,a);expect(hit).toBeDefined();expect(hit!.point.distanceTo(new THREE.Vector3(a.x,a.y,a.z))).toBeLessThan(.003);
        if(open&&!inside){expect(a.z).toBe(h.z);expect(hit!.object.name).toContain('mounted controls');}
        else {expect(hit!.object.parent?.parent?.name).toMatch(new RegExp(`bath-door-${which}-`));}
      }
    }
  });
  it('does not interact through the wrong wall or floor, or steal the sofa when the visitor faces it',()=>{
    const s=createVillaBathDoors();s.east=true;advanceVillaBathDoors(s,2);
    for(const p of [feet(14,-4.69),feet(17.9,-7.5),feet(15.9,-4.69,0),feet(18,-4.55,7.2)]){
      const b=nearestVillaHotspot(p);expect(resolveBathDoorUse(p,s,b,-Math.PI/2,0,1.65)).toBe(b);
    }
    const p=feet(17.65,-4.69),other=nearestVillaHotspot(p)!;expect(other.id).toBe('sofa-library-west');
    const wall=bathHallPlate('east'),toward=from(p,wall,1.65),away=from(p,{...other,y:4.35},1.65);
    expect(resolveBathDoorUse(p,s,other,toward.yaw,toward.pitch,1.65)?.id).toBe('bath-door-east');
    expect(resolveBathDoorUse(p,s,other,away.yaw,away.pitch,1.65)?.id).toBe(other.id);
  });
  it('reports a stopped close only while the visitor actually obstructs the sweep; keeps the command until clear',()=>{
    const s=createVillaBathDoors(),stop={closing:null as VillaBathDoorId|null};s.west=true;advanceVillaBathDoors(s,2);s.west=false;
    const occupant={position:feet(8.18,-4.8)};advanceVillaBathDoors(s,2,occupant,stop);expect(stop.closing).toBe('west');const held=s.progressW;expect(held).toBeGreaterThan(0);expect(held).toBeLessThan(1);
    advanceVillaBathDoors(s,1/60,occupant,stop);expect([stop.closing,s.progressW,s.west]).toEqual(['west',held,false]);
    occupant.position=feet(6.8,-4.8);advanceVillaBathDoors(s,2,occupant,stop);expect([stop.closing,s.progressW,s.west]).toEqual([null,0,false]);
  });
});

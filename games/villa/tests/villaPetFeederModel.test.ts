import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createVillaPetFeederModel } from '../src/villaPetFeederModel';
import { VILLA_PET_FEEDER_SITES as sites } from '../src/villaPetFeederLayout';
import { VillaPetFeeders } from '../src/villaPetFeeders';
import type { VillaLifeMoment } from '../src/villaHouseClock';

const t=(minute:number,dayKey=400):VillaLifeMoment=>({mode:'custom',dayKey,minute,discontinuity:0});
const scenes: THREE.Scene[]=[];
function makeModel() {
  const scene=new THREE.Scene();scenes.push(scene);const model=createVillaPetFeederModel(scene),f=new VillaPetFeeders(null);
  const inst=(n:string)=>scene.getObjectByName(`pet-feeders/${n}`) as THREE.InstancedMesh;
  const pile=(i:number)=>scene.getObjectByName(`pet-feeders/${sites[i].id}/serving`)!;
  const update=(time:number)=>{model.update(f,time);scene.updateMatrixWorld(true);};
  update(0);return { scene,f,update,model,inst,pile };
}
afterEach(()=>{for(const s of scenes.splice(0)){
  const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>();s.traverse(o=>{
    if(o instanceof THREE.InstancedMesh)o.dispose();
    if(o instanceof THREE.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);}
  });gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());s.clear();
}});
const matrix=(m:THREE.InstancedMesh,i:number)=>{const q=new THREE.Matrix4();m.getMatrixAt(i,q);return q;};
const pos=(m:THREE.InstancedMesh,i:number)=>new THREE.Vector3().setFromMatrixPosition(matrix(m,i));
function ray(obj:THREE.Object3D,xyz:[number,number,number],direction:[number,number,number]) {
  return new THREE.Raycaster(new THREE.Vector3(...xyz), new THREE.Vector3(...direction)).intersectObject(obj,true)[0]?.point;
}
function topAt(obj:THREE.Object3D,x:number,z:number) {return ray(obj,[x,1.5,z],[0,-1,0])?.y??-Infinity;}

describe('physical metered food stations, without DOM, WebGL or screenshot metadata',()=>{
  it('rays meet open dishes, continuous folded discharge chutes, clear jars and sealed lidded hoppers at actual metre locations',()=>{
    const {scene,inst}=makeModel(),fixed=scene.getObjectByName('pet-feeders/fixtures')!,jars=scene.getObjectByName('pet-feeders/feeder-clear-canisters')!;
    for(const s of sites){
      const {x,y,z}=s.bowl, r=s.bowlRadius;
      const inside=topAt(fixed,x,z),rim=topAt(fixed,x+r*.968,z);
      expect(inside,s.id).toBeCloseTo(y-.028,3);expect(rim-inside,s.id).toBeGreaterThan(.026);
      const near=topAt(fixed,x,z+.058),middle=topAt(fixed,x,z+.139),back=topAt(fixed,x,z+.238);
      expect(near,s.id).toBeGreaterThan(rim+.065);expect(middle).toBeGreaterThan(near+.020);expect(back).toBeGreaterThan(middle+.020);
      const slot=ray(fixed,[x,y+.196,z],[0,0,1]);expect(slot?.z,s.id).toBeCloseTo(z+.298,2);
      const jarFront=ray(jars,[x,s.binBottom+s.binHeight*.5,z],[0,0,1]);
      expect(jarFront?.z,s.id).toBeCloseTo(z+s.binZ-s.binRadius*.985,2);
      const lid=topAt(fixed,x+s.binRadius*.72,z+s.binZ);expect(lid,s.id).toBeGreaterThan(s.binBottom+s.binHeight+.015);
      expect(lid).toBeLessThan(.83);expect(topAt(inst('visible-bin-levels'),x,z+s.binZ)).toBeLessThan(lid-.028);
      // Feed/muzzle is in the open eating area, not inside the bin/wheel/enclosure.
      expect(topAt(fixed,s.bowl.approachX,s.bowl.approachZ)).toBe(-Infinity);
    }
  });
  it('keeps two covered hay racks full of individual physical blades at the mouth even with empty bowls and automatic off',()=>{
    const {f,inst,scene,update}=makeModel();f.advance(t(658));f.setEnabled(false);f.advance(t(659));update(2);
    const hay=inst('loose-hay'),fixed=scene.getObjectByName('pet-feeders/fixtures')!;
    expect(hay.count).toBe(2);expect(hay.geometry.getAttribute('position').count).toBeGreaterThan(600);
    for(let i=0;i<2;i++) {
      const site=sites.filter(s=>s.hay)[i], mouth=site.hay!,m=matrix(hay,i),positions=hay.geometry.getAttribute('position');
      const tip=new THREE.Vector3(),target=new THREE.Vector3(mouth.x,mouth.y,mouth.z);let close=0,farUp=0;
      for(let j=0;j<positions.count;j++){tip.fromBufferAttribute(positions,j).applyMatrix4(m);
        if(tip.distanceTo(target)<.093)close++;if(tip.z>mouth.z+.36&&tip.y>mouth.y+.055)farUp++;}
      expect(close,site.id).toBeGreaterThan(10);expect(farUp).toBeGreaterThan(90);
      const roof=topAt(fixed,mouth.x,mouth.z+.30);expect(roof).toBeGreaterThan(.41);expect(roof).toBeLessThan(.47);
    }
    const old=matrix(hay,1),served=f.offer('rabbit',true)!;expect(f.take('rabbit',served)).toBe(true);update(2);
    expect(matrix(hay,0).elements[5]).toBeCloseTo(.72);expect(matrix(hay,1).equals(old)).toBe(true);expect(hay.visible).toBe(true);
    f.advance(t(689));update(5);expect(matrix(hay,0).elements[5]).toBeCloseTo(1);
  });
  it('shows the actual stock falling, moving meter and stream over the metal tray, then independent settled edible food',()=>{
    const {f,scene,update,inst,pile}=makeModel(),bin=inst('visible-bin-levels'),wheels=inst('meter-wheels'),stream=inst('metered-stream');
    const rat=sites.findIndex(s=>s.id==='parrot'),blue=sites.findIndex(s=>s.id==='parrot-blue'),site=sites[rat];
    const oldTop=topAt(bin,site.bowl.x,site.bowl.z+site.binZ),start=matrix(wheels,rat),dogWheel=matrix(wheels,0);
    expect(pile(rat).visible).toBe(false);expect(stream.count).toBe(0);
    f.advance(t(419),8);update(8);f.advance(t(420),10);update(10.20);
    expect(stream.count).toBeGreaterThanOrEqual(4);expect(pile(rat).visible).toBe(false);
    const k=pos(stream,0);expect(k.z).toBeGreaterThan(site.bowl.z+.03);expect(k.z).toBeLessThan(site.bowl.z+.19);expect(k.y).toBeGreaterThan(site.bowl.y+.08);
    expect(matrix(wheels,rat).equals(start)).toBe(false);expect(matrix(wheels,0).equals(dogWheel)).toBe(true); // Only the two bird meters turn.
    const v=stream.instanceMatrix.version,geometry=matrix(stream,0).elements.slice();update(10.20);update(9);expect(matrix(stream,0).elements).toEqual(geometry);
    expect(stream.instanceMatrix.version).toBe(v); // CCTV or redrawing an older frame does not advance/re-upload.
    const after=topAt(bin,site.bowl.x,site.bowl.z+site.binZ);expect(oldTop-after).toBeCloseTo((site.binHeight-.027)/8,3);
    update(10.52);expect(pile(rat).visible).toBe(true);expect(pile(rat).scale.x).toBeLessThan(1);
    update(11.1);expect(stream.count).toBe(0);expect(pile(rat).scale.x).toBe(1);expect(pile(blue).visible).toBe(true);
    const inside=topAt(scene.getObjectByName('pet-feeders/fixtures')!,site.bowl.x,site.bowl.z),edible=topAt(pile(rat),site.bowl.x,site.bowl.z);
    expect(edible).toBeGreaterThan(inside+.006);expect(edible).toBeCloseTo(site.bowl.y,1);
    expect(f.take('parrot',f.offer('parrot')!)).toBe(true);update(11.1);
    expect(pile(rat).visible).toBe(false);expect(pile(blue).visible).toBe(true);expect(topAt(bin,site.bowl.x,site.bowl.z+site.binZ)).toBeCloseTo(after);
    f.refill();update(11.1);expect(topAt(bin,site.bowl.x,site.bowl.z+site.binZ)).toBeCloseTo(oldTop);expect(stream.count).toBe(0);
  });
  it('does not replay a restored/old off-camera serving; resets just the absolute animation epoch on soft restart',()=>{
    const {model,inst,pile}=makeModel(),store=new Map<string,string>();const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v);}};
    const f=new VillaPetFeeders(storage);f.advance(t(449),5);f.advance(t(450),6);
    model.update(f,650);expect(inst('metered-stream').count).toBe(0);expect(pile(0).visible).toBe(true);
    const restored=new VillaPetFeeders(storage);restored.advance(t(465),0);model.update(restored,0);
    expect(inst('metered-stream').count).toBe(0);expect(pile(0).visible).toBe(true);expect(pile(1).visible).toBe(false);
    restored.advance(t(959),50);restored.advance(t(960),51);model.update(restored,51.19);expect(inst('metered-stream').count).toBeGreaterThan(0);
    restored.resync();restored.advance(t(961),0);model.update(restored,0);expect(inst('metered-stream').count).toBe(0);
    expect(pile(2).visible).toBe(true);restored.advance(t(1094),1);restored.advance(t(1095),2);model.update(restored,2.19);
    expect(inst('metered-stream').count).toBeGreaterThan(0);expect(pos(inst('metered-stream'),0).x).toBeCloseTo(sites[1].bowl.x,1);
  });
  it('batches the permanent installation and moving hardware without runtime textures, lights, timers or per-grain draws',()=>{
    const {scene,inst}=makeModel();let objects=0,visible=0,tri=0;const materials=new Set<THREE.Material>();
    scene.traverse(o=>{expect(o).not.toBeInstanceOf(THREE.Light);if(!(o instanceof THREE.Mesh))return;objects++;
      const g=o.geometry;tri+=(g.index?.count??g.getAttribute('position').count)/3*(o instanceof THREE.InstancedMesh?o.count:1);
      for(const m of Array.isArray(o.material)?o.material:[o.material]) {materials.add(m);expect(m.map??null).toBeNull();}
      const p=g.getAttribute('position');for(let i=0;i<p.count;i++) if(!Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)))throw Error(o.name);
    });scene.traverseVisible(o=>{if(o instanceof THREE.Mesh)visible++;});
    expect(objects).toBeLessThanOrEqual(13);expect(visible).toBeLessThanOrEqual(6);expect(tri).toBeLessThan(36000);expect(materials.size).toBe(5);
    expect(inst('loose-hay').castShadow||inst('visible-bin-levels').castShadow||inst('meter-wheels').castShadow||inst('metered-stream').castShadow).toBe(false);
  });
});

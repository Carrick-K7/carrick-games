import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { chartMillStock } from './villaMillFinish.js';
import { chartBrass } from './villaFurnitureFinish.js';
import { dress } from './villaUpholsteryFinish.js';
import { upright,type SeatFinish } from './villaChairFrame.js';
import type { ChairPattern } from './villaChairCover.js';
import type { FurnitureKit } from './villaFurnitureForms.js';

/** Group the six chairs in the kitchen and the three upstairs by finish.
 * Switch the matched planes together. The made beds and outdoor furniture
 * keep their own separate production meshes. */
function floorSet(root:THREE.Object3D,stock:VillaCloseStock,m:FurnitureKit['m'],cloth:THREE.Material,tier:string){
  const finish={oak:m.oak,walnut:m.walnut,ferrule:m.brass,felt:m.dark,cover:cloth};
  const sites:THREE.Box3[]=[],batch=new VillaCloseStock(sites,.0048);
  const pieces=new Map<SeatFinish,THREE.BufferGeometry[]>();
  function place(frame:THREE.Matrix4,pattern:ChairPattern){
    const p=new THREE.Vector3().setFromMatrixPosition(frame);
    const arm=pattern==='reading',stool=pattern==='rush-stool';
    const seed=Math.sin(9.27*p.x+18.73*p.z);
    const dye=stool?'#cec6b4':arm?'#d8cdb5':'#838e7f';
    const cut=arm||stool?'flax':'velvet';
    const tint=new THREE.Color(dye).multiplyScalar(1+.022*seed);
    sites.push(new THREE.Box3(new THREE.Vector3(-.325,0,-.29),new THREE.Vector3(.325,stool?.8:1.08,.377)).applyMatrix4(frame));
    function make(fine:boolean){
      let part=Math.round(637*seed);
      upright((key,raw)=>{
        let piece=raw.index?raw.toNonIndexed():raw;
        if(piece!==raw)raw.dispose();
        if(key==='cover')piece=dress(piece,cut,tint);
        if(key==='ferrule')chartBrass(piece);
        if(key==='walnut'||key==='oak')chartMillStock(piece,key,true,part++,true);
        piece.applyMatrix4(frame);
        if(batch.collect(finish[key],piece))return;
        const list=pieces.get(key);
        if(list)list.push(piece);else pieces.set(key,[piece]);
      },pattern,fine,arm?.026:0,seed*5.3);
    }
    batch.model(()=>make(false),()=>make(true));
  }
  function complete(measure:(piece:THREE.BufferGeometry)=>void){
    for(const [key,list] of pieces){
      for(const piece of list)measure(piece);
      const g=mergeGeometries(list,false);
      if(!g)throw Error('Mismatched chair profiles '+key);
      g.userData.villaRigidBatch=true;
      g.computeBoundingSphere();
      const mesh=new THREE.Mesh(g,finish[key]);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.name='joinery/seats-'+tier+'-'+key;
      root.add(mesh);
      batch.bind(mesh,finish[key],list);
      for(const piece of list)piece.dispose();
    }
    pieces.clear();
    stock.include(batch);
  }
  return {place,complete};
}

export function chairStock(root:THREE.Object3D,stock:VillaCloseStock,m:FurnitureKit['m'],cloth:THREE.Material){
  const dining=floorSet(root,stock,m,cloth,'dining'),upper=floorSet(root,stock,m,cloth,'upper');
  return {
    place(frame:THREE.Matrix4,pattern:ChairPattern){
      (frame.elements[13]<3?dining:upper).place(frame,pattern);
    },
    complete(measure:(piece:THREE.BufferGeometry)=>void){
      dining.complete(measure);upper.complete(measure);
    }
  };
}

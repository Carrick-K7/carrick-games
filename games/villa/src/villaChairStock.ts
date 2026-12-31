import { cutFaces, measureStock, placeStock } from './villaGeometryAssembly.js';
import { footBench,type Bench } from './villaQuietBench.js';
import type { SeatFitting } from './villaSeatCording.js';
import { VILLA_BEDROOM_LAYOUT } from './villaBedroomLayout.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { chartMillStock } from './villaMillFinish.js';
import { chartBrass } from './villaFurnitureFinish.js';
import { dress } from './villaUpholsteryFinish.js';
import { upright,type SeatFinish,type Upright } from './villaChairFrame.js';
import type { ChairPattern } from './villaChairCover.js';
import type { FurnitureKit } from './villaFurnitureForms.js';

/** Group the six chairs in the kitchen and the three chairs and two benches upstairs by finish.
 * Switch the matched planes together. The made beds and outdoor furniture
 * keep their own separate production meshes. */
function floorSet(root:THREE.Object3D,stock:VillaCloseStock,m:FurnitureKit['m'],cloth:THREE.Material,tier:string){
  const finish={oak:m.oak,walnut:m.walnut,ferrule:m.brass,felt:m.dark,cover:cloth};
  const sites:THREE.Box3[]=[],batch=new VillaCloseStock(sites,.0048);
  const pieces=new Map<SeatFinish,THREE.BufferGeometry[]>();
  function place(frame:THREE.Matrix4,pattern:ChairPattern|{which:Bench,trim:SeatFitting},edge?:SeatFitting){
    const bench=typeof pattern==='object'?pattern:null;
    const p=new THREE.Vector3().setFromMatrixPosition(frame);
    const arm=pattern==='reading',stool=pattern==='rush-stool';
    const seed=Math.sin(9.27*p.x+18.73*p.z);
    const dye=bench?(bench.which==='master'?'#cfc1aa':'#afb3a2'):stool?'#cec6b4':arm?'#d8cdb5':'#838e7f';
    const cut=arm||stool||bench?'flax':'velvet';
    const tint=new THREE.Color(dye).multiplyScalar(1+.022*seed);
    if(bench){
      const {width:w,depth:d}=VILLA_BEDROOM_LAYOUT[bench.which].bench;
      sites.push(new THREE.Box3(new THREE.Vector3(-w*.5,0,-d*.5),new THREE.Vector3(w*.5,.54,d*.5)).applyMatrix4(frame));
    }else sites.push(new THREE.Box3(new THREE.Vector3(-.325,0,-.29),new THREE.Vector3(.325,stool?.8:1.08,.377)).applyMatrix4(frame));
    function make(fine:boolean){
      let part=Math.round(637*seed);
      const add:Upright=(key,raw,label)=>{
        if(fine&&bench&&label==='cushion')bench.trim.pin(raw,'flax',tint,0,0,0,0,0,0);
        if(edge&&fine&&label==='seat')edge.pin(raw,cut,tint,0,0,0,0,0,0);
        let piece=raw.index?cutFaces(raw):raw;
        if(piece!==raw)raw.dispose();
        if(key==='cover')piece=dress(piece,cut,tint);
        if(key==='ferrule')chartBrass(piece);
        if(key==='walnut'||key==='oak')chartMillStock(piece,key,true,part++,true);
        placeStock(piece,frame);
        if(batch.collect(finish[key],piece))return;
        const list=pieces.get(key);
        if(list)list.push(piece);else pieces.set(key,[piece]);
      };
      if(typeof pattern==='object')footBench(add,pattern.which,fine,seed*5.3);
      else upright(add,pattern,fine,arm?.026:0,seed*5.3);
    }
    batch.model(()=>make(false),()=>make(true));
  }
  function complete(measure:(piece:THREE.BufferGeometry)=>void){
    for(const [key,list] of pieces){
      for(const piece of list)measure(piece);
      const g=mergeGeometries(list,false);
      if(!g)throw Error('Mismatched chair profiles '+key);
      g.userData.villaRigidBatch=true;
      measureStock(g,false);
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
    place(frame:THREE.Matrix4,pattern:ChairPattern,edge?:SeatFitting){
      (frame.elements[13]<3?dining:upper).place(frame,pattern,edge);
      edge?.hang();
    },
    bench(frame:THREE.Matrix4,which:Bench,trim:SeatFitting){
      upper.place(frame,{which,trim});
      trim.hang();
    },
    complete(measure:(piece:THREE.BufferGeometry)=>void){
      dining.complete(measure);upper.complete(measure);
    }
  };
}

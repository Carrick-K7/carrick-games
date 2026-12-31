import { cutFaces, measureStock, placeStock } from './villaGeometryAssembly.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { chartMillStock, tagMillMaterial } from './villaMillFinish.js';
import { chartBrass } from './villaFurnitureFinish.js';
import { occasionalTable, type Piece, type Timber } from './villaTablemaker.js';
import type { FurnitureKit } from './villaFurnitureForms.js';

const materials:readonly Piece[]=['oak','walnut','satin','pad'];
function wax(m:THREE.MeshStandardMaterial,stock:Timber) {
  const surface=new THREE.MeshPhysicalMaterial({
    name:'salon/rubbed-'+stock,map:m.map,color:m.color,roughness:m.roughness,
    ior:1.47,clearcoat:stock==='oak'?.14:.245,clearcoatRoughness:stock==='oak'?.334:.231
  });
  tagMillMaterial(surface,stock);
  return surface;
}

/** Use the same floor survey for the shadow casters and the robot. Only
 * the wool is compressed (under two millimetres at a loaded foot). */
export function salonTables(root:THREE.Object3D,details:VillaCloseStock,m:FurnitureKit['m']){
  const finishes={oak:wax(m.oak,'oak'),walnut:wax(m.walnut,'walnut'),satin:m.brass,pad:m.dark};
  const sites:THREE.Box3[]=[];
  const pieces=new Map<Piece,THREE.BufferGeometry[]>();
  const profiles=new VillaCloseStock(sites,.0052);
  function place(frame:THREE.Matrix4,w:number,d:number,h:number,wood:Timber,floor:number,matched=false) {
    const centre=new THREE.Vector3().setFromMatrixPosition(frame);
    const serial=Math.round(173*centre.x+273*centre.z+34*centre.y);
    sites.push(new THREE.Box3(new THREE.Vector3(-w/2,floor,-d/2),new THREE.Vector3(w/2,h,d/2)).applyMatrix4(frame));
    function make(fine:boolean){
      let order=serial;
      occasionalTable((raw,part)=>{
        const g=raw.index?cutFaces(raw):raw;
        if(g!==raw)raw.dispose();
        if(part==='satin')chartBrass(g);
        if(part==='walnut'||part==='oak')chartMillStock(g,part,true,order++,true);
        placeStock(g,frame);
        if(profiles.collect(finishes[part],g))return;
        let set=pieces.get(part);
        if(!set){set=[];pieces.set(part,set);}
        set.push(g);
      },w,d,h,floor,wood,fine,serial*.00713,matched);
    }
    profiles.model(()=>make(false),()=>make(true));
  }
  function finish(measure:(geometry:THREE.BufferGeometry)=>void) {
    for(const part of materials){
      const set=pieces.get(part)!;
      const g=mergeGeometries(set,false);
      g.userData.villaRigidBatch=true;
      measureStock(g,false);
      measure(g);
      const mesh=new THREE.Mesh(g,finishes[part]);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.name='salon/table-'+part;
      root.add(mesh);
      profiles.bind(mesh,finishes[part],set);
      for(const cut of set)cut.dispose();
    }
    pieces.clear();
    details.include(profiles);
  }
  return {place,finish,finishes};
}

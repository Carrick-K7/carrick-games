import * as THREE from 'three';
import { villaFlightGroundHeight } from './villaDownlandRelief.js';
import { VILLA_PASTURE_BLOOM_DRIFTS as drifts, VILLA_PASTURE_FORMS as forms, pastureDriftPlants, type PasturePlant, type PastureForm } from './villaPastureBloomsLayout.js';
import { pasturePlantGeometry } from './villaPastureBloomsPlants.js';

export const VILLA_BLOOM_RIPARIAN_RESERVE=12;
// The largest splayed crown is under a metre in plan even at maximum scale.
// Include it when checking the inset, not just the centre of its buried collar.
const reserve=VILLA_BLOOM_RIPARIAN_RESERVE+1, rootDepth=.015;
const spring=new THREE.Color(1,1,1),hay=new THREE.Color(1.01,.91,.77);
/** A static, mixed, rooted field outside the fence. One instanced draw per
 * botanical form per slope (maximum nine); the open gaps between slopes do
 * NOT inflate their culling spheres. The last vertex and both sides of every
 * bract are finite fixed world geometry. No new lights, maps or frame hook. */
export function createVillaPastureBlooms(parent:THREE.Object3D,bankClearance:(x:number,z:number)=>number,groundY= villaFlightGroundHeight) {
  const root=new THREE.Group();root.name='villa-pasture-blooms';parent.add(root);
  const stands = {west:[] as PasturePlant[],north:[] as PasturePlant[],east:[] as PasturePlant[]};
  drifts.forEach((p,id)=>{
    // Distance to a polygonal boundary is 1-Lipschitz: a whole surveyed
    // ellipse may be admitted in one test. A near/winding river still gets
    // the precise per-plant inset. Nothing is shifted to an invented height.
    const envelope=Math.hypot(p.rx*1.15,p.rz*1.51),clear=bankClearance(p.x,p.z)>envelope+reserve;
    for(const plant of pastureDriftPlants(id))if(clear || bankClearance(plant.x,plant.z)>reserve)stands[p.patch].push(plant);
  });
  const geometry=new Map<PastureForm,THREE.BufferGeometry>();let material:THREE.MeshStandardMaterial|undefined;
  const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0),p=new THREE.Vector3(),scale=new THREE.Vector3(),tint=new THREE.Color();
  for(const patch of ['west','north','east'] as const)for(const form of forms){
    const plants=stands[patch].filter(v=>v.form===form);if(!plants.length)continue;
    let g=geometry.get(form);if(!g)geometry.set(form,g=pasturePlantGeometry(form));
    if(!material){material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.98,metalness:0,side:THREE.DoubleSide});material.name='pasture-blooms/matte-dyed-florets-and-stems';}
    const mesh=new THREE.InstancedMesh(g,material,plants.length);mesh.name=`pasture-blooms/${patch}/${form}`;
    plants.forEach((plant,i)=>{
      p.set(plant.x,groundY(plant.x,plant.z)-rootDepth,plant.z);q.setFromAxisAngle(up,plant.yaw);
      scale.set(plant.scale*plant.breadth,plant.scale,plant.scale*plant.breadth);mesh.setMatrixAt(i,matrix.compose(p,q,scale));
      mesh.setColorAt(i,tint.copy(spring).lerp(hay,plant.dry).multiplyScalar(.88+.12*plant.scale));
    });
    mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true;mesh.matrixAutoUpdate=false;
    mesh.computeBoundingBox();mesh.computeBoundingSphere();root.add(mesh);
  }
  return root;
}

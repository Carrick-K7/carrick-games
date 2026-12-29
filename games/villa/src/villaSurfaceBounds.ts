import * as THREE from 'three';

type Hook = THREE.Material['onBeforeCompile'];
const installed = new WeakMap<THREE.Material, Hook>();

/** These treatments add varyings or change fragment lighting. Neither their
 * vertex transforms nor positions differ from the stock mesh. A wrapping
 * finish may only build on an equally known hook on this very material. */
export function finishKeepsBounds(material: THREE.Material) {
  return material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile ||
    (installed.has(material) && installed.get(material) === material.onBeforeCompile);
}

export function installSurfaceFinish(material: THREE.Material, finish: Hook) {
  if (finishKeepsBounds(material)) installed.set(material, finish);
  else installed.delete(material);
  material.onBeforeCompile = finish;
}

// Position preservation alone is insufficient for welding. These finishes
// have also been checked to read only attributes (never gl_VertexID). Keep
// the proof on each material, and only for the exact hook that was installed.
const tuples=new WeakMap<THREE.Material, Hook>();
export function finishUsesTuples(material:THREE.Material){
  return material.onBeforeCompile===THREE.Material.prototype.onBeforeCompile ||
    (tuples.has(material)&&tuples.get(material)===material.onBeforeCompile);
}

export function installTupleFinish(material:THREE.Material, finish:Hook) {
  if(finishUsesTuples(material))tuples.set(material,finish);
  else tuples.delete(material);
  installSurfaceFinish(material,finish);
}

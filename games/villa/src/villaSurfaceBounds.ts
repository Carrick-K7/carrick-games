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

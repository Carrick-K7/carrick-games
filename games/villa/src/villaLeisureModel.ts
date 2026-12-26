import * as THREE from 'three';
import { type VillaLeisureState } from './villaLeisure.js';
import { fishingModel } from './villaLeisureFishing.js';
import { kitchenModel } from './villaLeisureKitchen.js';
import { floatModel } from './villaLeisureFloat.js';

/** Build on first use only. The root owns its meshes, so the existing scene
 * disposal path handles sessions that switch activities or leave the villa. */
export function createLeisureModel(scene: THREE.Object3D) {
  const stock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .57, metalness: .045 });
  stock.name = 'leisure/enamel-and-linen';
  const owners = { fishing: fishingModel, kitchen: kitchenModel, pool: floatModel };
  type Owner = keyof typeof owners;
  type Rig = { host: THREE.Group; update: (s: VillaLeisureState) => void };
  const models: Partial<Record<Owner, Rig>> = {};
  let current: Rig | undefined;
  function build(name: Owner) {
    const host = new THREE.Group();
    host.name = 'leisure-' + name;
    host.userData.animated = true;
    scene.add(host);
    return { host, update: owners[name](host, stock) };
  }
  return (s: VillaLeisureState) => {
    if (!s.spot) {
      if (current) current.host.visible = false;
      current = undefined;
      return;
    }
    const { kind, x, y, z } = s.spot;
    const name = kind === 'pool' ? 'pool' : kind === 'meadow' || kind === 'grill' ? 'kitchen' : 'fishing';
    const rig = models[name] ??= build(name);
    if (current !== rig) {
      if (current) current.host.visible = false;
      current = rig;
      rig.host.visible = true;
    }
    if (kind !== 'pool') rig.host.position.set(x, y, z);
    rig.update(s);
  };
}

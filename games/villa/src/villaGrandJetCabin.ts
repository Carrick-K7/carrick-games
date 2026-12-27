import { bindG700Fittings } from './villaG700Fittings.js';
import type { G700Suite } from './villaG700Suite.js';
import * as THREE from 'three';
import { fitGrandJetAvionics, type GrandJetCabinFlightState } from './villaGrandJetCabinAvionics.js';
import { fitGrandJetSaloon } from './villaGrandJetCabinSaloon.js';
import { CabinBatch, type CabinShop } from './villaExecutiveCabinStock.js';

export { GRAND_JET_CABIN_LAYOUT, stepGrandJetCabinWalk, grandJetCabinActionAt } from './villaGrandJetCabinLayout.js';
export type { GrandJetCabinFlightState } from './villaGrandJetCabinAvionics.js';

function finish(name: string, roughness: number, metalness: number) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, emissive: 0xffd6ac }); material.name = name;
  // Warm trim-light bounce follows the *albedo*. A dark closet, the black
  // glare hood and a cream headliner must not all turn the same glowing beige.
  // No point light, lightmap, extra pass, dynamic texture or global hook.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;');
  };
  return material;
}
/** Instance-owned, self-contained interior. Attach root directly to the model's
 * tyre-contact origin with NO offsets. The exterior alone owns the door, steps,
 * windscreen and cabin panes; daylight and scenery through them remain real. */
export function createGrandJetCabin() {
  const root = new THREE.Group(); root.name = 'grandjet · executive interior';
  const shop: CabinShop = { soft: new CabinBatch(), satin: new CabinBatch(), light: new CabinBatch() };
  fitGrandJetSaloon(shop); const flightDeck = fitGrandJetAvionics(shop, root);
  const hide = finish('linen, tailored leathers and wool carpet', .82, .018), wood = finish('figured walnut and brushed fittings', .43, .12);
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); lamp.name = 'shielded warm diffusers';
  root.add(shop.soft.build(hide, 'grandjet-cabin-lining-and-seats'), shop.satin.build(wood, 'grandjet-cabin-joinery-and-fittings'), shop.light.build(lamp, 'grandjet-cabin-light-sources'));
  const fittings=bindG700Fittings(root.children.filter(o=>o.name.startsWith('grandjet-cabin-')) as THREE.Mesh[]);
  let previousNight = -1, disposed = false;
  const update = (state: GrandJetCabinFlightState & {stickBank?:number;stickPitch?:number;tour?:string}, night = 0, suite?:G700Suite) => {
    if (disposed) return;
    const n = Number.isFinite(night) ? Math.min(1, Math.max(0, night)) : 0;
    if (n !== previousNight) {
      // Daylight stays separate from local cabin lighting. Warm wool/leather
      // and wood stay legible at night without brightening the runway horizon.
      hide.emissiveIntensity = .035 + n * .36; wood.emissiveIntensity = .026 + n * .28;
      lamp.color.setScalar(.76 + n * .16); previousNight = n;
    }
    fittings(suite,state.stickBank,state.stickPitch,suite?.elapsed,state.x,state.z,state.heading,state.tour);
    lamp.color.setScalar(suite&&!suite.powered?.012:suite?.night?.13:.76+n*.16);
    flightDeck(state, n, suite?.systems.brightness);
  };
  update({ x: 0, z: 0, y: 0, groundY: 0, speed: 0, pitch: 0, bank: 0, heading: 0 });
  const dispose = () => {
    if (disposed) return; disposed = true; root.removeFromParent();
    const materials = new Set<THREE.Material>();
    root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m); } });
    for (const m of materials) m.dispose(); root.clear();
  };
  return { root, update, dispose };
}

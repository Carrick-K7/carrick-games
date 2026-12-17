import * as T from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

// A neutral, fixed-exposure playing light. Its emitter is BELOW the enclosure
// and luminaire housing, so revealing either cannot black out the cloth.
export function buildMatchLighting(scene: T.Scene, webgl = true) {
  if (webgl) RectAreaLightUniformsLib.init();
  const ambient = new T.HemisphereLight(0xe9eeeb, 0x91a19a, 0.76);
  ambient.name = 'neutral-room-fill';
  scene.add(ambient);
  const key = new T.DirectionalLight(0xfffdf6, 0.92);
  key.name = 'uniform-table-key';
  key.castShadow = true;
  // Include the player furniture and room floor, so chairs and sofas have
  // grounding shadows without dimming the playing light.
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -4.45;
  key.shadow.camera.right = 4.45;
  key.shadow.camera.top = 3.85;
  key.shadow.camera.bottom = -3.85;
  key.shadow.camera.near = 0.03;
  key.shadow.bias = -0.000015;
  key.shadow.normalBias = 0.0003;
  key.shadow.radius = 2;
  // The modest shadow key keeps all pockets legible. Most illumination
  // comes from the nearby broad emitters, with natural falloff into the room.
  scene.add(key, key.target);
  const areas = [-1.12, 0, 1.12].map((x) => {
    const light = new T.RectAreaLight(0xfffdf6, 3.3, 1.18, 1.7);
    light.name = 'table-diffuser';
    light.position.x = x;
    light.rotation.x = -Math.PI / 2;
    scene.add(light);
    return light;
  });
  // Broad, balanced spill keeps all four cushion faces readable at close
  // range without adding competing hard shadows or lifting table exposure.
  for (const [x, z, intensity] of [
    [0, 2, 0.12],
    [0, -2, 0.12],
    [2, 0, 0.06],
    [-2, 0, 0.06],
  ]) {
    const fill = new T.DirectionalLight(0xe9edea, intensity);
    fill.name = 'soft-ball-fill';
    fill.position.set(x, 1.4, z);
    scene.add(fill);
  }
  const rig = { key, areas, ambient };
  setMatchVenue(rig, 'masters');
  return rig;
}
export function setMatchVenue(rig: ReturnType<typeof buildMatchLighting>, venue: string) {
  const height = venue === 'club' ? 1.77 : 2.53;
  rig.ambient.color.setHex(venue === 'club' ? 0xffefdc : 0xe2ecff);
  rig.key.position.set(0, height, 0);
  rig.key.target.position.set(0, 0, 0);
  rig.key.shadow.camera.far = height + 1.1;
  rig.key.shadow.camera.updateProjectionMatrix();
  for (const light of rig.areas) {
    light.position.y = height;
    light.intensity = 3.3 * (height / 2.53) ** 2;
  }
}

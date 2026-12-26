import * as THREE from 'three';
import { villaTerrainHeight } from './villaEstateLayout.js';
import { sample01 } from './villaWeatheredFinish.js';

/** Low banks in the sheltered valley and orchard, in metres. Each follows
 * its own course so trees, the bridge and walls occlude them at different
 * depths. No fog adjustment to the house or aircraft camera. */
const banks = [
  // West lawn and pool, then the brook on the north bank.
  [-34, -24, -31, 21, 2.2], [-28, 36, -38, -12, 3.8],
  [-36, -36, 6, -35, 2.4], [-18, -44, 44, -39, 3.1], [-41, -58, 43, -47, 4.1],
  // Garden and gate, lower meadow and south pond.
  [-27, 18, 8, 23, 2.1], [9, 20, 51, 12, 2.3], [47, 26, -28, 35, 3.2],
  [-33, 43, 20, 64, 3.7], [-32, 80, 10, 65, 2.6], [-29, 102, 24, 74, 3.6],
  [52, 48, 30, 116, 3.7], [-34, 114, 46, 130, 4.3],
] as const;

export function villaDawnMist(minute: number, rain: number) {
  if (!Number.isFinite(minute) || !Number.isFinite(rain)) return 0;
  const { smoothstep } = THREE.MathUtils;
  return smoothstep(minute, 300, 359) * (1 - smoothstep(minute, 387, 450)) *
    (1 - .55 * THREE.MathUtils.clamp(rain, 0, 1));
}

function mistBanks() {
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  for (const [i, [x0, z0, x1, z1, height]] of banks.entries()) {
    const count = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3.5);
    for (let j = 0; j <= count; j++) {
      const t = j / count, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const ground = villaTerrainHeight(x, z), k = positions.length / 3;
      positions.push(x, ground - .6, z, x, ground + height * (.82 + .35 * sample01(i, j)), z);
      uvs.push(t, 0, t, 1);
      if (j) index.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

export function createVillaDawnMist(root: THREE.Object3D) {
  const air = { value: new THREE.Vector3() }; // drift, density, darkness
  const material = new THREE.ShaderMaterial({
    uniforms: { air }, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vBank;
      varying vec3 vGround;
      void main(){
        vBank = uv;
        vGround = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vBank;
      varying vec3 vGround;
      uniform vec3 air;
      void main(){
        vec3 view = cameraPosition - vGround;
        float d = length(view);
        float fade = smoothstep(4., 15., d) * (1. - smoothstep(84., 170., d));
        // Dissolve overhead and at the edges, including when crossing a bank.
        fade *= 1. - smoothstep(.36, .78, abs(view.y) / max(.01,d));
        fade *= smoothstep(0., .25, min(vBank.x, 1. - vBank.x));
        vec2 p = vGround.xz;
        float billow = sin(dot(p,vec2(.53,.27)) + 2.*air.x + vBank.y * 1.7);
        billow += .57 * sin(dot(p,vec2(.17,-.66)) - air.x + 1.3*billow);
        billow += .32 * sin(dot(p,vec2(1.49,1.13)) + 5.*air.x + 3.1*vBank.y);
        float veil = (1. - smoothstep(.16, .83 + .084*billow, vBank.y)) * (.77 + .16*billow);
        vec3 light = mix(vec3(.86,.84,.75),vec3(.25,.33,.45),air.z);
        gl_FragColor = vec4(light, .185 * air.y * fade * veil);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(mistBanks(), material);
  mesh.name = 'villa-dawn-mist';
  mesh.renderOrder = -2; // behind the transparent exterior windows and rain
  mesh.visible = false;
  root.add(mesh);
  return (seconds: number, minute: number, rain: number, darkness: number) => {
    const density = villaDawnMist(minute, rain);
    mesh.visible = density > .001;
    air.value.set((seconds % 132) * (2 * Math.PI / 132), density, darkness);
  };
}

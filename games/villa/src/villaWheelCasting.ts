import * as THREE from 'three';
import type { VillaModelBuilder } from './villaModel.js';
import { sectionLoft, type P3 } from './villaVehicleSections.js';

type Design = 'utility' | 'aero' | 'split';

/** Three crowns, a recessed bridge and two retaining straps. The outer
 * face sits between the disc and the swept back of the spokes. */
export function brakeCaliper(builder: VillaModelBuilder, at: P3, rim: number, width: number,
  alloy: THREE.MeshStandardMaterial, design: Design, count: number) {
  const side = Math.sign(at[0]), small = at[2] < 0, a = small ? 1 : -1;
  const cast = design === 'utility' ? 0x636773 : design === 'split' ? 0xffbd32 :
    count === 6 ? 0xd88c30 : 0xda3028;
  const scale = small ? .85 : 1;
  const add = (rings: P3[][], paint: number) => {
    const g = sectionLoft(rings);
    const uv = new Float32Array(2 * g.getAttribute('position').count);
    for (let i = 0; i < uv.length; i += 2) uv[i] = -(paint + 2);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    builder.geometry(g, alloy, at);
  };
  // A small radial offset keeps the inner edge off the disc hat.
  const loop = (x: number, k: number): P3[] => [
    [-.425,.644],[-.374,.815],[-.232,.867],[-.05,.896],[.188,.886],[.344,.823],
    [.429,.673],[.366,.547],[.208,.519],[.158,.586],[-.185,.587],[-.242,.536],[-.383,.548],
  ].map(([u,v]) => {
    const dy = u * k * scale + .052, outer = .633 + (v - .699) * k * .87;
    return [side * x, rim * dy, a * rim * Math.sqrt(outer * outer - dy * dy)];
  });
  add([loop(-.13 * width, .964), loop(.070 * width, 1), loop(.115 * width, .913)], cast);
  const strip = (y: number, x: number, k: number): P3[] =>
    [[-1,-1],[-1,1],[1,1],[1,-1]].map(([dy,dz]) =>
      [side * x * width, rim * (y + dy * k * scale), a * rim * (.674 + dz * .081)]);
  for (const y of [-.092,.191]) add([strip(y,.11,.028),strip(y,.145,.019)], 0x454444);
}

/** Keep the metal track's polar coordinates separate from the collection's
 * rim UVs. The drilled face and tool marks rotate with the actual disc. */
export function markRotor(g: THREE.BufferGeometry, rim: number) {
  const p = g.getAttribute('position');
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) uv.setXY(i, 3 + p.getY(i) / rim, p.getZ(i) / rim);
  g.setAttribute('uv', uv);
  return g;
}

export function turnAlloy(m: THREE.MeshStandardMaterial, drilled: boolean) {
  m.customProgramCacheKey = () => 'villa-wheel-' + (drilled ? 'drilled' : 'solid');
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 discUv;\n' + shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\n discUv = uv;');
    shader.fragmentShader = 'varying vec2 discUv;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      if (discUv.x > 2.) {
        vec2 point = discUv - vec2(3.,0.);
        float r = length(point);
        float hair = 1.0 - smoothstep(.002,.011,fwidth(r));
        float wear = .64 + .065 * sin(r * 371.) * hair + .14 * smoothstep(.57,.75,r);
        ${drilled ? `float band = clamp(floor((r - .519) / .076),0.,2.);
        float a = atan(point.y,point.x) * (16. / 6.283185) + .19 * band;
        float edge = length(vec2((fract(a) - .5) * r * .392699,r - .563 - band * .076));
        float fade = 1. - smoothstep(.012,.042,fwidth(r));
        wear *= 1. - .94 * fade * (1. - smoothstep(.010,.022,edge));` : ''}
        diffuseColor.rgb *= wear;
      }
    `);
  };
}

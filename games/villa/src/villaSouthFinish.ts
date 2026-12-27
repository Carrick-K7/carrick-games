import * as THREE from 'three';
import { NatureMesh, type P3 } from './villaNatureGeometry.js';
import { mineralAggregate } from './villaWeatheredDrive.js';
import { sample01 } from './villaWeatheredFinish.js';
import { growWoodlandTree } from './villaWoodland.js';
import { WOODLAND_KINDS, type WoodlandKind } from './villaWoodlandAtlas.js';

/** Each cell favours one species. The smaller, uncorrelated sample scatters
 * companions through it. Neither sample restarts at a draw-sector boundary. */
export function southSpecies(x: number, z: number) {
  const stand = sample01(Math.floor((x + .31 * z) / 64), Math.floor((z - .31 * x) / 56));
  const companion = sample01(Math.round(x * 11), Math.round(z * 11));
  // Favour spreading oak over the more open, pendulous willow along dry roads.
  const seed = companion < .55 ? stand : (companion - .55) / .45;
  const kind = seed < .25 ? 'oak' : seed < .44 ? 'poplar' : seed < .64 ? 'spruce' :
    seed < .85 ? 'maple' : 'willow';
  return WOODLAND_KINDS.indexOf(kind);
}

// Linear multipliers on the five botanical charts. The pale poplar bole,
// for example, stays silver even when its leaf tips turn yellow.
const habits: Record<WoodlandKind, { width: number; height: number; heart: P3; tip: P3 }> = {
  oak:    { width: 1.11, height: .96, heart: [.65, .76, .69], tip: [1.39, 1.16, .93] },
  poplar: { width: .89, height: 1.06, heart: [.77, .88, .80], tip: [1.56, 1.19, .76] },
  spruce: { width: .83, height: 1.17, heart: [.56, .78, .91], tip: [1.06, 1.21, 1.32] },
  maple:  { width: 1.02, height: .91, heart: [1.07, .81, .54], tip: [2.42, .53, .32] },
  willow: { width: 1.08, height: .87, heart: [.72, .83, .82], tip: [1.04, 1.12, 1.24] },
};

export function southTree(kind: WoodlandKind) {
  const tree = new NatureMesh(), slim = kind === 'poplar', h = slim ? 15 : 12, r = slim ? 2.6 : 4.3;
  growWoodlandTree(tree, tree, [0, 0, 0], kind, h, r, .38);
  const g = tree.geometry(true), p = g.getAttribute('position'), uv = g.getAttribute('uv');
  const c = g.getAttribute('color'), n = g.getAttribute('normal'), { heart, tip } = habits[kind];
  const face = new THREE.Vector3(), radial = new THREE.Vector3();
  for (let i = 0; i < p.count; ++i) {
    // The sixth chart of the 3 by 2 sheet is bark, including the lateral forks.
    if (uv.getX(i) > 2 / 3 && uv.getY(i) > .5) continue;
    const x = p.getX(i) / r, z = p.getZ(i) / r, y = p.getY(i) / h;
    const light = THREE.MathUtils.smoothstep(y + .26 * Math.hypot(x, z), .49, 1.11);
    const tint = (j: number) => THREE.MathUtils.lerp(heart[j], tip[j], light);
    c.setXYZ(i, c.getX(i) * tint(0), c.getY(i) * tint(1), c.getZ(i) * tint(2));
    // Round the light across the crown while retaining each spray's orientation.
    face.fromBufferAttribute(n, i);
    radial.set(x, (y - .64) * 2, z).normalize();
    if (face.dot(radial) < 0) radial.negate();
    face.lerp(radial, .46).normalize();
    n.setXYZ(i, face.x, face.y, face.z);
  }
  return g;
}

export function southTreeScale(scale: THREE.Vector3, kind: WoodlandKind, x: number, z: number) {
  const profile = habits[kind];
  const spread = profile.width * (.79 + .25 * sample01(Math.round(x * 17), Math.round(z * 17)));
  const rise = profile.height * (.75 + .34 * sample01(Math.round(z * 23), Math.round(x * 23)));
  scale.set(spread, rise, spread * (.81 + .22 * sample01(Math.round(x * 7), Math.round(z * 7))));
}

/** Keep the atlas shared with the house and golf course. Only these five
 * instanced templates grow around a local origin at the foot of the tree. */
export function southCanopy(foliage: THREE.MeshStandardMaterial) {
  const canopy = foliage.clone();
  canopy.onBeforeCompile = shader => {
    // The back of a two-sided spray should see the same sky as its front.
    // Use the tree's shape for the main light gradient, retaining a small
    // contribution from each shoot. The sixth chart (bark) stays solid.
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      if (uv.x < 2./3. || uv.y < .5) {
        bool spruce = uv.x > 2./3., poplar = uv.x > 1./3. && !spruce && uv.y < .5;
        float rise = spruce ? .8 + .1 * position.y :
          poplar ? (position.y - 10.) * .52 : (position.y - 7.35) * .74;
        objectNormal = normalize(vec3(position.x, rise + .72, position.z)) + .09 * objectNormal;
      }`);
    // Recover the gaps between nearby needles. Return to the original mip
    // coverage in the distance so thin willow branches don't disappear.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      bool crown = vMapUv.x < 2./3. || vMapUv.y < .5;
      float closeLeaf = crown ? 1. - smoothstep(40., 145., vViewPosition.z) : 0.;
      diffuseColor *= texture2D(map, vMapUv, -.96 * closeLeaf);
      #ifdef USE_ALPHATEST
        if (crown && diffuseColor.a < alphaTest + .15 * closeLeaf) discard;
      #endif
    `).replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      if (crown) {
        vec3 eye = normalize(vViewPosition), branch = normalize(vNormal);
        normal = normalize(branch + eye * (.74 - min(0., dot(branch, eye))));
      }`);
  };
  canopy.customProgramCacheKey = () => 'south-tree-crowns-v1';
  return canopy;
}

/** Each asphalt quad has signed crossfall distance and half-width in 25 cm
 * units. Negative widths identify circuits. The rest of the batch stays zero,
 * including paint, kerbs, rails and their posts. Two bytes per vertex. */
export function chartSouthPavement(g: THREE.BufferGeometry, starts: number[], width: number, circuit: boolean) {
  const uv = new Int8Array(g.getAttribute('position').count * 2);
  const half = width * 2, road = circuit ? -half : half;
  for (const i of starts) uv.set([-half, road, half, road, -half, road, half, road], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function southPavement() {
  const m = new THREE.MeshStandardMaterial({
    name: 'south / paved sections', map: mineralAggregate(), vertexColors: true, side: THREE.DoubleSide, roughness: .91,
  });
  // World-space aggregate keeps the same grain through a sector boundary
  // and around a lap. Only the wear profile follows the road cross section.
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      if (vMapUv.y != 0.) {
        vec2 ground = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz;
        vec3 chip = texture2D(map, ground * 1.46).rgb;
        float bed = texture2D(map, mat2(.8, .6, -.6, .8) * ground * .068).r - .66;
        float x = abs(vMapUv.x) * .25, halfWidth = abs(vMapUv.y) * .25;
        float edge = 1. - smoothstep(.12, .94 + .4 * bed, halfWidth - x);
        float tyre = vMapUv.y < 0. ? abs(x - .85) : abs(abs(x - halfWidth * .5) - .85);
        float track = 1. - smoothstep(.08, .62, tyre);
        vec3 wear = vec3(1. + .40 * bed - track * .095) + edge * vec3(.19, .14, .08);
        diffuseColor.rgb *= (.46 + .82 * chip) * wear;
      }`);
  };
  m.customProgramCacheKey = () => 'south-road-grain-v1';
  return m;
}

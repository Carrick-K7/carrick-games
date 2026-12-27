import { growWoodlandTree } from './villaWoodland.js';
import { estateBark, woodlandMaterial } from './villaWoodlandAtlas.js';
import { NatureMesh } from './villaNatureGeometry.js';
import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { villaTerrainGroundHeight } from './villaEstateLayout.js';
import type { VillaCollider } from './villaWorld.js';

/** The estate's perimeter tree ring (外围大树环). A belt of big trees planted
 * just inside the fence, so the crowns close into a continuous wooded edge
 * when you look out from the lawn. Five species, each with its own silhouette,
 * crown shape and leaf colour, so the ring never reads as one repeated tree:
 *
 *   oak     展枝阔叶  broad spreading crown, deep green
 *   poplar  柱状杨    narrow column, yellow green
 *   spruce  锥形云杉  conical, blue green
 *   maple   圆冠枫    round crown, warm green
 *   willow  垂枝柳    weeping, grey green
 *
 * The ring never stands in the gate drive, the brook or its bridge, the
 * pavilion, the badminton approach, the garage and its parking apron, the
 * pool, the pond, the roads, the house or any existing tree. Crown radius
 * stays inside the fence line; the trunk collider is a slim bole only.
 * Two merged batches of bark and fixed, light-permeable branches. */
export const VILLA_ESTATE_TREE_SPECIES = {
  oak:    { id: 'oak',    zh: '栎树',  form: 'spreading', leaf: 0x46603c, trunk: .30, trunkTop: 3.1, crown: 3.2, crownY: 5.6, height: 8.6 },
  poplar: { id: 'poplar', zh: '白杨',  form: 'column',    leaf: 0x7c8f4a, trunk: .24, trunkTop: 3.6, crown: 1.6, crownY: 5.6, height: 10.6 },
  spruce: { id: 'spruce', zh: '云杉',  form: 'conical',   leaf: 0x33503f, trunk: .26, trunkTop: 2.8, crown: 2.3, crownY: 3.9, height: 9.6 },
  maple:  { id: 'maple',  zh: '枫树',  form: 'round',     leaf: 0x5b7a3c, trunk: .26, trunkTop: 2.9, crown: 3.0, crownY: 4.7, height: 7.2 },
  willow: { id: 'willow', zh: '垂柳',  form: 'weeping',   leaf: 0x6a7a52, trunk: .28, trunkTop: 3.0, crown: 3.1, crownY: 5.4, height: 7.1 },
} as const;
export type VillaTreeSpeciesId = keyof typeof VILLA_ESTATE_TREE_SPECIES;
export interface VillaTreeRingSite { x: number; z: number; species: VillaTreeSpeciesId }
export const VILLA_ESTATE_TREE_RING: readonly VillaTreeRingSite[] = [
  { x: -37.2, z: -55.2, species: 'oak' },
  { x: -19.53, z: -55.2, species: 'poplar' },
  { x: -6.67, z: -55.2, species: 'spruce' },
  { x: 6.18, z: -55.2, species: 'maple' },
  { x: 12.61, z: -55.2, species: 'willow' },
  { x: 19.03, z: -55.2, species: 'oak' },
  { x: 25.46, z: -55.2, species: 'poplar' },
  { x: 31.89, z: -55.2, species: 'spruce' },
  { x: 39.92, z: -55.2, species: 'maple' },
  { x: 49.56, z: -55.2, species: 'willow' },
  { x: 55.99, z: -55.2, species: 'oak' },
  { x: 59.2, z: -39.2, species: 'poplar' },
  { x: 59.2, z: -32.8, species: 'spruce' },
  { x: 53, z: 30, species: 'maple' },
  { x: 54, z: 40, species: 'willow' },
  { x: 59.2, z: 28, species: 'oak' },
  { x: 59.2, z: 36, species: 'poplar' },
  { x: 59.2, z: 44, species: 'spruce' },
  { x: 59.2, z: 52, species: 'maple' },
  { x: 59.2, z: 60, species: 'willow' },
  { x: 59.2, z: 66.4, species: 'oak' },
  { x: 59.2, z: 74.4, species: 'poplar' },
  { x: 59.2, z: 80.8, species: 'spruce' },
  { x: 59.2, z: 87.2, species: 'maple' },
  { x: 59.2, z: 93.6, species: 'willow' },
  { x: 59.2, z: 100, species: 'oak' },
  { x: 59.2, z: 106.4, species: 'poplar' },
  { x: 59.2, z: 112.8, species: 'spruce' },
  { x: 59.2, z: 119.2, species: 'maple' },
  { x: 59.2, z: 125.6, species: 'willow' },
  { x: 59.2, z: 132, species: 'oak' },
  { x: 59.2, z: 138.4, species: 'poplar' },
  { x: 59.2, z: 144.8, species: 'spruce' },
  { x: 59.2, z: 151.2, species: 'maple' },
  { x: 59.2, z: 157.6, species: 'willow' },
  { x: 52.77, z: 159.2, species: 'oak' },
  { x: 46.35, z: 159.2, species: 'poplar' },
  { x: 39.92, z: 159.2, species: 'spruce' },
  { x: 33.49, z: 159.2, species: 'maple' },
  { x: -3.46, z: 159.2, species: 'willow' },
  { x: -9.89, z: 159.2, species: 'oak' },
  { x: -16.31, z: 159.2, species: 'poplar' },
  { x: -22.74, z: 159.2, species: 'spruce' },
  { x: -29.17, z: 159.2, species: 'maple' },
  { x: -35.59, z: 159.2, species: 'willow' },
  { x: -37.2, z: 152.8, species: 'oak' },
  { x: -37.2, z: 146.4, species: 'poplar' },
  { x: -37.2, z: 138.4, species: 'spruce' },
  { x: -37.2, z: 132, species: 'maple' },
  { x: -37.2, z: 124, species: 'willow' },
  { x: -37.2, z: 116, species: 'oak' },
  { x: -37.2, z: 108, species: 'poplar' },
  { x: -37.2, z: 100, species: 'spruce' },
  { x: -37.2, z: 92, species: 'maple' },
  { x: -37.2, z: 84, species: 'willow' },
  { x: -37.2, z: 76, species: 'oak' },
  { x: -37.2, z: 68, species: 'poplar' },
  { x: -37.2, z: 60, species: 'spruce' },
  { x: -37.2, z: 52, species: 'maple' },
  { x: -37.2, z: 44, species: 'willow' },
  { x: -37.2, z: 36, species: 'oak' },
  { x: -37.2, z: 28, species: 'poplar' },
  { x: -37.2, z: 20, species: 'spruce' },
  { x: -37.2, z: 12, species: 'maple' },
  { x: -37.2, z: -13.6, species: 'willow' },
  { x: -37.2, z: -21.6, species: 'oak' },
  { x: -37.2, z: -29.6, species: 'poplar' },
  { x: -37.2, z: -37.6, species: 'spruce' },
];
/** Smallest trunk-to-trunk distance the belt keeps, and the fence inset the
 * belt is planted at. Both are asserted by the estate tree-ring test. */
export const VILLA_ESTATE_TREE_RING_RULES = { minSpacing: 6.4, crownClearance: .35 } as const;

/** Continuously lit crowns at walking distance. Each vertex has an outward
 * normal from its own tree. Thin sprays carry the same light on both faces.
 * The small negative mip bias and closer cut keep gaps between the needles. */
function gardenCanopy(foliage: THREE.MeshStandardMaterial) {
  const leaves = foliage.clone();
  leaves.color.multiplyScalar(.86);
  leaves.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float reach = 1.0 - smoothstep(14.0, 54.0, vViewPosition.z);
      // When a spray is almost edge-on its averaged alpha can close
      // every gap. Thin just those silhouettes at walking distance.
      vec3 surface = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      vec3 eye = normalize(vViewPosition);
      float skimming = 1.0 - smoothstep(.016, .16, abs(dot(surface, eye)));
      diffuseColor *= texture2D(map, vMapUv, -0.93 * reach);
      #ifdef USE_ALPHATEST
        if (diffuseColor.a < alphaTest + (.19 + .54 * skimming) * reach) discard;
      #endif
    `).replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      vec3 radial = normalize(vNormal);
      normal = normalize(radial + eye * (.56 - min(0., dot(radial, eye))));
    `);
  };
  leaves.customProgramCacheKey = () => 'estate-layered-foliage-v1';
  return leaves;
}

export function createVillaEstateTreeRing(parent:THREE.Object3D,foliage=woodlandMaterial()):{colliders:VillaCollider[]} {
  const builder=new VillaModelBuilder(parent,'villa-estate-tree-ring');
  const wood=new NatureMesh(),leaves=new NatureMesh();
  const normals: number[] = [], outward = new THREE.Vector3();
  for(const site of VILLA_ESTATE_TREE_RING){
    const {x,z,species}=site,s=VILLA_ESTATE_TREE_SPECIES[species],ground=villaTerrainGroundHeight(x,z);
    const p = leaves.positions, start = p.length;
    growWoodlandTree(wood,leaves,[x,ground,z],species,s.height,s.crown,s.trunk);
    for (let i = start; i < p.length; i += 3) {
      outward.set((p[i] - x) / s.crown, .48 + (p[i + 1] - ground - s.crownY) * 1.9 / s.height, (p[i + 2] - z) / s.crown).normalize();
      normals.push(outward.x, outward.y, outward.z);
    }
    builder.collide(x,ground,z,s.trunk*2.1,s.trunkTop,s.trunk*2.1);
  }
  const bark = estateBark(foliage);
  builder.geometry(wood.geometry(true),bark);
  const sprays = leaves.geometry(true);
  sprays.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  builder.geometry(sprays, gardenCanopy(foliage));
  builder.finish();
  return {colliders:builder.colliders};
}

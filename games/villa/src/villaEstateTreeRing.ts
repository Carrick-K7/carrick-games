import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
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
 * Painted vertex colours, no texture map, one merged batch per material. */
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
  { x: 59.2, z: 15.2, species: 'maple' },
  { x: 59.2, z: 21.6, species: 'willow' },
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

/** Painted vertex colour with a vertical light gradient, so a crown reads as
 * a mass of leaves rather than a flat ball of paint. */
function painted(geometry: THREE.BufferGeometry, color: THREE.Color, top: number, base: number): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  const p = g.getAttribute('position'), n = p.count, rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = p.getY(i);
    const t = Math.max(0, Math.min(1, (y - base) / Math.max(.001, top - base)));
    const shade = .72 + .34 * t + .06 * Math.sin(p.getX(i) * 2.7 + p.getZ(i) * 1.9);
    rgb[3 * i] = color.r * shade; rgb[3 * i + 1] = color.g * shade; rgb[3 * i + 2] = color.b * shade;
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const blob = (radius: number, sx: number, sy: number, sz: number) => {
  const g = new THREE.IcosahedronGeometry(radius, 0);
  g.scale(sx, sy, sz);
  return g;
};

export function createVillaEstateTreeRing(parent: THREE.Object3D): { colliders: VillaCollider[] } {
  const builder = new VillaModelBuilder(parent, 'villa-estate-tree-ring');
  // One bark batch and one leaf batch for the whole belt: the species read
  // apart by their painted leaf colour and their crown shape, not by a draw
  // call each, so 68 big trees cost the estate two meshes.
  const bark = villaMaterial(0xffffff, .95);
  bark.vertexColors = true;
  const leaves = villaMaterial(0xffffff, .96);
  leaves.vertexColors = true;
  const barkColor = new THREE.Color(0x6b5844);
  for (const site of VILLA_ESTATE_TREE_RING) {
    const s = VILLA_ESTATE_TREE_SPECIES[site.species];
    const leaf = new THREE.Color(s.leaf);
    const ground = villaTerrainGroundHeight(site.x, site.z);
    builder.at(site.x, ground, site.z, 0, () => {
      // The bole: a slim trunk that leans a touch off vertical. The visible
      // timber runs up INTO its own crown's centre, because the oak, spruce
      // and willow crowns start 0.8-1.0 m above the nominal bole height and
      // would otherwise float over their trunk. The collider stays the slim
      // bole: a walker only ever meets the trunk, never the foliage.
      const boleTop = Math.max(s.trunkTop, s.crownY);
      const trunk = new THREE.CylinderGeometry(s.trunk * .72, s.trunk, boleTop, 7, 1, true);
      trunk.translate(0, boleTop / 2, 0);
      builder.geometry(painted(trunk, barkColor, boleTop, 0), bark);
      builder.collide(0, 0, 0, s.trunk * 2.1, s.trunkTop, s.trunk * 2.1);
      const R = s.crown, Y = s.crownY;
      // Every crown piece is authored around the origin and then lifted onto
      // its own height, so a crown never sinks into the lawn.
      const add = (g: THREE.BufferGeometry, y: number) => {
        g.translate(0, y, 0);
        builder.geometry(painted(g, leaf, y + R, y - R), leaves);
      };
      if (s.form === 'spreading') {
        add(blob(R, 1, .62, 1), Y);
        const side = blob(R * .62, 1, .85, 1); side.translate(-R * .45, 0, R * .16); add(side, Y - .3);
        const far = blob(R * .60, 1, .85, 1); far.translate(R * .42, 0, -R * .20); add(far, Y - .3);
      } else if (s.form === 'column') {
        for (let i = 0; i < 4; i++) add(blob(R * (1 - i * .13), 1, 1.5, 1), Y + i * 1.35);
      } else if (s.form === 'conical') {
        for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(R * (1 - i * .27), 2.6 - i * .35, 7), Y + 1.1 + i * 1.95);
      } else if (s.form === 'round') {
        add(blob(R, 1, .88, 1), Y);
        const a = blob(R * .62, 1, .9, 1); a.translate(-R * .5, 0, R * .3); add(a, Y - .3);
        const b = blob(R * .58, 1, .9, 1); b.translate(R * .46, 0, -R * .26); add(b, Y - .3);
      } else {
        add(blob(R, 1, .52, 1), Y);
        for (const side of [-1, 1]) {
          const d = blob(R * .55, .82, 1.7, .82);
          d.translate(side * R * .50, 0, side * R * .16);
          add(d, Y - 1.4);
        }
        const tail = blob(R * .48, .8, 1.9, .8); tail.translate(0, 0, -R * .45); add(tail, Y - 1.6);
      }
    });
  }
  builder.finish();
  return { colliders: builder.colliders };
}

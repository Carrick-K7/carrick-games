import * as THREE from 'three';
import { GOLF_GROVES } from './villaGolfGroveLayout.js';
import type { GolfOval } from './villaGolfCourse.js';
import { NatureMesh, turn, type P3 } from './villaNatureGeometry.js';
import { riparianSeed } from './villaRiparianGround.js';
import { southHeight } from './villaSouth.js';
import { growWoodlandTree } from './villaWoodland.js';
import { woodlandMaterial, WOODLAND_KINDS, type WoodlandKind } from './villaWoodlandAtlas.js';

type Stand = { x: number; z: number; radius: number; height: number; kind: WoodlandKind; tint: P3 };
const habits: WoodlandKind[][] = [
  ['oak', 'spruce', 'poplar', 'oak'], ['poplar', 'oak', 'maple', 'willow'],
  ['spruce', 'maple', 'oak', 'spruce'], ['oak', 'willow', 'poplar', 'maple'],
];

/** Bent sprays share the woodland atlas with the trees. Their bases emerge
 * together from the bank, with the outer sprays drooping down the slope. */
function understorey(mesh: NatureMesh, foot: P3, h: number, phase: number, tile: number, sprays = 10) {
  for (let i = 0; i < sprays; i++) {
    const a = phase + 2.39996 * i, dx = Math.cos(a), dz = Math.sin(a);
    const tier = i / (sprays - 1), spread = .24 + .66 * tier, lift = 1.1 - .44 * tier + .1 * Math.sin(a);
    const span = h * (.62 + .14 * Math.cos(2.4 * a));
    let last = 0;
    for (let j = 0; j <= 2; j++) {
      const t = j / 2, travel = t * h * spread;
      const y = foot[1] + h * (lift * t + (j === 1 ? .24 : 0));
      const shade = (.41 + .67 * t) * (.96 + .21 * Math.sin(a));
      const pair = mesh.positions.length / 3;
      for (const sign of [-1, 1]) {
        const side = sign * span * (j === 0 ? .48 : 1);
        mesh.point([foot[0] + dx * travel - dz * side, y + .16 * side * Math.cos(a), foot[2] + dz * travel + dx * side],
          1, [(tile % 3 + (sign > 0 ? .995 : .005)) / 3, (Math.floor(tile / 3) + .005 + .99 * t) / 2],
          [shade * 1.08, shade, shade * .75]);
      }
      if (j) { mesh.tri(last, last + 1, pair); mesh.tri(last + 1, pair + 1, pair); }
      last = pair;
    }
  }
}

function plant(site: GolfOval, turf: NatureMesh, branches: NatureMesh, tones: { start: number; end: number; tint: P3 }[]) {
  const { x, z, rx, rz } = site, length = Math.max(rx, rz), width = Math.min(rx, rz);
  const random = riparianSeed(x * 65537 + z), phase = turn * random();
  const outer = z > 1650 || x < 125 || x > 1480;
  const rise = Math.min(width * .21, (outer ? 8 : 3.6) + random() * (outer ? 6 : 2.3));
  // One rounded ridge with two uneven shoulders. Both the turf tessellation
  // and the roots sample this height. The toe tucks below the existing rough.
  const ground = (px: number, pz: number) => {
    const u = (px - x) / rx, v = (pz - z) / rz, along = rx > rz ? u : v;
    const profile = Math.max(0, 1 - u * u - v * v);
    return southHeight(px, pz) - .083 + rise * profile ** 2 *
      (.89 + .17 * Math.sin(along * 6 + phase) + .08 * Math.sin(4 * u - 3 * v + phase));
  };
  const place = (along: number, across: number) => {
    const px = x + rx * (rx > rz ? along : across), pz = z + rz * (rx > rz ? across : along);
    return { x: px, z: pz, y: ground(px, pz) };
  };

  // Plant small families along the ridge instead of a second file of
  // roadside trees. The tallest one leads each group, with lower oak,
  // maple and willow shapes on the shoulders.
  const trees: Stand[] = [], groups = Math.max(3, Math.round(length / 19));
  for (let j = 0; j < groups; j++) {
    const along = 1.12 * (j / (groups - 1) - .5) + .048 * Math.cos(j * 3 + phase);
    const across = .13 * Math.sin(j * 1.83 + phase);
    const family = habits[Math.floor(random() * habits.length)];
    const count = random() > .44 ? 4 : 3;
    for (let k = 0; k < count; k++) {
      const kind = family[k], angle = phase + 2.4 * k + .93 * j;
      const offset = k ? Math.min(11, width * .29) * (.79 + .40 * random()) : 0;
      const a = along + offset / length * Math.cos(angle), b = across + offset / width * Math.sin(angle);
      const p = place(a, b), room = width * (1 - Math.hypot(a, b));
      const tall = kind === 'poplar' || kind === 'spruce';
      const target = (k === 0 ? 19 : 10 + 7 * random()) * (tall ? 1.24 : 1) * (outer ? 1.14 : 1);
      const radius = Math.min(room / 1.89, target * (kind === 'poplar' ? .16 : kind === 'spruce' ? .26 : .39));
      const height = Math.min(target, radius * (tall ? 7.5 : 4.8));
      const tint: P3 = kind === 'maple' && j % 2 === 0 ? [1.57, .58, .45]
        : kind === 'spruce' ? [.84, 1.03, 1.11] : [1.03 + .21 * random(), .8 + .26 * random(), .78 + .18 * random()];
      trees.push({ x: p.x, z: p.z, radius, height, kind, tint });
    }
    for (const sign of [-1, 1]) {
      const edge = sign * (.53 + .10 * Math.cos(phase + sign * j));
      const p = place(along * .92, edge);
      const h = Math.min(2.1 + 1.85 * random(), width * (1 - Math.hypot(along * .92, edge)) * .62);
      understorey(branches, [p.x, p.y - .24, p.z], h, phase + j * sign, WOODLAND_KINDS.indexOf(j % 2 ? 'maple' : 'oak'));
    }
  }
  // A short, interlocking mixed hedge follows the near-facing shoulder.
  // Vary the run and turn the ends back uphill, leaving the rest open.
  const side = rx > rz ? (z < 600 ? 1 : -1) : (x < 790 ? 1 : -1);
  for (let i = -3; i <= 3; i++) {
    const along = .18 * Math.cos(phase) + i * 3.65 / length;
    const across = side * (.62 - .014 * i * i + .037 * Math.sin(phase + i));
    const p = place(along, across);
    const h = Math.min(2.9 + .68 * Math.sin(i * 2 + phase), width * (1 - Math.hypot(along, across)) * .58);
    understorey(branches, [p.x, p.y - .21, p.z], h, phase + 2.399 * i, i % 3 ? 0 : 3, 5);
  }
  for (const tree of trees) {
    const start = branches.positions.length / 3;
    growWoodlandTree(branches, branches, [tree.x, ground(tree.x, tree.z) - .18, tree.z],
      tree.kind, tree.height, tree.radius, Math.max(.21, tree.height * .023));
    tones.push({ start, end: branches.positions.length / 3, tint: tree.tint });
  }

  // Diffuse contact shade remains under each crown even in the software
  // renderer where the live shadow camera covers only the immediate area.
  const lawn = new THREE.Color(0x738150), moss = new THREE.Color(outer ? 0x4e6e49 : 0x536f3c);
  const ink = new THREE.Color(), sides = 24, rings = 8;
  const sample = (radius: number, a: number) => {
    const px = x + rx * radius * Math.cos(a), pz = z + rz * radius * Math.sin(a);
    let shade = 1;
    for (const tree of trees) {
      const d = ((px - tree.x) ** 2 + (pz - tree.z) ** 2) / (tree.radius * tree.radius);
      shade = Math.min(shade, .43 + .57 * Math.min(1, d / 3.2));
    }
    ink.copy(lawn).lerp(moss, (1 - radius ** 3) * (.83 + .15 * Math.sin(a + phase) * radius)).multiplyScalar(shade);
    return turf.point([px, ground(px, pz), pz], 1, undefined, [ink.r, ink.g, ink.b]);
  };
  const center = sample(0, 0);
  for (let ring = 1; ring <= rings; ring++) {
    const first = turf.positions.length / 3;
    for (let i = 0; i < sides; i++) sample(ring / rings, -turn * i / sides);
    for (let i = 0; i < sides; i++) {
      const a = first + i, b = first + (i + 1) % sides;
      if (ring === 1) turf.tri(center, a, b);
      else { turf.tri(a - sides, a, b); turf.tri(a - sides, b, b - sides); }
    }
  }
}

/** At most two indexed batches per sector, shared across both nines. The
 * normal camera, shadow and aircraft frusta can cull each sector separately. */
export function buildGolfGrove(parent: THREE.Group, foliage: THREE.Material = woodlandMaterial()): void {
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .98 });
  const sectors = new Map<number, GolfOval[]>();
  for (const site of GOLF_GROVES) {
    const key = Math.floor(site.x / 540) + 3 * Math.max(0, Math.floor((site.z - 600) / 495));
    const row = sectors.get(key) ?? []; row.push(site); sectors.set(key, row);
  }
  for (const [sector, sites] of sectors) {
    const turf = new NatureMesh(), branches = new NatureMesh();
    const tones: { start: number; end: number; tint: P3 }[] = [];
    for (const site of sites) plant(site, turf, branches, tones);
    const wood = branches.geometry(true), rgb = wood.getAttribute('color');
    for (const { start, end, tint } of tones) for (let i = start; i < end; i++) {
      rgb.setXYZ(i, rgb.getX(i) * tint[0], rgb.getY(i) * tint[1], rgb.getZ(i) * tint[2]);
    }
    const trees = new THREE.Mesh(wood, foliage), bank = new THREE.Mesh(turf.geometry(true), ground);
    trees.name = 'golf/copse/' + sector; bank.name = 'golf/bank/' + sector;
    trees.castShadow = true; trees.receiveShadow = bank.receiveShadow = true;
    trees.geometry.userData.villaRigidBatch = bank.geometry.userData.villaRigidBatch = true;
    parent.add(bank, trees);
  }
}

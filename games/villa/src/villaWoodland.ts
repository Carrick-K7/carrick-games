import * as THREE from 'three';
import { NatureMesh, add3, mix3, polar, turn, type P3 } from './villaNatureGeometry.js';
import { riparianSeed } from './villaRiparianGround.js';
import { WOODLAND_KINDS, type WoodlandKind } from './villaWoodlandAtlas.js';

const bole = { oak: 0x76624d, poplar: 0xbeb7a2, spruce: 0x805e45, maple: 0x79604e, willow: 0x766349 };
const uv = (tile: number, u: number, v: number): [number, number] => [
  ((tile % 3) + 0.005 + 0.99 * u) / 3,
  (Math.floor(tile / 3) + 0.005 + 0.99 * v) / 2,
];

/** All limbs are fixed in world space. A shoot is folded along its length
 * and rolled about its own axis, so the tree retains depth seen from above. */
export function growWoodlandTree(
  wood: NatureMesh,
  leaves: NatureMesh,
  origin: P3,
  kind: WoodlandKind,
  h: number,
  r: number,
  trunk: number,
) {
  const far = wood === leaves,
    tile = WOODLAND_KINDS.indexOf(kind);
  const rand = riparianSeed(Math.round(origin[0] * 4933 + origin[2] * 317));
  const phase = turn * rand(),
    wind = phase + 1.3,
    lean = (0.04 + 0.085 * rand()) * r;
  const poplar = kind === 'poplar',
    oak = kind === 'oak',
    willow = kind === 'willow',
    spruce = kind === 'spruce';
  const fork = willow ? 0.48 : oak ? 0.38 : spruce ? 0.325 : 0.34;
  const crown = willow ? 0.86 : spruce ? 0.99 : poplar ? 0.94 : 0.81;
  const stem = (y: number) => add3(origin, polar(wind, lean * Math.max(0, (y - fork) / (crown - fork)), y * h));
  const root = stem(fork),
    top = stem(crown);
  const woodColour = new THREE.Color(bole[kind]);
  const bark = (p: P3, u: number, v: number, shade: number) =>
    wood.point(p, 1, uv(5, 0.1 + 0.9 * u, 0.1 + 0.9 * v), [woodColour.r * shade, woodColour.g * shade, woodColour.b * shade]);
  const sides = far ? 5 : 8;
  let previous: number[] = [];
  for (const [level, width] of far
    ? [
        [-0.04, 1.1],
        [fork, 0.74],
      ]
    : [
        [-0.018, 1.4],
        [0.065, 0.99],
        [fork, 0.76],
      ]) {
    const ring: number[] = [];
    for (let j = 0; j <= sides; j++) {
      const a = phase + (turn * (j % sides)) / sides;
      const rad = width * trunk * (1 + 0.076 * Math.sin(3 * a + 0.15 * level));
      const q = bark(
        add3(stem(level), polar(a, rad, 0)),
        j / sides,
        0.12 + level,
        0.68 + Math.min(1, level * 12) * 0.47,
      );
      if (j && previous.length) {
        wood.tri(previous[j - 1], ring[j - 1], previous[j]);
        wood.tri(previous[j], ring[j - 1], q);
      }
      ring.push(q);
    }
    previous = ring;
  }
  const apex = bark(top, 0.5, 0.98, 1.06);
  for (let j = 0; j < sides; j++) wood.tri(previous[j], apex, previous[j + 1]);

  // Tapered structural forks support the individual sprays. The finer brown
  // rachis and lateral veins continue across the cut-out surface from its base.
  function branch(a: P3, b: P3, angle: number) {
    const radius = trunk * (oak ? 0.54 : 0.41);
    const edge = [-1, 1].map((sign) =>
      bark(add3(a, polar(angle + 1.571, sign * radius, 0)), 0.5 + sign * 0.12, 0.1, 0.92),
    );
    const foot = bark(add3(a, [0, -radius * 1.6, 0]), 0.5, 0.1, 0.65),
      tip = bark(b, 0.5, 0.87, 1.12);
    wood.tri(edge[0], tip, edge[1]);
    wood.tri(edge[0], foot, tip);
    wood.tri(edge[1], tip, foot);
  }
  const stock = 0.88 + 0.22 * rand();
  function spray(a: P3, b: P3, angle: number, span: number, roll: number, bow: number, flat = false) {
    const mirror = rand() < 0.5,
      tone = stock * (0.86 + 0.27 * rand());
    let last = 0;
    const rows = flat ? 1 : 2;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const center = mix3(a, b, t);
      if (j === 1 && !flat) center[1] += bow;
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        dy = b[1] - a[1],
        hyp = Math.hypot(dx, dz, dy);
      const k = roll + (t - 0.5) * 0.35,
        side = Math.cos(k),
        cross = Math.sin(k) / hyp;
      const across: P3 = [
        -Math.sin(angle) * side - dy * Math.cos(angle) * cross,
        Math.hypot(dx, dz) * cross,
        Math.cos(angle) * side - dy * Math.sin(angle) * cross,
      ];
      const start = leaves.positions.length / 3;
      for (const sign of [-1, 1]) {
        const distance = sign * span * 0.5;
        const p: P3 = [
          center[0] + distance * across[0],
          center[1] + distance * across[1],
          center[2] + distance * across[2],
        ];
        const c = tone * (0.75 + (0.52 * (center[1] - origin[1])) / h + (0.18 * t - 0.1));
        leaves.point(p, 1, uv(tile, sign > 0 !== mirror ? 1 : 0, t), [c, c, c * (0.93 + 0.08 * rand())]);
      }
      if (j) {
        leaves.tri(last, last + 1, start);
        leaves.tri(last + 1, start + 1, start);
      }
      last = start;
    }
  }
  if (spruce) {
    // Staggered whorls of wide down-swept boughs, then upright terminal shoots.
    const n = far ? 34 : 46;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        angle = phase + i * 2.4 + 0.23 * rand();
      const start = stem(fork + 0.63 * t);
      const end = add3(
        start,
        polar(angle, r * (1 - 0.86 * t) * (0.83 + 0.18 * rand()), h * (0.17 * t - 0.094 + 0.044 * rand())),
      );
      spray(start, end, angle, r * (1.14 - 0.86 * t), (0.5 - rand()) * 2.8, -0.025 * h, true);
    }
    for (let i = 0; i < 3; i++)
      spray(stem(0.84), add3(top, polar(phase + 2.1 * i, 0.085 * r, 0)), phase + 2.1 * i, 0.34 * r, 0.4, 0, true);
    return;
  }
  const tiers = far ? 4 : 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers,
      angle = phase + i * 2.4 + 0.26 * rand();
    const base = mix3(root, top, t * (poplar ? 0.98 : willow ? 0.37 : 0.66));
    const reach = (poplar ? 0.49 : willow ? 0.72 : oak ? 0.59 : 0.5) * r * (1 - 0.39 * t) * (0.85 + 0.22 * rand());
    const elbow = add3(base, polar(angle, reach, h * (poplar ? 0.19 : willow ? 0.26 : oak ? 0.13 : 0.17)));
    branch(base, elbow, angle);
    const start = mix3(base, elbow, 0.76);
    if (willow) {
      for (const sign of [-1, 1]) {
        const dir = angle + sign * 0.67;
        const cap = add3(start, polar(dir, r * 0.42, 0.08 * h));
        spray(start, cap, dir, 0.72 * r, sign * 0.58, 0.067 * h, true);
        for (let j = 0; j < 2; j++) {
          const dir2 = dir + j * 0.82;
          const end = add3(cap, polar(dir2, 0.079 * r, -h * (0.33 + 0.18 * rand())));
          spray(cap, end, dir2, 0.68 * r, 0.1, 0.12, true);
        }
      }
      spray(base, add3(elbow, polar(angle, 0.13 * r, 0.101 * h)), angle, 1.07 * r, 0.73, 0.51);
    } else {
      for (const sign of [-1, 0, 1]) {
        const dir = angle + sign * (0.95 + rand() * 0.45);
        const len = (poplar ? 0.55 : oak ? 0.61 : 0.68) * (0.84 + 0.2 * rand()) * r;
        const rise = poplar ? 0.31 - 0.21 * t : oak ? 0.09 + 0.17 * t : 0.17 + 0.13 * t;
        const end = add3(
          start,
          polar(dir, len, Math.min(0.985 * h + origin[1] - start[1], h * (rise + 0.12 * (rand() - 0.5)))),
        );
        spray(start, end, dir, r * (poplar ? 1.06 : 1.14), sign * 1.2 + 0.57 * (rand() - 0.5), h * 0.036, far);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = phase + (turn * i) / 3;
    spray(
      mix3(root, top, 0.59),
      add3(stem(0.98), polar(a, r * (poplar ? 0.18 : 0.39), 0)),
      a,
      r * 1.1,
      0.28,
      0.08,
      far || willow,
    );
  }
}

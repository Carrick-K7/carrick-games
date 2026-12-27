import * as THREE from 'three';
import { NatureMesh, add3, mix3, polar, turn, type P3 } from './villaNatureGeometry.js';
import { riparianSeed } from './villaRiparianGround.js';
import { WOODLAND_KINDS, type WoodlandKind } from './villaWoodlandAtlas.js';

const bole = { oak: 0x92836e, poplar: 0xd7d5c9, spruce: 0x876751, maple: 0x9a8068, willow: 0x87765f };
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
    wood.point(p, 1, uv(5, .107 + .874 * u, poplar ? .755 + .224 * v : .110 + .60 * v), [woodColour.r * shade, woodColour.g * shade, woodColour.b * shade]);
  // A flare at ground level, a narrower shoulder above the roots, and
  // fewer sides where the crown hides the leader. Join unlike rings by
  // angular order without leaving cracks or duplicating a whole course.
  function join(a: number[], b: number[]) {
    const n = a.length - 1, m = b.length - 1;
    let i = 0, j = 0;
    while (i < n || j < m) {
      if ((i + 1) * m <= (j + 1) * n) { wood.tri(a[i], b[j], a[i + 1]); i++; }
      else { wood.tri(a[i], b[j], b[j + 1]); j++; }
    }
  }
  const flare = poplar ? .74 : spruce ? .83 : willow ? 1.23 : 1;
  let previous: number[] = [];
  for (const [level, width, sides, v] of far
    ? [[-.029, 1.13, 8, .025], [fork, .73, 5, .69]]
    : [[-.008, 1.2, 12, .025], [.053, 1.015, 8, .22], [fork, .75, 6, .75]]) {
    const ring: number[] = [];
    for (let j = 0; j <= sides; j++) {
      const u = (j % sides) / sides, a = phase + turn * u + level * .37;
      const root = (.50 + .50 * Math.sin(turn * u * (far ? 3 : 4) + 1.3 * phase)) ** 2;
      const ridge = .51 * Math.sin(3 * a + level) + .49 * Math.sin(7 * a + .73);
      const size = level < 0 ? (far ? .35 : .81) * flare * root : level < .1 ? .29 * root : 0;
      const base = stem(level), rad = (width + size + .115 * ridge) * trunk;
      const height = level < 0 ? 0 : (level < .1 ? .25 * root : .1 * ridge) * trunk;
      const light = level < 0 ? .28 + .33 * root : (level < .1 ? .74 + .36 * root : .91) + .14 * ridge;
      ring.push(bark(add3(base, polar(a, rad, height)), j / sides, v, light));
    }
    if (previous.length) join(previous, ring);
    previous = ring;
  }
  const apex = bark(top, .5, .986, 1.05);
  for (let j = 0; j < previous.length - 1; j++) wood.tri(previous[j], apex, previous[j + 1]);

  // The low forks are exposed at walking height. Give each a rounded
  // underside and an angled elbow, with the broad collar inside the trunk.
  function branch(a: P3, b: P3, angle: number, curved = false) {
    const radius = trunk * (oak ? .50 : spruce ? .245 : .37);
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const u = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const v = u.clone().cross(axis).normalize();
    function loop(c: P3, r: number, t: number) {
      const ring: number[] = [];
      for (let j = 0; j <= 3; j++) {
        const phi = turn * (j % 3) / 3 + t * .37;
        const p = new THREE.Vector3(...c).addScaledVector(u, -r * Math.sin(phi)).addScaledVector(v, r * Math.cos(phi));
        ring.push(bark(p.toArray(), .31 + j * .126, .11 + t, .75 + .25 * Math.cos(phi)));
      }
      return ring;
    }
    let end = loop(a, radius, 0);
    let takeoff = mix3(a, b, .82);
    if (curved) {
      const joint = add3(mix3(a, b, .55), polar(angle + 1.571, .31 * radius, -.89 * radius));
      const elbow = loop(joint, .67 * radius, .35);
      join(end, elbow); end = elbow;
      // Anchor the sprays to the bent outer segment, at the same reach.
      takeoff = mix3(joint, b, .60);
    }
    const tip = bark(b, .50, .84, 1.09);
    for (let j = 0; j < 3; j++) wood.tri(end[j], tip, end[j + 1]);
    return takeoff;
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
      // Vary the pitch of neighbouring sprays. Their buds still meet at
      // the same socket, while the tips roll out of their shared plane.
      const twist = far || willow ? .35 : .68 + .21 * Math.sin(angle * 3);
      const k = roll + (t - 0.5) * twist,
        side = Math.cos(k),
        cross = Math.sin(k) / hyp;
      const across: P3 = [
        -Math.sin(angle) * side - dy * Math.cos(angle) * cross,
        Math.hypot(dx, dz) * cross,
        Math.cos(angle) * side - dy * Math.sin(angle) * cross,
      ];
      const start = leaves.positions.length / 3;
      for (const sign of [-1, 1]) {
        const distance = sign * span * .5 * (far || willow ? 1 : 1 - .17 * t + .14 * Math.sin(t * Math.PI));
        const p: P3 = [
          center[0] + distance * across[0],
          center[1] + distance * across[1],
          center[2] + distance * across[2],
        ];
        const c = tone * (0.75 + (0.52 * (center[1] - origin[1])) / h + (0.18 * t - 0.1));
        const russet = kind === 'maple' && !far ? .36 * Math.sin(angle * 4.1 + phase) : 0;
        const gold = kind === 'maple' && !far ? THREE.MathUtils.smoothstep(t * .41 + (center[1] - origin[1]) / h, .53, 1.19) : 0;
        leaves.point(p, 1, uv(tile, sign > 0 !== mirror ? 1 : 0, t),
          [c * (1 + 1.40 * gold), c * (1 - (.31 + russet) * gold), c * (.93 + .08 * rand() - .24 * gold)]);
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
    const n = far ? 32 : 40;
    for (let i = 0; i < n; i++) {
      const t = i / n,
        angle = phase + i * 2.4 + 0.23 * rand();
      const start = stem(fork + 0.63 * t);
      const end = add3(
        start,
        polar(angle, r * (1 - 0.86 * t) * (0.83 + 0.18 * rand()), h * (0.17 * t - 0.094 + 0.044 * rand())),
      );
      if (!far && i < 4) branch(start, mix3(start, end, .80), angle);
      spray(start, end, angle, r * (1.17 - .89 * t), (0.5 - rand()) * 1.85, -.025 * h, true);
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
    const terminal = far && i === tiers - 1;
    const start = terminal ? base : branch(base, elbow, angle, !far && i < (willow ? 1 : 2));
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
      spray(base, add3(elbow, polar(angle, 0.13 * r, 0.101 * h)), angle, 1.07 * r, .73, .51, !far && i > 1);
    } else {
      for (const sign of [-1, 0, 1]) {
        const dir = angle + sign * (0.95 + rand() * 0.45);
        const len = (poplar ? 0.55 : oak ? 0.61 : 0.68) * (0.84 + 0.2 * rand()) * r;
        const rise = poplar ? 0.31 - 0.21 * t : oak ? 0.09 + 0.17 * t : 0.17 + 0.13 * t;
        const end = add3(
          start,
          polar(dir, len, Math.min(0.985 * h + origin[1] - start[1], h * (rise + 0.12 * (rand() - 0.5)))),
        );
        spray(start, end, dir, r * (poplar ? 1.06 : 1.14), sign * 1.2 + 0.57 * (rand() - 0.5), h * .036, far || sign === (i % 2 ? 1 : -1) || (i === 4 && sign === 0));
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

import * as THREE from 'three';
import { FittingSkin, formedTube, vessel, type XYZ } from './villaFittingGeometry.js';
import { barMaterial, TeaBench } from './villaKilnFinish.js';

// Original sections in millimetres. The first point of the inside is the
// outer edge of the flat well. The liquid solver uses the very same turn.
const well = [[4, 11], [4.5, 15], [6, 18], [8, 19.6], [11, 20.5], [15, 21.2],
  [23.4, 22], [25.4, 22.9], [26.6, 23.7], [27, 24.2]] as const;
export const GONGFU_CUP_SIDES = 32;
export const GONGFU_WARE = {
  stoveHeight: .180, kettleTip: [.100, .078, 0] as XYZ, potTip: [.071, .044, 0] as XYZ,
  lidHeight: .042, potMouth: .047, potRadius: .018,
  cupHeight: .027, cupRadius: .025, cupFloor: .004, cupFill: .0234, cupWetRadius: .022,
  cupProfile: well.map(([h, r]) => [h / 1000, r / 1000] as const),
} as const;

type Profile = readonly (readonly [radius: number, height: number])[];
type Port = { x: number; y: number; radius: number };
type Ring = number[];

// Both turned walls stop at the spring of the spout. Continue the same
// sixteen edges into a hollow duct, including its inner return and cut lip.
// An empty path leaves the clay stove's air intake open through both walls.
function piercedTurn(foot: Profile, outer: Profile, rim: Profile, inner: Profile, floor: Profile,
  path: Port[], wall: number, sides: number, half = 2) {
  const skin = new FittingSkin();
  const ring = ([r, y]: Profile[number], row = -1, last = -1) => r === 0 ? [skin.point(0, y, 0)] :
    Array.from({ length: sides }, (_, i) => {
      const j = Math.min(i, sides - i), a = Math.PI * 2 * i / sides;
      if (j < half && row > 0 && row < last) return -1; // inside the port
      const arch = !path.length && row === 1 && j < half ? 7 * (1 - (j / half) ** 2) : 0;
      return skin.point(r * Math.cos(a), y + arch, r * Math.sin(a));
    });
  function run(start: Ring, profile: Profile, end: Ring) {
    let prev = start;
    for (const section of profile) {
      const next = ring(section); skin.join(prev, next); prev = next;
    }
    skin.join(prev, end);
  }
  const branch = (profile: Profile, inside: boolean) => {
    const last = profile.length - 1, rows = profile.map((section, i) => ring(section, i, last));
    for (let i = 0; i < last; i++) for (let j = half; j < sides - half; j++) {
      const a = rows[i], b = rows[i + 1], k = j + 1;
      if (inside) { skin.face(a[j], b[k], b[j]); skin.face(a[j], a[k], b[k]); }
      else { skin.face(a[j], b[j], b[k]); skin.face(a[j], b[k], a[k]); }
    }
    let end: Ring = [];
    const angles: number[] = [];
    const edge = (i: number, j: number) => {
      end.push(rows[i][(sides + j) % sides]);
      angles.push(Math.atan2(i * 2 / last - 1, j / half));
    };
    for (let j = -half; j <= half; j++) edge(0, j);
    for (let i = 1; i <= last; i++) edge(i, half);
    for (let j = half - 1; j >= -half; j--) edge(last, j);
    for (let i = last - 1; i > 0; i--) edge(i, -half);
    for (const [i, p] of path.entries()) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      const turn = Math.atan2(b.y - a.y, b.x - a.x), r = p.radius - (inside ? wall : 0);
      const next = angles.map(t => skin.point(p.x - Math.sin(turn) * r * Math.sin(t),
        p.y + Math.cos(turn) * r * Math.sin(t), r * Math.cos(t)));
      skin.join(end, next, inside); end = next;
    }
    return { start: rows[0], top: rows[last], end };
  };
  const out = branch(outer, false), back = branch(inner, true);
  skin.join(out.end, back.end);
  run(back.start, [...floor, ...foot], out.start);
  run(out.top, rim, back.top);
  return skin.geometry();
}

const point = (x: number, y: number, radius: number): Port => ({ x, y, radius });

// Clay tones, pooling inside the thrown wall, and the colder cut lines are
// all fixed in object space, including when the kettle rolls over the pot.
function fire(g: THREE.BufferGeometry, tint: number, vary?: (c: THREE.Color, y: number, r: number) => void) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const rgb = new Float32Array(3 * p.count), c = new THREE.Color(), base = new THREE.Color(tint);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
    const inside = x * n.getX(i) + z * n.getZ(i) < -.5 * r;
    const mark = Math.sin(y * .89 + .33 * Math.sin(3 * a)) * .048 + Math.sin(a * 6 + .12 * y) * .024;
    c.copy(base).multiplyScalar((inside ? .72 : 1) + mark);
    vary?.(c, y, r);
    c.toArray(rgb, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return g.scale(.001, .001, .001);
}

// Soft return from the tea room glazing. Use the local ceramic coordinates
// for the wheel marks, the reflected view for the moving window highlight.
function ceramic(glazed: boolean) {
  const mat = barMaterial(0xffffff, glazed ? .24 : .44, glazed ? 'ash' : 'red-clay');
  mat.customProgramCacheKey = () => glazed ? 'gongfu-porcelain' : 'gongfu-zhuni';
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vThrown;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vThrown=position*1000.;');
    shader.fragmentShader = 'varying vec3 vThrown;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 wNormal = inverseTransformDirection(normal, viewMatrix);
      vec3 v = normalize(vViewPosition);
      vec3 reflected = inverseTransformDirection(reflect(-v, normal), viewMatrix);
      float lit = clamp(dot(outgoingLight,vec3(.28,.58,.14)),0.,1.);
      float window = smoothstep(.34,.88,-reflected.z)*smoothstep(-.03,.25,reflected.y)
                   * (1.-smoothstep(.72,.86,reflected.y))*(1.-smoothstep(.48,.79,abs(reflected.x+.2)));
      float sheen = 1.-clamp(dot(normal,v),0.,1.);
      float y = vThrown.y;
      ${glazed ? `
        // Underglaze cobalt, filtered at distance to avoid a broken hairline.
        float pad = max(.08,.55*fwidth(y));
        float dist = min(abs(y-20.85)-.60,abs(y-23.45)-.32);
        float band = (1.-smoothstep(-pad,pad,dist))*smoothstep(22.14,22.75,length(vThrown.xz));
        outgoingLight *= mix(vec3(.83,.92,.96)*(.74+.26*smoothstep(0.,12.,y)),
                             vec3(.035,.12,.24),band);
        outgoingLight += (window*.21+.089*sheen*sheen)*lit*vec3(.93,.98,1.);
      ` : `
        float grain = fract(52.982*fract(dot(floor(vThrown*4.),vec3(.06711,.00584,.043))));
        float wheel = sin(y*6.4+.23*sin(vThrown.x*.24));
        float relief = dot(wNormal,vec3(-.51,.62,-.58));
        outgoingLight *= (.74+.35*relief)*(1.+.033*wheel+.072*(grain-.5));
        outgoingLight += (.20*window+.17*sheen*sheen)*lit*vec3(1.,.88,.70);
      `}
      #include <opaque_fragment>`);
  };
  return mat;
}

function mengchen(parent: THREE.Object3D) {
  const clay = ceramic(false);
  const pot = new TeaBench(parent, 'gongfu/mengchen'), lid = new TeaBench(parent, 'gongfu/lid');
  const red = 0x893c25;
  const body = piercedTurn(
    [[15, 2.1], [15.7, .3], [16, 0], [19, 0], [19.5, .6], [19.6, 2.4], [23, 3.6], [27.5, 5.4]],
    [[31.2, 9], [34, 13], [35.5, 17], [36, 21], [35.5, 25]],
    [[33.5, 30], [30.5, 34], [28.5, 36], [28.4, 36.6], [27.7, 37.1], [27.2, 37.1],
      [21.6, 41.6], [20.4, 43], [20.4, 45.8], [21.2, 46.3], [21, 47], [18, 47], [18, 42],
      [23, 38], [28, 34], [31, 30]],
    [[29, 9], [31.5, 13], [33, 17], [33.5, 21], [33, 25]],
    [[25, 6], [20, 4.5], [15, 4], [0, 4], [0, 2.1]],
    [point(37, 17, 7.7), point(42, 18.6, 6.4), point(46, 22, 5.1), point(50, 28, 4.1),
      point(54, 34, 3.5), point(59, 39.4, 3), point(64.6, 42.7, 2.7), point(69.6, 44, 2.8),
      point(71, 44, 3.1)], 1.15, 40);
  pot.geometry(fire(body, red, (c, y) => { if (y === 36.6 || y === 45.8) c.multiplyScalar(.62); }), clay);
  // The thumb rest, cut spout and mouth lie on the same 47 mm plane.
  pot.geometry(fire(formedTube([[-27.6, 35.3, 0, 4.7, 5.7], [-31.4, 39.5, 0, 4.6, 5.3], [-38, 42, 0, 4.4, 5],
    [-45, 43, 0, 4, 4.4], [-50, 42.5, 0, 3.8], [-55, 40, 0, 3.5], [-58, 35, 0, 3.4],
    [-59, 30, 0, 3.4], [-58, 24, 0, 3.4], [-55, 19, 0, 3.5], [-50, 15, 0, 3.6],
    [-44, 12, 0, 3.7], [-37, 10.1, 0, 4], [-32, 12.6, 0, 4.5, 5.4]], 12), red), clay);
  // A 1.6 mm open vent goes through the knob. The flange at h=5 mm
  // bears on the rim; the raised underside clears leaves inside the pot.
  lid.geometry(fire(vessel([[.8, 7], [11, 6], [15, 4.5], [15.2, .5], [15.8, 0], [17, 0],
    [17.4, .5], [17.4, 4.8], [18, 5], [21, 5], [21.5, 5.6], [21.4, 6.5], [20, 7.1],
    [17, 7.7], [10, 10], [4.7, 10.4], [3.6, 11.4], [4, 12.8], [6, 14.7], [6.5, 17.3],
    [5.6, 19.8], [3.7, 21.4], [1.1, 22], [.8, 21.6], [.8, 7]], 32), red), clay);
  return { pot: pot.finish(), lid: lid.finish() };
}

export const GONGFU_LARGE = {
  potTip: [.084, .0414, 0] as XYZ, potRadius: .024, potMouth: .042, lidHeight: .0365,
} as const;

/** The wider pot is thrown low with a full shoulder, a collared rim and a
 * lifting bridge. It has its own cavity, bore and skirt, all in millimetres. */
export function createGongfuLargePot(parent: THREE.Object3D) {
  const pot = new TeaBench(parent, 'gongfu/large-pot'), lid = new TeaBench(parent, 'gongfu/large-lid');
  const clay = ceramic(false), plum = 0x693736;
  const body = piercedTurn(
    [[20, 2], [21, .5], [21.5, 0], [25, 0], [25.4, .6], [25.4, 2.3], [31, 3.1], [36, 4.8], [39, 6.7]],
    [[41.2, 9], [43.2, 12], [44.2, 16], [44.2, 20], [43.7, 24]],
    [[43.3, 26], [43.6, 26.4], [43.6, 27], [43.2, 27.5], [42.5, 27.6],
      [42.3, 28.4], [42.6, 28.8], [41.1, 31.5], [38.3, 34], [33, 36.4], [28, 37.8],
      [26.6, 38.5], [26.6, 40.6], [27.6, 41.1], [27.3, 42], [24, 42], [24, 36],
      [31.1, 34.5], [36.1, 32], [38.4, 30], [40.1, 27]],
    [[38.1, 9], [40.1, 12], [41.1, 16], [41.1, 20], [40.6, 24]],
    [[33.1, 6], [28, 4.7], [22, 4], [0, 4], [0, 2]],
    [point(46, 17, 7.5), point(52, 18.9, 6), point(59, 23, 4.8), point(66, 27.6, 4.1),
      point(74, 32.2, 3.6), point(79, 35.2, 3.3), point(82, 37, 3.2),
      point(83.5, 39.1, 3.3), point(84, 41.4, 3.5)], 1.35, 40);
  pot.geometry(fire(body, plum, (c, y) => {
    if (y > 27.5 && y < 28.8) c.multiplyScalar(.55);
    if (y === 27 || y === 42) c.multiplyScalar(1.3);
  }), clay);
  pot.geometry(fire(formedTube([[-40.2, 30.1, 0, 4.3, 5.2], [-46.3, 35.2, 0, 4.1, 5.4],
    [-50, 37.2, 0, 3.9, 5], [-56, 38.2, 0, 3.8, 4.8], [-63, 38, 0, 3.8, 4.2],
    [-68, 36.4, 0, 3.6, 4.1], [-71, 33, 0, 3.5, 4], [-72.2, 28, 0, 3.5, 4],
    [-72, 21, 0, 3.5, 4], [-70, 14.6, 0, 3.5, 4], [-66, 10, 0, 3.6, 4.1],
    [-60, 7, 0, 3.8, 4.3], [-53, 5.4, 0, 3.8, 4.7], [-46.2, 5.7, 0, 3.8, 5],
    [-40.3, 10, 0, 3.8, 5.2]], 12), plum), clay);

  // The central vent exits beneath the bridge. Its feet are joined only to
  // the outer dome, leaving the underside and the air channel clear.
  lid.geometry(fire(vessel([[1, 7.6], [12, 6.8], [20, 5], [21.2, 4.6], [21.3, .6],
    [21.8, 0], [23, 0], [23.4, .6], [23.4, 5.3], [24, 5.5], [27.4, 5.5],
    [28, 6.1], [27.9, 7], [26.8, 7.4], [25, 7.4], [23, 8], [17, 9], [10, 9.8],
    [2, 10.3], [1, 10.1], [1, 7.6]], 40), plum), clay);
  lid.geometry(fire(formedTube([[-14.5, 8.2, 0, 3.3, 4.5], [-14.2, 11.2, 0, 3.1, 4.3],
    [-12.2, 15.6, 0, 2.8, 3.8], [-9.4, 17.9, 0, 2.6, 3.6], [-5, 19.1, 0, 2.5, 3.6],
    [0, 19.4, 0, 2.5, 3.6], [5, 19.1, 0, 2.5, 3.6], [9.4, 17.9, 0, 2.6, 3.6],
    [12.2, 15.6, 0, 2.8, 3.8], [14.2, 11.2, 0, 3.1, 4.3], [14.5, 8.2, 0, 3.3, 4.5]], 12), plum), clay);
  for (const batch of [pot.finish(), lid.finish()]) for (const part of batch.children) part.castShadow = false;
  return { pot: pot.root, lid: lid.root };
}

function sandKettle(parent: THREE.Object3D) {
  const kettle = new TeaBench(parent, 'gongfu/yushu');
  const sand = barMaterial(0xffffff, .72, 'ash'), reed = barMaterial(0xffffff, .58, 'elm');
  const body = piercedTurn(
    [[32, 1.4], [32.4, 0], [38, 0], [40, 1], [40, 3], [45, 5.3], [48, 8]],
    [[50.5, 14], [53.5, 20], [54.5, 28], [54.5, 36], [52.5, 44]],
    [[49.5, 53], [46.5, 61], [41, 67], [35, 71.5], [31, 73], [32, 76.6], [31.4, 78],
      [27, 78], [27, 74], [30, 72], [37, 67], [43, 61], [46, 53]],
    [[47, 14], [50, 20], [51, 28], [51, 36], [49, 44]],
    [[43, 9], [37, 6], [31, 5], [0, 5], [0, 1.4]],
    [point(56, 29, 13.7), point(63, 32, 11), point(69, 39, 8), point(74, 51, 6.6),
      point(78, 61, 5.6), point(83, 69, 5), point(89, 74, 5), point(96, 77, 5.4),
      point(100, 78, 6.2)], 1.9, 36);
  kettle.geometry(fire(body, 0x755141, (c, y) => {
    if (y < 14) c.multiplyScalar(.49);
    if (y === 67 || y === 73) c.multiplyScalar(.68);
  }), sand);
  kettle.geometry(fire(vessel([[1.3, 78], [20, 76.5], [26, 77], [27, 78], [32, 78],
    [33, 79.2], [32, 81], [27, 82], [15, 85], [6, 85.5], [6, 89.5], [10, 92],
    [10, 95], [7, 98], [1.3, 99], [1.3, 78]], 28), 0x7f5644), sand);
  // Bent bamboo bail in two clay sockets. Narrow binding wraps follow the
  // handle's straight grip. Darker culm nodes break up the long sweep.
  for (const side of [-1, 1]) {
    const lug = formedTube([[0, 54, 47.5 * side, 10.3], [0, 56.8, 55 * side, 9],
      [0, 58, 58 * side, 7]], 14, 0, [1, 0, 0]);
    kettle.geometry(fire(lug, 0x765141), sand);
  }
  const bail = formedTube([[0, 54, -54, 4.8], [0, 72, -59, 4.5], [0, 92, -61, 4.3],
    [0, 110, -59, 4.3], [0, 127, -54, 4.3], [0, 144, -45, 4.3], [0, 156, -34, 4.5],
    [0, 163, -24, 4.6], [0, 163, 24, 4.6], [0, 156, 34, 4.5], [0, 144, 45, 4.3],
    [0, 127, 54, 4.3], [0, 110, 59, 4.3], [0, 92, 61, 4.3], [0, 72, 59, 4.5],
    [0, 54, 54, 4.8]], 10, 0, [1, 0, 0]);
  kettle.geometry(fire(bail, 0xc08a4b, (c, y) => { if (y < 80) c.multiplyScalar(.42); }), reed);
  const binding: XYZ[] = [[0, -23, 0], [5, -23, 5]];
  for (let i = -21; i <= 21; i += 3) binding.push([6.4, i, 6.4], [5.9, i + 1.4, 5.9]);
  binding.push([5, 23, 5], [0, 23, 0]);
  kettle.geometry(fire(vessel(binding, 10), 0xbd8847, (c, y, r) => {
    if (Math.abs(y) > 18) c.setHex(0x6d3927);
    else if (r < 6) c.multiplyScalar(.62);
  }), reed, [0, .163, 0], [Math.PI / 2, 0, 0]);
  return kettle.finish();
}

function stoveBody(parent: THREE.Object3D) {
  const stove = new TeaBench(parent, 'gongfu/stove'), earth = barMaterial(0xffffff, .77, 'red-clay');
  const wall = piercedTurn(
    [[45, 5], [50, 0], [68, 0], [72, 4], [72, 8], [67, 11], [65, 16], [63, 25]],
    [[62, 35], [61, 75]],
    [[61, 84], [63, 85], [63, 88], [60, 89], [59, 95], [59, 121], [61, 139],
      [63, 148], [66, 150], [67, 155], [65, 158], [55, 158], [53, 155], [51, 139],
      [49, 121], [49, 90]],
    [[52, 35], [51, 75]], [[54, 22], [50, 16], [0, 16], [0, 5]], [], 0, 40, 3);
  stove.geometry(fire(wall, 0xb05d3e, (c, y, r) => {
    if (r < 55) c.multiplyScalar(.095);
    if (y === 89 || y === 11) c.multiplyScalar(.43);
    if (y >= 148) c.multiplyScalar(.72);
  }), earth, [0, 0, 0], [0, -Math.PI / 3, 0]);
  // Recessed charcoal-coloured heating plate, no light or flame source.
  stove.geometry(fire(vessel([[0, 123], [49, 123], [49, 129], [44, 129], [42, 130], [0, 130]], 28), 0x332824), earth);
  for (let j = -3; j <= 3; j++) {
    const x = j * 12, z = Math.sqrt(41 ** 2 - x ** 2);
    const grate = formedTube([[x, 130, -z, 3], [x, 130, z, 3]], 8, 0, [1, 0, 0]);
    stove.geometry(fire(grate, 0x514137), earth);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    stove.at(0, 0, 0, a, () => {
      const lug = vessel([[0, 149, 0, 56], [7, 152, 13, 56], [10, 159, 14, 54],
        [13, 169, 12, 46], [14, 177, 10, 41], [12, 180, 8, 41], [0, 180, 0, 41]], 14);
      stove.geometry(fire(lug, 0x754030), earth);
    });
  }
  return stove.finish();
}

/** The same small porcelain form in the visitor's fingers and on the tray. */
export function createGongfuCup() {
  // Paired cobalt hairlines beneath the glaze.
  const profile: Profile = [[0, 2], [9, 2], [9.4, 0], [11.8, 0], [12, 1.3], [12.2, 2.5],
    [16, 3.1], [19, 4.6], [21, 7], [22, 10.7], [22.5, 15], [22.9, 20], [23, 21.4],
    [23.1, 21.8], [23.2, 22.3], [23.4, 23], [23.6, 23.5], [23.8, 24], [24.5, 25.1],
    [25, 26.3], [24.8, 26.8], ...[...well].reverse().map(([h, r]) => [r, h] as const), [0, 4]];
  const porcelain = ceramic(true);
  const shell = fire(vessel(profile, GONGFU_CUP_SIDES), 0xfffdf5, (c, y, r) => {
    if (y <= 1.5) c.setHex(0xcbb99b);
    else if (y >= 26.5) c.setHex(0xfffdf6);
    else if (y <= 8 && r < 19) c.setHex(0xdde9e4);
  });
  const cup = new THREE.Mesh(shell, porcelain);
  cup.name = 'gongfu/cup'; cup.receiveShadow = true;
  return cup;
}

/** Every moving part bears on its own local y=0. The caller positions the
 * seven independent nodes and rotates each pour about -Z, with +X forward. */
export function createGongfuWare(parent: THREE.Object3D) {
  const stove = stoveBody(parent), kettle = sandKettle(parent), { pot, lid } = mengchen(parent);
  const first = createGongfuCup();
  const cups = [first, first.clone(), first.clone()];
  cups.forEach((cup, i) => { cup.name += '-' + (i + 1); parent.add(cup); });
  for (const piece of [stove, kettle, pot, lid]) for (const part of piece.children) part.castShadow = false;
  return { stove, kettle, pot, lid, cups };
}

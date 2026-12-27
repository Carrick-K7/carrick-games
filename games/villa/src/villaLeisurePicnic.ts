import * as THREE from 'three';
import { villaTerrainHeight } from './villaEstateLayout.js';
import { LeisureCraft, turn, type Point } from './villaLeisureCraft.js';
import { leisureSpots } from './villaLeisure.js';

// The broad meadow has a soft grade. Drape the cloth and its tassels over
// the same ground as the player's feet, before fitting the basket and cup.
const spot = leisureSpots.find(s => s.kind === 'meadow')!;
export const clothY = (x: number, z: number) =>
  villaTerrainHeight(spot.x + x, spot.z + z) - spot.y + .009 +
  .003 * Math.sin(x * 29 + z * 5) + .002 * Math.sin(x * 15 - z * 21);

function gingham() {
  const width = 128, pixels = new Uint8Array(width * width * 4);
  for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x);
    const weave = (x + y) % 2 ? 1.035 : .946;
    const stripe = (v: number) => v < 59 ? .97 : v > 65 && v < 72 ? .52 : v > 76 && v < 79 ? .43 : 0;
    const amount = .5 * (stripe(x) + stripe(y));
    pixels[i] = Math.min(255, (249 - 81 * amount) * weave);
    pixels[i + 1] = (230 - 161 * amount) * weave;
    pixels[i + 2] = (194 - 133 * amount) * weave;
    pixels[i + 3] = 255;
  }
  const map = new THREE.DataTexture(pixels, width, width, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 5);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function basket(b: LeisureCraft) {
  const x = -.408, z = -1.317, y = clothY(x, z);
  const straw = 0xb77842, rim = 0xe4a756;
  const path = (a: number, rise: number, scale = 1): Point =>
    [x + Math.sin(a) * .27 * scale, y + rise, z + Math.cos(a) * .176 * scale];
  const bowl = new THREE.LatheGeometry([[0, 0], [.88, 0], [1, .229], [.935, .233], [.808, .026], [0, .026]]
    .map(v => new THREE.Vector2(...v)), 32).scale(.27, 1, .176);
  b.shape(bowl, [x, y, z], 0x6d4126, undefined, straw);
  for (let i = 0; i < 32; i++) {
    const a = i * turn / 32;
    b.rod(path(a, .014, .89), path(a, .233, 1.008), .0065, i % 2 ? rim : straw, .007, 5);
  }
  for (let j = 0; j < 10; j++) {
    const count = 64;
    const points = Array.from({ length: count + 1 }, (_, i) => path(turn * i / count, .018 + .024 * j,
      .889 + .014 * j + .021 * Math.cos(Math.PI * (i * .5 + j))));
    b.tube(points, j === 9 ? .012 : .008, j % 2 ? 0xd7954d : 0xbe7e3d, count);
  }
  for (const side of [-1, 1]) {
    const h = side * .021;
    const handle = Array.from({ length: 17 }, (_, i): Point =>
      [x + .269 * Math.cos(i * Math.PI / 16), y + .209 + .301 * Math.sin(i * Math.PI / 16), z + h]);
    b.tube(handle, .014, rim, 20);
    b.rod(handle[0], handle[1], .018, 0x834524);
    b.rod(handle[15], handle[16], .018, 0x834524);
  }
  b.oval([x + .047, y + .19, z + .062], [.17, .104, .083], 0x9a6238, [.6, .12, .665], 0xf8c477, 18);
  b.oval([x - .117, y + .222, z + .047], [.062, .059, .057], 0x8d331e, undefined, 0xf88e38);
  b.oval([x - .106, y + .282, z + .047], [.041, .007, .016], 0x71914a, [0, 0, -.34]);
  // Stemmed meadow daisies behind the folded linen.
  for (let j = 0; j < 5; j++) {
    const a = 2.41 * j;
    const end: Point = [x - .157 + .107 * Math.sin(a), y + .313 + (j % 3) * .053, z - .07 + .054 * Math.cos(a)];
    b.rod([x - .09, y + .125, z - .07], end, .0035, 0x769250, .002, 5);
    const [px, py, pz] = end;
    for (let k = 0; k < 7; k++) {
      const q = turn * k / 7 + a;
      b.oval([px + .019 * Math.cos(q), py + .016 * Math.sin(q), pz - .009 * Math.sin(q)],
        [.017, .008, .006], j % 2 ? 0xfff7d1 : 0xffbd42, [-.5, 0, q], undefined, 6);
    }
    b.oval(end, [.012, .012, .012], 0xca7519, undefined, undefined, 7);
  }
}

export function picnicModel(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const cloth = new THREE.PlaneGeometry(2.08, 1.736, 46, 39).rotateX(-Math.PI / 2);
  const p = cloth.getAttribute('position'), rgb = new Float32Array(3 * p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) - .862;
    p.setXYZ(i, x, clothY(x, z), z);
    // The sun map ends near the house. Integrate soft grounding into the
    // weave itself so cups and wicker do not hover above the meadow.
    const shade = (cx: number, cz: number, w: number, d: number) =>
      Math.exp(-(((x - cx) / w) ** 2 + ((z - cz) / d) ** 2));
    const light = 1 - .69 * shade(-.392, -1.336, .282, .182)
      - .66 * shade(.009, -.832, .199, .214) - .75 * shade(.36, -.921, .091, .089)
      - .79 * shade(.251, -1.412, .095, .112) - .29 * shade(.285, -1.535, .111, .183);
    rgb.set([light, light, light], i * 3);
  }
  cloth.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  cloth.computeVertexNormals();
  const rug = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: gingham(), vertexColors: true, roughness: .93, side: THREE.DoubleSide }));
  rug.name = 'leisure-gingham';
  rug.receiveShadow = true;
  host.add(rug);
  const b = new LeisureCraft(host, 'leisure-picnic-hamper', stock);
  for (const z of [-1.724, 0]) for (let i = 0; i < 65; i++) {
    const x = (i - 32) * .032, end = z + (z ? -.043 : .043) * (1 + .17 * Math.sin(i * 24));
    b.rod([x, clothY(x, z), z], [x + .011 * Math.cos(3.1 * i), clothY(x, end), end], .0035,
      i % 4 ? 0xffecb8 : 0xaa4739, .003, 5);
  }
  basket(b);
  // Two pieces of matching speckled enamel and a little screw-top flask.
  const enamel = 0x2e6655, lip = 0xffeaba;
  const x = .356, z = -.91, h = clothY(x, z);
  b.turned([x, h, z], [[0, .003], [.061, .003], [.072, .116], [.063, .116], [.057, .018], [0, .018]], enamel, 0x548673);
  b.ring([x, h + .118, z], .069, .005, lip);
  b.rod([x, h + .08, z], [x, h + .094, z], .062, 0x713f24, .062, 24);
  b.ring([x + .096, h + .059, z], .036, .009, enamel, [0, 0, 0]);
  const fx = .24, fz = -1.39, fy = clothY(fx, fz);
  b.turned([fx, fy, fz], [[0, 0], [.065, 0], [.072, .018], [.072, .271], [.06, .298], [.044, .31],
    [.044, .327], [0, .327]], 0x203e36, 0x5b8779);
  b.rod([fx, fy + .309, fz], [fx, fy + .369, fz], .048, 0xd3a463, .048, 24);
  b.ring([fx, fy + .316, fz], .049, .004, 0xfae8b3);
  b.ring([fx, fy + .361, fz], .047, .003, 0x8f5b33);
  for (const h of [.034, .042, .26]) b.ring([fx, fy + h, fz], .072, .0019, 0xb69764);
  b.finish();
}

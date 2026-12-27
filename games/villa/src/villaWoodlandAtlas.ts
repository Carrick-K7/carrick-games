import * as THREE from 'three';
import { riparianSeed } from './villaRiparianGround.js';

export const WOODLAND_KINDS = ['oak', 'poplar', 'spruce', 'maple', 'willow'] as const;
export type WoodlandKind = (typeof WOODLAND_KINDS)[number];
const size = 256,
  width = size * 3,
  height = size * 2;

/** Five branch drawings and a strip of fissured bark. Each spray starts at
 * the lower centre of its tile. Coordinates run from the socket to the tip.
 * The same coverage is available to the shadow pass and to CPU surveys. */
function woodlandPixels() {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let tile = 0; tile < 6; tile++) {
    const offset = (tile % 3) * size + (tile >= 3 ? size * width : 0);
    const rand = riparianSeed(17513 + tile * 7421);
    const kind = WOODLAND_KINDS[tile];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = (offset + y * width + x) * 4;
        if (!kind) {
          // Two lengths of stock within the original sixth chart. White
          // poplar has dark, discontinuous horizontal lenticels. Oak and
          // willow have deep overlapping plates and low lichen patches.
          const q = x + 2.2 * Math.sin(.083 * y + .147 * x) + .77 * Math.sin(.26 * y - .41 * x);
          const grain = Math.sin(q * .49 + Math.sin(q * .18) + .51 * Math.sin(y * .137 - .3 * x));
          const seam = Math.max(0, grain) ** 6;
          const chip = Math.sin(.96 * q + .29 * Math.sin(.55 * y)) * Math.cos(.38 * y + x);
          const fleck = Math.cos(.161 * y - .096 * x) + .72 * Math.sin(.135 * x + .214 * y) + chip * .34;
          const speckle = rand() - .5;
          if (y >= 187) {
            const stripe = Math.sin(y * 2.55 + .66 * Math.sin(.108 * x + Math.sin(y * .7)));
            const cleft = Math.max(0, stripe) ** 4 * Math.max(0, fleck - .23);
            const c = 223 + 22 * speckle - 78 * cleft - 24 * seam + 8 * chip;
            data[i] = c; data[i + 1] = c; data[i + 2] = c - 4;
          } else {
            const lichens = THREE.MathUtils.smoothstep(fleck + .43 * speckle, .72, 1.35) *
              (.5 + .5 * (1 - THREE.MathUtils.smoothstep(y, 21, 79)));
            const c = 205 + 38 * speckle - 88 * seam + 16 * chip + 13 * Math.sin(.143 * q);
            data[i] = c * (1 - .21 * lichens);
            data[i + 1] = c + 36 * lichens;
            data[i + 2] = c * (1 - .12 * lichens);
          }
          // Keep the bark tile out of the neighbouring spruce and willow
          // silhouettes when a grazing view samples a coarser mip level.
          data[i + 3] = x < 20 || y < 20 ? 0 : 255;
        } else {
          data[i] = 83;
          data[i + 1] = 115;
          data[i + 2] = 66;
        }
      }
    if (!kind) continue;
    const colour = {
      oak: [86, 121, 58],
      poplar: [127, 151, 68],
      spruce: [55, 103, 86],
      maple: [123, 133, 53],
      willow: [103, 142, 86],
    }[kind];
    // Tapered strokes also form needles and the lobes of the palmate leaves.
    function stroke(x: number, y: number, a: number, b: number, r: number, end: number, t: number, wood = false) {
      const span = Math.max(Math.abs(a - x), Math.abs(b - y), 1);
      const n = Math.ceil(span);
      const R = (wood ? 104 : colour[0]) * t,
        G = (wood ? 80 : colour[1]) * t,
        B = (wood ? 53 : colour[2]) * t;
      for (let step = 0; step <= n; step++) {
        const u = step / n,
          px = x + (a - x) * u,
          py = y + (b - y) * u,
          w = r + (end - r) * u;
        for (let j = Math.max(1, Math.ceil(py - w)); j <= Math.min(size - 2, py + w); j++) {
          for (let i = Math.max(1, Math.ceil(px - w)); i <= Math.min(size - 2, px + w); i++) {
            if ((i - px) ** 2 + (j - py) ** 2 > w * w) continue;
            const k = 4 * (offset + j * width + i);
            // Model the fold across the blade. Alternate shaded and
            // sunlit halves without enlarging the cut-out silhouette.
            const across = ((i - px) * (b - y) - (j - py) * (a - x)) / (span * Math.max(.8, w));
            const turn = wood ? 1 : .92 + .16 * across + .10 * u;
            data[k] = R * turn;
            data[k + 1] = G * turn;
            data[k + 2] = B * turn;
            data[k + 3] = 255;
          }
        }
      }
    }
    function blade(x: number, y: number, a: number, len: number, shade: number) {
      const rib = (angle: number, length: number, w: number, t: number) => {
        const dx = length * Math.sin(angle),
          dy = length * Math.cos(angle);
        stroke(x, y, x + dx * 0.48, y + dy * 0.48, 0.7, w, t);
        stroke(x + dx * 0.48, y + dy * 0.48, x + dx, y + dy, w, 0.55, t * 1.11);
      };
      if (kind === 'maple') {
        for (let i = -2; i <= 2; i++)
          rib(a + i * 0.54, len * (1 - 0.16 * Math.abs(i)), len * 0.16, shade * (1 + i * 0.06));
      } else if (kind === 'oak') {
        rib(a, len, len * 0.24, shade);
        for (const side of [-1, 1])
          for (const f of [0.3, 0.56])
            stroke(
              x + len * f * Math.sin(a),
              y + len * f * Math.cos(a),
              x + len * (f + 0.18) * Math.sin(a) + side * len * 0.28 * Math.cos(a),
              y + len * (f + 0.18) * Math.cos(a) - side * len * 0.28 * Math.sin(a),
              1.1,
              len * 0.135,
              shade * 1.08,
            );
      } else rib(a, len, kind === 'poplar' ? len * 0.38 : kind === 'spruce' ? 1.15 : len * 0.108, shade);
    }
    const willow = kind === 'willow',
      fir = kind === 'spruce';
    const sway = (rand() - 0.5) * 13;
    stroke(128, 1, 128 + sway, 209, 4, 0.9, 0.91, true);
    const count = willow ? 13 : fir ? 23 : 18;
    for (let i = 0; i < count; i++) {
      const f = i / count,
        side = i % 2 ? 1 : -1,
        base = (willow ? 6 : 12) + (willow ? 68 : 174) * f;
      const x0 = 128 + (sway * base) / 209;
      const reach = (willow ? 100 - 76 * f : 98 * (1 - 0.73 * f * f)) * (0.73 + rand() * 0.34) * side;
      const y1 = willow ? 214 + rand() * 30 : base + (fir ? 29 : 42) + rand() * 15;
      const joints = willow ? 22 : 9;
      let x = x0,
        y = base;
      for (let j = 1; j <= joints; j++) {
        const u = j / joints;
        const nx = x0 + reach * (willow ? 1 - (1 - u) ** 3 : u) + 3 * Math.sin(5 * u + i);
        const ny = base + (y1 - base) * (willow ? u ** 1.42 : u) + Math.sin(u * 3.14) * 4;
        stroke(x, y, nx, ny, 2.25 - 1.3 * u, 1.9 - 1.2 * u, 0.82 + f * 0.32, true);
        x = nx;
        y = ny;
        if (willow) {
          for (const sign of [-1, 1])
            blade(x, y, sign * (0.26 + rand() * 0.67), 11 + rand() * 11, 0.63 + rand() * 0.66);
        } else {
          const angle = (j % 2 ? 1.52 : -0.18) * side + rand() * 0.55;
          const length = 13 + 22 * rand();
          const dx = Math.sin(angle) * length,
            dy = Math.cos(angle) * length;
          stroke(x, y, x + dx, y + dy, 1.5, 0.75, 0.95, true);
          const leaves = fir ? 20 : 10;
          // Keep a continuous centre while leaving irregular windows between
          // the outward palm and oak lobes, especially on the last twig.
          const scale = fir ? 1 : .91 + .115 * Math.sin(i * 5.12 + j * 1.62) - .12 * u;
          for (let k = 0; k < leaves; k++) {
            const v = k / leaves,
              az = angle + (k % 2 ? 1 : -1) * (0.39 + rand() * 1.22);
            blade(
              x + dx * v,
              y + dy * v,
              az,
              ((fir ? 6 : 8) + rand() * (fir ? 12 : 9)) * scale,
              0.53 + 0.56 * rand() + 0.26 * f + 0.14 * v,
            );
          }
        }
      }
    }
  }
  return new Uint8Array(data.buffer);
}

// A closer view can resolve narrower crevices than the woodland's shared
// foliage sheet. One vertically tiled, 256 × 768 relief covers all 68 trees.
// The strip at the top is reserved for horizontal poplar lenticels.
let barkPixels: Uint8Array | undefined;
function sampleCork() {
  const width = 256, height = 768, data = new Uint8ClampedArray(width * height * 4);
  const random = riparianSeed(475);
  const chips = Float32Array.from({ length: 128 * 128 }, () => random());
  const sample = (i: number, j: number) => chips[(i & 127) + (j & 127) * 128];
  function noise(x: number, y: number) {
    const u = Math.floor(x), v = Math.floor(y), t = x - u, s = y - v;
    return (sample(u, v) * (1 - t) + sample(u + 1, v) * t) * (1 - s)
      + (sample(u, v + 1) * (1 - t) + sample(u + 1, v + 1) * t) * s;
  }
  const ramp = THREE.MathUtils.smoothstep;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (y * width + x) * 4, block = noise(x * .041, y * .037);
    const dust = random() - .5, flake = noise(x * .36, y * .29);
    const fold = x + 4.5 * noise(x * .11, y * .056) + 6 * block + .8 * (flake - .5);
    const crack = noise(fold * .23, y * .040);
    const rise = noise(fold * .097, y * .018);
    const lobes = noise(fold * .61, y * .109);
    if (y >= 560) {
      const line = noise(.10 * x, y * .54 + block);
      const scar = ramp(line + .18 * flake, .73, .98);
      const pale = 225 + 19 * dust + 24 * (block - .5) - 122 * scar - 32 * ramp(crack, .61, 1);
      data[at] = pale; data[at + 1] = pale; data[at + 2] = pale - 6;
    } else {
      const fissure = ramp(crack + .29 * rise + .13 * lobes, .77, 1.04);
      const lip = 1 - Math.min(1, Math.abs(crack - .56) * 16);
      const lichen = ramp(block + .35 * flake + .16 * dust, .83, 1.15) * (1 - ramp(y, 65, 285));
      const grain = 20 * (flake - .5) + 59 * (lobes - .5) + 27 * dust;
      const c = 204 + grain + 22 * lip - 101 * fissure + 31 * (rise - .5);
      data[at] = c - 40 * lichen;
      data[at + 1] = c + 18 * lichen;
      data[at + 2] = c - 8 * lichen;
    }
    data[at + 3] = 255;
  }
  return new Uint8Array(data.buffer);
}

export function estateBark(foliage: THREE.MeshStandardMaterial) {
  const bark = foliage.clone(), map = new THREE.DataTexture(barkPixels ??= sampleCork(), 256, 768);
  // Reuse the sixth UV chart on the near trunk batch. Foliage and distant
  // stands keep their own material, coverage and shadow behaviour.
  map.offset.set(-2, -1); map.repeat.set(3, 2);
  map.name = 'woodland/near-bark-plates'; map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter; map.anisotropy = 2; map.needsUpdate = true;
  bark.name = 'woodland/fluted-trunks';
  bark.map = bark.bumpMap = map; bark.bumpScale = .005; bark.alphaTest = 0;
  return bark;
}

// Immutable source pixels are shared. Each scene owns its GPU upload.
let pixels: Uint8Array | undefined;
export function woodlandMaterial() {
  const map = new THREE.DataTexture((pixels ??= woodlandPixels()), width, height);
  map.name = 'woodland/branch-sprays-and-bark';
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const foliage = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.29,
    roughness: 0.94,
  });
  foliage.name = 'woodland/leaf-and-needle-sprays';
  return foliage;
}

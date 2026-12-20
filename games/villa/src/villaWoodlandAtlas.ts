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
          const groove = x + 2.8 * Math.sin(y * 0.045 + x * 0.11) + 0.85 * Math.sin(y * 0.17 + x * 0.42);
          const fissure = Math.max(0, Math.sin(groove * 0.49 + Math.sin(groove * 0.18))) ** 8;
          const c = 205 + 31 * rand() - 76 * fissure + 16 * Math.sin(groove * 0.15);
          data[i] = data[i + 1] = data[i + 2] = c;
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
      oak: [83, 119, 57],
      poplar: [127, 151, 68],
      spruce: [53, 96, 79],
      maple: [103, 134, 51],
      willow: [119, 149, 82],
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
            data[k] = R;
            data[k + 1] = G;
            data[k + 2] = B;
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
          for (let k = 0; k < leaves; k++) {
            const v = k / leaves,
              az = angle + (k % 2 ? 1 : -1) * (0.39 + rand() * 1.22);
            blade(
              x + dx * v,
              y + dy * v,
              az,
              (fir ? 6 : 8) + rand() * (fir ? 10 : 8),
              0.53 + 0.56 * rand() + 0.26 * f + 0.14 * v,
            );
          }
        }
      }
    }
  }
  return new Uint8Array(data.buffer);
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

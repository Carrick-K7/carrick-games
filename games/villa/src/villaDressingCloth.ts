import * as THREE from 'three';

type Cloth = 'oxford' | 'herringbone' | 'houndstooth' | 'pinstripe';
const span = .096;
const size = 512, repeat = 128;
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
const swatches = new Map<Cloth, { dye: Uint8Array; relief: Uint8Array }>();

// 128 ends in 96 mm. The check is formed by yarn of two colours crossing
// in a 2/2 twill. The chevrons change the direction of that twill at each
// 16th end. The basket cloth binds in adjacent pairs.
function thread(cloth: Cloth, i: number, j: number) {
  if (cloth === 'oxford') return ((i >> 1) + (j >> 1)) % 2 === 0;
  if (cloth === 'herringbone') return ((i + ((i & 16) ? -j : j)) & 3) < 2;
  return ((i - j) & 3) < 2;
}

function cut(cloth: Cloth) {
  const cached = swatches.get(cloth);
  if (cached) return cached;
  const relief = new Uint8Array(repeat * repeat * 4);
  const dye = new Uint8Array(size * size * 4);
  // Weave one 32-end card once. The full dye tile still carries
  // non-repeating slubs through each of its sixteen impressions.
  const card = new Float64Array(repeat * repeat);
  const undertone = new Uint8Array(repeat * repeat);
  const profile = [.7071, 1, 1, .7071];
  const gradient = [-.9, -.47, .47, .9];
  const off = new Int8Array(size);
  for (let p = 0; p < size; p++) {
    const a = 2 * Math.PI * p / size;
    off[p] = Math.round(1.6 * Math.sin(a * 11) + 1.1 * Math.cos(a * 53) + Math.sin(a * 5));
  }
  for (let y = 0; y < repeat; y++) {
    const j = y >> 2;
    for (let x = 0; x < repeat; x++) {
      const i = x >> 2, warp = thread(cloth, i, j);
      const across = (warp ? x : y) & 3, along = (warp ? y : x) & 3;
      const crown = profile[across] * (.94 + profile[along] * .06);
      const tooth = ((warp ? i : j) & 7) < 4;
      const stripe = (i & 31) === 0 ? 50 : (i & 31) === 3 ? 24 : 0;
      const ink = cloth === 'pinstripe' ? (warp ? 22 - stripe : 18) :
        cloth === 'houndstooth' ? (tooth ? 28 : 2) :
        cloth === 'herringbone' ? (warp ? 24 : 4) : (warp ? 6 : 1);
      const at = y * repeat + x;
      card[at] = 228 + 18 * crown - ink;
      undertone[at] = cloth === 'houndstooth' && !tooth ? 5 : cloth === 'oxford' ? 2 : 0;
      const tilt = .31 * gradient[across], end = .092 * gradient[along];
      const inv = 127.5 / Math.sqrt(1 + tilt * tilt + end * end);
      const k = 4 * at;
      relief[k] = byte(127.5 + (warp ? tilt : end) * inv);
      relief[k + 1] = byte(127.5 + (warp ? end : tilt) * inv);
      relief[k + 2] = byte(127.5 + inv); relief[k + 3] = 255;
    }
  }
  for (let y = 0; y < size; y++) {
    const row = (y % repeat) * repeat;
    for (let x = 0; x < size; x++) {
      const at = row + x % repeat;
      const fibre = .65 * (off[x] + off[y]) + .8 * off[(13 * x + 31 * y) & (size - 1)];
      const v = card[at] + fibre, warm = undertone[at], px = (y * size + x) * 4;
      dye[px] = byte(v + warm); dye[px + 1] = byte(v);
      dye[px + 2] = byte(v - warm); dye[px + 3] = 255;
    }
  }
  swatches.set(cloth, { dye, relief });
  return { dye, relief };
}

function clothMap(data: Uint8Array, n: number, name: string, colour: boolean) {
  // The room owns its texture and backing bytes, even after context loss.
  const map = new THREE.DataTexture(data.slice(), n, n);
  map.name = name;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar(size / (n * span));
  map.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

export function dressingCloth(color: string, cloth: Cloth) {
  const { dye, relief } = cut(cloth);
  const surface = new THREE.MeshStandardMaterial({
    color,
    map: clothMap(dye, size, 'suite yarn/' + cloth, true),
    normalMap: clothMap(relief, repeat, 'suite yarn return/' + cloth, false),
    roughness: cloth === 'pinstripe' ? .78 : cloth === 'oxford' ? .86 : .92,
  });
  surface.normalScale.setScalar(.53);
  surface.name = 'Cut cloth/' + cloth;
  surface.userData.fittedCloth = true;
  surface.userData.villaRoundedWeave = true;
  return surface;
}

// Unroll the circular cut after tucking and sizing it. A front projection
// stretches the weave across the sides of the garment into horizontal streaks.
// Duplicate just the centre-back join so no triangle crosses the cut.
export function unwrapPanel(g: THREE.BufferGeometry, around: number, phase: number) {
  const pos = g.getAttribute('position'), norm = g.getAttribute('normal');
  const rows = pos.count / around, cols = around + 1;
  const seam = Math.round(around * .75) % around;
  const chart = new Float32Array(rows * cols * 2);
  const xyz = new Float32Array(rows * cols * 3);
  const normals = new Float32Array(xyz.length);
  const triangles: number[] = [];
  const along = new Float64Array(cols);
  let length = 0;
  const distance = (a: number, b: number) => Math.hypot(
    pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b));
  for (let row = 0; row < rows; row++) {
    const turn = (i: number) => row * around + (seam + i) % around;
    let rise = 0;
    for (let i = 1; i <= around; i++) {
      along[i] = along[i-1] + distance(turn(i-1), turn(i));
      if (row) rise += distance(turn(i), turn(i)-around);
    }
    length += rise / around;
    const centre = around * 1.25 - seam;
    const middle = THREE.MathUtils.lerp(along[Math.floor(centre)], along[Math.ceil(centre)], centre % 1);
    for (let i = 0; i < cols; i++) {
      const j = turn(i), k = row * cols + i;
      xyz[3*k] = pos.getX(j); xyz[3*k+1] = pos.getY(j); xyz[3*k+2] = pos.getZ(j);
      normals[3*k] = norm.getX(j); normals[3*k+1] = norm.getY(j); normals[3*k+2] = norm.getZ(j);
      chart[2*k] = middle - along[i] + phase * .03;
      chart[2*k+1] = length + phase * .07;
      if (row && i < around) triangles.push(k-cols, k, k+1, k-cols, k+1, k+1-cols);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(chart, 2));
  g.setIndex(triangles);
  g.userData.villaCutPanel = true;
  return g;
}

// Put back the arc between the sparsely sampled sections. Each edge has
// a single shared midpoint on the cubic defined by its two tangent planes.
// Keep the fit line at the wooden shoulders and the rolled hems intact.
export function easeCut(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
  const count = p.count, index = g.index!;
  const points = Array.from(p.array), normals = Array.from(n.array), coords = Array.from(uv.array);
  const splits = new Map<number, number>(), indices: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ab = new THREE.Vector3();
  const u = new THREE.Vector3(), v = new THREE.Vector3(), d = new THREE.Vector3();
  function half(i: number, j: number) {
    const key = Math.min(i,j) * count + Math.max(i,j);
    const found = splits.get(key);
    if (found !== undefined) return found;
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j);
    ab.subVectors(b, a);
    u.fromBufferAttribute(n,i); v.fromBufferAttribute(n,j);
    const out = points.length / 3;
    const mid = a.lerp(b,.5);
    const room = THREE.MathUtils.smoothstep(-mid.y, .053, .1);
    const tip = THREE.MathUtils.smoothstep(Math.abs(mid.x), .143, .160);
    const release = Math.max(room, tip);
    const limit = Math.min(.00185, .102 * ab.length());
    d.copy(v).multiplyScalar(ab.dot(v)).addScaledVector(u, -ab.dot(u)).multiplyScalar(.125);
    d.clampLength(0,limit).multiplyScalar(release);
    mid.add(d);
    points.push(mid.x,mid.y,mid.z);
    u.add(v).normalize();
    normals.push(u.x,u.y,u.z);
    coords.push(.5 * (uv.getX(i)+uv.getX(j)), .5 * (uv.getY(i)+uv.getY(j)));
    splits.set(key,out);
    return out;
  }
  for (let k = 0; k < index.count; k+=3) {
    const a = index.getX(k), b = index.getX(k+1), c = index.getX(k+2);
    const ab = half(a,b), bc = half(b,c), ca = half(c,a);
    indices.push(a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(coords,2));
  g.setIndex(indices);
  return g;
}

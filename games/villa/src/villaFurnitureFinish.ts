import * as THREE from 'three';

function fleck(x: number, y: number) {
  const i = Math.imul(0x43e191bd, x + 217) ^ Math.imul(0x17bf5095, y + 31);
  const h = Math.imul(0x4496de61, i ^ (i >>> 16));
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
function repeat(bytes: Uint8Array, name: string) {
  const t = new THREE.DataTexture(bytes, 128, 128);
  t.name = name;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}

/** Drawn brass, from long directional buffing marks down to short cross-grain
 * imperfections. The work lamp and the sun reveal the marks by reflection. */
export function satinBrass() {
  const bytes = new Uint8Array(128 * 128 * 4);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const buff = .62 * fleck(0, y) + .28 * fleck(x >> 5, y) + .10 * fleck(x, y);
    bytes.set([255, 96 + 150 * buff, 255, 255], 4 * (y * 128 + x));
  }
  const metal = new THREE.MeshStandardMaterial({ color: '#b59962', roughness: .45, metalness: .73 });
  metal.roughnessMap = repeat(bytes, 'joinery/satin-brass');
  return metal;
}

/** Spun shades and collars carry concentric tool marks, pulls are brushed
 * along the stock. These coordinates rotate with each piece before batching. */
export function chartBrass(g: THREE.BufferGeometry) {
  g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3());
  const spun = Math.abs(size.x - size.z) < Math.max(size.x, size.z) * .04;
  const axis = size.y > size.x && size.y > size.z ? 1 : size.z > size.x ? 2 : 0;
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const length = spun ? x + z : axis === 0 ? x : axis === 1 ? y : z;
    const across = spun ? y + .52 * Math.hypot(x, z) : axis === 0 ? y + z : axis === 1 ? x + z : x + y;
    uv.setXY(i, length / .24, across / .11);
  }
}

/** The garden and kitchen still share these two pigments. Identify just the
 * cushions by two normalized bytes, leaving every existing UV intact, even
 * on the loose terracotta pillow next to similarly coloured pottery. */
export function chartTerraceCloth(g: THREE.BufferGeometry, seat: boolean, cushion: boolean) {
  const count = g.getAttribute('position').count, flags = new Uint8Array(count * 2);
  if (seat) for (let i = 0; i < count; i++) {
    flags[i * 2] = 255;
    flags[i * 2 + 1] = cushion ? 255 : 0;
  }
  g.setAttribute('uv1', new THREE.BufferAttribute(flags, 2, true));
}

/** A 32 cm outdoor canvas repeat. Pairs of narrow ivory warps cross broad
 * sage tapes. Each successive basket picks up the preceding pair of wefts.
 * R = yarn shade, G = raised warp, B = ivory thread coverage. */
export function terraceCanvas() {
  const bytes = new Uint8Array(128 * 128 * 4);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const over = ((x >> 2) + (y >> 2)) & 1;
    const yarn = (over ? x : y) % 4, crown = yarn === 1 || yarn === 2;
    const strip = x % 64;
    const ivory = strip === 4 || strip === 17 || (strip >= 8 && strip <= 13);
    const slub = fleck(over ? x : y, (over ? y : x) >> 4);
    const light = (crown ? 217 : 160) + 24 * slub + 12 * fleck(x, y) + 6 * over;
    bytes.set([light, crown ? 233 : 42, ivory ? (over ? 226 : 118) : 0, 255], 4 * (y * 128 + x));
  }
  return repeat(bytes, 'terrace/woven-canvas');
}

export function bindTerraceCloth(m: THREE.MeshStandardMaterial, canvas: THREE.DataTexture) {
  const prev = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.map = canvas;
  m.onBeforeCompile = (s, renderer) => {
    prev(s, renderer);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      #ifndef USE_UV1
        attribute vec2 uv1;
      #endif
      varying vec2 vOutdoorCut;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vOutdoorCut = uv1;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vOutdoorCut;')
      .replace('#include <map_fragment>', `
        float canvasRoughness = roughness;
        if(vOutdoorCut.x>.5) {
          // The actual boxed band of seatPad/pillowForm already has an
          // unwrapped cut at .80 UV per metre. The turned edge follows it.
          vec3 tape = texture2D(map, (vMapUv-vec2(.5)) / (.8*.32)).rgb;
          vec3 dye = diffuseColor.rgb * vec3(.83,.94,1.);
          dye = mix(dye, vec3(.76,.67,.48), tape.b*mix(.69,.86,vOutdoorCut.y));
          diffuseColor.rgb = dye * (.42+.67*tape.r);
          canvasRoughness = .94-.23*tape.g;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=canvasRoughness;');
  };
  m.customProgramCacheKey = () => key + '|terrace-basket-canvas';
  m.needsUpdate = true;
}

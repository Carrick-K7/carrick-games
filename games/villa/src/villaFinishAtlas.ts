import { installSurfaceFinish } from './villaSurfaceBounds.js';
import * as THREE from 'three';
import { VILLA_FINISH_DATA } from './villaFinishData.js';
import type { InteriorSwatches, RoomSwatch } from './villaInteriorSurfaces.js';
import { loadVillaCanvasSwatches, type VillaCanvasSwatchSpec } from './villaSwatchLoader.js';

// RG = the two signed components about byte 128. B = perceptual roughness,
// not a normal's Z. Keep neutral fallbacks in this encoding as well.
const neutral = {
  oak: ['#bc9e79', 102], limestone: ['#d0c7b6', 98], plaster: ['#ede7dc', 213],
} as const;
export function villaFinishAtlas(ready: () => void, resolve?: (path: string) => string): InteriorSwatches {
  const colour = {} as Record<RoomSwatch, VillaCanvasSwatchSpec>;
  const relief = {} as typeof colour;
  const keys = Object.keys(neutral) as RoomSwatch[];
  for (const key of keys) {
    const data = VILLA_FINISH_DATA[key];
    const make = (linear: boolean): VillaCanvasSwatchSpec => ({
      width: data.width, height: data.height,
      path: (linear ? data.relief : data.colour).path,
      name: 'residence/' + key + (linear ? '/xy-roughness' : '/colour'),
      colorSpace: linear ? THREE.NoColorSpace : THREE.SRGBColorSpace,
      paintFallback(ctx, w, h) {
        ctx.fillStyle = linear ? 'rgb(128,128,' + neutral[key][1] + ')' : neutral[key][0];
        ctx.fillRect(0, 0, w, h);
      },
      configureTexture(texture) {
        // UVs are in the original units (a single 180 mm board).
        if (key === 'oak') texture.repeat.y = .25;
        texture.anisotropy = 16;
        if (linear) texture.userData.villaRelief = key;
      },
    });
    colour[key] = make(false);
    relief[key] = make(true);
  }
  const a = loadVillaCanvasSwatches(colour, ready, resolve);
  const b = loadVillaCanvasSwatches(relief, ready, resolve);
  return {
    maps: a.maps, normalMaps: b.maps,
    ready: Promise.all([a.ready, b.ready]).then(([paint, data]) => ({
      ...paint, ...Object.fromEntries(keys.map(k => [k + '-normal', data[k]])),
    })),
    dispose() { a.dispose(); b.dispose(); },
  };
}

/** Apply within the normal-map branch so the mill's end grain, existing outdoor
 * stock and turned ends keep their own finish. The mip chain averages slopes
 * and roughness at exactly the same phase as the colour. */
export function bindVillaRelief(material: THREE.MeshStandardMaterial) {
  const key = material.normalMap?.userData.villaRelief as RoomSwatch | 'quarry' | 'bronze' | 'glaze' | 'flax' | 'wool' | 'rubber' | undefined;
  if (!key) return;
  const stock = material.userData.villaMillStock;
  const ceiling = material.name === 'inside/chalk-soffit';
  const timber = key === 'oak', stone = key === 'limestone';
  const scale = ceiling ? .055 : stone ? .61 : timber ? stock === 'walnut' ? .36 : .68 : .23;
  material.normalScale.setScalar(material.userData.villaInteriorRelief ?? scale);
  // A honed floor is less reflective than a polished basin top. The grip and
  // casework sit between an open-pored plank and waxed walnut.
  const bias = ceiling ? .086 : stone ? (material.name === 'inside/honed-mineral-floor' ? .11 : -.048)
    : timber ? stock === 'walnut' ? -.052 : material.name === 'inside/quartered-oak' ? .022 : .055
    : key === 'bronze' ? -(material.userData.villaPolish ?? 0) : 0;
  const centroid = key==='flax' || key==='rubber' || key==='wool' || key==='glaze' || key==='quarry' || key==='bronze'
    || material.name === 'inside/waxed-ash' || material.name === 'inside/limed-oak-wall'
    || material.name === 'inside/quartered-oak' || material.name === 'inside/honed-mineral-floor';
  const before = material.onBeforeCompile.bind(material), program = material.customProgramCacheKey();
  installSurfaceFinish(material, (s, renderer) => {
    before(s, renderer);
    if (centroid) useCoveredSample(s);
    s.uniforms.villaFinishBias = { value: bias };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float villaFinishBias;')
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 finishSample = texture2D(normalMap, vNormalMapUv).rgb;
          vec2 slope = (finishSample.rg * 255.0 - 128.0) / 127.0;
          float nz = sqrt(max(.01, 1.0 - dot(slope, slope)));
          normal = normalize(tbn * vec3(slope * normalScale, nz));
          roughnessFactor = clamp(finishSample.b + villaFinishBias, .205, .97);
        #else
          #include <normal_fragment_maps>
        #endif`);
  });
  material.customProgramCacheKey = () => program + '|residence-xy-roughness' + (centroid ? '|centroid' : '');
}

// A bevel can cover only one MSAA sub-sample. The pixel centre may lie
// beyond a narrow triangle, where extrapolating the colour and normal
// creates black specks. Keep the varying at a covered position instead.
function useCoveredSample(shader:{vertexShader:string;fragmentShader:string}) {
  shader.vertexShader = '#undef varying\n#define varying centroid out\n' + shader.vertexShader;
  shader.fragmentShader = '#undef varying\n#define varying centroid in\n' + shader.fragmentShader;
}

/** For solid cast edges that do not require packed relief textures. */
export function coverCastEdges(material:THREE.MeshStandardMaterial) {
  const before=material.onBeforeCompile.bind(material),program=material.customProgramCacheKey();
  installSurfaceFinish(material, (shader,renderer)=>{
    before(shader,renderer);
    useCoveredSample(shader);
  });
  material.customProgramCacheKey=()=>program+'|cast-centroid';
}

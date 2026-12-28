import * as THREE from 'three';
import { VILLA_INTERIOR_SWATCHES, VILLA_INTERIOR_SWATCH_NORMALS, VILLA_INTERIOR_NORMAL_SWATCH_META } from './villaInteriorSwatchData.js';
import { bindVillaRelief } from './villaFinishAtlas.js';
import { bindMillMaterial } from './villaMillFinish.js';
import { bindSurfacePolish } from './villaSurfacePolish.js';
import { bindTerraceCloth, terraceCanvas } from './villaFurnitureFinish.js';
import { bindFurnitureContact } from './villaFurnitureContacts.js';
import { bindScreenReflection } from './villaScreenReflection.js';
import { bindVillaLinenShade } from './villaLinenShades.js';
import { loadVillaCanvasSwatches, type SwatchDecodeOutcome, type VillaCanvasSwatchSpec } from './villaSwatchLoader.js';

export const ROOM_FINISH_DATA = { oak: [1024, 256, '#c3a989'], limestone: [1024, 1024, '#cfc3ac'], plaster: [512, 512, '#ded5c6'] } as const;
export type RoomSwatch = keyof typeof ROOM_FINISH_DATA;
const roles = Object.keys(ROOM_FINISH_DATA) as RoomSwatch[];

/** Tangent-space normal maps derived offline from the colour swatches above
 *  (../assets-sources/prepare_interior_normals.py). Their amplitude is
 *  authored, not measured: oak keeps its open grain, the terrazzo its
 *  aggregate, the plaster its trowel undulation. */
export const ROOM_NORMAL_SCALE: Record<RoomSwatch, number> = { oak: 1.8, limestone: .9, plaster: .085 };

export interface InteriorSwatchOptions {
  /** A normal map adds one texture fetch and one screen-space tangent frame
   *  per fragment. The software rasterizer draws 230,400 pixels per frame, so
   *  it must not allocate the maps at all: not the canvas, not the texture,
   *  not the upload, not the shader branch. */
  readonly normals?: boolean;
}

export interface InteriorSwatches {
  readonly maps: Record<RoomSwatch, THREE.Texture>;
  readonly normalMaps: Record<RoomSwatch, THREE.Texture> | null;
  readonly ready: Promise<Record<string, SwatchDecodeOutcome>>;
  dispose(): void;
}

export function interiorSwatches(onReady: () => void, resolveAsset: (path: string) => string = p => p, options: InteriorSwatchOptions = {}): InteriorSwatches {
  const specs = {} as Record<RoomSwatch, VillaCanvasSwatchSpec>;
  for (const k of roles) {
    const [width, height, tone] = ROOM_FINISH_DATA[k];
    specs[k] = {
      width,
      height,
      name: `interior-finish/${k}`,
      path: VILLA_INTERIOR_SWATCHES[k],
      paintFallback(ctx, w, h) {
        ctx.fillStyle = k === 'plaster' ? '#eee8de' : tone;
        ctx.fillRect(0, 0, w, h);
      },
      // Trowelled substrate under two thin limewash coats. Bare plaster's
      // full variegation makes a domestic soffit look damp at room distance.
      afterDraw: k === 'plaster' ? (ctx, w, h) => {
        ctx.globalAlpha = .96;
        ctx.fillStyle = '#eee8de';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      } : undefined,
    };
  }
  const colour = loadVillaCanvasSwatches(specs, onReady, resolveAsset);
  if (!options.normals) {
    return { maps: colour.maps, normalMaps: null, ready: colour.ready, dispose: () => colour.dispose() };
  }
  const normalSpecs = {} as Record<RoomSwatch, VillaCanvasSwatchSpec>;
  for (const k of roles) {
    const { width, height } = VILLA_INTERIOR_NORMAL_SWATCH_META[k];
    normalSpecs[k] = {
      width,
      height,
      name: `interior-normal/${k}`,
      path: VILLA_INTERIOR_SWATCH_NORMALS[k],
      colorSpace: THREE.NoColorSpace,
      paintFallback(ctx, w, h) {
        // A flat tangent-space normal: no relief at all until the map decodes,
        // and a failed decode leaves the room exactly as it was.
        ctx.fillStyle = 'rgb(128,128,255)';
        ctx.fillRect(0, 0, w, h);
      },
    };
  }
  const normals = loadVillaCanvasSwatches(normalSpecs, onReady, resolveAsset);
  const ready = Promise.all([colour.ready, normals.ready]).then(([colours, relief]) => {
    const merged: Record<string, SwatchDecodeOutcome> = { ...colours };
    for (const k of roles) merged[`${k}-normal`] = relief[k];
    return merged;
  });
  return {
    maps: colour.maps,
    normalMaps: normals.maps,
    ready,
    dispose() { normals.dispose(); colour.dispose(); },
  };
}

/** Attach maps once, after all owners have built their sections. A dressing room
 * stile and a raised-panel cabinet share a swatch, not a single global grain axis.
 * Existing exterior paint isn't commissioned by a room's material role.
 *
 * The normal maps are optional on purpose: without them the room shader is the
 * exact pre-normal one, so a software rasterizer never samples them. */
export function bindRoomSurfaces(scene: THREE.Scene, maps: Record<RoomSwatch, THREE.Texture>, normals?: Record<RoomSwatch, THREE.Texture> | null) {
  const seen = new Set<THREE.Material>();
  let canvas: THREE.DataTexture | undefined;
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
      seen.add(m);
      if (bindVillaLinenShade(m)) continue;
      bindFurnitureContact(scene,m);
      bindScreenReflection(m);
      if (m.userData.villaTerraceCloth) {
        bindTerraceCloth(m, canvas ??= terraceCanvas());
        continue;
      }
      const k = m.userData.villaInteriorFinish as RoomSwatch, stock = m.userData.villaMillStock;
      if (stock) {
        bindMillMaterial(m, maps[stock === 'limestone' ? 'limestone' : 'oak'], stock, normals?.oak);
        bindVillaRelief(m);
        continue;
      }
      // Fine matt skim overhead. Wall trowel marks look like water stains
      // when tiled across the whole field of a grazing ceiling.
      if (m.name === 'inside/chalk-soffit') {
        // Fine skim coat. Its pigment is separate from the trowelled walls.
        if (normals?.plaster.userData.villaRelief) {
          m.normalMap = normals.plaster;
          bindVillaRelief(m);
          m.needsUpdate = true;
        }
        continue;
      }
      if (k && roles.includes(k)) {
        m.map = maps[k];
        bindSurfacePolish(m);
        m.color.set(m.userData.villaInteriorSwatchTint ?? 0xffffff);
        if (normals) {
          m.normalMap = normals[k];
          m.normalScale.setScalar(m.userData.villaInteriorRelief ?? ROOM_NORMAL_SCALE[k]);
          bindVillaRelief(m);
        }
        m.needsUpdate = true;
      }
    }
  });
}

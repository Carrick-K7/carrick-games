import * as THREE from 'three';
import { VILLA_INTERIOR_SWATCHES } from './villaInteriorSwatchData.js';
import { bindMillMaterial } from './villaMillFinish.js';
import { bindVillaLinenShade } from './villaLinenShades.js';
import { loadVillaCanvasSwatches, type VillaCanvasSwatchSpec } from './villaSwatchLoader.js';

export const ROOM_FINISH_DATA = { oak: [1024, 256, '#c3a989'], limestone: [1024, 1024, '#cfc3ac'], plaster: [512, 512, '#ded5c6'] } as const;
export type RoomSwatch = keyof typeof ROOM_FINISH_DATA;
const roles = Object.keys(ROOM_FINISH_DATA) as RoomSwatch[];

export function interiorSwatches(onReady: () => void, resolveAsset: (path: string) => string = p => p) {
  const specs = {} as Record<RoomSwatch, VillaCanvasSwatchSpec>;
  for (const k of roles) {
    const [width, height, tone] = ROOM_FINISH_DATA[k];
    specs[k] = {
      width,
      height,
      name: `interior-finish/${k}`,
      path: VILLA_INTERIOR_SWATCHES[k],
      paintFallback(ctx, w, h) {
        ctx.fillStyle = k === 'plaster' ? '#e2dfd8' : tone;
        ctx.fillRect(0, 0, w, h);
      },
      // Trowelled substrate under two thin limewash coats. Bare plaster's
      // full variegation makes a domestic soffit look damp at room distance.
      afterDraw: k === 'plaster' ? (ctx, w, h) => {
        ctx.globalAlpha = .77;
        ctx.fillStyle = '#e3dfd9';
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      } : undefined,
    };
  }
  return loadVillaCanvasSwatches(specs, onReady, resolveAsset);
}

/** Attach maps once, after all owners have built their sections. A dressing room
 * stile and a raised-panel cabinet share a swatch, not a single global grain axis.
 * Existing exterior paint isn't commissioned by a room's material role. */
export function bindRoomSurfaces(scene: THREE.Scene, maps: Record<RoomSwatch, THREE.Texture>) {
  const seen = new Set<THREE.Material>();
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
      seen.add(m);
      if (bindVillaLinenShade(m)) continue;
      const k = m.userData.villaInteriorFinish as RoomSwatch, stock = m.userData.villaMillStock;
      if (stock) { bindMillMaterial(m, maps[stock === 'limestone' ? 'limestone' : 'oak'], stock); continue; }
      if (k && roles.includes(k)) { m.map = maps[k]; m.color.set(m.userData.villaInteriorSwatchTint ?? 0xffffff); m.needsUpdate = true; }
    }
  });
}

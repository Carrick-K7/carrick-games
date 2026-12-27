import * as THREE from 'three';
import { VillaModelBuilder } from './villaModel.js';
import { setOrchardSeason } from './villaOrchardSurface.js';
import type { VillaHusbandry } from './villaHusbandry.js';
import type { VillaFruitSpecies } from './villaGarden.js';
import type { P3 } from './villaNatureGeometry.js';

type Finish = THREE.MeshStandardMaterial;
type Flower = 'pink' | 'blue' | 'gold' | 'rust' | 'purple' | 'white';
type Patch = {
  material: THREE.Material;
  first: number;
  count: number;
  pivot: P3 | null;
  ripeTint?: THREE.Color;
  original?: { ids?: Uint32Array; positions?: Float32Array; colors?: Float32Array };
};
type PlotArt = { patches: Patch[]; stage: number; wet: boolean };
const plot = (): PlotArt => ({ patches: [], stage: 16, wet: false });

/** Remember authored triangle runs before VillaModelBuilder merges them. A run
 * describes one whole plant, one individual fruit on its stem, or the loam
 * surface of one bed. We never need a new mesh, sprite or draw call per plant. */
export class VillaGardenBuilder extends VillaModelBuilder {
  private readonly offsets = new Map<THREE.Material, number>();
  private readonly surfaces = new Map<THREE.Material, THREE.BufferGeometry>();
  private readonly trees: PlotArt[] = [];
  private readonly beds: PlotArt[] = [];
  private crop?: { bed: number; pivot: P3; skins: Finish };
  private season: VillaHusbandry['season'] = 1;

  override geometry(...args: Parameters<VillaModelBuilder['geometry']>) {
    const [g, material] = args, first = this.offsets.get(material) ?? 0, count = g.index?.count ?? g.getAttribute('position').count;
    this.offsets.set(material, first + count);
    if (this.crop) {
      const { bed, pivot, skins } = this.crop;
      this.beds[bed].patches.push({ first, count, material, pivot, ripeTint: material === skins ? skins.color : undefined });
    }
    super.geometry(...args);
  }

  fruit(tree: number, material: Finish, first: number, count: number, pivot: P3) {
    (this.trees[tree] ??= plot()).patches.push({ material, first: (this.offsets.get(material) ?? 0) + first, count, pivot, ripeTint: material.color });
  }
  loam(bed: number, material: Finish, first: number, count: number) {
    (this.beds[bed] ??= plot()).patches.push({ material, first: (this.offsets.get(material) ?? 0) + first, count, pivot: null });
  }
  plant(bed: number, pivot: P3, skins: Finish, build: () => void) {
    this.crop = { bed, pivot, skins }; build(); this.crop = undefined;
  }

  gardenUpdate(leaves: Record<VillaFruitSpecies, Finish>, flowers: Record<Flower, Finish>) {
    for (const mesh of this.root.children) if (mesh instanceof THREE.Mesh) this.surfaces.set(mesh.material, mesh.geometry);
    this.offsets.clear();
    const palettes = [
      { pink: 0xf499ad, blue: 0x9fb5ef, gold: 0xfada7a, rust: 0xea9069, purple: 0xbaa7d9, white: 0xfff4d9 },
      { pink: 0xbf6578, blue: 0xa5b5d9, gold: 0xe6bd55, rust: 0xcf6544, purple: 0x9079a9, white: 0xf5e8cf },
      { pink: 0xac4651, blue: 0xab86a8, gold: 0xe59737, rust: 0xb74e36, purple: 0x86597f, white: 0xffd39d },
      { pink: 0xc88599, blue: 0x859ebd, gold: 0xcbab7a, rust: 0xa96556, purple: 0x807b9b, white: 0xddeaf8 },
    ];
    return (s: VillaHusbandry) => {
      let changed = false;
      if (this.season !== s.season) {
        this.season = s.season;
        for (const kind of Object.keys(leaves) as VillaFruitSpecies[]) setOrchardSeason(kind, leaves[kind], this.season);
        const palette = palettes[this.season];
        for (const kind of Object.keys(palette) as Flower[]) flowers[kind].color.setHex(palette[kind]);
        changed = true;
      }
      for (let i = 0; i < this.trees.length; i++) if (this.updatePlot(this.trees[i], s.orchard[i], false)) changed = true;
      for (let i = 0; i < this.beds.length; i++) if (this.updatePlot(this.beds[i], s.beds[i], true)) changed = true;
      return changed;
    };
  }

  private updatePlot(art: PlotArt, state: VillaHusbandry['beds'][number], bed: boolean) {
    const stage = Math.floor(state.progress * 16), wet = bed && state.watered;
    if (stage === art.stage && wet === art.wet) return false;
    const size = stage < 0 ? 0 : bed ? .11 + .89 * stage / 16 : stage / 16;
    for (const part of art.patches) {
      if (part.pivot ? stage !== art.stage : wet !== art.wet) {
        const g = this.surfaces.get(part.material)!;
        reshape(g, part, size, wet);
      }
    }
    art.stage = stage; art.wet = wet;
    return true;
  }
}

// The scene may losslessly index its batches *after* construction. Resolve corner
// indices and snapshot just the affected patches on the first change. Always
// recompute from the ripe shape, avoiding accumulated float drift over many cycles.
function remember(g: THREE.BufferGeometry, part: Patch): NonNullable<Patch['original']> {
  const { first, count } = part;
  const ids = g.index ? Uint32Array.from(new Set(g.index.array.subarray(first, first + count))) : undefined;
  const copy = (name: string) => {
    const attr = g.getAttribute(name), data = new Float32Array((ids?.length ?? count) * 3);
    for (let j = 0; j < data.length / 3; j++) {
      const v = ids ? ids[j] : first + j;
      data[3 * j] = attr.getX(v); data[3 * j + 1] = attr.getY(v); data[3 * j + 2] = attr.getZ(v);
    }
    return data;
  };
  // Full-grown bounds must remain valid even if the first render is of an empty bed.
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!g.boundingBox) g.computeBoundingBox();
  return { ids, positions: part.pivot ? copy('position') : undefined, colors: !part.pivot || part.ripeTint ? copy('color') : undefined };
}

function reshape(g: THREE.BufferGeometry, part: Patch, scale: number, wet: boolean) {
  const { pivot, ripeTint } = part;
  const { ids, positions, colors } = part.original ??= remember(g, part);
  const p = g.getAttribute('position'), c = g.getAttribute('color');
  const green = Math.min(1, (1 - scale) * 2.6), damp = wet ? .44 : 1;
  let low = Infinity, high = -1;
  for (let j = 0; j < (ids?.length ?? part.count); j++) {
    const v = ids ? ids[j] : part.first + j, k = j * 3;
    low = Math.min(low, v); high = Math.max(high, v);
    if (positions && pivot) {
      // Uniform scale leaves attached to their exact stems, retaining normals.
      p.setXYZ(v,
        positions[k] * scale + pivot[0] * (1 - scale),
        positions[k + 1] * scale + pivot[1] * (1 - scale),
        positions[k + 2] * scale + pivot[2] * (1 - scale));
    }
    if (colors && ripeTint) {
      // The skins keep their existing relief and return to the exact ripe pigment.
      c.setXYZ(v, colors[k] * (1 - green) + .095 / ripeTint.r * green,
        colors[k + 1] * (1 - green) + .205 / ripeTint.g * green, colors[k + 2] * (1 - green) + .035 / ripeTint.b * green);
    } else if (colors) c.setXYZ(v, colors[k] * damp, colors[k + 1] * damp, colors[k + 2] * damp);
  }
  if (positions) dirty(p, low, high);
  if (colors) dirty(c, low, high);
}

// The same leaf and stem buffers span the whole garden. Keep one pending
// interval per attribute, even during long periods outside the camera.
function dirty(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, low: number, high: number) {
  if (attr instanceof THREE.BufferAttribute) {
    const start = low * 3, end = (high + 1) * 3, pending = attr.updateRanges[0];
    if (pending) {
      const stop = Math.max(end, pending.start + pending.count);
      pending.start = Math.min(start, pending.start);
      pending.count = stop - pending.start;
    } else attr.addUpdateRange(start, end - start);
  }
  attr.needsUpdate = true;
}

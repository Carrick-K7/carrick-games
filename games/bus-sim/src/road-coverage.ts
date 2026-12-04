export type SurfaceCategory = 'road' | 'paint' | 'sidewalk' | 'ground' | 'background' | 'building' | 'furniture' | 'signal' | 'landmark' | 'guidance' | 'other' | 'unknown';

/**
 * Identity colours for the coverage audit. The audit swaps every surface material for a
 * flat unlit colour and renders one pixel per sample, so "which surface is on top" is
 * read from the depth-tested render itself, not from a height constant or a raycast.
 */
export const COVERAGE_COLORS: Record<Exclude<SurfaceCategory, 'unknown'>, [number, number, number]> = {
  road: [255, 0, 0],
  paint: [255, 255, 0],
  sidewalk: [0, 255, 255],
  ground: [0, 255, 0],
  background: [0, 0, 255],
  building: [255, 0, 255],
  furniture: [255, 128, 0],
  signal: [128, 0, 255],
  landmark: [255, 128, 128],
  guidance: [255, 0, 128],
  other: [64, 64, 64],
};

const SURFACE_MESH_CATEGORY: Record<string, SurfaceCategory> = {
  'road surface': 'road',
  'junction base': 'road',
  'M288 fallback lane ribbon': 'road',
  'terminal apron': 'road',
  'lane markings': 'paint',
  'centre line': 'paint',
  sidewalks: 'sidewalk',
  kerbs: 'sidewalk',
  'ground plane': 'ground',
  'sky dome': 'background',
};

/** Category of a named horizontal surface mesh, or null when it is not one. */
export function surfaceMeshCategory(name: string): SurfaceCategory | null {
  return SURFACE_MESH_CATEGORY[name] ?? null;
}

/** Category of any scene object, used by the identity render to name whatever is on top. */
export function sceneObjectCategory(object: { name?: string; parent?: unknown; userData?: Record<string, unknown> } | null): SurfaceCategory {
  let node = object as { name?: string; parent?: unknown; isSprite?: boolean; userData?: Record<string, unknown> } | null;
  let depth = 0;
  while (node && depth++ < 8) {
    // 0.6.2: a merged base-chunk batch carries its category explicitly; its name is a
    // batch name (`500m chunk batch …`), not one of the per-surface mesh names below.
    const tagged = node.userData?.coverageCategory as SurfaceCategory | undefined;
    if (tagged) return tagged;
    const name = node.name || '';
    const direct = SURFACE_MESH_CATEGORY[name];
    if (direct) return direct;
    if (name === 'terminal aprons') return 'road';
    if (name === 'buildings') return 'building';
    if (name === 'street furniture') return 'furniture';
    if (name.startsWith('bus stop ')) return 'furniture';
    if (name === 'traffic signals and crossings') return 'signal';
    if (name === 'OSM named landmarks') return 'landmark';
    if (name === 'route guidance') return 'guidance';
    if (name.startsWith('500m chunk') || name === 'next stop marker') return 'other';
    node = node.parent as typeof node;
  }
  return 'other';
}

/** Classify one RGBA byte triple produced by the identity render. */
export function categoryOfPixel(red: number, green: number, blue: number, alpha = 255): SurfaceCategory {
  if (alpha < 128) return 'unknown';
  for (const [category, [r, g, b]] of Object.entries(COVERAGE_COLORS) as [Exclude<SurfaceCategory, 'unknown'>, [number, number, number]][]) {
    if (Math.abs(red - r) <= 6 && Math.abs(green - g) <= 6 && Math.abs(blue - b) <= 6) return category;
  }
  return 'unknown';
}

export interface MissingRun {
  fromDistance: number;
  toDistance: number;
  lengthM: number;
  samples: number[];
}

export interface CoverageSample {
  distance: number;
  /** First road/paint/fallback mesh hit by a downward ray at the sample point. */
  mesh: string | null;
  meshPresent: boolean;
  /** Surface the depth-tested render actually shows at the sample pixel. */
  category: SurfaceCategory;
  /** False when the sample point projected outside the audit camera. */
  onScreen: boolean;
  /** Raw identity-render pixel, kept for diagnosing an unexpected category. */
  rgba?: number[];
  /** Chunks loaded when this sample was rendered. */
  loadedChunks?: number;
}

/** The regression class this check guards: no carriageway, or grass/sky where it should be. */
export function isCoverageFailure(sample: CoverageSample) {
  if (!sample.meshPresent) return true;
  if (!sample.onScreen) return true;
  return sample.category === 'ground' || sample.category === 'background' || sample.category === 'unknown';
}

/** A road-level sample drawn over by a kerb, building, signal or other prop (reported, not fatal). */
export function isCoverageOccluded(sample: CoverageSample) {
  return !isCoverageFailure(sample) && sample.category !== 'road' && sample.category !== 'paint';
}

/** Collapse ordered samples into contiguous missing runs. Run length uses the sample spacing. */
export function missingRuns(samples: CoverageSample[], spacing: number, isMissing: (sample: CoverageSample) => boolean = isCoverageFailure): MissingRun[] {
  const runs: MissingRun[] = [];
  let start = -1;
  for (let index = 0; index <= samples.length; index++) {
    const missing = index < samples.length && isMissing(samples[index]);
    if (missing && start < 0) start = index;
    if (!missing && start >= 0) {
      const first = samples[start].distance, last = samples[index - 1].distance;
      runs.push({
        fromDistance: Math.max(0, Number((first - spacing / 2).toFixed(1))),
        toDistance: Number((last + spacing / 2).toFixed(1)),
        lengthM: Number(((samples[index - 1].distance - samples[start].distance + spacing)).toFixed(1)),
        samples: samples.slice(start, index).map(sample => sample.distance),
      });
      start = -1;
    }
  }
  return runs;
}

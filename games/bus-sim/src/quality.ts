export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

/** Material family a tier is allowed to use. `low`/`medium` stay per-vertex lit. */
export type MaterialTier = 'lambert' | 'standard' | 'physical';
/** Shadow filter required by the tier; `off` means the shadow pass stays disabled. */
export type ShadowFilter = 'off' | 'pcf' | 'soft';

/**
 * One complete quality tier. `scene.ts` consumes the render fields directly;
 * `road-details.ts` consumes the density and detail fields. Nothing here renders.
 */
export interface QualitySettings {
  level: QualityLevel;
  label: string;
  note: string;
  /** Hard cap for `renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatio))`. */
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowSize: number;
  shadowFilter: ShadowFilter;
  /** PMREM built from the game's own sky dome (scene.environment). */
  environment: boolean;
  /**
   * scene.environmentIntensity. 0.9.x P0: the white-balanced sky PMREM carries about 1/4.7 of
   * the studio room's measured irradiance (white diffuse sphere, radiance up 0.363 vs 1.766,
   * all 0.313 vs 1.459), so the high/ultra values are the former 0.55 / 0.9 times 4.7: the
   * fill light stays where it was while the reflections change from a room to the sky.
   */
  environmentIntensity: number;
  /** PBR metal/glass response; only meaningful when environment is on. */
  reflections: boolean;
  toneMappingExposure: number;
  fogNear: number;
  fogFar: number;
  /** Camera far / skyline distance; distant detail is allowed further out. */
  viewDistance: number;
  /** Radius at which the distant city silhouette may fade into fog. */
  skylineDistance: number;
  materialTier: MaterialTier;
  /** Building window texture edge; 64 is cheap enough for the server fallback. */
  textureSize: 64 | 128 | 256;
  anisotropy: number;
  /** Street tree spacing in metres; 0 disables trees. */
  treeSpacing: number;
  /** Street lamp spacing in metres; 0 disables lamps. */
  lampSpacing: number;
  treeDetail: 0 | 1 | 2 | 3;
  lampDetail: 0 | 1 | 2 | 3;
  /** Bus stop richness: 0 platform+sign, 1 +markings, 2 +shelter, 3 +bench/glass/light. */
  stopDetail: 0 | 1 | 2 | 3;
  /** 0 none, 1 edge lines, 2 edge+dashed, 3 edge+dashed+centre line. */
  laneMarkingDetail: 0 | 1 | 2 | 3;
  /** 0 top only, 1 curb face, 2 both faces, 3 both faces + end caps. */
  sidewalkDetail: 0 | 1 | 2 | 3;
  buildingDetail: 0 | 1 | 2 | 3;
  /** Legacy aggregate level other modules use for coarse branches. */
  detail: 0 | 1 | 2 | 3;
  /** Legacy fields kept for existing callers (`road-details.ts` v1 used them). */
  treeStride: number;
  lampStride: number;
}

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  // Server software rasteriser fallback: readable picture, no shadows, no furniture.
  low: {
    level: 'low', label: '低', note: '服务器软件渲染兜底',
    pixelRatio: 0.75, antialias: false,
    shadows: false, shadowSize: 512, shadowFilter: 'off',
    environment: false, environmentIntensity: 0, reflections: false, toneMappingExposure: 1,
    fogNear: 180, fogFar: 950, viewDistance: 1800, skylineDistance: 1800,
    materialTier: 'lambert', textureSize: 64, anisotropy: 1,
    treeSpacing: 0, lampSpacing: 0,
    treeDetail: 0, lampDetail: 0, stopDetail: 0,
    laneMarkingDetail: 1, sidewalkDetail: 0, buildingDetail: 0, detail: 0,
    treeStride: 7, lampStride: 6,
  },
  medium: {
    level: 'medium', label: '中', note: '无独显 / 集显',
    pixelRatio: 1, antialias: false,
    shadows: false, shadowSize: 1024, shadowFilter: 'off',
    environment: false, environmentIntensity: 0.25, reflections: false, toneMappingExposure: 1.05,
    fogNear: 320, fogFar: 1500, viewDistance: 2300, skylineDistance: 2200,
    materialTier: 'lambert', textureSize: 64, anisotropy: 2,
    treeSpacing: 38, lampSpacing: 42,
    treeDetail: 0, lampDetail: 0, stopDetail: 1,
    laneMarkingDetail: 2, sidewalkDetail: 1, buildingDetail: 1, detail: 1,
    treeStride: 5, lampStride: 4,
  },
  // Windows desktop default; the reference RTX 5070 / 1440p machine starts here.
  high: {
    level: 'high', label: '高', note: 'RTX 5070 / 1440p 默认',
    pixelRatio: 1.5, antialias: true,
    shadows: true, shadowSize: 2048, shadowFilter: 'pcf',
    environment: true, environmentIntensity: 2.6, reflections: true, toneMappingExposure: 1.1,
    fogNear: 440, fogFar: 2200, viewDistance: 2900, skylineDistance: 2600,
    materialTier: 'standard', textureSize: 128, anisotropy: 4,
    treeSpacing: 24, lampSpacing: 30,
    treeDetail: 1, lampDetail: 1, stopDetail: 2,
    laneMarkingDetail: 3, sidewalkDetail: 2, buildingDetail: 2, detail: 2,
    treeStride: 3, lampStride: 3,
  },
  // Target tier for the RTX 5070: 4K shadow map, PBR reflections, densest furniture.
  ultra: {
    level: 'ultra', label: '极高', note: 'RTX 5070 / 1440p 目标画质',
    pixelRatio: 2, antialias: true,
    shadows: true, shadowSize: 4096, shadowFilter: 'soft',
    environment: true, environmentIntensity: 4.2, reflections: true, toneMappingExposure: 1.15,
    fogNear: 560, fogFar: 3000, viewDistance: 3600, skylineDistance: 3200,
    materialTier: 'physical', textureSize: 256, anisotropy: 8,
    treeSpacing: 16, lampSpacing: 24,
    treeDetail: 2, lampDetail: 2, stopDetail: 3,
    laneMarkingDetail: 3, sidewalkDetail: 3, buildingDetail: 3, detail: 3,
    treeStride: 2, lampStride: 2,
  },
};

export const QUALITY_ORDER: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];

export function isQuality(value: unknown): value is QualityLevel {
  return typeof value === 'string' && value in QUALITY;
}
export function qualityLabel(level: QualityLevel) { return QUALITY[level].label; }
export function qualitySettings(level: QualityLevel) { return QUALITY[level]; }

/**
 * 0.4.26：按 WebGL renderer 字符串挑默认画质。
 * 规则：软件渲染 → low；Intel/AMD 核显、Apple 核显 → medium；NVIDIA/RTX、Radeon RX、Arc 独显 → high。
 * 未识别（含拿不到 renderer 的隐私模式）→ high，宁可多画也不把独显机器按低画质跑。
 */
export function pickQualityByRenderer(renderer: string): QualityLevel {
  const name = typeof renderer === 'string' ? renderer.toLowerCase() : '';
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(name)) return 'low';
  if (/nvidia|geforce|rtx|gtx|radeon rx|arc.{0,8}a\d|discrete/.test(name)) return 'high';
  if (/intel|iris|uhd graphics|hd graphics|vega|radeon graphics|apple m\d|apple gpu/.test(name)) return 'medium';
  return 'high';
}

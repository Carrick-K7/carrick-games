import { QUALITY, type QualityLevel } from './quality';

/**
 * 0.6.0 质感第一版：光照配比、阴影、天空与大气。纯数据与纯函数，不碰 THREE / DOM，
 * 所以每一档的取舍都能被单测直接证伪。
 *
 * `look` 是回退开关：`rich` 是默认观感，`flat` 逐项恢复 0.5.5 的平光 / 线性雾 /
 * 无沥青噪声，用来对照与回退。
 */
export type Look = 'rich' | 'flat';
export function isLook(value: unknown): value is Look { return value === 'rich' || value === 'flat'; }

/** 雾色与天空地平线色同源：地平线不露白靠的是这两个值相等。 */
export const HAZE_COLOR = 0xd2e0e0;

/** 0.5.5 的太阳偏移（目标点 → 光源），仰角约 48°。 */
export const FLAT_SUN_OFFSET: readonly [number, number, number] = [-210, 300, 160];
/**
 * 0.6.0：保持 0.5.5 的 48° 仰角。实测降到 41°（`-240,260,180`）影子更长，但阴影通道
 * 会多画 3–11 个 draw call（high 档 10 机位），违反「每版不比上一版差」，所以没改。
 * 想要更长的影子就改这一行，并接受那几 个 draw call。
 */
export const RICH_SUN_OFFSET: readonly [number, number, number] = [-210, 300, 160];
export function sunOffsetFor(look: Look): readonly [number, number, number] {
  return look === 'rich' ? RICH_SUN_OFFSET : FLAT_SUN_OFFSET;
}
export function sunDirectionFor(look: Look): [number, number, number] {
  const [x, y, z] = sunOffsetFor(look);
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

export interface Lighting {
  sunColor: number;
  sunIntensity: number;
  skyColor: number;
  groundColor: number;
  hemiIntensity: number;
}
/** 0.5.5 的平光：半球光 0.9 + 平行光 2.55。 */
const FLAT_LIGHTING: Lighting = { sunColor: 0xfff1d8, sunIntensity: 2.55, skyColor: 0xdfefff, groundColor: 0x51684f, hemiIntensity: 0.9 };
/** 0.6.0：太阳更硬、天光更弱偏冷、地面反光偏暖。 */
const RICH_LIGHTING: Record<QualityLevel, Lighting> = {
  // low / medium 是 Lambert 档、没有环境贴图补光：天光只降到 0.7（再低场站地坪会发黑），
  // 对比靠太阳 3.2 拉开，整体亮度与 0.5.5 持平。
  low: { sunColor: 0xfff0d2, sunIntensity: 3.2, skyColor: 0xc4dcf5, groundColor: 0x6e6a52, hemiIntensity: 0.7 },
  medium: { sunColor: 0xfff0d2, sunIntensity: 3.2, skyColor: 0xc4dcf5, groundColor: 0x6e6a52, hemiIntensity: 0.7 },
  high: { sunColor: 0xffedcc, sunIntensity: 3.1, skyColor: 0xbfd9f5, groundColor: 0x706c55, hemiIntensity: 0.5 },
  ultra: { sunColor: 0xffedcc, sunIntensity: 3.1, skyColor: 0xbfd9f5, groundColor: 0x706c55, hemiIntensity: 0.5 },
};
export function lightingFor(quality: QualityLevel, look: Look): Lighting {
  return look === 'rich' ? RICH_LIGHTING[quality] : FLAT_LIGHTING;
}

export interface ShadowSettings {
  enabled: boolean;
  mapSize: number;
  /** 阴影视锥半宽（米）：跟随车辆，按纹素对齐。 */
  radius: number;
  bias: number;
  normalBias: number;
  soft: boolean;
}
const SHADOW_OFF: ShadowSettings = { enabled: false, mapSize: 512, radius: 170, bias: -0.0003, normalBias: 0.05, soft: false };
/** 0.5.5：只有 high / ultra 有阴影贴图。 */
const FLAT_SHADOW: Record<QualityLevel, ShadowSettings> = {
  low: SHADOW_OFF, medium: SHADOW_OFF,
  high: { enabled: true, mapSize: 2048, radius: 170, bias: -0.0003, normalBias: 0.05, soft: false },
  ultra: { enabled: true, mapSize: 4096, radius: 170, bias: -0.0003, normalBias: 0.05, soft: true },
};
/** 0.6.0：medium 开 1024；low 保持关（只留车底接触影），不因阴影掉帧。半径与 0.5.5 相同。 */
const RICH_SHADOW: Record<QualityLevel, ShadowSettings> = {
  low: SHADOW_OFF,
  // 半径保持 170 m：再大阴影通道会多画 7–17 个 draw call，违反「不比上一版差」。
  medium: { enabled: true, mapSize: 1024, radius: 170, bias: -0.0005, normalBias: 0.08, soft: false },
  high: { enabled: true, mapSize: 2048, radius: 170, bias: -0.0004, normalBias: 0.06, soft: false },
  ultra: { enabled: true, mapSize: 4096, radius: 170, bias: -0.0003, normalBias: 0.05, soft: true },
};
export function shadowFor(quality: QualityLevel, look: Look): ShadowSettings {
  return (look === 'rich' ? RICH_SHADOW : FLAT_SHADOW)[quality];
}
/** 世界坐标 → 阴影视锥的纹素边长（米）；对齐用。 */
export function shadowTexelM(settings: ShadowSettings): number {
  return (settings.radius * 2) / settings.mapSize;
}

export interface FogSettings {
  exp2: boolean;
  /** FogExp2 密度（rich）。 */
  density: number;
  /** 线性雾起止（flat）。 */
  near: number;
  far: number;
  color: number;
}
const RICH_DENSITY: Record<QualityLevel, number> = { low: 0.0016, medium: 0.0011, high: 0.0008, ultra: 0.00062 };
export function fogFor(quality: QualityLevel, look: Look, overview: boolean, overviewExtent: number): FogSettings {
  if (look === 'rich') {
    const density = overview ? 0.9 / Math.max(4200, overviewExtent * 1.6) : RICH_DENSITY[quality];
    return { exp2: true, density, near: 0, far: 0, color: HAZE_COLOR };
  }
  const settings = QUALITY[quality];
  if (overview) {
    return { exp2: false, density: 0, near: Math.max(1600, overviewExtent * 0.5), far: Math.max(4200, overviewExtent * 1.6), color: HAZE_COLOR };
  }
  return { exp2: false, density: 0, near: settings.fogNear, far: settings.fogFar, color: HAZE_COLOR };
}

/** 天空渐变色标：canvas 纵向比例，0 = 天顶，0.5 = 地平线，1 = 地平线以下（雾色）。 */
export const FLAT_SKY_STOPS: ReadonlyArray<readonly [number, string]> = [
  [0, '#5d9ac0'], [0.3, '#8fb9cb'], [0.46, '#c3d6db'], [0.54, '#d2e0e0'], [1, '#d2e0e0'],
];
export const RICH_SKY_STOPS: ReadonlyArray<readonly [number, string]> = [
  [0, '#2f6ea8'], [0.22, '#4f8fc0'], [0.4, '#86b6d4'], [0.485, '#bcd6de'], [0.52, '#d2e0e0'], [1, '#d2e0e0'],
];
export function skyStopsFor(look: Look): ReadonlyArray<readonly [number, string]> {
  return look === 'rich' ? RICH_SKY_STOPS : FLAT_SKY_STOPS;
}

/**
 * 太阳在天空球 UV 上的位置（给天空贴图烘光晕用）。
 * SphereGeometry：x = -cos(2πu)·sinθ，z = sin(2πu)·sinθ，v = 1 - θ/π。
 */
export function sunUvFor(look: Look): { u: number; v: number } {
  const [x, y, z] = sunDirectionFor(look);
  const horizontal = Math.hypot(x, z);
  const u = ((Math.atan2(z, -x) / (Math.PI * 2)) % 1 + 1) % 1;
  const theta = Math.atan2(horizontal, y); // 与天顶的夹角
  return { u, v: 1 - theta / Math.PI };
}

/**
 * 沥青 / 地面噪声只给 medium 及以上。low 是软件渲染兜底档：实测贴图采样让它在 CI 的
 * SwiftShader 上 15 s 只跑 36.6 m（门禁 >40 m），所以 low 保持纯色。
 */
export function surfaceNoiseFor(quality: QualityLevel, look: Look): boolean {
  return look === 'rich' && quality !== 'low';
}

/** 沥青 / 地面噪声贴图的一个周期覆盖多少米。 */
export const SURFACE_NOISE_TILE_M = 9;

/** 可复现的伪随机（mulberry32）：噪声贴图每次构建字节一致。 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 可平铺的灰度值噪声（0..1）：size×size 网格、cells 个周期、双线性 + smoothstep。
 * 纯数组运算，贴图和单测共用。
 */
export function tileableNoise(size: number, cells: number, seed: number): Float32Array {
  const random = mulberry32(seed);
  const grid = new Float32Array(cells * cells);
  for (let index = 0; index < grid.length; index++) grid[index] = random();
  const out = new Float32Array(size * size);
  const at = (cx: number, cy: number) => grid[((cy % cells + cells) % cells) * cells + ((cx % cells + cells) % cells)];
  for (let y = 0; y < size; y++) {
    const fy = y / size * cells, y0 = Math.floor(fy), ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = x / size * cells, x0 = Math.floor(fx), tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
      const bottom = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
      out[y * size + x] = top * (1 - sy) + bottom * sy;
    }
  }
  return out;
}

/** 两个倍频叠加后的噪声范围（min..max），给贴图做归一化。 */
export function surfaceNoiseRange(size = 128, seed = 20260604): { min: number; max: number; data: Float32Array } {
  const coarse = tileableNoise(size, 6, seed);
  const fine = tileableNoise(size, 24, seed + 17);
  const data = new Float32Array(size * size);
  let min = Number.POSITIVE_INFINITY, max = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < data.length; index++) {
    const value = coarse[index] * 0.65 + fine[index] * 0.35;
    data[index] = value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max, data };
}

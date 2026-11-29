export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface QualitySettings {
  level: QualityLevel;
  label: string;
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowSize: number;
  environment: boolean;
  fogNear: number;
  fogFar: number;
  treeStride: number;
  lampStride: number;
  detail: 0 | 1 | 2 | 3;
}

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  low: { level: 'low', label: '低', pixelRatio: 1, antialias: false, shadows: false, shadowSize: 512, environment: false, fogNear: 260, fogFar: 1100, treeStride: 7, lampStride: 6, detail: 0 },
  medium: { level: 'medium', label: '中', pixelRatio: 1.25, antialias: false, shadows: false, shadowSize: 1024, environment: false, fogNear: 320, fogFar: 1500, treeStride: 5, lampStride: 4, detail: 1 },
  high: { level: 'high', label: '高', pixelRatio: 1.5, antialias: false, shadows: true, shadowSize: 2048, environment: true, fogNear: 420, fogFar: 2100, treeStride: 3, lampStride: 3, detail: 2 },
  ultra: { level: 'ultra', label: '极高', pixelRatio: 2, antialias: false, shadows: true, shadowSize: 4096, environment: true, fogNear: 520, fogFar: 2800, treeStride: 2, lampStride: 2, detail: 3 },
};
export const QUALITY_ORDER: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
export function isQuality(value: unknown): value is QualityLevel { return typeof value === 'string' && value in QUALITY; }
export function qualityLabel(level: QualityLevel) { return QUALITY[level].label; }

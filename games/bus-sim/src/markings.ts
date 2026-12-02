/**
 * 地面标线参数表（0.4.22）。生成器只读这张表，不再把尺寸写死在画线函数里。
 * 取值依据 GB 5768.3-2009 / GB 51038-2015（城市道路）：
 *   车道分界线（同向）白色虚线 线宽 15 cm、线段 2 m、间隔 4 m；
 *   车行道边缘线 白色实线 15 cm；
 *   停止线 白色实线 40 cm，距人行横道 2 m；
 *   人行横道线 线宽 40 cm、净距 60 cm，宽度（纵深）主干路 5–6 m；
 *   导向箭头 设计速度 60 km/h 取 4.5 m 长。
 * 以后要按限速分档，只加一行 MarkingClassId，不改生成器。
 */
export type MarkingClassId = 'arterial-60' | 'urban-40';

export interface MarkingSpec {
  id: MarkingClassId;
  label: string;
  /** 用于分档的设计速度，km/h */
  speedKmh: number;
  edgeLineWidthM: number;
  laneLineWidthM: number;
  laneDashM: number;
  laneGapM: number;
  centreLineWidthM: number;
  centreGapM: number;
  stopLineWidthM: number;
  stopLineToCrosswalkM: number;
  crosswalkStripeWidthM: number;
  crosswalkStripeGapM: number;
  crosswalkDepthM: number;
  arrowLengthM: number;
  arrowShaftWidthM: number;
  arrowHeadWidthM: number;
  arrowHeadLengthM: number;
}

export const MARKING_SPECS: Record<MarkingClassId, MarkingSpec> = {
  'arterial-60': {
    id: 'arterial-60', label: '城市主干路 60 km/h', speedKmh: 60,
    edgeLineWidthM: 0.15, laneLineWidthM: 0.15, laneDashM: 2, laneGapM: 4,
    centreLineWidthM: 0.15, centreGapM: 0.15,
    stopLineWidthM: 0.40, stopLineToCrosswalkM: 2.0,
    crosswalkStripeWidthM: 0.40, crosswalkStripeGapM: 0.60, crosswalkDepthM: 5.0,
    arrowLengthM: 4.5, arrowShaftWidthM: 0.45, arrowHeadWidthM: 1.20, arrowHeadLengthM: 1.50,
  },
  'urban-40': {
    id: 'urban-40', label: '城市次干/支路 40 km/h', speedKmh: 40,
    edgeLineWidthM: 0.15, laneLineWidthM: 0.15, laneDashM: 2, laneGapM: 4,
    centreLineWidthM: 0.15, centreGapM: 0.15,
    stopLineWidthM: 0.40, stopLineToCrosswalkM: 2.0,
    crosswalkStripeWidthM: 0.40, crosswalkStripeGapM: 0.60, crosswalkDepthM: 4.0,
    arrowLengthM: 3.0, arrowShaftWidthM: 0.45, arrowHeadWidthM: 1.20, arrowHeadLengthM: 1.00,
  },
};

export const DEFAULT_MARKING_CLASS: MarkingClassId = 'arterial-60';

export function markingSpec(id: MarkingClassId = DEFAULT_MARKING_CLASS): MarkingSpec {
  const spec = MARKING_SPECS[id];
  if (!spec) throw new Error(`markingSpec: unknown class ${String(id)}`);
  return spec;
}

/** 人行横道条纹节距：线宽 + 净距。 */
export function crosswalkPitchM(spec: MarkingSpec): number {
  return spec.crosswalkStripeWidthM + spec.crosswalkStripeGapM;
}

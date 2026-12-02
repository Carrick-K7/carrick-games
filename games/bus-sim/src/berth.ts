/**
 * 停靠位地面标线（W-0.4.22）：空心车形框，贴地，长度沿 +Z（车头方向），宽度沿 X。
 * 0.4.21 及以前用的是 `RingGeometry(2.4, 2.85)` 圆环，直径 5.7 m，比 10.49 m 的车短一半，
 * 玩家看不出“车该停在哪”。这里按 K8 车长 10.49 m + 每端 0.5 m 余量取 11.5 × 3.0 m。
 */
export interface BusBerthOutline {
  lengthM: number;
  widthM: number;
  strokeM: number;
  positions: number[];
  indices: number[];
}

export const BUS_BERTH_DEFAULTS = { lengthM: 11.5, widthM: 3.0, strokeM: 0.15 } as const;

export function busBerthOutline(options: { lengthM?: number; widthM?: number; strokeM?: number } = {}): BusBerthOutline {
  const lengthM = options.lengthM ?? BUS_BERTH_DEFAULTS.lengthM;
  const widthM = options.widthM ?? BUS_BERTH_DEFAULTS.widthM;
  const strokeM = options.strokeM ?? BUS_BERTH_DEFAULTS.strokeM;
  if (![lengthM, widthM, strokeM].every(Number.isFinite) || lengthM <= 0 || widthM <= 0 || strokeM <= 0) {
    throw new Error('busBerthOutline: lengthM, widthM and strokeM must be positive numbers');
  }
  if (strokeM * 2 >= Math.min(lengthM, widthM)) throw new Error('busBerthOutline: strokeM leaves no opening');
  const hx = widthM / 2, hz = lengthM / 2;
  // 四条边各一个矩形：前、后、左、右。留出的开口 = 车形内部。
  const rects: Array<[number, number, number, number]> = [
    [-hx, hz - strokeM, hx, hz],
    [-hx, -hz, hx, -hz + strokeM],
    [-hx, -hz + strokeM, -hx + strokeM, hz - strokeM],
    [hx - strokeM, -hz + strokeM, hx, hz - strokeM],
  ];
  const positions: number[] = [], indices: number[] = [];
  for (const [x0, z0, x1, z1] of rects) {
    const base = positions.length / 3;
    positions.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1);
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  return { lengthM, widthM, strokeM, positions, indices };
}

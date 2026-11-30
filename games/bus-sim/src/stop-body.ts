import { ROAD_BASE_Y } from './surfaces';
import type { QualitySettings } from './quality';

/**
 * 0.4.10 站台形体：每一档画质都要有可辨认的站台。
 *
 * 0.4.8 之前 low 档只有一块 BoxGeometry（中心 y=0.2、高 0.28），底边离路面 6 cm，
 * 视觉上就是「纯白板子 + 一根杆」浮在站台上。这里把站台拆成可审计的部件规格：
 * 站台面（底边贴路面）、站台顶棚（含立柱落到站台面）、站牌、候车座椅。
 * 纯函数，渲染器与测试共用同一份规格。
 */

export type StopDetail = 0 | 1 | 2 | 3;

export interface StopBodySpec {
  terminal: boolean;
  /** Platform size in metres. */
  length: number;
  depth: number;
  platformHeight: number;
  /** Bottom of the platform: flush with the asphalt, never floating. */
  platformBaseY: number;
  platformTopY: number;
  canopy: {
    roofLength: number;
    roofWidth: number;
    roofThickness: number;
    /** Underside of the roof. */
    roofBottomY: number;
    postCount: 2 | 4;
    postSize: number;
  };
  bench: { boardLength: number; boardHeight: number; boardThickness: number };
  sign: { poleHeight: number; labelY: number; terminal: boolean };
  facade: { backGlass: boolean; sideGlass: boolean; light: boolean };
}

/** Stops whose name says they are a bus terminal (总站/首末站/公交场站). */
export function stopIsTerminal(name: string | null | undefined): boolean {
  const text = (name ?? '').trim();
  return /(总站|首末站|公交场站)$/.test(text);
}

export function stopBodySpec(input: { terminal: boolean; detail: StopDetail; sidewalkDepth: number }): StopBodySpec {
  const { terminal, detail } = input;
  const depth = terminal ? Math.max(2.8, input.sidewalkDepth) : Math.max(2.2, Math.min(2.4, input.sidewalkDepth));
  const length = terminal ? 12.4 : detail >= 3 ? 8.4 : detail >= 2 ? 7.2 : 6.2;
  const platformHeight = 0.28;
  const platformTopY = ROAD_BASE_Y + platformHeight;
  const roofBottomY = terminal ? 2.86 : 2.66;
  const roofLength = terminal ? length * 0.82 : detail >= 2 ? length * 0.78 : length * 0.72;
  return {
    terminal,
    length,
    depth,
    platformHeight,
    platformBaseY: ROAD_BASE_Y,
    platformTopY,
    canopy: {
      roofLength,
      roofWidth: depth + 0.25,
      roofThickness: 0.12,
      roofBottomY,
      postCount: terminal || detail >= 2 ? 4 : 2,
      postSize: 0.09,
    },
    bench: { boardLength: terminal ? 2.9 : 1.8, boardHeight: 0.42, boardThickness: 0.1 },
    sign: { poleHeight: 2.9, labelY: 2.75, terminal },
    facade: { backGlass: detail >= 2, sideGlass: detail >= 3, light: detail >= 3 },
  };
}

/** Parts an audit expects at every detail level, per the 0.4.10/0.4.11 acceptance. */
export const REQUIRED_STOP_PARTS = ['站台面', '站台顶棚', '站牌', '候车座椅', '站台铺装', '站台铺装路缘'] as const;

/**
 * 0.4.11 pavement apron: every platform is deeper (2.2–2.4 m) than some sidewalk
 * bands (1.35–1.9 m low quality), so its outer edge used to stand on bare grass —
 * the "grey board lying on the grass" the captain saw. The apron runs from the
 * kerb out past the platform and gets its own vertical edge, so the platform is
 * always sitting on continuous pavement instead of floating on grass.
 */
export interface StopApronSpec {
  /** Platform length plus two end margins. */
  length: number;
  /** From the kerb to the platform's outer edge plus the outer margin. */
  depth: number;
  margin: number;
  topY: number;
  height: number;
}

export function stopApronSpec(spec: StopBodySpec, margin = 0.25): StopApronSpec {
  return {
    length: spec.length + margin * 2,
    depth: spec.depth + margin,
    margin,
    topY: 0.16,
    height: 0.16,
  };
}

export function planStopParts(spec: StopBodySpec): Record<string, number> {
  return {
    站台面: 1,
    站台顶棚: 1,
    站台立柱: spec.canopy.postCount,
    站牌: 2,
    候车座椅: 3,
    站台铺装: 1,
    站台铺装路缘: 3,
  };
}
